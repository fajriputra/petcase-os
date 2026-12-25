import { HttpStatus, Injectable } from '@nestjs/common';
import { isEmailVerified } from '../../common/auth/account-policy';
import { AccountEmailService } from '../../common/mail/account-email.service';
import type { PoolClient } from 'pg';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
} from '../../common/http/pagination.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  CreateRoleDto,
  InviteMemberDto,
  UpdateMembershipBranchesDto,
  UpdateMembershipDto,
  UpdateMembershipRolesDto,
  UpdateRoleDto,
} from './rbac.dto';
import { SYSTEM_ROLE_BLUEPRINTS } from './system-role-templates';
import {
  CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL,
  COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL,
  CREATE_ROLE_INSERT_ROLES_SQL,
  CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL,
  CREATE_ROLE_SELECT_PERMISSIONS_SQL,
  CREATE_ROLE_SELECT_ROLES_SQL,
  INVITE_MEMBER_INSERT_MEMBERSHIPS_SQL,
  INVITE_MEMBER_INSERT_MEMBERSHIP_BRANCHES_SQL,
  INVITE_MEMBER_INSERT_USERS_SQL,
  INVITE_MEMBER_SELECT_BRANCHES_SQL,
  INVITE_MEMBER_SELECT_MEMBERSHIPS_2_SQL,
  INVITE_MEMBER_SELECT_MEMBERSHIPS_SQL,
  INVITE_MEMBER_SELECT_ORGANIZATIONS_SQL,
  INVITE_MEMBER_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
  INVITE_MEMBER_SELECT_USERS_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIPS_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_BRANCHES_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_ROLES_SQL,
  LIST_PERMISSIONS_SELECT_PERMISSIONS_SQL,
  LIST_ROLES_SELECT_ROLES_SQL,
  LIST_ROLES_SELECT_ROLE_PERMISSIONS_SQL,
  SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLES_SQL,
  SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLE_PERMISSIONS_SQL,
  SEED_SYSTEM_ROLES_IN_TX_SELECT_PERMISSIONS_SQL,
  UPDATE_MEMBERSHIP_BRANCHES_DELETE_MEMBERSHIP_BRANCHES_SQL,
  UPDATE_MEMBERSHIP_BRANCHES_SELECT_MEMBERSHIPS_SQL,
  UPDATE_MEMBERSHIP_BRANCHES_UPDATE_MEMBERSHIPS_SQL,
  UPDATE_MEMBERSHIP_ROLES_DELETE_MEMBERSHIP_ROLES_SQL,
  UPDATE_MEMBERSHIP_ROLES_INSERT_MEMBERSHIP_ROLES_SQL,
  UPDATE_MEMBERSHIP_ROLES_SELECT_ROLES_SQL,
  UPDATE_MEMBERSHIP_ROLES_SELECT_ROLE_PERMISSIONS_SQL,
  UPDATE_MEMBERSHIP_SELECT_MEMBERSHIPS_SQL,
  UPDATE_MEMBERSHIP_UPDATE_MEMBERSHIPS_SQL,
  UPDATE_ROLE_DELETE_ROLE_PERMISSIONS_SQL,
  UPDATE_ROLE_SELECT_MEMBERSHIP_ROLES_SQL,
  UPDATE_ROLE_SELECT_ROLES_SQL,
  UPDATE_ROLE_SELECT_ROLE_PERMISSIONS_SQL,
  UPDATE_ROLE_UPDATE_ROLES_SQL,
} from './rbac.queries';
import type {
  CreateRoleQueryRow,
  InviteMemberQueryRow,
  InviteMemberQueryRow2,
  InviteMemberQueryRow3,
  InviteMemberQueryRow4,
  InviteMemberQueryRow5,
  InviteMemberQueryRow6,
  ListMembershipsQueryRow,
  ListMembershipsQueryRow2,
  ListMembershipsQueryRow3,
  ListPermissionsQueryRow,
  ListRolesQueryRow,
  ListRolesQueryRow2,
  SeedSystemRolesInTxQueryRow,
  SeedSystemRolesInTxQueryRow2,
  UpdateMembershipQueryRow,
  UpdateMembershipQueryRow2,
  UpdateRoleQueryRow,
  UpdateRoleQueryRow2,
  UpdateRoleQueryRow3,
} from './rbac.types';

/**
 * Layanan Keanggotaan Staf, Cakupan Cabang, dan RBAC Bercakupan Cabang (ADR-0003, ADR-0008).
 */
