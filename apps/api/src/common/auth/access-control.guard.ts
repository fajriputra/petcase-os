import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../../modules/audit/audit.service';
import { DomainException } from '../exceptions/domain.exception';
import { parseCookieHeader, verifyAccessJwt } from '../security/crypto.util';
import { AuthCacheService } from './auth-cache.service';
import {
  type EntitlementRequirement,
  META_ALLOW_INACTIVE_BRANCH,
  META_ENTITLEMENT,
  META_PERMISSION,
  META_PRINCIPAL_SURFACE,
  META_PUBLIC,
  META_ROUTE_SCOPE,
} from './auth.decorators';
import type {
  AuthContext,
  AuthTransport,
  CanActivateQueryRow,
  CanActivateQueryRow2,
  PrincipalType,
  RequestWithAuth,
  ResolveMemberAuthzQueryRow,
  ResolveMemberAuthzQueryRow2,
  ResolveMemberAuthzQueryRow3,
  ResolveOrgEntitlementsQueryRow,
  ResolveOrgEntitlementsQueryRow2,
  RouteScopeType,
} from './auth.types';
import {
  CAN_ACTIVATE_SELECT_ORGANIZATIONS_SQL,
  CAN_ACTIVATE_SELECT_USER_SESSIONS_SQL,
  RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIPS_SQL,
  RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_BRANCHES_SQL,
  RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_ROLES_SQL,
  RESOLVE_ORG_ENTITLEMENTS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
  RESOLVE_ORG_ENTITLEMENTS_SELECT_SUBSCRIPTIONS_SQL,
  VERIFY_ACTIVE_ORG_BRANCH_SQL,
  VERIFY_EXISTING_ORG_BRANCH_SQL,
  VERIFY_EXPLICIT_MEMBER_BRANCH_ASSIGNMENT_SQL,
} from './access-control.queries';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const SUSPENDED_ALLOWED_MUTATION_PREFIXES = [
  '/api/v1/subscription',
  '/api/v1/subscriptions',
  '/api/v1/auth/',
  '/api/v1/me/',
];

interface CachedMemberAuthz {
  membershipId: string;
  status: string;
  branchScopeMode: 'EXPLICIT' | 'ALL_BRANCHES';
  allowedBranchIds: string[];
  orgWidePermissions: string[];
  branchPermissions: Record<string, string[]>;
}

interface CachedOrgEntitlements {
  subscriptionStatus: string;
  entitlements: Record<string, { type: string; isEnabled: boolean; limitValue: number | null }>;
}

/**
 * Pipeline Guard Otorisasi 8-Tahap Global Default-Deny (ADR-0002, ADR-0003, ADR-0008, ADR-0011, ADR-0014).
 * Setiap rute tanpa `@PublicEndpoint()` wajib melewati verifikasi bertingkat fail-closed.
 */
