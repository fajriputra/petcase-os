import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { parseCookieHeader, verifyAccessJwt } from '../../common/security/crypto.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { isValidCustomHandle, normalizeHandleSlug } from './community.constants';
import type { CommunityComposerIdentityOption } from './community.types';

const ROLE_LABEL_MAP: Record<string, string> = {
  VETERINARIAN: 'Dokter Hewan',
  ORG_OWNER: 'Pemilik Bisnis',
  BRANCH_MANAGER: 'Manajer Cabang',
  PHARMACIST: 'Apoteker Veteriner',
  VET_NURSE: 'Paramedis Veteriner',
  GROOMER: 'Groomer Profesional',
};

export interface ResolvedAuthorSnapshot {
  userId: string;
  identity: 'PERSONAL' | 'BUSINESS';
  organizationId: string | null;
  branchId: string | null;
  authorName: string;
  authorHandle: string;
  authorRole: string | null;
  authorAvatarUrl: string | null;
  orgName: string | null;
  orgSlug: string | null;
  branchName: string | null;
  branchCode: string | null;
  branchCity: string | null;
  isVerifiedVet: boolean;
  isVerifiedBusiness: boolean;
}

@Injectable()
export class CommunityIdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly cache: AuthCacheService,
  ) {}

  async tryResolveOptionalUserId(req: {
    headers?: Record<string, string | string[] | undefined>;
  }): Promise<string | null> {
    try {
      const authHeader = req.headers?.authorization;
      const bearerRaw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
      let token: string | null = null;
      if (bearerRaw && bearerRaw.toLowerCase().startsWith('bearer ')) {
        token = bearerRaw.slice(7).trim();
      } else {
        const cookieHeader = req.headers?.cookie;
        const rawCookie = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;
        if (rawCookie) {
          const cookies = parseCookieHeader(rawCookie);
          token = cookies['pc_access'] ?? null;
        }
      }
      if (!token) return null;
      const payload = verifyAccessJwt(token, this.config.get('JWT_ACCESS_SECRET'));
      if (!payload?.sub || !payload?.sid) return null;

      if (await this.cache.isSessionMarkedRevoked(payload.sid)) {
        return null;
      }

      const sessionRes = await this.prisma.queryGlobal<{
        revoked_at: Date | null;
        expires_at: Date;
        is_active: boolean;
      }>(
        `SELECT s.revoked_at, s.expires_at, u.is_active
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = $1::uuid AND s.user_id = $2::uuid
         LIMIT 1`,
        [payload.sid, payload.sub],
      );
      const sessionRow = sessionRes.rows[0];
      if (
        !sessionRow ||
        sessionRow.revoked_at !== null ||
        sessionRow.expires_at.getTime() <= Date.now() ||
        !sessionRow.is_active
      ) {
        return null;
      }

      return payload.sub;
    } catch {
      return null;
    }
  }

  async assertVerifiedUserAndEnsureHandle(userId: string): Promise<{
    id: string;
    full_name: string;
    community_handle: string;
    community_bio: string | null;
    community_avatar_url: string | null;
    principal_type: string;
  }> {
    const res = await this.prisma.queryGlobal<{
      id: string;
      full_name: string;
      email_verified_at: Date | null;
      community_handle: string | null;
      community_bio: string | null;
      community_avatar_url: string | null;
      principal_type: string;
    }>(
      `SELECT id, full_name, email_verified_at, community_handle, community_bio, community_avatar_url,
              principal_type::text AS principal_type
       FROM users WHERE id = $1::uuid AND is_active = true LIMIT 1`,
      [userId],
    );
    const user = res.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Akun tidak ditemukan atau tidak aktif.',
      });
    }
    if (!user.email_verified_at && user.principal_type !== 'PLATFORM_ADMIN') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Verifikasi email terlebih dahulu untuk berpartisipasi di Komunitas Pawsnora.',
      });
    }
    const handle = user.community_handle ?? (await this.ensureUserHandle(user.id, user.full_name));
    return {
      id: user.id,
      full_name: user.full_name,
      community_handle: handle,
      community_bio: user.community_bio,
      community_avatar_url: user.community_avatar_url,
      principal_type: user.principal_type,
    };
  }

  async ensureUserHandle(userId: string, fullName: string): Promise<string> {
    const existing = await this.prisma.withGlobalTransaction(async (client) => {
      const uRes = await client.query<{ community_handle: string | null }>(
        `SELECT community_handle FROM users WHERE id = $1::uuid FOR UPDATE`,
        [userId],
      );
      const handle = uRes.rows[0]?.community_handle ?? null;
      if (handle) {
        await client.query(
          `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_user_id)
           VALUES (lower($1), 'USER', $2::uuid)
           ON CONFLICT DO NOTHING`,
          [handle, userId],
        );
        return handle;
      }
      return null;
    });
    if (existing) return existing;

    const base = normalizeHandleSlug(fullName);
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate =
        attempt === 0 && isValidCustomHandle(base)
          ? base
          : attempt < 6
            ? `${base.slice(0, 18)}_${crypto.randomBytes(2).toString('hex')}`
            : `paw_${crypto.randomBytes(4).toString('hex')}`;
      try {
        const saved = await this.prisma.withGlobalTransaction(async (client) => {
          const uRes = await client.query<{ community_handle: string | null }>(
            `SELECT community_handle FROM users WHERE id = $1::uuid FOR UPDATE`,
            [userId],
          );
          if (uRes.rows[0]?.community_handle) {
            await client.query(
              `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_user_id)
               VALUES (lower($1), 'USER', $2::uuid)
               ON CONFLICT DO NOTHING`,
              [uRes.rows[0].community_handle, userId],
            );
            return uRes.rows[0].community_handle;
          }

          await client.query(
            `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_user_id)
             VALUES (lower($1), 'USER', $2::uuid)`,
            [candidate, userId],
          );
          const updated = await client.query<{ community_handle: string }>(
            `UPDATE users
             SET community_handle = $2, updated_at = NOW()
             WHERE id = $1::uuid
             RETURNING community_handle`,
            [userId, candidate],
          );
          return updated.rows[0]?.community_handle ?? candidate;
        });
        return saved;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          continue;
        }
        throw err;
      }
    }

    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      message: 'Gagal menghasilkan handle komunitas unik. Silakan coba lagi.',
    });
  }

  async ensureBranchHandle(
    orgId: string,
    branchId: string,
    orgSlug: string,
    branchCode: string,
  ): Promise<string> {
    const existing = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const r = await client.query<{
        community_handle: string | null;
        bpp_handle: string | null;
      }>(
        `SELECT b.community_handle, bpp.community_handle AS bpp_handle
         FROM branches b
         LEFT JOIN branch_public_profiles bpp
           ON bpp.branch_id = b.id AND bpp.organization_id = b.organization_id
         WHERE b.id = $1::uuid AND b.organization_id = $2::uuid
         LIMIT 1`,
        [branchId, orgId],
      );
      const row = r.rows[0];
      const currentHandle = row?.community_handle ?? null;
      if (!currentHandle) return null;

      await client.query(
        `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_branch_id)
         VALUES (lower($1), 'BRANCH', $2::uuid)
         ON CONFLICT DO NOTHING`,
        [currentHandle, branchId],
      );
      if (!row?.bpp_handle || row.bpp_handle.toLowerCase() !== currentHandle.toLowerCase()) {
        await client.query(
          `UPDATE branch_public_profiles
           SET community_handle = $3, updated_at = NOW()
           WHERE branch_id = $1::uuid AND organization_id = $2::uuid`,
          [branchId, orgId, currentHandle],
        );
      }
      return currentHandle;
    });
    if (existing) return existing;

    const base = normalizeHandleSlug(`${orgSlug}_${branchCode}`).slice(0, 22);
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate =
        attempt === 0 && isValidCustomHandle(base)
          ? base
          : attempt < 6
            ? `${base.slice(0, 18)}_${crypto.randomBytes(2).toString('hex')}`
            : `mitra_${crypto.randomBytes(4).toString('hex')}`;
      try {
        const saved = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const curRes = await client.query<{ community_handle: string | null }>(
            `SELECT community_handle FROM branches WHERE id = $1::uuid AND organization_id = $2::uuid FOR UPDATE`,
            [branchId, orgId],
          );
          const already = curRes.rows[0]?.community_handle ?? null;
          if (already) {
            await client.query(
              `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_branch_id)
               VALUES (lower($1), 'BRANCH', $2::uuid)
               ON CONFLICT DO NOTHING`,
              [already, branchId],
            );
            await client.query(
              `UPDATE branch_public_profiles
               SET community_handle = $3, updated_at = NOW()
               WHERE branch_id = $1::uuid AND organization_id = $2::uuid`,
              [branchId, orgId, already],
            );
            return already;
          }

          const regRes = await client.query<{ handle_lower: string }>(
            `SELECT handle_lower FROM community_handle_registry
             WHERE owner_branch_id = $1::uuid AND owner_type = 'BRANCH'
             LIMIT 1`,
            [branchId],
          );
          const finalHandle = regRes.rows[0]?.handle_lower ?? candidate;
          if (!regRes.rows[0]) {
            await client.query(
              `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_branch_id)
               VALUES (lower($1), 'BRANCH', $2::uuid)`,
              [finalHandle, branchId],
            );
          }

          const bRes = await client.query<{ community_handle: string }>(
            `UPDATE branches
             SET community_handle = $3, updated_at = NOW()
             WHERE id = $1::uuid AND organization_id = $2::uuid
             RETURNING community_handle`,
            [branchId, orgId, finalHandle],
          );
          await client.query(
            `UPDATE branch_public_profiles
             SET community_handle = $3, updated_at = NOW()
             WHERE branch_id = $1::uuid AND organization_id = $2::uuid`,
            [branchId, orgId, finalHandle],
          );
          return bRes.rows[0]?.community_handle ?? finalHandle;
        });
        return saved;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          continue;
        }
        throw err;
      }
    }

    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      message: 'Gagal menghasilkan handle komunitas unik untuk cabang.',
    });
  }

  async listComposerIdentities(auth: AuthContext): Promise<{
    user_handle: string;
    user_bio: string | null;
    identities: CommunityComposerIdentityOption[];
  }> {
    const user = await this.assertVerifiedUserAndEnsureHandle(auth.userId);
    const staffContext = await this.getUserStaffAffiliations(auth.userId);

    const primaryStaff = staffContext[0] ?? null;
    const isVet = staffContext.some((s) => s.role_code === 'VETERINARIAN');
    const personalSubtitle = primaryStaff
      ? `${ROLE_LABEL_MAP[primaryStaff.role_code] ?? primaryStaff.role_name} · ${primaryStaff.org_name}`
      : user.principal_type === 'PLATFORM_ADMIN'
        ? 'Tim Resmi Pawsnora'
        : 'Pemilik Anabul';

    const identities: CommunityComposerIdentityOption[] = [
      {
        identity: 'PERSONAL',
        label: user.full_name,
        subtitle: personalSubtitle,
        handle: user.community_handle,
        organization_id: primaryStaff?.organization_id ?? null,
        branch_id: primaryStaff?.branches[0]?.id ?? null,
        is_verified_vet: isVet,
        is_verified_business: false,
      },
    ];

    for (const aff of staffContext) {
      if (!aff.can_post_as_business) continue;
      for (const br of aff.branches) {
        if (!br.can_post_as_business) continue;
        const branchHandle =
          br.community_handle && (!br.is_listed || br.bpp_community_handle)
            ? br.community_handle
            : await this.ensureBranchHandle(aff.organization_id, br.id, aff.org_slug, br.code);
        identities.push({
          identity: 'BUSINESS',
          label: `${aff.org_name} — ${br.name}`,
          subtitle: `Akun Resmi Mitra${br.city ? ` · ${br.city}` : ''}`,
          handle: branchHandle,
          organization_id: aff.organization_id,
          branch_id: br.id,
          is_verified_vet: false,
          is_verified_business: true,
        });
      }
    }

    return {
      user_handle: user.community_handle,
      user_bio: user.community_bio,
      identities,
    };
  }

  async resolveAuthorSnapshot(params: {
    userId: string;
    identity?: 'PERSONAL' | 'BUSINESS';
    organizationId?: string | null;
    branchId?: string | null;
  }): Promise<ResolvedAuthorSnapshot> {
    const user = await this.assertVerifiedUserAndEnsureHandle(params.userId);
    const affiliations = await this.getUserStaffAffiliations(params.userId);
    const isVet = affiliations.some((a) => a.role_code === 'VETERINARIAN');

    if (params.identity === 'BUSINESS') {
      const targetOrgId = params.organizationId ?? null;
      const targetBranchId = params.branchId ?? null;
      const candidateOrgs = affiliations.filter(
        (a) => a.can_post_as_business && (!targetOrgId || a.organization_id === targetOrgId),
      );
      if (candidateOrgs.length === 0) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message:
            'Anda tidak memiliki izin (community.post.as_business) untuk memposting atas nama akun resmi bisnis.',
        });
      }

      let matchedOrg: (typeof candidateOrgs)[number] | null = null;
      let matchedBranch: (typeof candidateOrgs)[number]['branches'][number] | null = null;
      for (const org of candidateOrgs) {
        const br =
          org.branches.find(
            (b) => b.can_post_as_business && (!targetBranchId || b.id === targetBranchId),
          ) ?? null;
        if (br) {
          matchedOrg = org;
          matchedBranch = br;
          break;
        }
      }
      if (!matchedOrg || !matchedBranch) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message:
            'Cabang resmi bisnis yang dipilih tidak memiliki izin (community.post.as_business) dalam cakupan akses Anda.',
        });
      }
      const branchHandle =
        matchedBranch.community_handle &&
        (!matchedBranch.is_listed || matchedBranch.bpp_community_handle)
          ? matchedBranch.community_handle
          : await this.ensureBranchHandle(
              matchedOrg.organization_id,
              matchedBranch.id,
              matchedOrg.org_slug,
              matchedBranch.code,
            );
      return {
        userId: user.id,
        identity: 'BUSINESS',
        organizationId: matchedOrg.organization_id,
        branchId: matchedBranch.id,
        authorName: `${matchedOrg.org_name} — ${matchedBranch.name}`,
        authorHandle: branchHandle,
        authorRole: 'Mitra Resmi Pawsnora',
        authorAvatarUrl: null,
        orgName: matchedOrg.org_name,
        orgSlug: matchedOrg.org_slug,
        branchName: matchedBranch.name,
        branchCode: matchedBranch.code,
        branchCity: matchedBranch.city,
        isVerifiedVet: false,
        isVerifiedBusiness: true,
      };
    }

    const primaryAff = affiliations[0] ?? null;
    const primaryBranch = primaryAff?.branches[0] ?? null;
    const roleLabel = primaryAff
      ? (ROLE_LABEL_MAP[primaryAff.role_code] ?? primaryAff.role_name)
      : user.principal_type === 'PLATFORM_ADMIN'
        ? 'Tim Resmi Pawsnora'
        : 'Pemilik Anabul';

    return {
      userId: user.id,
      identity: 'PERSONAL',
      organizationId: primaryAff?.organization_id ?? null,
      branchId: primaryBranch?.id ?? null,
      authorName: user.full_name,
      authorHandle: user.community_handle,
      authorRole: roleLabel,
      authorAvatarUrl: user.community_avatar_url,
      orgName: primaryAff?.org_name ?? null,
      orgSlug: primaryAff?.org_slug ?? null,
      branchName: primaryBranch?.name ?? null,
      branchCode: primaryBranch?.code ?? null,
      branchCity: primaryBranch?.city ?? null,
      isVerifiedVet: isVet,
      isVerifiedBusiness: false,
    };
  }

  async getUserStaffAffiliations(userId: string): Promise<
    Array<{
      organization_id: string;
      org_name: string;
      org_slug: string;
      role_code: string;
      role_name: string;
      can_post_as_business: boolean;
      can_manage_org_business: boolean;
      branches: Array<{
        id: string;
        code: string;
        name: string;
        city: string | null;
        is_listed: boolean;
        community_handle: string | null;
        bpp_community_handle: string | null;
        can_post_as_business: boolean;
        can_manage_business_post: boolean;
      }>;
    }>
  > {
    const memberOrgs = await this.prisma.withSystemAuthTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        name: string;
        slug: string;
        created_at: Date;
      }>(
        `SELECT DISTINCT o.id, o.name, o.slug, o.created_at
         FROM memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1::uuid
           AND m.status = 'ACTIVE'
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         ORDER BY o.created_at ASC`,
        [userId],
      );
      return res.rows;
    });

    if (memberOrgs.length === 0) {
      return [];
    }

    const results: Array<{
      organization_id: string;
      org_name: string;
      org_slug: string;
      role_code: string;
      role_name: string;
      can_post_as_business: boolean;
      can_manage_org_business: boolean;
      branches: Array<{
        id: string;
        code: string;
        name: string;
        city: string | null;
        is_listed: boolean;
        community_handle: string | null;
        bpp_community_handle: string | null;
        can_post_as_business: boolean;
        can_manage_business_post: boolean;
      }>;
    }> = [];

    for (const org of memberOrgs) {
      const detail = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const memRes = await client.query<{
          id: string;
          branch_scope_mode: string;
        }>(
          `SELECT id, branch_scope_mode::text AS branch_scope_mode
           FROM memberships
           WHERE organization_id = $1::uuid AND user_id = $2::uuid AND status = 'ACTIVE'
           LIMIT 1`,
          [org.id, userId],
        );
        const mem = memRes.rows[0];
        if (!mem) return null;

        const roleRes = await client.query<{
          code: string;
          name: string;
          branch_id: string | null;
        }>(
          `SELECT r.code, r.name, mr.branch_id
           FROM membership_roles mr
           JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
           WHERE mr.organization_id = $1::uuid AND mr.membership_id = $2::uuid
           ORDER BY
             CASE r.code
               WHEN 'VETERINARIAN' THEN 1
               WHEN 'ORG_OWNER' THEN 2
               WHEN 'BRANCH_MANAGER' THEN 3
               ELSE 10
             END ASC`,
          [org.id, mem.id],
        );
        const primaryRole = roleRes.rows[0];
        if (!primaryRole) return null;

        const permRes = await client.query<{ branch_id: string | null }>(
          `SELECT mr.branch_id
           FROM membership_roles mr
           JOIN role_permissions rp
             ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
           JOIN permissions p ON p.id = rp.permission_id
           WHERE mr.organization_id = $1::uuid
             AND mr.membership_id = $2::uuid
             AND p.code = 'community.post.as_business'`,
          [org.id, mem.id],
        );

        const hasOrgWidePostPerm = permRes.rows.some((r) => r.branch_id === null);
        const postPermBranchIds = new Set(
          permRes.rows
            .map((r) => r.branch_id)
            .filter((id): id is string => Boolean(id)),
        );

        const managerRoles = roleRes.rows.filter(
          (r) => r.code === 'ORG_OWNER' || r.code === 'BRANCH_MANAGER',
        );
        const hasOrgWideManagerRole = managerRoles.some((r) => r.branch_id === null);
        const managerBranchIds = new Set(
          managerRoles
            .map((r) => r.branch_id)
            .filter((id): id is string => Boolean(id)),
        );

        const branchRes = await client.query<{
          id: string;
          code: string;
          name: string;
          city: string | null;
          is_listed: boolean;
          community_handle: string | null;
          bpp_community_handle: string | null;
        }>(
          `SELECT b.id, b.code, b.name,
                  COALESCE(bpp.city, b.city_code) AS city,
                  COALESCE(bpp.is_listed, false) AS is_listed,
                  COALESCE(bpp.community_handle, b.community_handle) AS community_handle,
                  bpp.community_handle AS bpp_community_handle
           FROM branches b
           LEFT JOIN branch_public_profiles bpp
             ON bpp.branch_id = b.id AND bpp.organization_id = b.organization_id
           WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL AND b.is_active = true
             AND (
               $2::text = 'ALL_BRANCHES'
               OR EXISTS (
                 SELECT 1 FROM membership_branches mb
                 WHERE mb.organization_id = b.organization_id
                   AND mb.membership_id = $3::uuid
                   AND mb.branch_id = b.id
               )
             )
           ORDER BY b.name ASC`,
          [org.id, mem.branch_scope_mode, mem.id],
        );

        const branches = branchRes.rows.map((b) => {
          const canPost = hasOrgWidePostPerm || postPermBranchIds.has(b.id);
          const canManage =
            canPost || hasOrgWideManagerRole || managerBranchIds.has(b.id);
          return {
            ...b,
            can_post_as_business: canPost,
            can_manage_business_post: canManage,
          };
        });

        return {
          role_code: primaryRole.code,
          role_name: primaryRole.name,
          can_post_as_business: branches.some((b) => b.can_post_as_business),
          can_manage_org_business: hasOrgWidePostPerm || hasOrgWideManagerRole,
          branches,
        };
      });

      if (detail) {
        results.push({
          organization_id: org.id,
          org_name: org.name,
          org_slug: org.slug,
          ...detail,
        });
      }
    }

    return results;
  }

  /**
   * Memeriksa apakah user saat ini adalah staf aktif berizin (community.post.as_business
   * atau ORG_OWNER/BRANCH_MANAGER) untuk mengelola postingan/komentar akun resmi bisnis.
   */
  async canUserManageBusinessPost(
    userId: string,
    orgId: string | null,
    branchId: string | null,
  ): Promise<boolean> {
    if (!orgId) return false;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const memRes = await client.query<{
        id: string;
        branch_scope_mode: string;
      }>(
        `SELECT m.id, m.branch_scope_mode::text AS branch_scope_mode
         FROM memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.organization_id = $1::uuid
           AND m.user_id = $2::uuid
           AND m.status = 'ACTIVE'
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         LIMIT 1`,
        [orgId, userId],
      );
      const mem = memRes.rows[0];
      if (!mem) return false;

      if (branchId && mem.branch_scope_mode !== 'ALL_BRANCHES') {
        const scopeRes = await client.query<{ ok: boolean }>(
          `SELECT EXISTS(
             SELECT 1
             FROM membership_branches mb
             JOIN branches b ON b.id = mb.branch_id AND b.organization_id = mb.organization_id
             WHERE mb.organization_id = $1::uuid
               AND mb.membership_id = $2::uuid
               AND mb.branch_id = $3::uuid
               AND b.deleted_at IS NULL
               AND b.is_active = true
           ) AS ok`,
          [orgId, mem.id, branchId],
        );
        if (!scopeRes.rows[0]?.ok) return false;
      }

      const authzRes = await client.query<{ allowed: boolean }>(
        `SELECT (
           EXISTS(
             SELECT 1
             FROM membership_roles mr
             JOIN role_permissions rp
               ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
             JOIN permissions p ON p.id = rp.permission_id
             WHERE mr.organization_id = $1::uuid
               AND mr.membership_id = $2::uuid
               AND p.code = 'community.post.as_business'
               AND (mr.branch_id IS NULL OR ($3::uuid IS NOT NULL AND mr.branch_id = $3::uuid))
           )
           OR EXISTS(
             SELECT 1
             FROM membership_roles mr
             JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
             WHERE mr.organization_id = $1::uuid
               AND mr.membership_id = $2::uuid
               AND r.code IN ('ORG_OWNER', 'BRANCH_MANAGER')
               AND (mr.branch_id IS NULL OR ($3::uuid IS NOT NULL AND mr.branch_id = $3::uuid))
           )
         ) AS allowed`,
        [orgId, mem.id, branchId],
      );
      return Boolean(authzRes.rows[0]?.allowed);
    });
  }

  /**
   * Memuat seluruh cabang/organisasi bisnis yang boleh dikelola user dalam satu batch
   * (mencegah N+1 saat merender feed/daftar komentar).
   */
  async getUserManageableBusinessScope(userId: string): Promise<{
    orgWideIds: Set<string>;
    branchIds: Set<string>;
  }> {
    const affs = await this.getUserStaffAffiliations(userId);
    const orgWideIds = new Set<string>();
    const branchIds = new Set<string>();
    for (const aff of affs) {
      if (aff.can_manage_org_business) {
        orgWideIds.add(aff.organization_id);
      }
      for (const br of aff.branches) {
        if (br.can_manage_business_post) {
          branchIds.add(br.id);
        }
      }
    }
    return { orgWideIds, branchIds };
  }

  /**
   * Memverifikasi apakah pengguna berhak menautkan `pet_id` tertentu (pemilik hewan di Portal
   * atau staf aktif organisasi klinik pemilik rekam hewan tersebut).
   */
  async canUserLinkPetId(auth: AuthContext, petId: string): Promise<boolean> {
    if (auth.principalType === 'PLATFORM_ADMIN') return true;

    const userRes = await this.prisma.queryGlobal<{
      id: string;
      email: string | null;
      phone: string | null;
      email_verified_at: Date | null;
      phone_verified_at: Date | null;
    }>(
      `SELECT id, email, phone, email_verified_at, phone_verified_at
       FROM users
       WHERE id = $1::uuid AND is_active = true
       LIMIT 1`,
      [auth.userId],
    );
    const user = userRes.rows[0];
    if (!user) return false;

    // 1. Cek kepemilikan hewan via Portal Customer
    const linkedCustomers = await this.prisma.withPortalUserTransaction(
      {
        userId: user.id,
        email: user.email_verified_at ? user.email : null,
        phone: user.phone_verified_at ? user.phone : null,
      },
      async (client) => {
        const res = await client.query<{ id: string; organization_id: string }>(
          `SELECT id, organization_id FROM customers WHERE deleted_at IS NULL`,
        );
        return res.rows;
      },
    );

    if (linkedCustomers.length > 0) {
      const byOrg = new Map<string, string[]>();
      for (const row of linkedCustomers) {
        const list = byOrg.get(row.organization_id) ?? [];
        list.push(row.id);
        byOrg.set(row.organization_id, list);
      }
      for (const [orgId, customerIds] of byOrg.entries()) {
        const owned = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const r = await client.query<{ ok: boolean }>(
            `SELECT EXISTS(
               SELECT 1
               FROM pet_owners po
               JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
               WHERE po.organization_id = $1::uuid
                 AND po.customer_id = ANY($2::uuid[])
                 AND po.pet_id = $3::uuid
                 AND po.valid_until IS NULL
                 AND p.deleted_at IS NULL
             ) AS ok`,
            [orgId, customerIds, petId],
          );
          return Boolean(r.rows[0]?.ok);
        });
        if (owned) return true;
      }
    }

    // 2. Cek akses staf klinik aktif untuk organisasi pemilik hewan
    const staffOrgs = await this.prisma.withSystemAuthTransaction(auth.userId, async (client) => {
      const r = await client.query<{ organization_id: string }>(
        `SELECT DISTINCT m.organization_id
         FROM memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1::uuid
           AND m.status = 'ACTIVE'
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL`,
        [auth.userId],
      );
      return r.rows;
    });

    for (const org of staffOrgs) {
      const existsInClinic = await this.prisma.withTenantTransaction(
        org.organization_id,
        async (client) => {
          const r = await client.query<{ ok: boolean }>(
            `SELECT EXISTS(
               SELECT 1 FROM pets
               WHERE organization_id = $1::uuid
                 AND id = $2::uuid
                 AND deleted_at IS NULL
             ) AS ok`,
            [org.organization_id, petId],
          );
          return Boolean(r.rows[0]?.ok);
        },
      );
      if (existsInClinic) return true;
    }

    return false;
  }

  async resolveListedBranchTag(branchId: string): Promise<{
    id: string;
    name: string;
    href: string;
  } | null> {
    const rows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<{
        branch_id: string;
        branch_name: string;
        org_slug: string;
        branch_code: string;
      }>(
        `SELECT bpp.branch_id, bpp.branch_name, bpp.org_slug, bpp.branch_code
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE bpp.branch_id = $1::uuid
           AND bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         LIMIT 1`,
        [branchId],
      );
      return res.rows;
    });
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.branch_id,
      name: row.branch_name,
      href: `/stores/${row.org_slug}/${row.branch_code}`,
    };
  }
}
