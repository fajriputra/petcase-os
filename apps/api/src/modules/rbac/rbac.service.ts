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
  queryPaginatedRows,
  wrapOptionalPagination,
} from '../../common/http/pagination.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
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
  CHECK_ROLE_USED_IN_APPROVAL_STEPS_SQL,
  COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL,
  COUNT_ROLE_MEMBERS_SQL,
  CREATE_ROLE_INSERT_ROLES_SQL,
  CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL,
  CREATE_ROLE_SELECT_PERMISSIONS_SQL,
  CREATE_ROLE_SELECT_ROLES_SQL,
  DELETE_ROLE_SQL,
  FIND_MEMBERSHIP_DETAILS_FOR_ROLE_UPDATE_SQL,
  FIND_MEMBERSHIP_FOR_RESEND_INVITE_SQL,
  INVITE_MEMBER_INSERT_MEMBERSHIPS_SQL,
  INVITE_MEMBER_INSERT_MEMBERSHIP_BRANCHES_SQL,
  INVITE_MEMBER_INSERT_USERS_SQL,
  INVITE_MEMBER_SELECT_BRANCHES_SQL,
  INVITE_MEMBER_SELECT_MEMBERSHIPS_2_SQL,
  INVITE_MEMBER_SELECT_MEMBERSHIPS_SQL,
  INVITE_MEMBER_SELECT_ORGANIZATIONS_SQL,
  INVITE_MEMBER_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
  INVITE_MEMBER_SELECT_USERS_SQL,
  LIST_MEMBERSHIP_BRANCH_IDS_SQL,
  LIST_MEMBERSHIP_EFFECTIVE_PERMISSIONS_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIPS_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_BRANCHES_SQL,
  LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_ROLES_SQL,
  LIST_PERMISSIONS_SELECT_PERMISSIONS_SQL,
  LIST_ROLES_SELECT_ROLE_PERMISSIONS_SQL,
  LOCK_ORGANIZATION_FOR_RBAC_SQL,
  PRUNE_STALE_BRANCH_MEMBERSHIP_ROLES_SQL,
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
  buildListRolesSql,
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
  MembershipBranchIdRow,
  MembershipForResendInviteRow,
  MembershipForRoleUpdateRow,
  RoleIdCodeRow,
  RoleMemberCountRow,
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

  async listRoles(
    organizationId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['r.organization_id = $1'];
      const params: unknown[] = [organizationId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(r.code ILIKE $${idx} OR r.name ILIKE $${idx} OR COALESCE(r.description, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListRolesQueryRow>(
        client,
        buildListRolesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      if (rows.length === 0) return wrapOptionalPagination([], meta);

      const rpRes = await client.query<ListRolesQueryRow2>(LIST_ROLES_SELECT_ROLE_PERMISSIONS_SQL, [
        organizationId,
      ]);

      const map = new Map<string, string[]>();
      for (const row of rpRes.rows) {
        const list = map.get(row.role_id) ?? [];
        list.push(row.code);
        map.set(row.role_id, list);
      }

      const items = rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        is_system: r.is_system,
        member_count: Number(r.member_count ?? 0),
        permission_codes: (map.get(r.id) ?? []).sort(),
        created_at: r.created_at.toISOString(),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createRole(auth: AuthContext, dto: CreateRoleDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;
    const callerPerms = new Set(auth.effectivePermissions);
    const trimmedName = dto.name.trim();
    if (trimmedName.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Nama peran minimal 2 karakter (tidak boleh hanya spasi).',
      });
    }
    const requestedCodes = [...new Set(dto.permission_codes)];
    if (requestedCodes.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Pilih minimal satu hak akses untuk peran kustom.',
      });
    }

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

      const nextDesc = dto.description ? dto.description.trim() || null : null;
      const roleRes = await client.query<CreateRoleQueryRow>(CREATE_ROLE_INSERT_ROLES_SQL, [
        organizationId,
        dto.code,
        trimmedName,
        nextDesc,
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
        name: trimmedName,
        description: nextDesc,
        is_system: false,
        member_count: 0,
        permission_codes: requestedCodes.sort(),
        created_at: role.created_at.toISOString(),
      };
    });
  }

  async updateRole(auth: AuthContext, roleId: string, dto: UpdateRoleDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;
    const trimmedName = dto.name !== undefined ? dto.name.trim() : null;
    if (trimmedName !== null && trimmedName.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Nama peran minimal 2 karakter (tidak boleh hanya spasi).',
      });
    }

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
        if (requestedCodes.length === 0) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Pilih minimal satu hak akses untuk peran ini.',
          });
        }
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

      const hasDescription = dto.description !== undefined;
      const nextDescription =
        dto.description === null || dto.description === undefined
          ? null
          : dto.description.trim() || null;

      const updated = await client.query<UpdateRoleQueryRow>(UPDATE_ROLE_UPDATE_ROLES_SQL, [
        roleId,
        organizationId,
        trimmedName,
        hasDescription,
        nextDescription,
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
        member_count: members.rows.length,
        permission_codes: currentPerms.rows.map((r) => r.code),
      };
    });
  }

  async deleteRole(auth: AuthContext, roleId: string, correlationId?: string) {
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

      if (role.is_system) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'SYSTEM_ROLE_IMMUTABLE',
          message: 'Peran bawaan sistem tidak dapat dihapus.',
        });
      }

      const memberCountRes = await client.query<RoleMemberCountRow>(COUNT_ROLE_MEMBERS_SQL, [
        organizationId,
        roleId,
      ]);
      const memberCount = Number(memberCountRes.rows[0]?.count ?? 0);
      if (memberCount > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Peran masih digunakan oleh ${memberCount} staf. Pindahkan peran staf terlebih dahulu sebelum menghapus.`,
        });
      }

      const approvalStepRes = await client.query<{ used: number }>(
        CHECK_ROLE_USED_IN_APPROVAL_STEPS_SQL,
        [organizationId, roleId],
      );
      if (approvalStepRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Peran ini masih digunakan pada alur persetujuan atau data lain sehingga tidak dapat dihapus.',
        });
      }

      try {
        await client.query(UPDATE_ROLE_DELETE_ROLE_PERMISSIONS_SQL, [organizationId, roleId]);
        await client.query(DELETE_ROLE_SQL, [roleId, organizationId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Peran ini masih digunakan pada alur persetujuan atau data lain sehingga tidak dapat dihapus.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ROLE_DELETED',
        resourceType: 'Role',
        resourceId: roleId,
        correlationId,
        metadata: { code: role.code, name: role.name },
      });

      return { id: roleId, deleted: true };
    });
  }

  async resetSystemRoleDefault(auth: AuthContext, roleId: string, correlationId?: string) {
    const organizationId = auth.organizationId as string;
    const callerPerms = new Set(auth.effectivePermissions);

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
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

      if (!role.is_system || role.code === 'ORG_OWNER') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'SYSTEM_ROLE_IMMUTABLE',
          message:
            role.code === 'ORG_OWNER'
              ? 'Peran Pemilik Bisnis (ORG_OWNER) terlindungi dan tidak perlu direset.'
              : 'Hanya peran bawaan sistem yang dapat dikembalikan ke izin bawaan.',
        });
      }

      const blueprint = SYSTEM_ROLE_BLUEPRINTS.find((b) => b.code === role.code);
      if (!blueprint) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Templat bawaan untuk peran '${role.code}' tidak ditemukan.`,
        });
      }

      const tenantBlueprintCodes = [...new Set(blueprint.permissions)].filter(
        (code) => !code.startsWith('platform.') && code !== 'governance.audit.read',
      );
      const missingPermissionCode = tenantBlueprintCodes.find((code) => !callerPerms.has(code));
      if (tenantBlueprintCodes.length === 0 || missingPermissionCode) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'PRIVILEGE_ESCALATION_DENIED',
          message: missingPermissionCode
            ? `Kewenangan akun Anda tidak mencakup seluruh izin bawaan untuk mereset peran ini (kekurangan izin '${missingPermissionCode}'). Gunakan akun Pemilik Bisnis.`
            : 'Kewenangan akun Anda tidak mencakup izin bawaan untuk mereset peran ini. Gunakan akun Pemilik Bisnis.',
        });
      }

      const permRes = await client.query<SeedSystemRolesInTxQueryRow>(
        CREATE_ROLE_SELECT_PERMISSIONS_SQL,
        [tenantBlueprintCodes],
      );

      await client.query(UPDATE_ROLE_DELETE_ROLE_PERMISSIONS_SQL, [organizationId, roleId]);
      for (const p of permRes.rows) {
        await client.query(CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL, [organizationId, roleId, p.id]);
      }

      const updated = await client.query<UpdateRoleQueryRow>(UPDATE_ROLE_UPDATE_ROLES_SQL, [
        roleId,
        organizationId,
        blueprint.name,
        true,
        blueprint.description,
      ]);

      const members = await client.query<UpdateRoleQueryRow2>(
        UPDATE_ROLE_SELECT_MEMBERSHIP_ROLES_SQL,
        [organizationId, roleId],
      );

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ROLE_RESET_TO_DEFAULT',
        resourceType: 'Role',
        resourceId: roleId,
        correlationId,
        metadata: { code: role.code, permission_count: permRes.rows.length },
      });

      const currentPerms = await client.query<UpdateRoleQueryRow3>(
        UPDATE_ROLE_SELECT_ROLE_PERMISSIONS_SQL,
        [organizationId, roleId],
      );

      return {
        role: {
          ...updated.rows[0],
          member_count: members.rows.length,
          permission_codes: currentPerms.rows.map((r) => r.code),
        },
        memberIds: members.rows.map((m) => m.membership_id),
      };
    });

    for (const memberId of result.memberIds) {
      await this.cache.invalidateMemberAuthz(organizationId, memberId);
    }

    return result.role;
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
    const trimmedName = dto.full_name.trim();
    if (trimmedName.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Nama lengkap staf minimal 2 karakter.',
      });
    }

    if (!(await isEmailVerified(this.prisma, auth.userId))) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email Anda terlebih dahulu sebelum mengundang staf.',
      });
    }

    const mode = dto.branch_scope_mode ?? 'EXPLICIT';
    const branchIds = mode === 'ALL_BRANCHES' ? [] : [...new Set(dto.branch_ids ?? [])];
    if (mode === 'EXPLICIT' && branchIds.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Pilih minimal satu cabang untuk mode cakupan Cabang Terpilih.',
      });
    }

    if (auth.branchScopeMode === 'EXPLICIT') {
      if (mode === 'ALL_BRANCHES') {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message:
            'Staf dengan cakupan cabang terbatas tidak dapat mengundang anggota dengan akses seluruh cabang (ALL_BRANCHES).',
        });
      }
      const callerAllowedSet = new Set(auth.allowedBranchIds);
      for (const bId of branchIds) {
        if (!callerAllowedSet.has(bId)) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message:
              'Anda hanya dapat menugaskan cabang yang termasuk dalam cakupan cabang akun Anda.',
          });
        }
      }
    }

    const initialAssignments = dto.role_assignments ?? [];
    const callerPerms = new Set(auth.effectivePermissions);

    // Seluruh validasi (quota, principal_type, cabang, peran awal, duplikat) dieksekusi di dalam transaksi
    // sebelum/bersama insert users agar kegagalan validasi tidak pernah meninggalkan orphan user.
    const invited = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      // 1. Cek pengguna eksisting & tolak PLATFORM_ADMIN
      const preexisting = await client.query<InviteMemberQueryRow5>(
        INVITE_MEMBER_SELECT_USERS_SQL,
        [email],
      );
      const existingUser = preexisting.rows[0];
      if (existingUser && existingUser.principal_type === 'PLATFORM_ADMIN') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Akun administrator platform tidak dapat diundang sebagai staf organisasi.',
        });
      }
      const needsPassword = !existingUser?.password_hash;

      // 2. Penegakan kuota transaksional limit.max_staff (ADR-0014)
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

      // 3. Jika user sudah ada, pastikan belum menjadi anggota organisasi ini
      if (existingUser) {
        const dupMem = await client.query<SeedSystemRolesInTxQueryRow2>(
          INVITE_MEMBER_SELECT_MEMBERSHIPS_2_SQL,
          [organizationId, existingUser.id],
        );
        if (dupMem.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Pengguna tersebut sudah menjadi anggota organisasi ini.',
          });
        }
      }

      // 4. Validasi daftar cabang eksplicit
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

      // 5. Validasi peran awal (jika disertakan pada undangan 1-langkah)
      const cleanRoleAssignments: Array<{ role_id: string; branch_id: string | null }> = [];
      if (initialAssignments.length > 0) {
        const roleIds = [...new Set(initialAssignments.map((a) => a.role_id))];
        const rolesRes = await client.query<RoleIdCodeRow>(
          UPDATE_MEMBERSHIP_ROLES_SELECT_ROLES_SQL,
          [organizationId, roleIds],
        );
        if (rolesRes.rows.length !== roleIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satu atau lebih peran awal tidak ditemukan pada organisasi aktif.',
          });
        }
        const initialRoleCodeById = new Map(rolesRes.rows.map((r) => [r.id, r.code]));
        for (const a of initialAssignments) {
          if (initialRoleCodeById.get(a.role_id) === 'ORG_OWNER') {
            if (a.branch_id != null) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Peran Pemilik Bisnis (ORG_OWNER) hanya dapat ditugaskan pada cakupan seluruh organisasi, bukan per cabang.',
                details: [
                  {
                    code: 'ORG_OWNER_MUST_BE_ORG_WIDE',
                    field: 'role_assignments',
                    message: 'Peran ORG_OWNER wajib menggunakan cakupan seluruh organisasi.',
                  },
                ],
              });
            }
            if (mode === 'EXPLICIT') {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Peran Pemilik Bisnis (ORG_OWNER) wajib menggunakan mode cakupan seluruh cabang (ALL_BRANCHES).',
              });
            }
          }
        }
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

        const assignBranchIds = [
          ...new Set(
            initialAssignments
              .map((a) => a.branch_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0),
          ),
        ];
        if (assignBranchIds.length > 0) {
          if (mode === 'EXPLICIT') {
            const allowedSet = new Set(branchIds);
            for (const bId of assignBranchIds) {
              if (!allowedSet.has(bId)) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  message:
                    'Cabang penugasan peran awal harus termasuk dalam daftar cabang yang diizinkan.',
                });
              }
            }
          } else {
            const validAssignBranches = await client.query<SeedSystemRolesInTxQueryRow2>(
              INVITE_MEMBER_SELECT_BRANCHES_SQL,
              [organizationId, assignBranchIds],
            );
            if (validAssignBranches.rows.length !== assignBranchIds.length) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Satu atau lebih cabang penugasan peran awal tidak ditemukan.',
              });
            }
          }
        }

        const seen = new Set<string>();
        for (const a of initialAssignments) {
          const bId = a.branch_id ?? null;
          const key = `${a.role_id}:${bId ?? 'ORG'}`;
          if (seen.has(key)) continue;
          seen.add(key);
          cleanRoleAssignments.push({ role_id: a.role_id, branch_id: bId });
        }
      }

      // 6. Semua validasi lolos -> buat/ambil user di dalam transaksi yang sama
      let targetUserId = existingUser?.id;
      if (!targetUserId) {
        const userRes = await client.query<InviteMemberQueryRow6>(INVITE_MEMBER_INSERT_USERS_SQL, [
          email,
          trimmedName,
          dto.phone?.trim() || null,
        ]);
        targetUserId = userRes.rows[0]?.id;
      }
      if (!targetUserId) {
        throw new Error('Gagal menyiapkan akun pengguna staf.');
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

      for (const assign of cleanRoleAssignments) {
        await client.query(UPDATE_MEMBERSHIP_ROLES_INSERT_MEMBERSHIP_ROLES_SQL, [
          organizationId,
          membership.id,
          assign.role_id,
          assign.branch_id,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_INVITED',
        resourceType: 'Membership',
        resourceId: membership.id,
        correlationId,
        metadata: {
          target_user_id: targetUserId,
          branch_scope_mode: mode,
          initial_role_count: cleanRoleAssignments.length,
        },
      });

      const orgRes = await client.query<InviteMemberQueryRow4>(
        INVITE_MEMBER_SELECT_ORGANIZATIONS_SQL,
        [organizationId],
      );

      return {
        id: membership.id,
        user_id: targetUserId,
        email,
        full_name: trimmedName,
        phone: dto.phone?.trim() || null,
        status: membership.status,
        branch_scope_mode: mode,
        branch_ids: branchIds,
        role_assignments: cleanRoleAssignments,
        created_at: membership.created_at.toISOString(),
        organization_name: orgRes.rows[0]?.name ?? 'bisnis Anda',
        needs_password: needsPassword,
      };
    });

    const {
      organization_name: organizationName,
      needs_password: needsPassword,
      ...publicResult
    } = invited;
    const emailSent = await this.accountEmail
      .sendStaffInvitation({
        userId: invited.user_id,
        email,
        fullName: trimmedName,
        organizationName,
        inviterName: auth.fullName,
        needsPassword,
      })
      .catch(() => false);

    return { ...publicResult, invitation_email_sent: emailSent };
  }

  async resendMemberInvite(auth: AuthContext, membershipId: string, correlationId?: string) {
    const organizationId = auth.organizationId as string;

    if (!(await isEmailVerified(this.prisma, auth.userId))) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email Anda terlebih dahulu sebelum mengirim ulang undangan staf.',
      });
    }

    const row = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<MembershipForResendInviteRow>(
        FIND_MEMBERSHIP_FOR_RESEND_INVITE_SQL,
        [membershipId, organizationId],
      );
      const found = res.rows[0];
      if (!found) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }
      if (found.status === 'SUSPENDED' || found.status === 'REVOKED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Tidak dapat mengirim ulang undangan untuk staf yang sedang ditangguhkan atau dicabut aksesnya.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'MEMBERSHIP_INVITE_RESENT',
        resourceType: 'Membership',
        resourceId: membershipId,
        correlationId,
        metadata: { target_user_id: found.user_id },
      });

      return found;
    });

    const emailSent = await this.accountEmail
      .sendStaffInvitation({
        userId: row.user_id,
        email: row.email,
        fullName: row.full_name,
        organizationName: row.organization_name,
        inviterName: auth.fullName,
        needsPassword: !row.password_hash,
      })
      .catch(() => false);

    return { membership_id: row.id, invitation_email_sent: emailSent };
  }

  async updateMembership(
    auth: AuthContext,
    membershipId: string,
    dto: UpdateMembershipDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    const updated = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      // Kunci tingkat organisasi untuk mencegah race condition penurunan/pencabutan ORG_OWNER paralel
      await client.query(LOCK_ORGANIZATION_FOR_RBAC_SQL, [organizationId]);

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

      // 0. Blokir self-suspend / self-revoke (pemanggil tidak dapat menonaktifkan akunnya sendiri)
      if (member.user_id === auth.userId && nextStatus !== 'ACTIVE') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Anda tidak dapat menangguhkan atau mencabut akses akun Anda sendiri.',
          details: [
            {
              code: 'SELF_MODIFICATION_FORBIDDEN',
              message: 'Pemilik/admin tidak dapat menonaktifkan keanggotaannya sendiri.',
            },
          ],
        });
      }

      // 1. Jika mengaktifkan kembali staf (SUSPENDED/REVOKED -> ACTIVE/INVITED), tegakkan kuota limit.max_staff
      if (
        (member.status === 'SUSPENDED' || member.status === 'REVOKED') &&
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

      // 2. Verifikasi dominasi izin & cegah penangguhan / pencabutan ORG_OWNER aktif terakhir
      if (nextStatus === 'SUSPENDED' || nextStatus === 'REVOKED') {
        const callerIsOwner = auth.membershipId
          ? Boolean(
              (
                await client.query<{ is_owner: number }>(CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL, [
                  organizationId,
                  auth.membershipId,
                ])
              ).rows[0],
            )
          : false;
        const targetIsOwner = Boolean(
          (
            await client.query<{ is_owner: number }>(CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL, [
              organizationId,
              membershipId,
            ])
          ).rows[0],
        );

        if (targetIsOwner && !callerIsOwner) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'PRIVILEGE_ESCALATION_DENIED',
            message:
              'Hanya Pemilik Bisnis (ORG_OWNER) yang dapat menangguhkan atau mencabut keanggotaan Pemilik Bisnis lain.',
          });
        }

        if (!callerIsOwner) {
          if (auth.branchScopeMode === 'EXPLICIT' && member.branch_scope_mode === 'ALL_BRANCHES') {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message:
                'Staf dengan cakupan cabang terbatas tidak dapat menangguhkan atau mencabut anggota dengan akses seluruh cabang.',
            });
          }
          const callerPerms = new Set(auth.effectivePermissions);
          const targetPermsRes = await client.query<UpdateRoleQueryRow3>(
            LIST_MEMBERSHIP_EFFECTIVE_PERMISSIONS_SQL,
            [organizationId, membershipId],
          );
          for (const p of targetPermsRes.rows) {
            if (!callerPerms.has(p.code)) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                subCode: 'PRIVILEGE_ESCALATION_DENIED',
                message: `Anda tidak dapat menangguhkan atau mencabut anggota yang memiliki izin '${p.code}' di luar kewenangan Anda.`,
              });
            }
          }
        }

        if ((member.status === 'ACTIVE' || member.status === 'INVITED') && targetIsOwner) {
          const otherOwnersRes = await client.query<{ count: number }>(
            COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL,
            [organizationId, membershipId],
          );
          if (Number(otherOwnersRes.rows[0]?.count ?? 0) === 0) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Tidak dapat menangguhkan atau mencabut Pemilik Bisnis (ORG_OWNER) aktif terakhir pada organisasi ini.',
              details: [
                {
                  code: 'LAST_OWNER_PROTECTED',
                  message: 'Organisasi harus selalu memiliki minimal satu Pemilik Bisnis aktif.',
                },
              ],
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
    const branchIds = dto.branch_scope_mode === 'ALL_BRANCHES' ? [] : [...new Set(dto.branch_ids)];
    if (dto.branch_scope_mode === 'EXPLICIT' && branchIds.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Pilih minimal satu cabang untuk mode cakupan Cabang Terpilih (EXPLICIT).',
      });
    }

    if (auth.branchScopeMode === 'EXPLICIT') {
      if (membershipId === auth.membershipId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak dapat mengubah cakupan cabang akun Anda sendiri.',
        });
      }
      if (dto.branch_scope_mode === 'ALL_BRANCHES') {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message:
            'Staf dengan cakupan cabang terbatas tidak dapat memberikan akses seluruh cabang (ALL_BRANCHES).',
        });
      }
      const callerAllowedSet = new Set(auth.allowedBranchIds);
      for (const bId of branchIds) {
        if (!callerAllowedSet.has(bId)) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message:
              'Anda hanya dapat menetapkan cabang yang termasuk dalam cakupan cabang akun Anda.',
          });
        }
      }
    }

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      await client.query(LOCK_ORGANIZATION_FOR_RBAC_SQL, [organizationId]);

      const memberCheck = await client.query<MembershipForRoleUpdateRow>(
        UPDATE_MEMBERSHIP_BRANCHES_SELECT_MEMBERSHIPS_SQL,
        [membershipId, organizationId],
      );
      const targetMember = memberCheck.rows[0];
      if (!targetMember) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }

      if (auth.branchScopeMode === 'EXPLICIT') {
        if (targetMember.user_id === auth.userId) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message: 'Anda tidak dapat mengubah cakupan cabang akun Anda sendiri.',
          });
        }
        if (targetMember.branch_scope_mode === 'ALL_BRANCHES') {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message:
              'Staf dengan cakupan cabang terbatas tidak dapat mengubah cakupan anggota dengan akses seluruh cabang.',
          });
        }
      }

      if (dto.branch_scope_mode === 'EXPLICIT') {
        const isOwnerRes = await client.query<{ is_owner: number }>(
          CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL,
          [organizationId, membershipId],
        );
        if (isOwnerRes.rows[0] && (targetMember.status === 'ACTIVE' || targetMember.status === 'INVITED')) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Pemilik Bisnis (ORG_OWNER) aktif tidak dapat dibatasi ke mode cakupan cabang tertentu (EXPLICIT).',
            details: [
              {
                code: 'ORG_OWNER_MUST_BE_ALL_BRANCHES',
                message: 'Pemilik Bisnis harus tetap memiliki cakupan ALL_BRANCHES.',
              },
            ],
          });
        }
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

      if (dto.branch_scope_mode === 'EXPLICIT') {
        await client.query(PRUNE_STALE_BRANCH_MEMBERSHIP_ROLES_SQL, [
          organizationId,
          membershipId,
          branchIds,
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
      // Kunci tingkat organisasi sebelum pemeriksaan ORG_OWNER terakhir agar transaksi paralel terserialisasi
      await client.query(LOCK_ORGANIZATION_FOR_RBAC_SQL, [organizationId]);

      const memberRes = await client.query<MembershipForRoleUpdateRow>(
        FIND_MEMBERSHIP_DETAILS_FOR_ROLE_UPDATE_SQL,
        [membershipId, organizationId],
      );
      const member = memberRes.rows[0];
      if (!member) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Keanggotaan staf tidak ditemukan.',
        });
      }

      const roleIds = [...new Set(dto.assignments.map((a) => a.role_id))];
      const roleCodeById = new Map<string, string>();
      const orgWideRoleIdSet = new Set<string>();

      if (roleIds.length > 0) {
        const rolesRes = await client.query<RoleIdCodeRow>(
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
        for (const r of rolesRes.rows) {
          roleCodeById.set(r.id, r.code);
        }

        // Tolak penugasan ORG_OWNER yang terikat pada cabang tertentu (wajib org-wide)
        for (const a of dto.assignments) {
          if (roleCodeById.get(a.role_id) === 'ORG_OWNER' && a.branch_id != null) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Peran Pemilik Bisnis (ORG_OWNER) hanya dapat ditugaskan pada cakupan seluruh organisasi, bukan per cabang.',
              details: [
                {
                  code: 'ORG_OWNER_MUST_BE_ORG_WIDE',
                  field: 'assignments',
                  message: 'Peran ORG_OWNER wajib menggunakan cakupan seluruh organisasi.',
                },
              ],
            });
          }
          if (a.branch_id == null) {
            orgWideRoleIdSet.add(a.role_id);
          }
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

      const orgWidePermSet = new Set<string>();
      const orgWideRoleIds = [...orgWideRoleIdSet];
      if (orgWideRoleIds.length > 0) {
        const orgWidePermsRes = await client.query<UpdateRoleQueryRow3>(
          UPDATE_MEMBERSHIP_ROLES_SELECT_ROLE_PERMISSIONS_SQL,
          [organizationId, orgWideRoleIds],
        );
        for (const p of orgWidePermsRes.rows) {
          orgWidePermSet.add(p.code);
        }
      }

      const currentlyOwnerRes = await client.query<{ is_owner: number }>(
        CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL,
        [organizationId, membershipId],
      );
      const isCurrentlyOwner = Boolean(currentlyOwnerRes.rows[0]);
      const willRemainOwner = dto.assignments.some(
        (a) => a.branch_id == null && roleCodeById.get(a.role_id) === 'ORG_OWNER',
      );

      if (isCurrentlyOwner) {
        const callerIsOwner = auth.membershipId
          ? Boolean(
              (
                await client.query<{ is_owner: number }>(CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL, [
                  organizationId,
                  auth.membershipId,
                ])
              ).rows[0],
            )
          : false;
        if (!callerIsOwner) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'PRIVILEGE_ESCALATION_DENIED',
            message:
              'Hanya Pemilik Bisnis (ORG_OWNER) yang dapat mengubah peran Pemilik Bisnis lain.',
          });
        }
      }

      // 1. Blokir self-demotion (mencabut ORG_OWNER atau org.membership.manage tingkat organisasi dari diri sendiri)
      if (member.user_id === auth.userId) {
        const losingOwner = isCurrentlyOwner && !willRemainOwner;
        const losingStaffManage =
          callerPerms.has('org.membership.manage') && !orgWidePermSet.has('org.membership.manage');
        if (losingOwner || losingStaffManage) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Anda tidak dapat mencabut peran Pemilik Bisnis atau izin pengelolaan staf dari akun Anda sendiri.',
            details: [
              {
                code: 'SELF_DEMOTION_FORBIDDEN',
                message: 'Self-demotion tidak diizinkan demi mencegah terkuncinya akses admin.',
              },
            ],
          });
        }
      }

      // 2. Blokir pencabutan ORG_OWNER dari Pemilik Bisnis aktif terakhir
      if (isCurrentlyOwner && !willRemainOwner && member.status === 'ACTIVE') {
        const otherOwnersRes = await client.query<{ count: number }>(
          COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL,
          [organizationId, membershipId],
        );
        if (Number(otherOwnersRes.rows[0]?.count ?? 0) === 0) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Tidak dapat mencabut peran Pemilik Bisnis (ORG_OWNER) dari pemilik aktif terakhir pada organisasi ini.',
            details: [
              {
                code: 'LAST_OWNER_PROTECTED',
                message: 'Organisasi harus selalu memiliki minimal satu Pemilik Bisnis aktif.',
              },
            ],
          });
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

        if (member.branch_scope_mode === 'EXPLICIT') {
          const allowedRes = await client.query<MembershipBranchIdRow>(
            LIST_MEMBERSHIP_BRANCH_IDS_SQL,
            [organizationId, membershipId],
          );
          const allowedSet = new Set(allowedRes.rows.map((r) => r.branch_id));
          for (const bId of branchIds) {
            if (!allowedSet.has(bId)) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Cabang penugasan peran harus termasuk dalam daftar cabang yang diizinkan untuk staf ini.',
              });
            }
          }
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