@Injectable()
export class AccessControlGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly cache: AuthCacheService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(META_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<RequestWithAuth>();
    const routeScope =
      this.reflector.getAllAndOverride<RouteScopeType>(META_ROUTE_SCOPE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'ORG_WIDE';

    const requiredSurface =
      this.reflector.getAllAndOverride<PrincipalType | 'ANY'>(META_PRINCIPAL_SURFACE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'TENANT_STAFF';

    const requiredPermission = this.reflector.getAllAndOverride<
      string | readonly string[] | undefined
    >(META_PERMISSION, [context.getHandler(), context.getClass()]);

    const requiredEntitlement = this.reflector.getAllAndOverride<
      EntitlementRequirement | undefined
    >(META_ENTITLEMENT, [context.getHandler(), context.getClass()]);

    // Fail-closed: rute non-public & non-AUTH_ONLY wajib mendeklarasikan @RequirePermission secara eksplisit
    if (routeScope !== 'AUTH_ONLY' && !requiredPermission) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Rute tidak memiliki deklarasi izin eksplisit (fail-closed default-deny).',
      });
    }

    // === TAHAP 1: Autentikasi Ganda (Cookie + CSRF / Bearer) & Pencabutan Sesi ===
    const { token, transport, cookies } = this.extractTokenAndTransport(req);
    if (!token) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Autentikasi diperlukan untuk mengakses sumber daya ini.',
      });
    }

    if (transport === 'COOKIE' && !SAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
      this.assertCsrfAndOrigin(req, cookies);
    }

    const jwtPayload = verifyAccessJwt(token, this.config.get('JWT_ACCESS_SECRET'));
    if (!jwtPayload) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Token akses tidak valid atau telah kedaluwarsa.',
      });
    }

    if (await this.cache.isSessionMarkedRevoked(jwtPayload.sid)) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'SESSION_REVOKED',
        message: 'Sesi Anda telah dicabut. Silakan masuk kembali.',
      });
    }

    const sessionRes = await this.prisma.queryGlobal<CanActivateQueryRow>(
      CAN_ACTIVATE_SELECT_USER_SESSIONS_SQL,
      [jwtPayload.sid, jwtPayload.sub],
    );

    const sessionRow = sessionRes.rows[0];
    if (
      !sessionRow ||
      sessionRow.revoked_at !== null ||
      sessionRow.expires_at.getTime() <= Date.now() ||
      !sessionRow.is_active
    ) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'SESSION_REVOKED',
        message: 'Sesi tidak aktif atau telah dicabut.',
      });
    }

    // === TAHAP 2: Pemeriksaan Pengguna Aktif & Principal Surface ===
    if (requiredSurface !== 'ANY' && sessionRow.principal_type !== requiredSurface) {
      await this.audit.recordBestEffort({
        actorUserId: sessionRow.user_id,
        action: 'AUTHZ_SURFACE_MISMATCH',
        resourceType: 'Route',
        resourceId: req.originalUrl,
        outcome: 'DENIED',
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.header('user-agent') ?? null,
      });
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Tipe principal akun tidak diizinkan mengakses permukaan endpoint ini.',
      });
    }

    if (requiredSurface === 'PLATFORM_ADMIN' && !jwtPayload.mfa) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'MFA_REQUIRED',
        message: 'Autentikasi MFA wajib untuk akses Platform Admin.',
      });
    }

    const authContext: AuthContext = {
      userId: sessionRow.user_id,
      sessionId: sessionRow.session_id,
      email: sessionRow.email,
      fullName: sessionRow.full_name,
      principalType: sessionRow.principal_type,
      mfaVerified: jwtPayload.mfa,
      transport,
      allowedBranchIds: [],
      effectivePermissions: [],
    };

    if (routeScope === 'AUTH_ONLY') {
      req.auth = authContext;
      return true;
    }

    // === TAHAP 3: Keanggotaan Organisasi & Status Organisasi Aktif ===
    const orgId = req.header('x-organization-id')?.trim();
    if (!orgId || !UUID_REGEX.test(orgId)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ORGANIZATION_ACCESS_DENIED',
        message: 'Header X-Organization-Id (UUID valid) wajib disertakan.',
      });
    }

    const orgCheck = await this.prisma.queryGlobal<CanActivateQueryRow2>(
      CAN_ACTIVATE_SELECT_ORGANIZATIONS_SQL,
      [orgId],
    );
    const orgRow = orgCheck.rows[0];
    if (!orgRow || orgRow.status !== 'ACTIVE') {
      await this.audit.recordBestEffort({
        organizationId: orgRow ? orgRow.id : null,
        actorUserId: sessionRow.user_id,
        action: 'AUTHZ_ORG_DENIED',
        resourceType: 'Organization',
        resourceId: orgId,
        outcome: 'DENIED',
        correlationId: req.correlationId,
        ipAddress: req.ip,
      });
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ORGANIZATION_ACCESS_DENIED',
        message: 'Akses ke organisasi ditolak atau organisasi tidak aktif.',
      });
    }

    const memberAuthz = await this.resolveMemberAuthz(orgId, sessionRow.user_id);
    if (!memberAuthz || memberAuthz.status !== 'ACTIVE') {
      await this.audit.recordBestEffort({
        organizationId: orgId,
        actorUserId: sessionRow.user_id,
        action: 'AUTHZ_MEMBERSHIP_DENIED',
        resourceType: 'Organization',
        resourceId: orgId,
        outcome: 'DENIED',
        correlationId: req.correlationId,
        ipAddress: req.ip,
      });
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ORGANIZATION_ACCESS_DENIED',
        message: 'Anda bukan anggota aktif pada organisasi ini.',
      });
    }

    authContext.organizationId = orgId;
    authContext.membershipId = memberAuthz.membershipId;
    authContext.branchScopeMode = memberAuthz.branchScopeMode;
    authContext.allowedBranchIds = memberAuthz.allowedBranchIds;

    // === TAHAP 4: Entitlement Modul & Kebijakan Masa Berakhir Langganan (ADR-0014) ===
    const orgEntitlements = await this.resolveOrgEntitlements(orgId);
    authContext.subscriptionStatus = orgEntitlements.subscriptionStatus;

    const isReadMethod = SAFE_HTTP_METHODS.has(req.method.toUpperCase());
    const isLapsed =
      orgEntitlements.subscriptionStatus === 'SUSPENDED' ||
      orgEntitlements.subscriptionStatus === 'CANCELLED';

    // Kunci mutasi non-penagihan pada seluruh rute ketika langganan SUSPENDED/CANCELLED
    if (isLapsed && !isReadMethod) {
      const reqPath = (req.originalUrl ?? req.url ?? '').split('?')[0] ?? '';
      const allowedBillingMutation = SUSPENDED_ALLOWED_MUTATION_PREFIXES.some((prefix) =>
        reqPath.startsWith(prefix),
      );
      if (!allowedBillingMutation) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'SUBSCRIPTION_SUSPENDED',
          message: 'Langganan organisasi sedang ditangguhkan; mutasi data dibatasi hingga langganan diaktifkan kembali.',
        });
      }
    }

    if (requiredEntitlement) {
      const ent = orgEntitlements.entitlements[requiredEntitlement.featureCode];
      // Paket wajib memang memiliki fitur aktif — allowReadOnlyOnLapse hanya untuk baca saat SUSPENDED, bukan membuka gratis paket lebih tinggi!
      if (!ent || !ent.isEnabled) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'ENTITLEMENT_REQUIRED',
          message: `Paket langganan Anda belum mengaktifkan fitur ${requiredEntitlement.featureCode}.`,
        });
      }
      if (isLapsed && !(isReadMethod && requiredEntitlement.allowReadOnlyOnLapse)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'SUBSCRIPTION_SUSPENDED',
          message: 'Langganan organisasi sedang ditangguhkan; akses modul dibatasi.',
        });
      }
    }

    // === TAHAP 5: Cakupan Cabang Fail-Closed (ADR-0003) ===
    const headerBranchId = req.header('x-branch-id')?.trim();
    const paramBranchId =
      typeof req.params?.['branchId'] === 'string' ? req.params['branchId'].trim() : undefined;
    const targetBranchId = headerBranchId || paramBranchId;

    const needsBranchScope =
      routeScope === 'BRANCH_SCOPED' || (routeScope === 'ORG_READ_BRANCH_WRITE' && !isReadMethod);

    if (needsBranchScope) {
      if (!targetBranchId || !UUID_REGEX.test(targetBranchId)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_ACCESS_DENIED',
          message: 'Header X-Branch-Id (UUID valid) wajib untuk operasi bercakupan cabang.',
        });
      }
      if (
        headerBranchId &&
        paramBranchId &&
        UUID_REGEX.test(paramBranchId) &&
        headerBranchId !== paramBranchId
      ) {
        await this.audit.recordBestEffort({
          organizationId: orgId,
          branchId: headerBranchId,
          actorUserId: sessionRow.user_id,
          action: 'AUTHZ_BRANCH_MISMATCH',
          resourceType: 'Branch',
          resourceId: paramBranchId,
          outcome: 'DENIED',
          correlationId: req.correlationId,
          ipAddress: req.ip,
        });
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Header X-Branch-Id tidak cocok dengan cabang target permintaan.',
        });
      }

      const allowInactiveBranch =
        this.reflector.getAllAndOverride<boolean>(META_ALLOW_INACTIVE_BRANCH, [
          context.getHandler(),
          context.getClass(),
        ]) ?? false;

      if (memberAuthz.branchScopeMode === 'EXPLICIT') {
        let hasBranchAccess =
          memberAuthz.allowedBranchIds.length > 0 &&
          memberAuthz.allowedBranchIds.includes(targetBranchId);
        if (!hasBranchAccess && allowInactiveBranch) {
          hasBranchAccess = await this.verifyExplicitMemberBranchAssignment(
            orgId,
            memberAuthz.membershipId,
            targetBranchId,
          );
        }
        if (!hasBranchAccess) {
          await this.audit.recordBestEffort({
            organizationId: orgId,
            branchId: targetBranchId,
            actorUserId: sessionRow.user_id,
            action: 'AUTHZ_BRANCH_DENIED',
            resourceType: 'Branch',
            resourceId: targetBranchId,
            outcome: 'DENIED',
            correlationId: req.correlationId,
            ipAddress: req.ip,
          });
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_ACCESS_DENIED',
            message: 'Anda tidak memiliki hak akses pada cabang yang dipilih.',
          });
        }
      }

      if (allowInactiveBranch) {
        // Rute manajemen cabang (mis. aktivasi kembali / atur jam operasional) tetap wajib
        // memverifikasi cabang milik organisasi ini & tidak dihapus, tanpa mensyaratkan is_active = true.
        const branchExists = await this.verifyBranchExists(orgId, targetBranchId);
        if (!branchExists) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tidak ditemukan.',
          });
        }
      } else {
        // Pastikan cabang benar-benar milik organisasi ini & masih aktif (tidak dinonaktifkan pasca-downgrade)
        const branchActive = await this.verifyBranchActive(orgId, targetBranchId);
        if (!branchActive) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_ACCESS_DENIED',
            message: 'Cabang tidak ditemukan atau sedang nonaktif.',
          });
        }
      }
      authContext.activeBranchId = targetBranchId;
    } else if (targetBranchId && UUID_REGEX.test(targetBranchId)) {
      if (
        memberAuthz.branchScopeMode === 'ALL_BRANCHES' ||
        memberAuthz.allowedBranchIds.includes(targetBranchId)
      ) {
        const branchActive = await this.verifyBranchActive(orgId, targetBranchId);
        if (branchActive) {
          authContext.activeBranchId = targetBranchId;
        }
      }
    }

    // === TAHAP 6: Evaluasi Izin RBAC Efektif (Org-Wide vs Branch-Scoped Terisolasi) ===
    const effectiveSet = new Set<string>(memberAuthz.orgWidePermissions);
    if (routeScope !== 'ORG_WIDE' && authContext.activeBranchId) {
      const branchPerms = memberAuthz.branchPermissions[authContext.activeBranchId] ?? [];
      for (const p of branchPerms) {
        effectiveSet.add(p);
      }
    }

    authContext.effectivePermissions = [...effectiveSet];

    if (requiredPermission) {
      const requiredList = Array.isArray(requiredPermission)
        ? requiredPermission
        : [requiredPermission];
      const hasAny = requiredList.some((perm) => effectiveSet.has(perm));
      if (!hasAny) {
        const permLabel = requiredList.join(' / ');
        await this.audit.recordBestEffort({
          organizationId: orgId,
          branchId: authContext.activeBranchId ?? null,
          actorUserId: sessionRow.user_id,
          action: 'AUTHZ_PERMISSION_DENIED',
          resourceType: 'Permission',
          resourceId: permLabel,
          outcome: 'DENIED',
          correlationId: req.correlationId,
          ipAddress: req.ip,
        });
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: `Izin '${permLabel}' diperlukan untuk aksi ini.`,
        });
      }
    }

    req.auth = authContext;
    return true;
  }

  private extractTokenAndTransport(req: RequestWithAuth): {
    token: string | null;
    transport: AuthTransport;
    cookies: Record<string, string>;
  } {
    const authHeader = req.header('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const bearer = authHeader.slice(7).trim();
      return { token: bearer || null, transport: 'BEARER', cookies: {} };
    }
    const cookies = parseCookieHeader(req.header('cookie'));
    const cookieToken = cookies['pc_access'] ?? null;
    return { token: cookieToken, transport: 'COOKIE', cookies };
  }

  private assertCsrfAndOrigin(req: RequestWithAuth, cookies: Record<string, string>): void {
    const csrfHeader = req.header('x-csrf-token')?.trim();
    const csrfCookie = cookies['pc_csrf']?.trim();
    if (!csrfHeader || !csrfCookie || csrfHeader !== csrfCookie) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'CSRF_TOKEN_INVALID',
        message: 'Token CSRF tidak valid atau tidak cocok.',
      });
    }

    const origin = req.header('origin');
    if (origin) {
      const allowedOrigins = this.config
        .get('CORS_ORIGINS')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!allowedOrigins.includes(origin)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'CSRF_TOKEN_INVALID',
          message: 'Origin permintaan tidak termasuk dalam daftar yang diizinkan.',
        });
      }
    }
  }

  private async resolveMemberAuthz(
    organizationId: string,
    userId: string,
  ): Promise<CachedMemberAuthz | null> {
    const membershipRow = await this.prisma.withSystemAuthTransaction(userId, async (client) => {
      const res = await client.query<ResolveMemberAuthzQueryRow>(
        RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIPS_SQL,
        [organizationId, userId],
      );
      return res.rows[0] ?? null;
    });

    if (!membershipRow) {
      return null;
    }

    const cacheKey = `org:${organizationId}:authz:member:${membershipRow.id}`;
    const cached = await this.cache.getJson<CachedMemberAuthz>(cacheKey);
    if (
      cached &&
      cached.status === membershipRow.status &&
      cached.branchScopeMode === membershipRow.branch_scope_mode
    ) {
      return cached;
    }

    const snapshot = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const branchesRes = await client.query<ResolveMemberAuthzQueryRow2>(
        RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_BRANCHES_SQL,
        [organizationId, membershipRow.id],
      );
      const permsRes = await client.query<ResolveMemberAuthzQueryRow3>(
        RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_ROLES_SQL,
        [organizationId, membershipRow.id],
      );

      const orgWideSet = new Set<string>();
      const branchPermMap: Record<string, Set<string>> = {};
      for (const row of permsRes.rows) {
        if (row.branch_id === null) {
          orgWideSet.add(row.code);
        } else {
          let set = branchPermMap[row.branch_id];
          if (!set) {
            set = new Set<string>();
            branchPermMap[row.branch_id] = set;
          }
          set.add(row.code);
        }
      }

      const branchPermissions: Record<string, string[]> = {};
      for (const [bId, pSet] of Object.entries(branchPermMap)) {
        branchPermissions[bId] = [...pSet];
      }

      return {
        membershipId: membershipRow.id,
        status: membershipRow.status,
        branchScopeMode: membershipRow.branch_scope_mode,
        allowedBranchIds: branchesRes.rows.map((r) => r.branch_id),
        orgWidePermissions: [...orgWideSet],
        branchPermissions,
      } satisfies CachedMemberAuthz;
    });

    await this.cache.setJson(cacheKey, snapshot, 60);
    return snapshot;
  }

  private async resolveOrgEntitlements(organizationId: string): Promise<CachedOrgEntitlements> {
    const cacheKey = `org:${organizationId}:entitlements`;
    const cached = await this.cache.getJson<CachedOrgEntitlements>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const subRes = await client.query<ResolveOrgEntitlementsQueryRow>(
        RESOLVE_ORG_ENTITLEMENTS_SELECT_SUBSCRIPTIONS_SQL,
        [organizationId],
      );
      const entRes = await client.query<ResolveOrgEntitlementsQueryRow2>(
        RESOLVE_ORG_ENTITLEMENTS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
        [organizationId],
      );

      const entitlements: CachedOrgEntitlements['entitlements'] = {};
      for (const row of entRes.rows) {
        entitlements[row.feature_code] = {
          type: row.entitlement_type,
          isEnabled: row.is_enabled,
          limitValue: row.limit_value,
        };
      }

      return {
        subscriptionStatus: subRes.rows[0]?.status ?? 'ACTIVE',
        entitlements,
      };
    });

    await this.cache.setJson(cacheKey, result, 60);
    return result;
  }

  private async verifyBranchActive(organizationId: string, branchId: string): Promise<boolean> {
    const cacheKey = `org:${organizationId}:branch-active:${branchId}`;
    const cached = await this.cache.getJson<{ active: boolean }>(cacheKey);
    if (cached !== null) {
      return cached.active;
    }

    const active = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<{ id: string }>(VERIFY_ACTIVE_ORG_BRANCH_SQL, [
        branchId,
        organizationId,
      ]);
      return Boolean(res.rows[0]);
    });

    await this.cache.setJson(cacheKey, { active }, 30);
    return active;
  }

  private async verifyBranchExists(organizationId: string, branchId: string): Promise<boolean> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<{ id: string }>(VERIFY_EXISTING_ORG_BRANCH_SQL, [
        branchId,
        organizationId,
      ]);
      return Boolean(res.rows[0]);
    });
  }

  private async verifyExplicitMemberBranchAssignment(
    organizationId: string,
    membershipId: string,
    branchId: string,
  ): Promise<boolean> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<{ branch_id: string }>(
        VERIFY_EXPLICIT_MEMBER_BRANCH_ASSIGNMENT_SQL,
        [organizationId, membershipId, branchId],
      );
      return Boolean(res.rows[0]);
    });
  }
}