@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: AuthCacheService,
    private readonly audit: AuditService,
    private readonly accountEmail: AccountEmailService,
  ) {}

  /**
   * Menyemai 9 templat peran sistem (Role.isSystem = true) di dalam transaksi onboarding organisasi.
   */
  async seedSystemRolesInTx(
    client: PoolClient,
    organizationId: string,
  ): Promise<{ ownerRoleId: string }> {
    const permsRes = await client.query<SeedSystemRolesInTxQueryRow>(
      SEED_SYSTEM_ROLES_IN_TX_SELECT_PERMISSIONS_SQL,
    );
    const permByCode = new Map<string, string>();
    const allTenantPermIds: string[] = [];
    for (const p of permsRes.rows) {
      permByCode.set(p.code, p.id);
      if (!p.code.startsWith('platform.') && p.code !== 'governance.audit.read') {
        allTenantPermIds.push(p.id);
      }
    }

    let ownerRoleId = '';
    for (const tpl of SYSTEM_ROLE_BLUEPRINTS) {
      const roleRes = await client.query<SeedSystemRolesInTxQueryRow2>(
        SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLES_SQL,
        [organizationId, tpl.code, tpl.name, tpl.description],
      );
      const roleId = roleRes.rows[0]?.id;
      if (!roleId) {
        throw new Error(`Gagal membuat peran sistem ${tpl.code}`);
      }
      if (tpl.code === 'ORG_OWNER') {
        ownerRoleId = roleId;
      }

      const permIds =
        tpl.permissions[0] === '*TENANT_ALL*'
          ? allTenantPermIds
          : tpl.permissions
              .map((code) => permByCode.get(code))
              .filter((id): id is string => Boolean(id));

      for (const permId of permIds) {
        await client.query(SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLE_PERMISSIONS_SQL, [
          organizationId,
          roleId,
          permId,
        ]);
      }
    }

    return { ownerRoleId };
  }

  async listPermissions() {
    const res = await this.prisma.queryGlobal<ListPermissionsQueryRow>(
      LIST_PERMISSIONS_SELECT_PERMISSIONS_SQL,
    );
    return res.rows;
  }

  async listRoles(organizationId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const rolesRes = await client.query<ListRolesQueryRow>(LIST_ROLES_SELECT_ROLES_SQL, [
        organizationId,
      ]);

      const rpRes = await client.query<ListRolesQueryRow2>(LIST_ROLES_SELECT_ROLE_PERMISSIONS_SQL, [
        organizationId,
      ]);

      const map = new Map<string, string[]>();
      for (const row of rpRes.rows) {
        const list = map.get(row.role_id) ?? [];
        list.push(row.code);
        map.set(row.role_id, list);
      }

      return rolesRes.rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        is_system: r.is_system,
        permission_codes: (map.get(r.id) ?? []).sort(),
        created_at: r.created_at.toISOString(),
      }));
    });
  }

  async createRole(auth: AuthContext, dto: CreateRoleDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;
    const callerPerms = new Set(auth.effectivePermissions);
    const requestedCodes = [...new Set(dto.permission_codes)];

    // Anti-eskalasi hak akses (ADR-0008): blokir izin platform.* & governance.audit.read (khusus Pemilik SaaS)
    for (const code of requestedCodes) {
      if (
        code.startsWith('platform.') ||
        code === 'governance.audit.read' ||
        !callerPerms.has(code)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'PRIVILEGE_ESCALATION_DENIED',
          message: `Tidak dapat memberikan izin '${code}' yang melampaui izin efektif Anda.`,
        });
      }
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<SeedSystemRolesInTxQueryRow2>(CREATE_ROLE_SELECT_ROLES_SQL, [
        organizationId,
        dto.code,
      ]);
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode peran '${dto.code}' sudah digunakan pada organisasi ini.`,
        });
      }

      const permRes = await client.query<SeedSystemRolesInTxQueryRow>(
        CREATE_ROLE_SELECT_PERMISSIONS_SQL,
        [requestedCodes],
      );
      if (permRes.rows.length !== requestedCodes.length) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Terdapat kode izin yang tidak dikenal.',
        });
      }

      const roleRes = await client.query<CreateRoleQueryRow>(CREATE_ROLE_INSERT_ROLES_SQL, [
        organizationId,
        dto.code,
        dto.name.trim(),
        dto.description?.trim() ?? null,
      ]);
      const role = roleRes.rows[0];
      if (!role) {
        throw new Error('Gagal membuat peran kustom.');
      }

      for (const p of permRes.rows) {
        await client.query(CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL, [
          organizationId,
          role.id,
          p.id,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ROLE_CREATED',
        resourceType: 'Role',
        resourceId: role.id,
        correlationId,
        metadata: { code: dto.code, permission_count: requestedCodes.length },
      });

      return {
        id: role.id,
        code: dto.code,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        is_system: false,
        permission_codes: requestedCodes.sort(),
        created_at: role.created_at.toISOString(),
      };
    });
  }

  async updateRole(auth: AuthContext, roleId: string, dto: UpdateRoleDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<UpdateRoleQueryRow>(UPDATE_ROLE_SELECT_ROLES_SQL, [
        roleId,
        organizationId,
      ]);
      const role = existing.rows[0];
      if (!role) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Peran tidak ditemukan.',
        });
      }

      if (role.is_system && role.code === 'ORG_OWNER') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'SYSTEM_ROLE_IMMUTABLE',
          message:
            'Peran Pemilik Bisnis (ORG_OWNER) terlindungi dan tidak dapat diubah agar akses pemilik selalu terjaga.',
        });
      }

      if (dto.permission_codes) {
        const callerPerms = new Set(auth.effectivePermissions);
        const requestedCodes = [...new Set(dto.permission_codes)];
        for (const code of requestedCodes) {
          if (code.startsWith('platform.') || !callerPerms.has(code)) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'PRIVILEGE_ESCALATION_DENIED',
              message: `Tidak dapat memberikan izin '${code}' yang melampaui izin efektif Anda.`,
            });
          }
        }
        const permRes = await client.query<SeedSystemRolesInTxQueryRow>(
          CREATE_ROLE_SELECT_PERMISSIONS_SQL,
          [requestedCodes],
        );
        if (permRes.rows.length !== requestedCodes.length) {
          throw new DomainException({
            status: HttpStatus.BAD_REQUEST,
            code: 'VALIDATION_ERROR',
            message: 'Terdapat kode izin yang tidak dikenal.',
          });
        }
        await client.query(UPDATE_ROLE_DELETE_ROLE_PERMISSIONS_SQL, [organizationId, roleId]);
        for (const p of permRes.rows) {
          await client.query(CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL, [
            organizationId,
            roleId,
            p.id,
          ]);
        }
      }

      const updated = await client.query<UpdateRoleQueryRow>(UPDATE_ROLE_UPDATE_ROLES_SQL, [
        roleId,
        organizationId,
        dto.name?.trim() ?? null,
        dto.description?.trim() ?? null,
      ]);

      // Invalidasi cache seluruh anggota yang menggunakan peran ini
      const members = await client.query<UpdateRoleQueryRow2>(
        UPDATE_ROLE_SELECT_MEMBERSHIP_ROLES_SQL,
        [organizationId, roleId],
      );
      for (const m of members.rows) {
        await this.cache.invalidateMemberAuthz(organizationId, m.membership_id);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ROLE_UPDATED',
        resourceType: 'Role',
        resourceId: roleId,
        correlationId,
      });

      const currentPerms = await client.query<UpdateRoleQueryRow3>(
        UPDATE_ROLE_SELECT_ROLE_PERMISSIONS_SQL,
        [organizationId, roleId],
      );

      return {
        ...updated.rows[0],
        permission_codes: currentPerms.rows.map((r) => r.code),
      };
    });
  }

  async listMemberships(
    organizationId: string,
    query: { status?: string; q?: string; page?: string; page_size?: string } = {},
  ) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 100,
      maxPageSize: 200,
    });
    const statusFilter = query.status?.trim().toUpperCase();
    const qLower = query.q?.trim().toLowerCase() ?? '';

    const all = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const memRes = await client.query<ListMembershipsQueryRow>(
        LIST_MEMBERSHIPS_SELECT_MEMBERSHIPS_SQL,
        [organizationId],
      );

      const mbRes = await client.query<ListMembershipsQueryRow2>(
        LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_BRANCHES_SQL,
        [organizationId],
      );
      const mrRes = await client.query<ListMembershipsQueryRow3>(
        LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_ROLES_SQL,
        [organizationId],
      );

      return memRes.rows.map((m) => ({
        id: m.id,
        user_id: m.user_id,
        email: m.email,
        full_name: m.full_name,
        phone: m.phone,
        status: m.status,
        branch_scope_mode: m.branch_scope_mode,
        branch_ids: mbRes.rows.filter((b) => b.membership_id === m.id).map((b) => b.branch_id),
        role_assignments: mrRes.rows
          .filter((r) => r.membership_id === m.id)
          .map((r) => ({
            role_id: r.role_id,
            role_code: r.role_code,
            role_name: r.role_name,
            branch_id: r.branch_id,
          })),
        joined_at: m.joined_at?.toISOString() ?? null,
        created_at: m.created_at.toISOString(),
      }));
    });

    const filtered = all.filter((m) => {
      if (statusFilter && statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (qLower) {
        const matchName = m.full_name.toLowerCase().includes(qLower);
        const matchEmail = m.email.toLowerCase().includes(qLower);
        const matchRole = m.role_assignments.some((r) =>
          r.role_name.toLowerCase().includes(qLower),
        );
        if (!matchName && !matchEmail && !matchRole) return false;
      }
      return true;
    });

    if (pag.requested) {
      const paged = paginateArray(filtered, pag.page, pag.pageSize);
      return envelopedPaginated(
        paged.slice,
        paged.pagination.page,
        paged.pagination.page_size,
        paged.pagination.total,
      );
    }

    return filtered;
  }

  async inviteMember(auth: AuthContext, dto: InviteMemberDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;
    const email = dto.email.trim().toLowerCase();

    if (!(await isEmailVerified(this.prisma, auth.userId))) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email Anda terlebih dahulu sebelum mengundang staf.',
      });
    }

    // Pastikan user ada di tabel global users terlebih dahulu (di luar RLS tenant)
    const preexisting = await this.prisma.queryGlobal<InviteMemberQueryRow5>(
      INVITE_MEMBER_SELECT_USERS_SQL,
      [email],
    );
    const needsPassword = !preexisting.rows[0]?.password_hash;
    const userRes = await this.prisma.queryGlobal<InviteMemberQueryRow6>(
      INVITE_MEMBER_INSERT_USERS_SQL,
      [email, dto.full_name.trim(), dto.phone?.trim() ?? null],
    );
    const targetUserId = userRes.rows[0]?.id;
    if (!targetUserId) {
      throw new Error('Gagal menyiapkan akun pengguna staf.');
    }

    const invited = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      // Penegakan kuota transaksional limit.max_staff (ADR-0014)
      const limitRes = await client.query<InviteMemberQueryRow>(
        INVITE_MEMBER_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
        [organizationId],
      );
      const staffLimit = limitRes.rows[0];
      if (staffLimit && staffLimit.is_enabled && staffLimit.limit_value !== null) {
        const countRes = await client.query<InviteMemberQueryRow2>(
          INVITE_MEMBER_SELECT_MEMBERSHIPS_SQL,
          [organizationId],
        );
        if (Number(countRes.rows[0]?.count ?? 0) >= staffLimit.limit_value) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'ENTITLEMENT_REQUIRED',
            message: `Kuota staf maksimum (${staffLimit.limit_value}) pada paket langganan Anda telah tercapai.`,
          });
        }
      }

      const existing = await client.query<SeedSystemRolesInTxQueryRow2>(
        INVITE_MEMBER_SELECT_MEMBERSHIPS_2_SQL,
        [organizationId, targetUserId],
      );
      if (existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Pengguna tersebut sudah menjadi anggota organisasi ini.',
        });
      }

      const mode = dto.branch_scope_mode ?? 'EXPLICIT';
      const branchIds = [...new Set(dto.branch_ids ?? [])];
      if (branchIds.length > 0) {
        const validBranches = await client.query<SeedSystemRolesInTxQueryRow2>(
          INVITE_MEMBER_SELECT_BRANCHES_SQL,
          [organizationId, branchIds],
        );
        if (validBranches.rows.length !== branchIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satu atau lebih cabang tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const created = await client.query<InviteMemberQueryRow3>(
        INVITE_MEMBER_INSERT_MEMBERSHIPS_SQL,
        [organizationId, targetUserId, mode],
      );
      const membership = created.rows[0];
      if (!membership) {
        throw new Error('Gagal membuat keanggotaan staf.');
      }

      for (const bId of branchIds) {
        await client.query(INVITE_MEMBER_INSERT_MEMBERSHIP_BRANCHES_SQL, [
          organizationId,
          membership.id,
          bId,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_INVITED',
        resourceType: 'Membership',
        resourceId: membership.id,
        correlationId,
        metadata: { target_user_id: targetUserId, branch_scope_mode: mode },
      });

      const orgRes = await client.query<InviteMemberQueryRow4>(
        INVITE_MEMBER_SELECT_ORGANIZATIONS_SQL,
        [organizationId],
      );

      return {
        id: membership.id,
        user_id: targetUserId,
        email,
        full_name: dto.full_name.trim(),
        status: membership.status,
        branch_scope_mode: mode,
        branch_ids: branchIds,
        created_at: membership.created_at.toISOString(),
        organization_name: orgRes.rows[0]?.name ?? 'bisnis Anda',
      };
    });

    const { organization_name: organizationName, ...publicResult } = invited;
    const emailSent = await this.accountEmail
      .sendStaffInvitation({
        userId: targetUserId,
        email,
        fullName: dto.full_name.trim(),
        organizationName,
        inviterName: auth.fullName,
        needsPassword,
      })
      .catch(() => false);

    return { ...publicResult, invitation_email_sent: emailSent };
  }

  async updateMembership(
    auth: AuthContext,
    membershipId: string,
    dto: UpdateMembershipDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    const updated = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<UpdateMembershipQueryRow>(
        UPDATE_MEMBERSHIP_SELECT_MEMBERSHIPS_SQL,
        [membershipId, organizationId],
      );
      const member = existing.rows[0];
      if (!member) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }

      const nextStatus = dto.status ?? member.status;
      // 1. Jika mengaktifkan kembali staf (DISABLED -> ACTIVE/INVITED), tegakkan kuota limit.max_staff
      if (
        member.status === 'DISABLED' &&
        (nextStatus === 'ACTIVE' || nextStatus === 'INVITED')
      ) {
        const limitRes = await client.query<InviteMemberQueryRow>(
          INVITE_MEMBER_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
          [organizationId],
        );
        const staffLimit = limitRes.rows[0];
        if (staffLimit && staffLimit.is_enabled && staffLimit.limit_value !== null) {
          const countRes = await client.query<InviteMemberQueryRow2>(
            INVITE_MEMBER_SELECT_MEMBERSHIPS_SQL,
            [organizationId],
          );
          if (Number(countRes.rows[0]?.count ?? 0) >= staffLimit.limit_value) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'ENTITLEMENT_REQUIRED',
              message: `Kuota staf maksimum (${staffLimit.limit_value}) pada paket langganan Anda telah tercapai.`,
            });
          }
        }
      }

      // 2. Cegah penonaktifan ORG_OWNER aktif terakhir agar organisasi tidak terkunci permanen
      if (member.status === 'ACTIVE' && nextStatus === 'DISABLED') {
        const isOwnerRes = await client.query<{ is_owner: number }>(
          CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL,
          [organizationId, membershipId],
        );
        if (isOwnerRes.rows[0]) {
          const otherOwnersRes = await client.query<{ count: number }>(
            COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL,
            [organizationId, membershipId],
          );
          if (Number(otherOwnersRes.rows[0]?.count ?? 0) === 0) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Tidak dapat menonaktifkan Pemilik Bisnis (ORG_OWNER) aktif terakhir pada organisasi ini.',
            });
          }
        }
      }

      const res = await client.query<UpdateMembershipQueryRow2>(
        UPDATE_MEMBERSHIP_UPDATE_MEMBERSHIPS_SQL,
        [membershipId, organizationId, dto.status ?? null],
      );

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_STATUS_UPDATED',
        resourceType: 'Membership',
        resourceId: membershipId,
        correlationId,
        metadata: { previous_status: member.status, new_status: dto.status ?? member.status },
      });

      return res.rows[0];
    });

    // Invalidasi cache izin Redis secara instan (ADR-0008 & ADR-0011)
    await this.cache.invalidateMemberAuthz(organizationId, membershipId);

    return updated;
  }

  async updateMembershipBranches(
    auth: AuthContext,
    membershipId: string,
    dto: UpdateMembershipBranchesDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;
    const branchIds = [...new Set(dto.branch_ids)];

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const memberCheck = await client.query<SeedSystemRolesInTxQueryRow2>(
        UPDATE_MEMBERSHIP_BRANCHES_SELECT_MEMBERSHIPS_SQL,
        [membershipId, organizationId],
      );
      if (!memberCheck.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }

      if (branchIds.length > 0) {
        const valid = await client.query<SeedSystemRolesInTxQueryRow2>(
          INVITE_MEMBER_SELECT_BRANCHES_SQL,
          [organizationId, branchIds],
        );
        if (valid.rows.length !== branchIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satu atau lebih cabang tidak ditemukan pada organisasi ini.',
          });
        }
      }

      await client.query(UPDATE_MEMBERSHIP_BRANCHES_UPDATE_MEMBERSHIPS_SQL, [
        membershipId,
        organizationId,
        dto.branch_scope_mode,
      ]);
      await client.query(UPDATE_MEMBERSHIP_BRANCHES_DELETE_MEMBERSHIP_BRANCHES_SQL, [
        organizationId,
        membershipId,
      ]);
      for (const bId of branchIds) {
        await client.query(INVITE_MEMBER_INSERT_MEMBERSHIP_BRANCHES_SQL, [
          organizationId,
          membershipId,
          bId,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_BRANCHES_UPDATED',
        resourceType: 'Membership',
        resourceId: membershipId,
        correlationId,
        metadata: { branch_scope_mode: dto.branch_scope_mode, branch_count: branchIds.length },
      });

      return {
        membership_id: membershipId,
        branch_scope_mode: dto.branch_scope_mode,
        branch_ids: branchIds,
      };
    });

    await this.cache.invalidateMemberAuthz(organizationId, membershipId);
    return result;
  }

  async updateMembershipRoles(
    auth: AuthContext,
    membershipId: string,
    dto: UpdateMembershipRolesDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;
    const callerPerms = new Set(auth.effectivePermissions);

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const memberCheck = await client.query<SeedSystemRolesInTxQueryRow2>(
        UPDATE_MEMBERSHIP_BRANCHES_SELECT_MEMBERSHIPS_SQL,
        [membershipId, organizationId],
      );
      if (!memberCheck.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }

      const roleIds = [...new Set(dto.assignments.map((a) => a.role_id))];
      if (roleIds.length > 0) {
        const rolesRes = await client.query<SeedSystemRolesInTxQueryRow2>(
          UPDATE_MEMBERSHIP_ROLES_SELECT_ROLES_SQL,
          [organizationId, roleIds],
        );
        if (rolesRes.rows.length !== roleIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satu atau lebih peran tidak ditemukan pada organisasi aktif.',
          });
        }

        // Anti-eskalasi hak akses (ADR-0008): seluruh izin dalam role target wajib dimiliki pemanggil
        const targetPerms = await client.query<UpdateRoleQueryRow3>(
          UPDATE_MEMBERSHIP_ROLES_SELECT_ROLE_PERMISSIONS_SQL,
          [organizationId, roleIds],
        );
        for (const p of targetPerms.rows) {
          if (!callerPerms.has(p.code)) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'PRIVILEGE_ESCALATION_DENIED',
              message: `Tidak dapat menugaskan peran yang memuat izin '${p.code}' di luar kewenangan Anda.`,
            });
          }
        }
      }

      const branchIds = [
        ...new Set(
          dto.assignments
            .map((a) => a.branch_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ];
      if (branchIds.length > 0) {
        const validBranches = await client.query<SeedSystemRolesInTxQueryRow2>(
          INVITE_MEMBER_SELECT_BRANCHES_SQL,
          [organizationId, branchIds],
        );
        if (validBranches.rows.length !== branchIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satu atau lebih cabang penugasan peran tidak ditemukan.',
          });
        }
      }

      await client.query(UPDATE_MEMBERSHIP_ROLES_DELETE_MEMBERSHIP_ROLES_SQL, [
        organizationId,
        membershipId,
      ]);

      // Deduplikasi pasangan (role_id, branch_id) sebelum insert (selaras UNIQUE NULLS NOT DISTINCT)
      const seen = new Set<string>();
      const cleanAssignments: Array<{ role_id: string; branch_id: string | null }> = [];
      for (const a of dto.assignments) {
        const bId = a.branch_id ?? null;
        const key = `${a.role_id}:${bId ?? 'ORG'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cleanAssignments.push({ role_id: a.role_id, branch_id: bId });
        await client.query(UPDATE_MEMBERSHIP_ROLES_INSERT_MEMBERSHIP_ROLES_SQL, [
          organizationId,
          membershipId,
          a.role_id,
          bId,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_ROLES_UPDATED',
        resourceType: 'Membership',
        resourceId: membershipId,
        correlationId,
        metadata: { assignment_count: cleanAssignments.length },
      });

      return { membership_id: membershipId, assignments: cleanAssignments };
    });

    await this.cache.invalidateMemberAuthz(organizationId, membershipId);
    return result;
  }
}
