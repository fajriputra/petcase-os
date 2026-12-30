import { HttpStatus, Injectable } from '@nestjs/common';
import type { ErrorSubCode } from '@petcare/types';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { decodeTimeCursor, encodeTimeCursor } from '../audit/audit.helpers';
import { AuditService } from '../audit/audit.service';
import {
  APPROVAL_STATUSES,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_TRANSITIONS,
  INCIDENT_TYPES,
  MEDICAL_ACCESS_ACTIONS,
  MEDICAL_ACCESS_RESOURCE_TYPES,
  PROTOCOL_CATEGORIES,
  SEVERITY_LEVELS,
} from './governance.constants';
import type {
  ApprovalDecisionDto,
  ApprovalStepInputDto,
  CreateApprovalRequestDto,
  CreateApprovalWorkflowDto,
  CreateClinicalIncidentDto,
  CreateClinicalProtocolDto,
  CreateClinicalProtocolVersionDto,
  CreateCorrectiveActionDto,
  UpdateApprovalWorkflowDto,
  UpdateClinicalIncidentDto,
  UpdateClinicalProtocolDto,
  UpdateCorrectiveActionDto,
} from './governance.dto';
import type {
  ActOnApprovalQueryRow,
  ActOnApprovalQueryRow2,
  AddClinicalProtocolVersionQueryRow,
  AddClinicalProtocolVersionQueryRow2,
  ApprovalActionView,
  ApprovalRequestView,
  ApprovalStepView,
  ApprovalWorkflowView,
  ClinicalIncidentView,
  ClinicalProtocolVersionView,
  ClinicalProtocolView,
  CorrectiveActionView,
  CreateApprovalRequestQueryRow,
  CreateApprovalRequestQueryRow2,
  CreateApprovalWorkflowQueryRow,
  CurrentApprovalStepRoleRow,
  GovernancePetOption,
  GovernanceRoleOption,
  GovernanceStaffOption,
  ListApprovalRequestsQueryRow,
  ListApprovalRequestsQueryRow2,
  ListApprovalWorkflowsQueryRow,
  ListApprovalWorkflowsQueryRow2,
  ListClinicalIncidentsQueryRow,
  ListClinicalIncidentsQueryRow2,
  ListClinicalProtocolsQueryRow,
  ListClinicalProtocolsQueryRow2,
  ListMedicalAccessLogsQueryRow,
  MedicalAccessLogListPayload,
  MedicalAccessLogView,
} from './governance.types';
import {
  ACT_ON_APPROVAL_INSERT_APPROVAL_ACTIONS_SQL,
  ACT_ON_APPROVAL_SELECT_APPROVAL_ACTIONS_SQL,
  ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_2_SQL,
  ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_SQL,
  ACT_ON_APPROVAL_SELECT_APPROVAL_STEPS_SQL,
  ACT_ON_APPROVAL_UPDATE_APPROVAL_REQUESTS_SQL,
  ADD_CLINICAL_PROTOCOL_VERSION_INSERT_CLINICAL_PROTOCOL_VERSIONS_SQL,
  ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOLS_SQL,
  ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
  ADD_CORRECTIVE_ACTION_INSERT_CORRECTIVE_ACTIONS_SQL,
  CANCEL_APPROVAL_REQUEST_SQL,
  CHECK_DUPLICATE_SUBMITTED_APPROVAL_SQL,
  CHECK_PROTOCOL_HAS_VERSIONS_SQL,
  CHECK_USER_HOLDS_APPROVER_ROLE_SQL,
  CHECK_WORKFLOW_HAS_REQUESTS_SQL,
  COUNT_COMPLETED_CAPAS_SQL,
  CREATE_APPROVAL_REQUEST_INSERT_APPROVAL_REQUESTS_SQL,
  CREATE_APPROVAL_REQUEST_SELECT_APPROVAL_WORKFLOWS_SQL,
  CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL,
  CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_WORKFLOWS_SQL,
  CREATE_CLINICAL_INCIDENT_INSERT_CLINICAL_INCIDENTS_SQL,
  CREATE_CLINICAL_PROTOCOL_INSERT_CLINICAL_PROTOCOLS_SQL,
  DELETE_APPROVAL_STEPS_BY_WORKFLOW_SQL,
  DELETE_APPROVAL_WORKFLOW_SQL,
  DELETE_CAPAS_BY_INCIDENT_SQL,
  DELETE_CLINICAL_INCIDENT_SQL,
  DELETE_CLINICAL_PROTOCOL_SQL,
  DELETE_CORRECTIVE_ACTION_SQL,
  LIST_ACTIVE_STAFF_OPTIONS_SQL,
  LIST_APPROVAL_REQUESTS_SELECT_APPROVAL_ACTIONS_SQL,
  LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL,
  LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL,
  LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
  LIST_GOVERNANCE_ROLES_SQL,
  LIST_PET_OPTIONS_SQL,
  LOCK_APPROVAL_WORKFLOW_FOR_UPDATE_SQL,
  LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL,
  LOCK_CLINICAL_PROTOCOL_FOR_UPDATE_SQL,
  LOCK_CORRECTIVE_ACTION_FOR_UPDATE_SQL,
  MAX_SUBMITTED_STEP_FOR_WORKFLOW_SQL,
  RESOLVE_PURCHASE_ORDER_BRANCH_SQL,
  RESOLVE_REFUND_BRANCH_SQL,
  RESOLVE_STOCK_COUNT_BRANCH_SQL,
  RESOLVE_STOCK_TRANSFER_BRANCH_SQL,
  RETIRE_ACTIVE_PROTOCOL_VERSIONS_SQL,
  SELECT_ACTIVE_MEMBER_USER_SQL,
  SELECT_CURRENT_APPROVAL_STEP_ROLE_SQL,
  SELECT_HYDRATED_CLINICAL_INCIDENT_SQL,
  SELECT_ORG_ROLES_BY_IDS_SQL,
  SELECT_ORG_TIMEZONE_SQL,
  SELECT_PET_IN_ORG_SQL,
  UPDATE_APPROVAL_WORKFLOW_SQL,
  UPDATE_CLINICAL_INCIDENT_FULL_SQL,
  UPDATE_CLINICAL_PROTOCOL_SQL,
  UPDATE_CORRECTIVE_ACTION_SQL,
  buildListApprovalRequestsSELECTApprovalRequestsSql,
  buildListApprovalWorkflowsSql,
  buildListClinicalIncidentsSql,
  buildListClinicalProtocolsSql,
  buildListMedicalAccessLogsSql,
} from './governance.queries';

function assertValidCalendarDate(
  ymd: string,
  fieldLabel: string,
  status: HttpStatus = HttpStatus.UNPROCESSABLE_ENTITY,
): string {
  const trimmed = ymd.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new DomainException({
      status,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} harus menggunakan format YYYY-MM-DD.`,
    });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new DomainException({
      status,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} (${trimmed}) bukan tanggal kalender yang valid.`,
    });
  }
  return trimmed;
}

function assertNotFutureTimestamp(iso: string, fieldLabel: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} bukan format tanggal dan waktu yang valid.`,
    });
  }
  if (parsed.getTime() > Date.now()) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} tidak boleh berada di masa depan.`,
    });
  }
  return parsed.toISOString();
}

function hasMeaningfulJsonValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number' || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.some((item) => hasMeaningfulJsonValue(item));
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) => hasMeaningfulJsonValue(v));
  }
  return false;
}

