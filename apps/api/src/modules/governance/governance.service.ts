import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  ApprovalDecisionDto,
  CreateApprovalRequestDto,
  CreateApprovalWorkflowDto,
  CreateClinicalIncidentDto,
  CreateClinicalProtocolDto,
  CreateClinicalProtocolVersionDto,
  CreateCorrectiveActionDto,
  UpdateClinicalIncidentDto,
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
  ListApprovalRequestsQueryRow,
  ListApprovalRequestsQueryRow2,
  ListApprovalWorkflowsQueryRow,
  ListApprovalWorkflowsQueryRow2,
  ListClinicalIncidentsQueryRow,
  ListClinicalIncidentsQueryRow2,
  ListClinicalProtocolsQueryRow,
  ListClinicalProtocolsQueryRow2,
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
  ADD_CORRECTIVE_ACTION_SELECT_CLINICAL_INCIDENTS_SQL,
  CREATE_APPROVAL_REQUEST_INSERT_APPROVAL_REQUESTS_SQL,
  CREATE_APPROVAL_REQUEST_SELECT_APPROVAL_WORKFLOWS_SQL,
  CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL,
  CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_WORKFLOWS_SQL,
  CREATE_CLINICAL_INCIDENT_INSERT_CLINICAL_INCIDENTS_SQL,
  CREATE_CLINICAL_PROTOCOL_INSERT_CLINICAL_PROTOCOLS_SQL,
  LIST_APPROVAL_REQUESTS_SELECT_APPROVAL_ACTIONS_SQL,
  LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL,
  LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_WORKFLOWS_SQL,
  LIST_CLINICAL_INCIDENTS_SELECT_CLINICAL_INCIDENTS_SQL,
  LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL,
  LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOLS_SQL,
  LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
  UPDATE_CLINICAL_INCIDENT_UPDATE_CLINICAL_INCIDENTS_SQL,
  buildListApprovalRequestsSELECTApprovalRequestsSql,
} from './governance.queries';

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

  // ===========================================================================
  // APPROVAL WORKFLOWS & REQUESTS
  // ===========================================================================

  async listApprovalWorkflows(auth: AuthContext): Promise<ApprovalWorkflowView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const wfRes = await client.query<ListApprovalWorkflowsQueryRow>(
        LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_WORKFLOWS_SQL,
        [orgId],
      );
      if (wfRes.rows.length === 0) return [];

      const wfIds = wfRes.rows.map((w) => w.id);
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
          min_amount_threshold: s.min_amount_threshold,
        });
        stepsByWf.set(s.approval_workflow_id, list);
      }

      return wfRes.rows.map((w) => ({
        ...w,
        steps: stepsByWf.get(w.id) ?? [],
        created_at: toIso(w.created_at),
      }));
    });
  }

  async createApprovalWorkflow(
    auth: AuthContext,
    dto: CreateApprovalWorkflowDto,
    correlationId: string,
  ): Promise<ApprovalWorkflowView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<ListApprovalWorkflowsQueryRow>(
        CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_WORKFLOWS_SQL,
        [orgId, dto.code.trim().toUpperCase(), dto.name.trim(), dto.target_type],
      );
      const wf = ins.rows[0]!;

      const steps: ApprovalStepView[] = [];
      for (const s of dto.steps) {
        const sIns = await client.query<CreateApprovalWorkflowQueryRow>(
          CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL,
          [orgId, wf.id, s.step_order, s.approver_role_id, s.min_amount_threshold ?? null],
        );
        steps.push(sIns.rows[0]!);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.approval_workflow.created',
        resourceType: 'ApprovalWorkflow',
        resourceId: wf.id,
        correlationId,
        metadata: { code: wf.code, target_type: wf.target_type },
      });

      return { ...wf, steps, created_at: toIso(wf.created_at) };
    });
  }

  async listApprovalRequests(
    auth: AuthContext,
    query: { status?: string; page?: string; page_size?: string },
  ): Promise<ApprovalRequestView[] | EnvelopedPayload<ApprovalRequestView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['ar.organization_id = $1'];
      const params: unknown[] = [orgId];
      if (query.status) {
        params.push(query.status);
        clauses.push(`ar.status = $${params.length}::"ApprovalStatus"`);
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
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

      return {
        ...row,
        workflow_name: wf.name,
        requested_at: toIso(row.requested_at),
        resolved_at: toIsoOrNull(row.resolved_at),
        actions: [],
      };
    });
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

      // Append-only approval_actions
      await client.query(ACT_ON_APPROVAL_INSERT_APPROVAL_ACTIONS_SQL, [
        orgId,
        requestId,
        cur.current_step_order,
        decision,
        dto.comment ?? null,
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
        metadata: { decision, next_status: nextStatus },
      });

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
    });
  }

  // ===========================================================================
  // CLINICAL PROTOCOLS (Dikonfigurasi Klinik — bukan hardcoded medis)
  // ===========================================================================

  async listClinicalProtocols(auth: AuthContext): Promise<ClinicalProtocolView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pRes = await client.query<ListClinicalProtocolsQueryRow>(
        LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOLS_SQL,
        [orgId],
      );
      if (pRes.rows.length === 0) return [];

      const ids = pRes.rows.map((p) => p.id);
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

      return pRes.rows.map((p) => ({
        ...p,
        versions: versionsByProto.get(p.id) ?? [],
        created_at: toIso(p.created_at),
      }));
    });
  }

  async createClinicalProtocol(
    auth: AuthContext,
    dto: CreateClinicalProtocolDto,
    correlationId: string,
  ): Promise<ClinicalProtocolView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<ListClinicalProtocolsQueryRow>(
        CREATE_CLINICAL_PROTOCOL_INSERT_CLINICAL_PROTOCOLS_SQL,
        [orgId, dto.code.trim().toUpperCase(), dto.title.trim(), dto.category],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'governance.clinical_protocol.created',
        resourceType: 'ClinicalProtocol',
        resourceId: row.id,
        correlationId,
      });
      return { ...row, versions: [], created_at: toIso(row.created_at) };
    });
  }

  async addClinicalProtocolVersion(
    auth: AuthContext,
    protocolId: string,
    dto: CreateClinicalProtocolVersionDto,
    correlationId: string,
  ): Promise<ClinicalProtocolVersionView> {
    const orgId = this.requireOrg(auth);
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

      const maxRes = await client.query<AddClinicalProtocolVersionQueryRow2>(
        ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, protocolId],
      );
      const nextVersion = (maxRes.rows[0]?.max_ver ?? 0) + 1;

      const ins = await client.query<ListClinicalProtocolsQueryRow2>(
        ADD_CLINICAL_PROTOCOL_VERSION_INSERT_CLINICAL_PROTOCOL_VERSIONS_SQL,
        [orgId, protocolId, nextVersion, JSON.stringify(dto.content_json), dto.effective_from],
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

  async listClinicalIncidents(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<ClinicalIncidentView[] | EnvelopedPayload<ClinicalIncidentView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListClinicalIncidentsQueryRow>(
        client,
        LIST_CLINICAL_INCIDENTS_SELECT_CLINICAL_INCIDENTS_SQL,
        [orgId, branchId],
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<ListClinicalIncidentsQueryRow>(
        CREATE_CLINICAL_INCIDENT_INSERT_CLINICAL_INCIDENTS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id ?? null,
          dto.incident_type,
          dto.severity,
          dto.description,
          auth.userId,
          dto.occurred_at ?? null,
        ],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.incident.reported',
        resourceType: 'ClinicalIncident',
        resourceId: row.id,
        correlationId,
        metadata: { incident_type: dto.incident_type, severity: dto.severity },
      });
      return {
        ...row,
        occurred_at: toIso(row.occurred_at),
        created_at: toIso(row.created_at),
        corrective_actions: [],
      };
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
      const upd = await client.query<ListClinicalIncidentsQueryRow>(
        UPDATE_CLINICAL_INCIDENT_UPDATE_CLINICAL_INCIDENTS_SQL,
        [dto.status, incidentId, orgId, branchId],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'governance.incident.updated',
        resourceType: 'ClinicalIncident',
        resourceId: row.id,
        correlationId,
        metadata: { status: dto.status },
      });
      return {
        ...row,
        occurred_at: toIso(row.occurred_at),
        created_at: toIso(row.created_at),
        corrective_actions: [],
      };
    });
  }

  async addCorrectiveAction(
    auth: AuthContext,
    incidentId: string,
    dto: CreateCorrectiveActionDto,
    correlationId: string,
  ): Promise<CorrectiveActionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<AddClinicalProtocolVersionQueryRow>(
        ADD_CORRECTIVE_ACTION_SELECT_CLINICAL_INCIDENTS_SQL,
        [incidentId, orgId, branchId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Insiden klinis tidak ditemukan.',
        });
      }

      const ins = await client.query<ListClinicalIncidentsQueryRow2>(
        ADD_CORRECTIVE_ACTION_INSERT_CORRECTIVE_ACTIONS_SQL,
        [
          orgId,
          incidentId,
          dto.action_plan,
          dto.owner_user_id ?? auth.userId,
          dto.due_date ?? null,
        ],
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
        metadata: { clinical_incident_id: incidentId },
      });
      return {
        ...row,
        due_date: formatDateOnly(row.due_date),
        completed_at: toIsoOrNull(row.completed_at),
        created_at: toIso(row.created_at),
      };
    });
  }

  // ===========================================================================
  // MEDICAL ACCESS LOGS (delegasi ke AuditService)
  // ===========================================================================

  async listMedicalAccessLogs(
    auth: AuthContext,
    query: {
      pet_id?: string;
      actor_user_id?: string;
      resource_type?: string;
      cursor?: string;
      limit?: string;
    },
  ) {
    const orgId = this.requireOrg(auth);
    const parsedLimit = query.limit ? Number(query.limit) : 50;
    return this.audit.listMedicalAccessLogs({
      organizationId: orgId,
      petId: query.pet_id,
      actorUserId: query.actor_user_id,
      resourceType: query.resource_type,
      cursor: query.cursor,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 50,
    });
  }
}