function validateConsecutiveSteps(steps: readonly ApprovalStepInputDto[]): ApprovalStepInputDto[] {
  if (steps.length === 0) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Alur persetujuan harus memiliki minimal 1 tahap.',
    });
  }
  const sorted = [...steps].sort((a, b) => a.step_order - b.step_order);
  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i]!.step_order !== i + 1) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Urutan tahap persetujuan (step_order) harus dimulai dari 1 dan berurutan tanpa duplikat atau loncatan.',
      });
    }
  }
  return sorted;
}

function escapeGovernanceCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[\t\r\n]|^\s*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function mapPgMutationError(
  err: unknown,
  messages: { unique: string; foreignKey: string },
): never {
  const info = getPgErrorInfo(err);
  if (info.code === '23505') {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      message: messages.unique,
    });
  }
  if (info.code === '23503') {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: messages.foreignKey,
    });
  }
  throw err;
}

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private requireOrg(auth: AuthContext): string {
    if (!auth.organizationId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi wajib diisi.',
      });
    }
    return auth.organizationId;
  }

  private requireOrgBranch(auth: AuthContext): { orgId: string; branchId: string } {
    if (!auth.organizationId || !auth.activeBranchId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi dan cabang wajib diisi.',
      });
    }
    return { orgId: auth.organizationId, branchId: auth.activeBranchId };
  }

  private async resolveApprovalTargetBranch(
    client: PoolClient,
    orgId: string,
    targetType: string,
    targetId: string,
  ): Promise<{ found: boolean; branchId: string | null }> {
    const sqlByType: Readonly<Record<string, string>> = {
      PURCHASE_ORDER: RESOLVE_PURCHASE_ORDER_BRANCH_SQL,
      STOCK_COUNT: RESOLVE_STOCK_COUNT_BRANCH_SQL,
      REFUND: RESOLVE_REFUND_BRANCH_SQL,
      STOCK_TRANSFER: RESOLVE_STOCK_TRANSFER_BRANCH_SQL,
    };
    const sql = sqlByType[targetType];
    if (!sql) {
      return { found: false, branchId: null };
    }
    const res = await client.query<{ branch_id: string | null }>(sql, [orgId, targetId]);
    const row = res.rows[0];
    if (!row) {
      return { found: false, branchId: null };
    }
    return { found: true, branchId: row.branch_id ?? null };
  }

  private async verifyOrgRolesExist(
    client: PoolClient,
    orgId: string,
    roleIds: readonly string[],
  ): Promise<Map<string, { code: string; name: string }>> {
    const uniqueRoleIds = Array.from(new Set(roleIds));
    const res = await client.query<{ id: string; code: string; name: string }>(
      SELECT_ORG_ROLES_BY_IDS_SQL,
      [orgId, uniqueRoleIds],
    );
    const roleMap = new Map(res.rows.map((r) => [r.id, { code: r.code, name: r.name }]));
    for (const id of uniqueRoleIds) {
      if (!roleMap.has(id)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Salah satu peran penyetuju tidak ditemukan pada organisasi ini.',
        });
      }
    }
    return roleMap;
  }

  // ===========================================================================
  // APPROVAL WORKFLOWS & REQUESTS
  // ===========================================================================

  async listApprovalRoles(auth: AuthContext): Promise<GovernanceRoleOption[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GovernanceRoleOption>(LIST_GOVERNANCE_ROLES_SQL, [orgId]);
      return res.rows;
    });
  }

  async listApprovalWorkflows(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<ApprovalWorkflowView[] | EnvelopedPayload<ApprovalWorkflowView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [orgId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR name ILIKE $${idx} OR target_type ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListApprovalWorkflowsQueryRow>(
        client,
        buildListApprovalWorkflowsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      if (rows.length === 0) return wrapOptionalPagination([], meta);

      const wfIds = rows.map((w) => w.id);
      const stepRes = await client.query<ListApprovalWorkflowsQueryRow2>(
        LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL,
        [orgId, wfIds],
      );

      const stepsByWf = new Map<string, ApprovalStepView[]>();
      for (const s of stepRes.rows) {
        const list = stepsByWf.get(s.approval_workflow_id) ?? [];
        list.push({
          id: s.id,
          step_order: s.step_order,
          approver_role_id: s.approver_role_id,
          approver_role_name: s.approver_role_name,
          approver_role_code: s.approver_role_code,
          min_amount_threshold: s.min_amount_threshold,
        });
        stepsByWf.set(s.approval_workflow_id, list);
      }

      const items = rows.map((w) => ({
        ...w,
        steps: stepsByWf.get(w.id) ?? [],
        created_at: toIso(w.created_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createApprovalWorkflow(
    auth: AuthContext,
    dto: CreateApprovalWorkflowDto,
    correlationId: string,
  ): Promise<ApprovalWorkflowView> {
    const orgId = this.requireOrg(auth);
    const code = dto.code.trim().toUpperCase();
    const name = dto.name.trim();
    if (code.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Kode alur persetujuan minimal 2 karakter.',
      });
    }
    if (name.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nama alur persetujuan minimal 2 karakter.',
      });
    }
    const sortedSteps = validateConsecutiveSteps(dto.steps);

    try {
      return await this.prisma.withTenantTransaction(orgId, async (client) => {
        const roleMap = await this.verifyOrgRolesExist(
          client,
          orgId,
          sortedSteps.map((s) => s.approver_role_id),
        );

        const ins = await client.query<ListApprovalWorkflowsQueryRow>(
          CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_WORKFLOWS_SQL,
          [orgId, code, name, dto.target_type],
        );
        const wf = ins.rows[0]!;

        const steps: ApprovalStepView[] = [];
        for (const s of sortedSteps) {
          const threshold =
            s.min_amount_threshold && s.min_amount_threshold.trim() !== ''
              ? s.min_amount_threshold.trim()
              : null;
          const sIns = await client.query<CreateApprovalWorkflowQueryRow>(
            CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL,
            [orgId, wf.id, s.step_order, s.approver_role_id, threshold],
          );
          const role = roleMap.get(s.approver_role_id);
          steps.push({
            ...sIns.rows[0]!,
            approver_role_name: role?.name ?? null,
            approver_role_code: role?.code ?? null,
          });
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'governance.approval_workflow.created',
          resourceType: 'ApprovalWorkflow',
          resourceId: wf.id,
          correlationId,
          metadata: { code: wf.code, target_type: wf.target_type, step_count: steps.length },
        });

        return { ...wf, steps, created_at: toIso(wf.created_at) };
      });
    } catch (err) {
      mapPgMutationError(err, {
        unique: `Kode alur persetujuan "${code}" sudah digunakan di organisasi ini.`,
        foreignKey: 'Referensi peran penyetuju tidak valid pada organisasi ini.',
      });
    }
  }

  async updateApprovalWorkflow(
    auth: AuthContext,
    workflowId: string,
    dto: UpdateApprovalWorkflowDto,
    correlationId: string,
  ): Promise<ApprovalWorkflowView> {
    const orgId = this.requireOrg(auth);
    const sortedSteps = dto.steps ? validateConsecutiveSteps(dto.steps) : null;

    try {
      return await this.prisma.withTenantTransaction(orgId, async (client) => {
        const lockRes = await client.query<ListApprovalWorkflowsQueryRow>(
          LOCK_APPROVAL_WORKFLOW_FOR_UPDATE_SQL,
          [workflowId, orgId],
        );
        const cur = lockRes.rows[0];
        if (!cur) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Alur persetujuan tidak ditemukan.',
          });
        }

        const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : cur.code;
        const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
        const nextTargetType = dto.target_type ?? cur.target_type;
        const nextIsActive = dto.is_active ?? cur.is_active;

        if (nextCode.length < 2) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Kode alur persetujuan minimal 2 karakter.',
          });
        }
        if (nextName.length < 2) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Nama alur persetujuan minimal 2 karakter.',
          });
        }

        if (sortedSteps) {
          const maxStepRes = await client.query<{ max_step: number }>(
            MAX_SUBMITTED_STEP_FOR_WORKFLOW_SQL,
            [orgId, workflowId],
          );
          const maxActiveStep = Number(maxStepRes.rows[0]?.max_step ?? 0);
          if (maxActiveStep > sortedSteps.length) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: `Jumlah tahap tidak boleh lebih sedikit dari tahap aktif (${maxActiveStep}) pada pengajuan yang masih menunggu.`,
            });
          }
          await this.verifyOrgRolesExist(
            client,
            orgId,
            sortedSteps.map((s) => s.approver_role_id),
          );
        }

        const updRes = await client.query<ListApprovalWorkflowsQueryRow>(
          UPDATE_APPROVAL_WORKFLOW_SQL,
          [workflowId, orgId, nextCode, nextName, nextTargetType, nextIsActive],
        );
        const wf = updRes.rows[0]!;

        if (sortedSteps) {
          await client.query(DELETE_APPROVAL_STEPS_BY_WORKFLOW_SQL, [orgId, workflowId]);
          for (const s of sortedSteps) {
            const threshold =
              s.min_amount_threshold && s.min_amount_threshold.trim() !== ''
                ? s.min_amount_threshold.trim()
                : null;
            await client.query(CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL, [
              orgId,
              workflowId,
              s.step_order,
              s.approver_role_id,
              threshold,
            ]);
          }
        }

        const stepRes = await client.query<ListApprovalWorkflowsQueryRow2>(
          LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL,
          [orgId, [workflowId]],
        );

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'governance.approval_workflow.updated',
          resourceType: 'ApprovalWorkflow',
          resourceId: workflowId,
          correlationId,
          metadata: {
            code: wf.code,
            target_type: wf.target_type,
            is_active: wf.is_active,
            steps_replaced: Boolean(sortedSteps),
          },
        });

        return {
          ...wf,
          steps: stepRes.rows.map((s) => ({
            id: s.id,
            step_order: s.step_order,
            approver_role_id: s.approver_role_id,
            approver_role_name: s.approver_role_name,
            approver_role_code: s.approver_role_code,
            min_amount_threshold: s.min_amount_threshold,
          })),
          created_at: toIso(wf.created_at),
        };
      });
    } catch (err) {
      mapPgMutationError(err, {
        unique: 'Kode alur persetujuan tersebut sudah digunakan di organisasi ini.',
        foreignKey: 'Referensi peran penyetuju tidak valid pada organisasi ini.',
      });
    }
  }

  async deleteApprovalWorkflow(
    auth: AuthContext,
    workflowId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<ListApprovalWorkflowsQueryRow>(
        LOCK_APPROVAL_WORKFLOW_FOR_UPDATE_SQL,
        [workflowId, orgId],
      );
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Alur persetujuan tidak ditemukan.',
        });
      }

      const refRes = await client.query(CHECK_WORKFLOW_HAS_REQUESTS_SQL, [orgId, workflowId]);
      if (refRes.rows.length > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Alur persetujuan ini sudah digunakan pada riwayat pengajuan sehingga tidak dapat dihapus. Nonaktifkan alur jika tidak ingin dipakai lagi.',
        });
      }

      await client.query(DELETE_APPROVAL_STEPS_BY_WORKFLOW_SQL, [orgId, workflowId]);
      await client.query(DELETE_APPROVAL_WORKFLOW_SQL, [workflowId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.approval_workflow.deleted',
        resourceType: 'ApprovalWorkflow',
        resourceId: workflowId,
        correlationId,
        metadata: { code: cur.code },
      });

      return { deleted: true, id: workflowId };
    });
  }

  async listApprovalRequests(
    auth: AuthContext,
    query: { status?: string; q?: string; page?: string; page_size?: string },
  ): Promise<ApprovalRequestView[] | EnvelopedPayload<ApprovalRequestView[]>> {
    const orgId = this.requireOrg(auth);
    const status = query.status?.trim();
    if (status && !APPROVAL_STATUSES.includes(status as (typeof APPROVAL_STATUSES)[number])) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status persetujuan tidak valid.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['ar.organization_id = $1'];
      const params: unknown[] = [orgId];
      if (status) {
        params.push(status);
        clauses.push(`ar.status = $${params.length}::"ApprovalStatus"`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(aw.name ILIKE $${idx} OR aw.code ILIKE $${idx} OR ar.target_type ILIKE $${idx} OR ar.target_id::text ILIKE $${idx} OR COALESCE(req_u.full_name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListApprovalRequestsQueryRow>(
        client,
        buildListApprovalRequestsSELECTApprovalRequestsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const reqIds = rows.map((r) => r.id);
      const actionsByReq = new Map<string, ApprovalActionView[]>();
      if (reqIds.length > 0) {
        const actRes = await client.query<ListApprovalRequestsQueryRow2>(
          LIST_APPROVAL_REQUESTS_SELECT_APPROVAL_ACTIONS_SQL,
          [orgId, reqIds],
        );
        for (const a of actRes.rows) {
          const list = actionsByReq.get(a.approval_request_id) ?? [];
          list.push({ ...a, acted_at: toIso(a.acted_at) });
          actionsByReq.set(a.approval_request_id, list);
        }
      }

      const items = rows.map((r) => ({
        ...r,
        requested_at: toIso(r.requested_at),
        resolved_at: toIsoOrNull(r.resolved_at),
        actions: actionsByReq.get(r.id) ?? [],
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createApprovalRequest(
    auth: AuthContext,
    dto: CreateApprovalRequestDto,
    correlationId: string,
  ): Promise<ApprovalRequestView> {
    const orgId = this.requireOrg(auth);
    try {
      return await this.prisma.withTenantTransaction(orgId, async (client) => {
        const wfRes = await client.query<CreateApprovalRequestQueryRow>(
          CREATE_APPROVAL_REQUEST_SELECT_APPROVAL_WORKFLOWS_SQL,
          [dto.approval_workflow_id, orgId],
        );
        const wf = wfRes.rows[0];
        if (!wf) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Alur persetujuan tidak ditemukan atau tidak aktif.',
          });
        }

        const targetDoc = await this.resolveApprovalTargetBranch(
          client,
          orgId,
          wf.target_type,
          dto.target_id,
        );
        if (!targetDoc.found) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Dokumen target persetujuan tidak ditemukan pada organisasi ini.',
          });
        }
        if (
          auth.branchScopeMode === 'EXPLICIT' &&
          (!targetDoc.branchId || !auth.allowedBranchIds.includes(targetDoc.branchId))
        ) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message: 'Anda tidak memiliki akses cabang terhadap dokumen target persetujuan ini.',
          });
        }

        const dupRes = await client.query<{ id: string }>(CHECK_DUPLICATE_SUBMITTED_APPROVAL_SQL, [
          orgId,
          wf.target_type,
          dto.target_id,
        ]);
        if (dupRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Sudah ada pengajuan persetujuan yang sedang menunggu untuk dokumen target ini.',
          });
        }

        const ins = await client.query<CreateApprovalRequestQueryRow2>(
          CREATE_APPROVAL_REQUEST_INSERT_APPROVAL_REQUESTS_SQL,
          [orgId, wf.id, wf.target_type, dto.target_id, auth.userId],
        );

        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'governance.approval.submitted',
          resourceType: 'ApprovalRequest',
          resourceId: row.id,
          correlationId,
          metadata: { target_type: wf.target_type, target_id: dto.target_id },
        });

        const hydrated = await client.query<ListApprovalRequestsQueryRow>(
          ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_2_SQL,
          [row.id, orgId],
        );
        const full = hydrated.rows[0];
        return full
          ? {
              ...full,
              requested_at: toIso(full.requested_at),
              resolved_at: toIsoOrNull(full.resolved_at),
              actions: [],
            }
          : {
              ...row,
              workflow_name: wf.name,
              requester_name: auth.fullName,
              requested_at: toIso(row.requested_at),
              resolved_at: toIsoOrNull(row.resolved_at),
              actions: [],
            };
      });
    } catch (err) {
      mapPgMutationError(err, {
        unique: 'Pengajuan persetujuan untuk dokumen tersebut sudah ada.',
        foreignKey: 'Alur persetujuan atau referensi pengguna tidak valid.',
      });
    }
  }

  async actOnApproval(
    auth: AuthContext,
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    dto: ApprovalDecisionDto,
    correlationId: string,
  ): Promise<ApprovalRequestView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const reqRes = await client.query<ActOnApprovalQueryRow>(
        ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_SQL,
        [requestId, orgId],
      );
      const cur = reqRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Permintaan persetujuan tidak ditemukan.',
        });
      }
      if (cur.status !== 'SUBMITTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Permintaan persetujuan berstatus ${cur.status} tidak dapat diproses lagi.`,
        });
      }

      // P0 Security: Larang self-approval / self-decision oleh pemohon sendiri
      if (auth.userId === cur.requested_by_user_id) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'SELF_APPROVAL_FORBIDDEN' as unknown as ErrorSubCode,
          message: 'Pemohon tidak dapat menyetujui pengajuannya sendiri.',
        });
      }

      // P0 Security: Pastikan peninjau memegang peran penyetuju pada tahap aktif (atau ORG_OWNER)
      // dan cocok dengan cabang aktual dokumen sumber agar manajer cabang lain tidak bisa menyetujui
      // dengan memalsukan header X-Branch-Id.
      const stepRes = await client.query<CurrentApprovalStepRoleRow>(
        SELECT_CURRENT_APPROVAL_STEP_ROLE_SQL,
        [orgId, cur.approval_workflow_id, cur.current_step_order],
      );
      const currentStep = stepRes.rows[0];
      const targetBranch = await this.resolveApprovalTargetBranch(
        client,
        orgId,
        cur.target_type,
        cur.target_id,
      );
      const effectiveBranchId = targetBranch.found
        ? targetBranch.branchId
        : (auth.activeBranchId ?? null);
      const roleCheck = await client.query(CHECK_USER_HOLDS_APPROVER_ROLE_SQL, [
        orgId,
        auth.userId,
        currentStep?.approver_role_id ?? null,
        effectiveBranchId,
      ]);
      if (roleCheck.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'APPROVER_ROLE_REQUIRED' as unknown as ErrorSubCode,
          message: currentStep
            ? `Tahap ${cur.current_step_order} hanya dapat diproses oleh peran "${currentStep.approver_role_name}" atau Pemilik Bisnis (ORG_OWNER).`
            : 'Peran Anda tidak terdaftar sebagai penyetuju untuk tahap pengajuan ini.',
        });
      }

      const trimmedComment = dto.comment?.trim() || null;

      // Append-only approval_actions (REVOKE UPDATE, DELETE)
      await client.query(ACT_ON_APPROVAL_INSERT_APPROVAL_ACTIONS_SQL, [
        orgId,
        requestId,
        cur.current_step_order,
        decision,
        trimmedComment,
        auth.userId,
      ]);

      let nextStatus: 'SUBMITTED' | 'APPROVED' | 'REJECTED' = decision;
      let nextStep = cur.current_step_order;
      let resolved = true;

      if (decision === 'APPROVED') {
        const nextStepRes = await client.query<ActOnApprovalQueryRow2>(
          ACT_ON_APPROVAL_SELECT_APPROVAL_STEPS_SQL,
          [orgId, cur.approval_workflow_id, cur.current_step_order],
        );
        if (nextStepRes.rows[0]) {
          nextStep = nextStepRes.rows[0].step_order;
          nextStatus = 'SUBMITTED';
          resolved = false;
        }
      }

      await client.query(ACT_ON_APPROVAL_UPDATE_APPROVAL_REQUESTS_SQL, [
        nextStatus,
        nextStep,
        resolved,
        requestId,
        orgId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: `governance.approval.${decision.toLowerCase()}`,
        resourceType: 'ApprovalRequest',
        resourceId: requestId,
        correlationId,
        metadata: {
          decision,
          step_order: cur.current_step_order,
          next_status: nextStatus,
        },
      });

      return this.hydrateApprovalRequest(client, orgId, requestId);
    });
  }

  async cancelApprovalRequest(
    auth: AuthContext,
    requestId: string,
    correlationId: string,
  ): Promise<ApprovalRequestView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const reqRes = await client.query<ActOnApprovalQueryRow>(
        ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_SQL,
        [requestId, orgId],
      );
      const cur = reqRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Permintaan persetujuan tidak ditemukan.',
        });
      }
      if (cur.status !== 'SUBMITTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pengajuan berstatus ${cur.status} tidak dapat dibatalkan.`,
        });
      }

      const canConfigure = auth.effectivePermissions.includes('governance.approval.configure');
      if (auth.userId !== cur.requested_by_user_id && !canConfigure) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message:
            'Hanya pemohon asli atau pengelola konfigurasi persetujuan yang dapat membatalkan pengajuan ini.',
        });
      }

      await client.query(CANCEL_APPROVAL_REQUEST_SQL, [requestId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.approval.cancelled',
        resourceType: 'ApprovalRequest',
        resourceId: requestId,
        correlationId,
      });

      return this.hydrateApprovalRequest(client, orgId, requestId);
    });
  }

  private async hydrateApprovalRequest(
    client: PoolClient,
    orgId: string,
    requestId: string,
  ): Promise<ApprovalRequestView> {
    const updatedReqRes = await client.query<ListApprovalRequestsQueryRow>(
      ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_2_SQL,
      [requestId, orgId],
    );
    const updatedRow = updatedReqRes.rows[0];
    if (!updatedRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Permintaan persetujuan tidak ditemukan.',
      });
    }

    const actionsRes = await client.query<ListApprovalRequestsQueryRow2>(
      ACT_ON_APPROVAL_SELECT_APPROVAL_ACTIONS_SQL,
      [orgId, requestId],
    );

    return {
      ...updatedRow,
      requested_at: toIso(updatedRow.requested_at),
      resolved_at: toIsoOrNull(updatedRow.resolved_at),
      actions: actionsRes.rows.map((a) => ({ ...a, acted_at: toIso(a.acted_at) })),
    };
  }

  // ===========================================================================
  // CLINICAL PROTOCOLS (Dikonfigurasi Klinik — bukan hardcoded medis)
  // ===========================================================================

  async listClinicalProtocols(
    auth: AuthContext,
    query: {
      q?: string;
      category?: string;
      is_active?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<ClinicalProtocolView[] | EnvelopedPayload<ClinicalProtocolView[]>> {
    const orgId = this.requireOrg(auth);
    const category = query.category?.trim();
    if (
      category &&
      !PROTOCOL_CATEGORIES.includes(category as (typeof PROTOCOL_CATEGORIES)[number])
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter kategori protokol klinis tidak valid.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [orgId];
      if (category) {
        params.push(category);
        clauses.push(`category = $${params.length}`);
      }
      if (query.is_active === 'true' || query.is_active === 'false') {
        params.push(query.is_active === 'true');
        clauses.push(`is_active = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR title ILIKE $${idx} OR category ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListClinicalProtocolsQueryRow>(
        client,
        buildListClinicalProtocolsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      if (rows.length === 0) return wrapOptionalPagination([], meta);

      const ids = rows.map((p) => p.id);
      const vRes = await client.query<ListClinicalProtocolsQueryRow2>(
        LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, ids],
      );

      const versionsByProto = new Map<string, ClinicalProtocolVersionView[]>();
      for (const v of vRes.rows) {
        const list = versionsByProto.get(v.clinical_protocol_id) ?? [];
        list.push({
          ...v,
          effective_from: formatDateOnly(v.effective_from) ?? '',
          retired_at: formatDateOnly(v.retired_at),
          created_at: toIso(v.created_at),
        });
        versionsByProto.set(v.clinical_protocol_id, list);
      }

      const items = rows.map((p) => ({
        ...p,
        versions: versionsByProto.get(p.id) ?? [],
        created_at: toIso(p.created_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createClinicalProtocol(
    auth: AuthContext,
    dto: CreateClinicalProtocolDto,
    correlationId: string,
  ): Promise<ClinicalProtocolView> {
    const orgId = this.requireOrg(auth);
    const code = dto.code.trim().toUpperCase();
    const title = dto.title.trim();
    if (code.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Kode protokol minimal 2 karakter.',
      });
    }
    if (title.length < 3) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Judul protokol minimal 3 karakter.',
      });
    }

    try {
      return await this.prisma.withTenantTransaction(orgId, async (client) => {
        const ins = await client.query<ListClinicalProtocolsQueryRow>(
          CREATE_CLINICAL_PROTOCOL_INSERT_CLINICAL_PROTOCOLS_SQL,
          [orgId, code, title, dto.category],
        );
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'governance.clinical_protocol.created',
          resourceType: 'ClinicalProtocol',
          resourceId: row.id,
          correlationId,
          metadata: { code: row.code, category: row.category },
        });
        return { ...row, versions: [], created_at: toIso(row.created_at) };
      });
    } catch (err) {
      mapPgMutationError(err, {
        unique: `Kode protokol "${code}" sudah terdaftar di organisasi ini.`,
        foreignKey: 'Referensi organisasi protokol tidak valid.',
      });
    }
  }

  async updateClinicalProtocol(
    auth: AuthContext,
    protocolId: string,
    dto: UpdateClinicalProtocolDto,
    correlationId: string,
  ): Promise<ClinicalProtocolView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<ListClinicalProtocolsQueryRow>(
        LOCK_CLINICAL_PROTOCOL_FOR_UPDATE_SQL,
        [protocolId, orgId],
      );
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Protokol klinis tidak ditemukan.',
        });
      }

      const nextTitle = dto.title !== undefined ? dto.title.trim() : cur.title;
      const nextCategory = dto.category ?? cur.category;
      const nextIsActive = dto.is_active ?? cur.is_active;

      if (nextTitle.length < 3) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Judul protokol minimal 3 karakter.',
        });
      }

      const updRes = await client.query<ListClinicalProtocolsQueryRow>(
        UPDATE_CLINICAL_PROTOCOL_SQL,
        [protocolId, orgId, nextTitle, nextCategory, nextIsActive],
      );
      const row = updRes.rows[0]!;

      const vRes = await client.query<ListClinicalProtocolsQueryRow2>(
        LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, [protocolId]],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.clinical_protocol.updated',
        resourceType: 'ClinicalProtocol',
        resourceId: protocolId,
        correlationId,
        metadata: { category: row.category, is_active: row.is_active },
      });

      return {
        ...row,
        versions: vRes.rows.map((v) => ({
          ...v,
          effective_from: formatDateOnly(v.effective_from) ?? '',
          retired_at: formatDateOnly(v.retired_at),
          created_at: toIso(v.created_at),
        })),
        created_at: toIso(row.created_at),
      };
    });
  }

  async deleteClinicalProtocol(
    auth: AuthContext,
    protocolId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<ListClinicalProtocolsQueryRow>(
        LOCK_CLINICAL_PROTOCOL_FOR_UPDATE_SQL,
        [protocolId, orgId],
      );
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Protokol klinis tidak ditemukan.',
        });
      }

      const verRes = await client.query(CHECK_PROTOCOL_HAS_VERSIONS_SQL, [orgId, protocolId]);
      if (verRes.rows.length > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Protokol ini sudah memiliki riwayat versi SOP sehingga tidak dapat dihapus. Nonaktifkan protokol agar arsip kepatuhan tetap terjaga.',
        });
      }

      await client.query(DELETE_CLINICAL_PROTOCOL_SQL, [protocolId, orgId]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.clinical_protocol.deleted',
        resourceType: 'ClinicalProtocol',
        resourceId: protocolId,
        correlationId,
        metadata: { code: cur.code },
      });

      return { deleted: true, id: protocolId };
    });
  }

  async addClinicalProtocolVersion(
    auth: AuthContext,
    protocolId: string,
    dto: CreateClinicalProtocolVersionDto,
    correlationId: string,
  ): Promise<ClinicalProtocolVersionView> {
    const orgId = this.requireOrg(auth);
    const effectiveFrom = assertValidCalendarDate(dto.effective_from, 'Tanggal efektif SOP');
    if (
      !dto.content_json ||
      Object.keys(dto.content_json).length === 0 ||
      !hasMeaningfulJsonValue(dto.content_json)
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi dokumen versi SOP (content_json) tidak boleh kosong.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<AddClinicalProtocolVersionQueryRow>(
        ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOLS_SQL,
        [protocolId, orgId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Protokol klinis tidak ditemukan.',
        });
      }

      // Pensiunkan versi aktif sebelumnya secara otomatis agar hanya 1 versi terbaru yang aktif
      await client.query(RETIRE_ACTIVE_PROTOCOL_VERSIONS_SQL, [orgId, protocolId]);

      const maxRes = await client.query<AddClinicalProtocolVersionQueryRow2>(
        ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, protocolId],
      );
      const nextVersion = (maxRes.rows[0]?.max_ver ?? 0) + 1;

      const ins = await client.query<ListClinicalProtocolsQueryRow2>(
        ADD_CLINICAL_PROTOCOL_VERSION_INSERT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, protocolId, nextVersion, JSON.stringify(dto.content_json), effectiveFrom],
      );
      const v = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.clinical_protocol_version.created',
        resourceType: 'ClinicalProtocolVersion',
        resourceId: v.id,
        correlationId,
        metadata: { clinical_protocol_id: protocolId, version_number: nextVersion },
      });
      return {
        ...v,
        effective_from: formatDateOnly(v.effective_from) ?? '',
        retired_at: formatDateOnly(v.retired_at),
        created_at: toIso(v.created_at),
      };
    });
  }

  // ===========================================================================
  // CLINICAL INCIDENTS & CORRECTIVE ACTIONS
  // ===========================================================================

  async listIncidentStaffOptions(auth: AuthContext): Promise<GovernanceStaffOption[]> {
    const { orgId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GovernanceStaffOption>(LIST_ACTIVE_STAFF_OPTIONS_SQL, [orgId]);
      return res.rows;
    });
  }

  async listIncidentPetOptions(auth: AuthContext, q?: string): Promise<GovernancePetOption[]> {
    const { orgId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const search = q?.trim() ? `%${q.trim()}%` : null;
      const res = await client.query<GovernancePetOption>(LIST_PET_OPTIONS_SQL, [orgId, search]);
      return res.rows;
    });
  }

  async listClinicalIncidents(
    auth: AuthContext,
    query: {
      q?: string;
      status?: string;
      severity?: string;
      incident_type?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<ClinicalIncidentView[] | EnvelopedPayload<ClinicalIncidentView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    const status = query.status?.trim();
    if (status && !INCIDENT_STATUSES.includes(status as (typeof INCIDENT_STATUSES)[number])) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status insiden tidak valid.',
      });
    }

    const severity = query.severity?.trim();
    if (severity && !SEVERITY_LEVELS.includes(severity as (typeof SEVERITY_LEVELS)[number])) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter tingkat dampak insiden tidak valid.',
      });
    }

    const incidentType = query.incident_type?.trim();
    if (incidentType && !INCIDENT_TYPES.includes(incidentType as (typeof INCIDENT_TYPES)[number])) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter kategori insiden tidak valid.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['ci.organization_id = $1', 'ci.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];

      if (status) {
        params.push(status);
        clauses.push(`ci.status = $${params.length}::"IncidentStatus"`);
      }
      if (severity) {
        params.push(severity);
        clauses.push(`ci.severity = $${params.length}::"SeverityLevel"`);
      }
      if (incidentType) {
        params.push(incidentType);
        clauses.push(`ci.incident_type = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(ci.description ILIKE $${idx} OR ci.incident_type ILIKE $${idx} OR COALESCE(p.name, '') ILIKE $${idx} OR COALESCE(rep_u.full_name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListClinicalIncidentsQueryRow>(
        client,
        buildListClinicalIncidentsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      if (rows.length === 0) return wrapOptionalPagination([], meta);

      const ids = rows.map((i) => i.id);
      const actRes = await client.query<ListClinicalIncidentsQueryRow2>(
        LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL,
        [orgId, ids],
      );

      const actsByInc = new Map<string, CorrectiveActionView[]>();
      for (const a of actRes.rows) {
        const list = actsByInc.get(a.clinical_incident_id) ?? [];
        list.push({
          ...a,
          due_date: formatDateOnly(a.due_date),
          completed_at: toIsoOrNull(a.completed_at),
          created_at: toIso(a.created_at),
        });
        actsByInc.set(a.clinical_incident_id, list);
      }

      const items = rows.map((i) => ({
        ...i,
        occurred_at: toIso(i.occurred_at),
        created_at: toIso(i.created_at),
        corrective_actions: actsByInc.get(i.id) ?? [],
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createClinicalIncident(
    auth: AuthContext,
    dto: CreateClinicalIncidentDto,
    correlationId: string,
  ): Promise<ClinicalIncidentView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const trimmedDescription = dto.description.trim();
    if (trimmedDescription.length < 5) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Kronologi insiden minimal 5 karakter.',
      });
    }
    const occurredAtIso = dto.occurred_at
      ? assertNotFutureTimestamp(dto.occurred_at, 'Waktu kejadian')
      : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (dto.pet_id) {
        const petRes = await client.query<{ id: string; name: string }>(SELECT_PET_IN_ORG_SQL, [
          orgId,
          dto.pet_id,
        ]);
        if (!petRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien hewan tidak ditemukan di organisasi ini.',
          });
        }
      }

      const ins = await client.query<{ id: string }>(
        CREATE_CLINICAL_INCIDENT_INSERT_CLINICAL_INCIDENTS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id ?? null,
          dto.incident_type,
          dto.severity,
          trimmedDescription,
          auth.userId,
          occurredAtIso,
        ],
      );
      const createdId = ins.rows[0]!.id;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.incident.reported',
        resourceType: 'ClinicalIncident',
        resourceId: createdId,
        correlationId,
        metadata: { incident_type: dto.incident_type, severity: dto.severity },
      });

      return this.hydrateClinicalIncident(client, orgId, branchId, createdId);
    });
  }

  async updateClinicalIncident(
    auth: AuthContext,
    incidentId: string,
    dto: UpdateClinicalIncidentDto,
    correlationId: string,
  ): Promise<ClinicalIncidentView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        pet_id: string | null;
        incident_type: string;
        severity: string;
        description: string;
        status: (typeof INCIDENT_STATUSES)[number];
        occurred_at: Date;
      }>(LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL, [incidentId, orgId, branchId]);
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }

      if (cur.status === 'CLOSED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Laporan insiden yang sudah Ditutup (CLOSED) tidak dapat diubah lagi.',
        });
      }

      const nextStatus = dto.status ?? cur.status;
      if (nextStatus !== cur.status) {
        const allowedNext = INCIDENT_STATUS_TRANSITIONS[cur.status] ?? [];
        if (!allowedNext.includes(nextStatus)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message: `Transisi status insiden dari ${cur.status} ke ${nextStatus} tidak diperbolehkan.`,
          });
        }
      }

      const nextDescription =
        dto.description !== undefined ? dto.description.trim() : cur.description;
      if (nextDescription.length < 5) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Kronologi insiden minimal 5 karakter.',
        });
      }

      const nextOccurredAt =
        dto.occurred_at !== undefined
          ? assertNotFutureTimestamp(dto.occurred_at, 'Waktu kejadian')
          : toIso(cur.occurred_at);

      const nextPetId = dto.pet_id !== undefined ? dto.pet_id : cur.pet_id;
      if (nextPetId) {
        const petRes = await client.query<{ id: string; name: string }>(SELECT_PET_IN_ORG_SQL, [
          orgId,
          nextPetId,
        ]);
        if (!petRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien hewan tidak ditemukan di organisasi ini.',
          });
        }
      }

      const nextType = dto.incident_type ?? cur.incident_type;
      const nextSeverity = dto.severity ?? cur.severity;

      await client.query(UPDATE_CLINICAL_INCIDENT_FULL_SQL, [
        incidentId,
        orgId,
        branchId,
        nextStatus,
        nextPetId,
        nextType,
        nextSeverity,
        nextDescription,
        nextOccurredAt,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.incident.updated',
        resourceType: 'ClinicalIncident',
        resourceId: incidentId,
        correlationId,
        metadata: { status: nextStatus, severity: nextSeverity },
      });

      return this.hydrateClinicalIncident(client, orgId, branchId, incidentId);
    });
  }

  async deleteClinicalIncident(
    auth: AuthContext,
    incidentId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{ id: string; status: string }>(
        LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL,
        [incidentId, orgId, branchId],
      );
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }
      if (cur.status !== 'REPORTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Hanya laporan insiden berstatus Dilaporkan (REPORTED) yang dapat dihapus.',
        });
      }

      const capaRes = await client.query<{ completed_cnt: number }>(COUNT_COMPLETED_CAPAS_SQL, [
        orgId,
        incidentId,
      ]);
      if (Number(capaRes.rows[0]?.completed_cnt ?? 0) > 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Laporan insiden yang sudah memiliki tindakan perbaikan selesai tidak dapat dihapus.',
        });
      }

      await client.query(DELETE_CAPAS_BY_INCIDENT_SQL, [orgId, incidentId]);
      await client.query(DELETE_CLINICAL_INCIDENT_SQL, [incidentId, orgId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.incident.deleted',
        resourceType: 'ClinicalIncident',
        resourceId: incidentId,
        correlationId,
      });

      return { deleted: true, id: incidentId };
    });
  }

  async addCorrectiveAction(
    auth: AuthContext,
    incidentId: string,
    dto: CreateCorrectiveActionDto,
    correlationId: string,
  ): Promise<CorrectiveActionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const trimmedPlan = dto.action_plan.trim();
    if (trimmedPlan.length < 3) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Rencana tindakan perbaikan (CAPA) minimal 3 karakter.',
      });
    }
    const dueDate = dto.due_date ? assertValidCalendarDate(dto.due_date, 'Batas waktu CAPA') : null;
    const ownerUserId = dto.owner_user_id ?? auth.userId;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const incRes = await client.query<{ id: string; status: string }>(
        LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL,
        [incidentId, orgId, branchId],
      );
      const inc = incRes.rows[0];
      if (!inc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }
      if (inc.status === 'CLOSED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Tidak dapat menambah tindakan perbaikan pada insiden yang sudah ditutup.',
        });
      }

      // Tutup celah lintas-tenant: pastikan penanggung jawab adalah staf aktif organisasi ini
      const memberRes = await client.query<{ user_id: string; full_name: string }>(
        SELECT_ACTIVE_MEMBER_USER_SQL,
        [orgId, ownerUserId],
      );
      const ownerMember = memberRes.rows[0];
      if (!ownerMember) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Penanggung jawab tindakan perbaikan harus merupakan staf aktif di organisasi ini.',
        });
      }

      const ins = await client.query<Omit<ListClinicalIncidentsQueryRow2, 'owner_name'>>(
        ADD_CORRECTIVE_ACTION_INSERT_CORRECTIVE_ACTIONS_SQL,
        [orgId, incidentId, trimmedPlan, ownerUserId, dueDate],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.corrective_action.created',
        resourceType: 'CorrectiveAction',
        resourceId: row.id,
        correlationId,
        metadata: { clinical_incident_id: incidentId, owner_user_id: ownerUserId },
      });
      return {
        ...row,
        owner_name: ownerMember.full_name,
        due_date: formatDateOnly(row.due_date),
        completed_at: toIsoOrNull(row.completed_at),
        created_at: toIso(row.created_at),
      };
    });
  }

  async updateCorrectiveAction(
    auth: AuthContext,
    incidentId: string,
    actionId: string,
    dto: UpdateCorrectiveActionDto,
    correlationId: string,
  ): Promise<CorrectiveActionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const incRes = await client.query<{ id: string; status: string }>(
        LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL,
        [incidentId, orgId, branchId],
      );
      const inc = incRes.rows[0];
      if (!inc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }
      if (inc.status === 'CLOSED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Tindakan perbaikan pada insiden yang sudah ditutup tidak dapat diubah.',
        });
      }

      const lockAct = await client.query<Omit<ListClinicalIncidentsQueryRow2, 'owner_name'>>(
        LOCK_CORRECTIVE_ACTION_FOR_UPDATE_SQL,
        [actionId, incidentId, orgId],
      );
      const cur = lockAct.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tindakan perbaikan (CAPA) tidak ditemukan.',
        });
      }

      const nextPlan = dto.action_plan !== undefined ? dto.action_plan.trim() : cur.action_plan;
      if (nextPlan.length < 3) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Rencana tindakan perbaikan (CAPA) minimal 3 karakter.',
        });
      }

      const nextOwnerId = dto.owner_user_id ?? cur.owner_user_id;
      const memberRes = await client.query<{ user_id: string; full_name: string }>(
        SELECT_ACTIVE_MEMBER_USER_SQL,
        [orgId, nextOwnerId],
      );
      const ownerMember = memberRes.rows[0];
      if (!ownerMember) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Penanggung jawab tindakan perbaikan harus merupakan staf aktif di organisasi ini.',
        });
      }

      const nextDueDate =
        dto.due_date !== undefined
          ? dto.due_date === null
            ? null
            : assertValidCalendarDate(dto.due_date, 'Batas waktu CAPA')
          : formatDateOnly(cur.due_date);

      const updRes = await client.query<Omit<ListClinicalIncidentsQueryRow2, 'owner_name'>>(
        UPDATE_CORRECTIVE_ACTION_SQL,
        [
          actionId,
          incidentId,
          orgId,
          nextPlan,
          nextOwnerId,
          nextDueDate,
          dto.completed === undefined ? null : dto.completed,
        ],
      );
      const row = updRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.corrective_action.updated',
        resourceType: 'CorrectiveAction',
        resourceId: actionId,
        correlationId,
        metadata: {
          clinical_incident_id: incidentId,
          completed: Boolean(row.completed_at),
        },
      });

      return {
        ...row,
        owner_name: ownerMember.full_name,
        due_date: formatDateOnly(row.due_date),
        completed_at: toIsoOrNull(row.completed_at),
        created_at: toIso(row.created_at),
      };
    });
  }

  async deleteCorrectiveAction(
    auth: AuthContext,
    incidentId: string,
    actionId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const incRes = await client.query<{ id: string; status: string }>(
        LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL,
        [incidentId, orgId, branchId],
      );
      const inc = incRes.rows[0];
      if (!inc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }
      if (inc.status === 'CLOSED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Tindakan perbaikan pada insiden yang sudah ditutup tidak dapat dihapus.',
        });
      }

      const lockAct = await client.query<{ id: string }>(LOCK_CORRECTIVE_ACTION_FOR_UPDATE_SQL, [
        actionId,
        incidentId,
        orgId,
      ]);
      if (!lockAct.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tindakan perbaikan (CAPA) tidak ditemukan.',
        });
      }

      await client.query(DELETE_CORRECTIVE_ACTION_SQL, [actionId, incidentId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.corrective_action.deleted',
        resourceType: 'CorrectiveAction',
        resourceId: actionId,
        correlationId,
        metadata: { clinical_incident_id: incidentId },
      });

      return { deleted: true, id: actionId };
    });
  }

  private async hydrateClinicalIncident(
    client: PoolClient,
    orgId: string,
    branchId: string,
    incidentId: string,
  ): Promise<ClinicalIncidentView> {
    const res = await client.query<ListClinicalIncidentsQueryRow>(
      SELECT_HYDRATED_CLINICAL_INCIDENT_SQL,
      [incidentId, orgId, branchId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Insiden klinis tidak ditemukan.',
      });
    }
    const actRes = await client.query<ListClinicalIncidentsQueryRow2>(
      LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL,
      [orgId, [incidentId]],
    );
    return {
      ...row,
      occurred_at: toIso(row.occurred_at),
      created_at: toIso(row.created_at),
      corrective_actions: actRes.rows.map((a) => ({
        ...a,
        due_date: formatDateOnly(a.due_date),
        completed_at: toIsoOrNull(a.completed_at),
        created_at: toIso(a.created_at),
      })),
    };
  }

  // ===========================================================================
  // MEDICAL ACCESS LOGS (REVOKE UPDATE, DELETE — append-only compliance ledger)
  // ===========================================================================

  private async resolveOrgTimezoneInTx(client: PoolClient, orgId: string): Promise<string> {
    const res = await client.query<{ timezone: string | null }>(SELECT_ORG_TIMEZONE_SQL, [orgId]);
    const candidate = res.rows[0]?.timezone?.trim() || 'Asia/Jakarta';
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: candidate });
      return candidate;
    } catch {
      return 'Asia/Jakarta';
    }
  }

  private buildMedicalAccessFilter(
    orgId: string,
    query: {
      pet_id?: string;
      actor_user_id?: string;
      branch_id?: string;
      resource_type?: string;
      access_action?: string;
      date_from?: string;
      date_to?: string;
      q?: string;
    },
    orgTimezone: string,
  ): { conditions: string[]; values: unknown[] } {
    const conditions: string[] = ['m.organization_id = $1'];
    const values: unknown[] = [orgId];

    if (query.pet_id) {
      values.push(query.pet_id);
      conditions.push(`m.pet_id = $${values.length}`);
    }
    if (query.actor_user_id) {
      values.push(query.actor_user_id);
      conditions.push(`m.actor_user_id = $${values.length}`);
    }
    if (query.branch_id) {
      values.push(query.branch_id);
      conditions.push(`m.branch_id = $${values.length}`);
    }

    const resourceType = query.resource_type?.trim();
    if (resourceType) {
      if (
        !MEDICAL_ACCESS_RESOURCE_TYPES.includes(
          resourceType as (typeof MEDICAL_ACCESS_RESOURCE_TYPES)[number],
        )
      ) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Filter jenis catatan medis (resource_type) tidak valid.',
        });
      }
      values.push(resourceType);
      conditions.push(`m.resource_type = $${values.length}`);
    }

    const accessAction = query.access_action?.trim();
    if (accessAction) {
      if (
        !MEDICAL_ACCESS_ACTIONS.includes(accessAction as (typeof MEDICAL_ACCESS_ACTIONS)[number])
      ) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Filter jenis aktivitas akses medis (access_action) tidak valid.',
        });
      }
      values.push(accessAction);
      conditions.push(`m.access_action = $${values.length}`);
    }

    const dateFrom = query.date_from?.trim()
      ? assertValidCalendarDate(query.date_from, 'Tanggal mulai (date_from)', HttpStatus.BAD_REQUEST)
      : null;
    const dateTo = query.date_to?.trim()
      ? assertValidCalendarDate(query.date_to, 'Tanggal akhir (date_to)', HttpStatus.BAD_REQUEST)
      : null;
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Tanggal mulai tidak boleh lebih besar dari tanggal akhir.',
      });
    }
    if (dateFrom) {
      values.push(`${dateFrom} 00:00:00`, orgTimezone);
      conditions.push(
        `m.accessed_at >= ($${values.length - 1}::timestamp AT TIME ZONE $${values.length})`,
      );
    }
    if (dateTo) {
      values.push(dateTo, orgTimezone);
      conditions.push(
        `m.accessed_at < (($${values.length - 1}::date + 1)::timestamp AT TIME ZONE $${values.length})`,
      );
    }

    if (query.q?.trim()) {
      values.push(`%${query.q.trim()}%`);
      const idx = values.length;
      conditions.push(
        `(COALESCE(u.full_name, '') ILIKE $${idx} OR COALESCE(p.name, '') ILIKE $${idx} OR COALESCE(b.name, '') ILIKE $${idx} OR m.resource_type ILIKE $${idx} OR m.access_action ILIKE $${idx} OR m.resource_id::text ILIKE $${idx} OR COALESCE(m.ip_address, '') ILIKE $${idx} OR COALESCE(m.correlation_id, '') ILIKE $${idx})`,
      );
    }

    return { conditions, values };
  }

  private mapMedicalAccessLog(r: ListMedicalAccessLogsQueryRow): MedicalAccessLogView {
    return {
      id: r.id,
      organization_id: r.organization_id,
      branch_id: r.branch_id,
      branch_name: r.branch_name,
      actor_user_id: r.actor_user_id,
      actor_name: r.actor_name,
      pet_id: r.pet_id,
      pet_name: r.pet_name,
      resource_type: r.resource_type,
      resource_id: r.resource_id,
      file_asset_id: r.file_asset_id,
      access_action: r.access_action,
      correlation_id: r.correlation_id,
      ip_address: r.ip_address,
      accessed_at: r.accessed_at.toISOString(),
    };
  }

  async listMedicalAccessLogs(
    auth: AuthContext,
    query: {
      pet_id?: string;
      actor_user_id?: string;
      branch_id?: string;
      resource_type?: string;
      access_action?: string;
      date_from?: string;
      date_to?: string;
      cursor?: string;
      limit?: string;
      q?: string;
      page?: string;
      page_size?: string;
    },
  ): Promise<MedicalAccessLogListPayload | EnvelopedPayload<MedicalAccessLogListPayload>> {
    const orgId = this.requireOrg(auth);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const orgTimezone = await this.resolveOrgTimezoneInTx(client, orgId);
      const { conditions, values } = this.buildMedicalAccessFilter(orgId, query, orgTimezone);
      if (pag.requested) {
        const { rows, meta } = await queryPaginatedRows<ListMedicalAccessLogsQueryRow>(
          client,
          buildListMedicalAccessLogsSql(conditions.join(' AND ')),
          values,
          query.page,
          query.page_size,
          { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 50 },
        );
        const items = rows.map((r) => this.mapMedicalAccessLog(r));
        return wrapOptionalPagination(
          {
            items,
            next_cursor: null,
            has_more: meta ? meta.page < meta.total_pages : false,
          },
          meta,
        );
      }

      const parsedLimit = query.limit ? Number(query.limit) : 50;
      const safeLimit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 50, 1), 100);
      const decodedCursor = decodeTimeCursor(query.cursor);
      if (decodedCursor) {
        values.push(decodedCursor.v, decodedCursor.id);
        conditions.push(
          `(m.accessed_at, m.id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
        );
      }

      values.push(safeLimit + 1);
      const res = await client.query<ListMedicalAccessLogsQueryRow>(
        `${buildListMedicalAccessLogsSql(conditions.join(' AND '))} LIMIT $${values.length}`,
        values,
      );
      const hasMore = res.rows.length > safeLimit;
      const items = (hasMore ? res.rows.slice(0, safeLimit) : res.rows).map((r) =>
        this.mapMedicalAccessLog(r),
      );
      const last = items[items.length - 1];
      const nextCursor = hasMore && last ? encodeTimeCursor(last.accessed_at, last.id) : null;
      return { items, next_cursor: nextCursor, has_more: hasMore };
    });
  }

  async exportMedicalAccessLogsCsv(
    auth: AuthContext,
    query: {
      pet_id?: string;
      actor_user_id?: string;
      branch_id?: string;
      resource_type?: string;
      access_action?: string;
      date_from?: string;
      date_to?: string;
      q?: string;
    },
    correlationId: string,
  ): Promise<{ filename: string; content: string }> {
    const orgId = this.requireOrg(auth);

    const { rows, orgTimezone } = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const resolvedTimezone = await this.resolveOrgTimezoneInTx(client, orgId);
      const { conditions, values } = this.buildMedicalAccessFilter(orgId, query, resolvedTimezone);
      const res = await client.query<ListMedicalAccessLogsQueryRow>(
        `${buildListMedicalAccessLogsSql(conditions.join(' AND '))} LIMIT 5000`,
        values,
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'governance.medical_access_logs.exported',
        resourceType: 'MedicalAccessLog',
        resourceId: orgId,
        correlationId,
        metadata: {
          exported_count: res.rows.length,
          date_from: query.date_from ?? null,
          date_to: query.date_to ?? null,
          resource_type: query.resource_type ?? null,
          access_action: query.access_action ?? null,
        },
      });

      return { rows: res.rows, orgTimezone: resolvedTimezone };
    });

    const headers = [
      'Waktu Akses (ISO)',
      'Nama Staf',
      'ID Staf',
      'Cabang',
      'Pasien Hewan',
      'ID Pasien',
      'Aktivitas',
      'Jenis Catatan',
      'ID Catatan',
      'ID Berkas Medis',
      'Alamat IP',
      'ID Korelasi',
    ];

    const lines: string[] = [headers.map((h) => escapeGovernanceCsvCell(h)).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.accessed_at.toISOString(),
          r.actor_name ?? '',
          r.actor_user_id,
          r.branch_name ?? '',
          r.pet_name ?? '',
          r.pet_id ?? '',
          r.access_action,
          r.resource_type,
          r.resource_id,
          r.file_asset_id ?? '',
          r.ip_address ?? '',
          r.correlation_id ?? '',
        ]
          .map((cell) => escapeGovernanceCsvCell(cell))
          .join(','),
      );
    }

    const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: orgTimezone }).format(new Date());
    return {
      filename: `riwayat-akses-medis-${stamp}.csv`,
      content: `\uFEFF${lines.join('\r\n')}`,
    };
  }
}
