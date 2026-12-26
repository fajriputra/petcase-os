import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { sha256Hex } from '../../common/security/crypto.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import type {
  AddEncounterDiagnosisDto,
  AddObservationDto,
  AddProcedureExecutionDto,
  CreateAmendmentDto,
  CreateConsentDto,
  CreateDischargeSummaryDto,
  CreateEncounterDto,
  CreateReferralDto,
  CreateTreatmentPlanDto,
  CreateVaccinationDto,
  FinalizeEncounterDto,
  ListEncountersQueryDto,
  SignConsentDto,
  SubmitReviewDto,
  UpdateEncounterDraftDto,
  UpdateTreatmentPlanDto,
  VoidEncounterDto,
} from './clinical.dto';
import type {
  AddAmendmentQueryRow,
  AddAmendmentQueryRow2,
  AddDiagnosisQueryRow,
  AddDiagnosisQueryRow2,
  AddObservationQueryRow,
  AddProcedureExecutionQueryRow,
  ConsentView,
  CreateDischargeSummaryQueryRow,
  CreateEncounterQueryRow,
  CreateEncounterQueryRow2,
  CreateReferralQueryRow,
  CreateTreatmentPlanQueryRow,
  CreateTreatmentPlanQueryRow2,
  CreateTreatmentPlanQueryRow3,
  CreateVaccinationQueryRow,
  DischargeSummaryView,
  EncounterAttachmentView,
  EncounterDetailView,
  EncounterDiagnosisView,
  EncounterSummaryView,
  GetConsentByIdQueryRow,
  GetConsentByIdQueryRow2,
  ListEncountersQueryRow,
  LoadEncounterDetailInTxQueryRow,
  LoadEncounterDetailInTxQueryRow2,
  LoadEncounterDetailInTxQueryRow3,
  LoadEncounterDetailInTxQueryRow4,
  LoadEncounterDetailInTxQueryRow5,
  LockMutableEncounterInTxQueryRow,
  MedicalAmendmentView,
  ObservationView,
  ProcedureExecutionView,
  ReferralView,
  SignConsentQueryRow,
  TreatmentPlanItemView,
  TreatmentPlanView,
  UpdateTreatmentPlanQueryRow,
  VaccinationCreatedView,
  VoidEncounterQueryRow,
} from './clinical.types';
import {
  ADD_AMENDMENT_INSERT_MEDICAL_AMENDMENTS_SQL,
  ADD_AMENDMENT_SELECT_ENCOUNTERS_SQL,
  ADD_AMENDMENT_UPDATE_ENCOUNTERS_SQL,
  ADD_DIAGNOSIS_INSERT_ENCOUNTER_DIAGNOSES_SQL,
  ADD_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
  ADD_OBSERVATION_INSERT_OBSERVATIONS_SQL,
  ADD_PROCEDURE_EXECUTION_INSERT_PROCEDURE_EXECUTIONS_SQL,
  CREATE_CONSENT_INSERT_CONSENTS_SQL,
  CREATE_DISCHARGE_SUMMARY_INSERT_DISCHARGE_SUMMARIES_SQL,
  CREATE_ENCOUNTER_INSERT_ENCOUNTERS_SQL,
  CREATE_ENCOUNTER_SELECT_APPOINTMENTS_SQL,
  CREATE_ENCOUNTER_SELECT_PETS_SQL,
  CREATE_REFERRAL_INSERT_REFERRALS_SQL,
  CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLANS_SQL,
  CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLAN_ITEMS_SQL,
  CREATE_TREATMENT_PLAN_UPDATE_TREATMENT_PLANS_SQL,
  CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL,
  FINALIZE_ENCOUNTER_UPDATE_ENCOUNTERS_SQL,
  FINALIZE_ENCOUNTER_UPDATE_FILE_ASSETS_SQL,
  GET_CONSENT_BY_ID_SELECT_CONSENTS_SQL,
  GET_CONSENT_BY_ID_SELECT_CONSENT_SIGNATURES_SQL,
  GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL,
  GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTERS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTER_DIAGNOSES_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_FILE_ASSETS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_MEDICAL_AMENDMENTS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_OBSERVATIONS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_PROCEDURE_EXECUTIONS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLANS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLAN_ITEMS_SQL,
  LOCK_MUTABLE_ENCOUNTER_IN_TX_SELECT_ENCOUNTERS_SQL,
  SIGN_CONSENT_INSERT_CONSENT_SIGNATURES_SQL,
  SIGN_CONSENT_SELECT_CONSENTS_SQL,
  SIGN_CONSENT_UPDATE_CONSENTS_SQL,
  SUBMIT_REVIEW_UPDATE_ENCOUNTERS_SQL,
  VOID_ENCOUNTER_SELECT_ENCOUNTERS_SQL,
  VOID_ENCOUNTER_UPDATE_ENCOUNTERS_SQL,
  buildCountEncountersSql,
  buildListEncountersSELECTEncountersSql,
  buildUpdateDraftUPDATEEncountersSql,
  buildUpdateTreatmentPlanUPDATETreatmentPlansSql,
} from './clinical.queries';

@Injectable()
export class ClinicalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly autoNotify: AutoNotificationService,
    private readonly calendarSync: CalendarSyncService,
  ) {}

  async listEncounters(
    auth: AuthContext,
    query: ListEncountersQueryDto,
    petIdOverride?: string,
  ): Promise<
    { items: EncounterSummaryView[] } | EnvelopedPayload<{ items: EncounterSummaryView[] }>
  > {
    const orgId = auth.organizationId as string;
    const branchFilter = petIdOverride ? null : auth.activeBranchId;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['e.organization_id = $1'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (branchFilter) {
        conditions.push(`e.branch_id = $${idx++}`);
        params.push(branchFilter);
      }
      if (petIdOverride ?? query.pet_id) {
        conditions.push(`e.pet_id = $${idx++}`);
        params.push(petIdOverride ?? query.pet_id);
      }
      if (query.status) {
        conditions.push(`e.status = $${idx++}::"EncounterStatus"`);
        params.push(query.status);
      }
      if (query.author_user_id) {
        conditions.push(`e.author_user_id = $${idx++}`);
        params.push(query.author_user_id);
      }
      if (query.from) {
        conditions.push(`e.occurred_at >= $${idx++}::timestamptz`);
        params.push(query.from);
      }
      if (query.to) {
        conditions.push(`e.occurred_at <= $${idx++}::timestamptz`);
        params.push(query.to);
      }
      if (query.q?.trim()) {
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR COALESCE(e.chief_complaint, '') ILIKE $${idx} OR COALESCE(u.full_name, '') ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      if (petIdOverride) {
        await this.audit.recordMedicalAccessInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          petId: petIdOverride,
          resourceType: 'PATIENT_TIMELINE',
          resourceId: petIdOverride,
          accessAction: 'VIEW',
        });
      }

      const mapRow = (r: ListEncountersQueryRow): EncounterSummaryView => ({
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        branch_name: r.branch_name,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        species_name: r.species_name,
        owner_name: r.owner_name,
        appointment_id: r.appointment_id,
        admission_id: r.admission_id,
        status: r.status,
        occurred_at: r.occurred_at.toISOString(),
        chief_complaint: r.chief_complaint,
        author_user_id: r.author_user_id,
        author_name: r.author_name,
        finalized_at: r.finalized_at ? r.finalized_at.toISOString() : null,
        finalized_by_user_id: r.finalized_by_user_id,
        attestation_confirmed: r.attestation_confirmed,
        voided_at: r.voided_at ? r.voided_at.toISOString() : null,
        void_reason: r.void_reason,
        is_shared_with_customer: r.is_shared_with_customer,
        version: r.version,
        created_at: r.created_at.toISOString(),
        updated_at: r.updated_at.toISOString(),
      });

      const whereClause = conditions.join(' AND ');
      if (pag.requested) {
        const countRes = await client.query<{ total: number }>(
          buildCountEncountersSql(whereClause),
          params,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
        const safePage = Math.min(pag.page, totalPages);
        const safeOffset = (safePage - 1) * pag.pageSize;

        const res = await client.query<ListEncountersQueryRow>(
          buildListEncountersSELECTEncountersSql(whereClause, `LIMIT $${idx} OFFSET $${idx + 1}`),
          [...params, pag.pageSize, safeOffset],
        );
        return envelopedPaginated({ items: res.rows.map(mapRow) }, safePage, pag.pageSize, total);
      }

      const res = await client.query<ListEncountersQueryRow>(
        buildListEncountersSELECTEncountersSql(whereClause),
        params,
      );

      return { items: res.rows.map(mapRow) };
    });
  }

  async createEncounter(
    auth: AuthContext,
    dto: CreateEncounterDto,
    correlationId?: string,
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const encounterId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateEncounterQueryRow>(CREATE_ENCOUNTER_SELECT_PETS_SQL, [
        dto.pet_id,
        orgId,
      ]);
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      if (dto.appointment_id) {
        const apptRes = await client.query<CreateEncounterQueryRow2>(
          CREATE_ENCOUNTER_SELECT_APPOINTMENTS_SQL,
          [dto.appointment_id, orgId],
        );
        if (!apptRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Janji temu tertaut tidak ditemukan.',
          });
        }
        if (apptRes.rows[0].branch_id !== branchId) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message: 'Janji temu tertaut milik cabang lain.',
          });
        }
      }

      const res = await client.query<CreateEncounterQueryRow>(
        CREATE_ENCOUNTER_INSERT_ENCOUNTERS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          dto.appointment_id ?? null,
          dto.admission_id ?? null,
          dto.occurred_at ?? null,
          dto.chief_complaint?.trim() ?? null,
          auth.userId,
        ],
      );
      const id = res.rows[0]!.id;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.created',
        resourceType: 'ENCOUNTER',
        resourceId: id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: dto.pet_id },
      });

      return id;
    });

    return this.getEncounterById(auth, encounterId, { correlationId });
  }

  async getEncounterById(
    auth: AuthContext,
    encounterId: string,
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;

    const detail = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const loaded = await this.loadEncounterDetailInTx(client, orgId, encounterId);
      if (!loaded) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'encounter.read',
          resourceType: 'ENCOUNTER',
          resourceId: encounterId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId: meta?.correlationId,
        });
        return null;
      }

      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? loaded.branch_id,
        actorUserId: auth.userId,
        petId: loaded.pet_id,
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        accessAction: 'VIEW',
        correlationId: meta?.correlationId,
        ipAddress: meta?.ipAddress,
      });

      return loaded;
    });

    if (!detail) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kunjungan klinis tidak ditemukan.',
      });
    }
    return detail;
  }

  async updateDraft(
    auth: AuthContext,
    encounterId: string,
    dto: UpdateEncounterDraftDto,
    correlationId?: string,
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const enc = await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.draft.update',
        correlationId,
        dto.version,
      );

      const nextStatus = enc.status === 'DRAFT' ? 'IN_PROGRESS' : enc.status;
      const sets: string[] = [
        `status = '${nextStatus}'::"EncounterStatus"`,
        'version = version + 1',
        'updated_at = NOW()',
      ];
      const vals: unknown[] = [encounterId, orgId];
      let idx = 3;

      if (dto.chief_complaint !== undefined) {
        sets.push(`chief_complaint = $${idx++}`);
        vals.push(dto.chief_complaint ? dto.chief_complaint.trim() : null);
      }
      if (dto.subjective !== undefined) {
        sets.push(`subjective = $${idx++}`);
        vals.push(dto.subjective);
      }
      if (dto.objective !== undefined) {
        sets.push(`objective = $${idx++}`);
        vals.push(dto.objective);
      }
      if (dto.assessment !== undefined) {
        sets.push(`assessment = $${idx++}`);
        vals.push(dto.assessment);
      }
      if (dto.plan !== undefined) {
        sets.push(`plan = $${idx++}`);
        vals.push(dto.plan);
      }
      if (dto.is_shared_with_customer !== undefined) {
        sets.push(`is_shared_with_customer = $${idx++}`);
        vals.push(dto.is_shared_with_customer);
      }

      await client.query(buildUpdateDraftUPDATEEncountersSql(sets.join(', ')), vals);
    });

    return this.getEncounterById(auth, encounterId, { correlationId });
  }

  async addObservation(
    auth: AuthContext,
    encounterId: string,
    dto: AddObservationDto,
    correlationId?: string,
  ): Promise<ObservationView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.observation.add',
        correlationId,
      );

      const res = await client.query<AddObservationQueryRow>(
        ADD_OBSERVATION_INSERT_OBSERVATIONS_SQL,
        [
          orgId,
          encounterId,
          dto.observation_type_id ?? null,
          dto.code.trim(),
          dto.display_name.trim(),
          dto.value ?? null,
          dto.value_text?.trim() ?? null,
          dto.unit?.trim() ?? null,
          dto.provenance ?? 'CLINICIAN_VERIFIED',
          dto.observed_at ?? null,
          auth.userId,
        ],
      );
      const r = res.rows[0]!;
      return {
        id: r.id,
        observation_type_id: r.observation_type_id,
        code: r.code,
        display_name: r.display_name,
        value: r.value,
        value_text: r.value_text,
        unit: r.unit,
        provenance: r.provenance,
        observed_at: r.observed_at.toISOString(),
        recorded_by: r.recorded_by,
      };
    });
  }

  async addDiagnosis(
    auth: AuthContext,
    encounterId: string,
    dto: AddEncounterDiagnosisDto,
    correlationId?: string,
  ): Promise<EncounterDiagnosisView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.diagnosis.add',
        correlationId,
      );

      const catRes = await client.query<AddDiagnosisQueryRow>(
        ADD_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
        [dto.diagnosis_id, orgId],
      );
      const diag = catRes.rows[0];
      if (!diag) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Katalog diagnosis tidak ditemukan.',
        });
      }

      const res = await client.query<AddDiagnosisQueryRow2>(
        ADD_DIAGNOSIS_INSERT_ENCOUNTER_DIAGNOSES_SQL,
        [
          orgId,
          encounterId,
          dto.diagnosis_id,
          dto.certainty ?? 'WORKING',
          dto.is_primary ?? false,
          dto.notes?.trim() ?? null,
        ],
      );
      const row = res.rows[0]!;
      return {
        id: row.id,
        diagnosis_id: diag.id,
        code: diag.code,
        display_name: diag.display_name,
        certainty: row.certainty,
        is_primary: row.is_primary,
        notes: row.notes,
        created_at: row.created_at.toISOString(),
      };
    });
  }

  async createTreatmentPlan(
    auth: AuthContext,
    encounterId: string,
    dto: CreateTreatmentPlanDto,
    correlationId?: string,
  ): Promise<TreatmentPlanView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.treatment_plan.create',
        correlationId,
      );

      const planRes = await client.query<CreateTreatmentPlanQueryRow>(
        CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLANS_SQL,
        [
          orgId,
          encounterId,
          dto.title.trim(),
          dto.notes?.trim() ?? null,
          dto.currency_code?.trim().toUpperCase() ?? 'IDR',
        ],
      );
      const plan = planRes.rows[0]!;

      const items: TreatmentPlanItemView[] = [];
      for (const item of dto.items ?? []) {
        const iRes = await client.query<CreateTreatmentPlanQueryRow2>(
          CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLAN_ITEMS_SQL,
          [
            orgId,
            plan.id,
            item.procedure_id ?? null,
            item.description.trim(),
            item.quantity ?? '1',
            item.estimated_price ?? '0',
          ],
        );
        if (iRes.rows[0]) items.push(iRes.rows[0]);
      }

      // Hitung total menggunakan NUMERIC PostgreSQL (nol floating point)
      const totalRes = await client.query<CreateTreatmentPlanQueryRow3>(
        CREATE_TREATMENT_PLAN_UPDATE_TREATMENT_PLANS_SQL,
        [orgId, plan.id],
      );

      return {
        id: plan.id,
        title: plan.title,
        status: plan.status,
        notes: plan.notes,
        estimated_total: totalRes.rows[0]?.estimated_total ?? '0.0000',
        currency_code: plan.currency_code,
        items,
        created_at: plan.created_at.toISOString(),
      };
    });
  }

  async updateTreatmentPlan(
    auth: AuthContext,
    encounterId: string,
    planId: string,
    dto: UpdateTreatmentPlanDto,
    correlationId?: string,
  ): Promise<{ id: string; status: string; notes: string | null }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.treatment_plan.update',
        correlationId,
      );

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [planId, encounterId, orgId];
      let idx = 4;

      if (dto.status !== undefined) {
        sets.push(`status = $${idx++}::"TreatmentPlanStatus"`);
        vals.push(dto.status);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes);
      }

      const res = await client.query<UpdateTreatmentPlanQueryRow>(
        buildUpdateTreatmentPlanUPDATETreatmentPlansSql(sets.join(', ')),
        vals,
      );
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Rencana perawatan tidak ditemukan.',
        });
      }
      return res.rows[0];
    });
  }

  async addProcedureExecution(
    auth: AuthContext,
    encounterId: string,
    dto: AddProcedureExecutionDto,
    correlationId?: string,
  ): Promise<ProcedureExecutionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.procedure.add',
        correlationId,
      );

      const res = await client.query<AddProcedureExecutionQueryRow>(
        ADD_PROCEDURE_EXECUTION_INSERT_PROCEDURE_EXECUTIONS_SQL,
        [
          orgId,
          encounterId,
          dto.procedure_id ?? null,
          dto.code?.trim() ?? null,
          dto.name.trim(),
          dto.notes?.trim() ?? null,
          dto.performed_at ?? null,
          auth.userId,
        ],
      );
      const r = res.rows[0]!;
      return {
        id: r.id,
        procedure_id: r.procedure_id,
        code: r.code,
        name: r.name,
        notes: r.notes,
        performed_at: r.performed_at ? r.performed_at.toISOString() : null,
        performed_by: r.performed_by,
        created_at: r.created_at.toISOString(),
      };
    });
  }

  async submitReview(
    auth: AuthContext,
    encounterId: string,
    dto: SubmitReviewDto,
    correlationId?: string,
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const enc = await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.submit_review',
        correlationId,
        dto.version,
      );

      if (enc.status !== 'DRAFT' && enc.status !== 'IN_PROGRESS') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Encounter berstatus ${enc.status} tidak dapat diajukan tinjauan.`,
        });
      }

      await client.query(SUBMIT_REVIEW_UPDATE_ENCOUNTERS_SQL, [encounterId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.submitted_review',
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        outcome: 'SUCCESS',
        correlationId,
      });
    });

    return this.getEncounterById(auth, encounterId, { correlationId });
  }

  async finalizeEncounter(
    auth: AuthContext,
    encounterId: string,
    dto: FinalizeEncounterDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    if (dto.attestation !== true) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'ATTESTATION_REQUIRED',
        message: 'Atestasi eksplisit (attestation: true) wajib sebelum memfinalisasi rekam medis.',
      });
    }

    let clinicalEmail: { to: string; subject: string; heading: string; body: string } | null = null;
    const res = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<EncounterDetailView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/encounters/${encounterId}/finalize`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const enc = await this.lockMutableEncounterInTx(
            client,
            orgId,
            branchId,
            encounterId,
            auth,
            'encounter.finalize',
            correlationId,
            dto.version,
          );

          await client.query(FINALIZE_ENCOUNTER_UPDATE_ENCOUNTERS_SQL, [
            encounterId,
            orgId,
            auth.userId,
            dto.finalization_note?.trim() ?? null,
          ]);

          // Kunci seluruh FileAsset tertaut pada Encounter ini (ADR-0005 & ADR-0007)
          await client.query(FINALIZE_ENCOUNTER_UPDATE_FILE_ASSETS_SQL, [orgId, encounterId]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'encounter.finalized',
            resourceType: 'ENCOUNTER',
            resourceId: encounterId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { pet_id: enc.pet_id },
          });

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Encounter',
            aggregateId: encounterId,
            eventType: 'encounter.finalized',
            correlationId,
            payload: {
              encounter_id: encounterId,
              pet_id: enc.pet_id,
              branch_id: branchId,
              finalized_by_user_id: auth.userId,
            },
          });

          const ownerContact = await this.autoNotify.findPetPrimaryOwnerContactInTx(client, {
            organizationId: orgId,
            petId: enc.pet_id,
            branchId,
          });
          if (ownerContact) {
            const petLabel = ownerContact.pet_name ?? 'anabul Anda';
            const branchLabel = ownerContact.branch_name ?? 'klinik kami';
            const msg = `Halo ${ownerContact.customer_name ?? 'Pemilik Anabul'}, kunjungan pemeriksaan klinis untuk ${petLabel} di ${branchLabel} telah selesai. Ringkasan kunjungan dan instruksi perawatan dapat dilihat di Portal Anabul Pawsnora.`;
            if (ownerContact.customer_phone) {
              await this.autoNotify.enqueueWhatsappInTx(client, {
                organizationId: orgId,
                recipientCustomerId: ownerContact.customer_id,
                recipientPhone: ownerContact.customer_phone,
                subject: `Ringkasan Kunjungan ${petLabel}`,
                body: msg,
                idempotencyKey: `auto:clinical-finalized:${encounterId}`,
              });
            }
            if (ownerContact.customer_email) {
              clinicalEmail = {
                to: ownerContact.customer_email,
                subject: `Ringkasan Kunjungan Klinis ${petLabel} — ${branchLabel}`,
                heading: `Ringkasan pemeriksaan ${petLabel} sudah tersedia`,
                body: msg,
              };
            }
          }

          const loaded = await this.loadEncounterDetailInTx(client, orgId, encounterId);
          return loaded!;
        },
      });
    });

    if (clinicalEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(clinicalEmail);
    }

    return res.body;
  }

  async voidEncounter(
    auth: AuthContext,
    encounterId: string,
    dto: VoidEncounterDto,
    correlationId?: string,
  ): Promise<EncounterDetailView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<VoidEncounterQueryRow>(VOID_ENCOUNTER_SELECT_ENCOUNTERS_SQL, [
        encounterId,
        orgId,
      ]);
      const enc = res.rows[0];
      if (!enc) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'encounter.void',
          resourceType: 'ENCOUNTER',
          resourceId: encounterId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kunjungan klinis tidak ditemukan.',
        });
      }
      if (enc.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Kunjungan klinis ini milik cabang lain.',
        });
      }
      if (enc.status === 'FINALIZED' || enc.status === 'AMENDED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'VOID_NOT_ALLOWED_POST_FINALIZATION',
          message:
            'Rekam medis yang sudah difinalisasi tidak boleh di-void. Gunakan amandemen medis (ENTERED_IN_ERROR / CORRECTION).',
        });
      }
      if (enc.status === 'VOIDED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Kunjungan klinis sudah berstatus VOIDED.',
        });
      }
      if (enc.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi encounter sudah berubah. Muat ulang sebelum melakukan void.',
        });
      }

      await client.query(VOID_ENCOUNTER_UPDATE_ENCOUNTERS_SQL, [
        encounterId,
        orgId,
        auth.userId,
        dto.void_reason.trim(),
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.voided',
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        outcome: 'SUCCESS',
        reason: dto.void_reason.trim(),
        correlationId,
      });
    });

    return this.getEncounterById(auth, encounterId, { correlationId });
  }

  async addAmendment(
    auth: AuthContext,
    encounterId: string,
    dto: CreateAmendmentDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<MedicalAmendmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const res = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<MedicalAmendmentView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/encounters/${encounterId}/amendments`,
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          const encRes = await client.query<AddAmendmentQueryRow>(
            ADD_AMENDMENT_SELECT_ENCOUNTERS_SQL,
            [encounterId, orgId],
          );
          const enc = encRes.rows[0];
          if (!enc) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Kunjungan klinis tidak ditemukan.',
            });
          }
          if (enc.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Kunjungan klinis ini milik cabang lain.',
            });
          }
          if (enc.status !== 'FINALIZED' && enc.status !== 'AMENDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message:
                'Amandemen medis hanya dapat ditambahkan pada rekam medis yang sudah difinalisasi.',
            });
          }

          let prevSnapshot: Record<string, unknown> | null = null;
          if (dto.target_section === 'SUBJECTIVE') prevSnapshot = { subjective: enc.subjective };
          else if (dto.target_section === 'OBJECTIVE') prevSnapshot = { objective: enc.objective };
          else if (dto.target_section === 'ASSESSMENT')
            prevSnapshot = { assessment: enc.assessment };
          else if (dto.target_section === 'PLAN') prevSnapshot = { plan: enc.plan };

          const ins = await client.query<AddAmendmentQueryRow2>(
            ADD_AMENDMENT_INSERT_MEDICAL_AMENDMENTS_SQL,
            [
              orgId,
              encounterId,
              dto.amendment_type,
              dto.target_section ?? null,
              dto.target_record_id ?? null,
              prevSnapshot ? JSON.stringify(prevSnapshot) : null,
              dto.amended_content.trim(),
              dto.reason.trim(),
              auth.userId,
            ],
          );
          const row = ins.rows[0]!;

          await client.query(ADD_AMENDMENT_UPDATE_ENCOUNTERS_SQL, [encounterId, orgId]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'encounter.amended',
            resourceType: 'ENCOUNTER',
            resourceId: encounterId,
            outcome: 'SUCCESS',
            reason: dto.reason.trim(),
            correlationId,
            metadata: { amendment_id: row.id, amendment_type: row.amendment_type },
          });

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Encounter',
            aggregateId: encounterId,
            eventType: 'encounter.amended',
            correlationId,
            payload: {
              encounter_id: encounterId,
              amendment_id: row.id,
              amendment_type: row.amendment_type,
              pet_id: enc.pet_id,
            },
          });

          return {
            id: row.id,
            amendment_type: row.amendment_type,
            target_section: row.target_section,
            target_record_id: row.target_record_id,
            previous_value_snapshot: row.previous_value_snapshot,
            amended_content: row.amended_content,
            reason: row.reason,
            author_user_id: row.author_user_id,
            author_name: null,
            created_at: row.created_at.toISOString(),
          };
        },
      });
    });

    return res.body;
  }

  async createVaccination(
    auth: AuthContext,
    dto: CreateVaccinationDto,
    correlationId?: string,
  ): Promise<VaccinationCreatedView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateEncounterQueryRow>(CREATE_ENCOUNTER_SELECT_PETS_SQL, [
        dto.pet_id,
        orgId,
      ]);
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      const res = await client.query<CreateVaccinationQueryRow>(
        CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          dto.encounter_id ?? null,
          dto.product_variant_id ?? null,
          dto.product_batch_id ?? null,
          dto.vaccine_name.trim(),
          dto.manufacturer?.trim() ?? null,
          dto.batch_number?.trim() ?? null,
          dto.dose_description?.trim() ?? null,
          dto.administered_at ?? null,
          dto.next_due_date ? dto.next_due_date.slice(0, 10) : null,
          auth.userId,
          dto.provenance ?? 'CLINICIAN_VERIFIED',
          dto.notes?.trim() ?? null,
        ],
      );
      const r = res.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'vaccination.recorded',
        resourceType: 'VACCINATION',
        resourceId: r.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: dto.pet_id, vaccine_name: r.vaccine_name },
      });

      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        pet_id: r.pet_id,
        encounter_id: r.encounter_id,
        vaccine_name: r.vaccine_name,
        manufacturer: r.manufacturer,
        batch_number: r.batch_number,
        dose_description: r.dose_description,
        administered_at: r.administered_at.toISOString(),
        next_due_date: formatDateOnly(r.next_due_date),
        provenance: r.provenance,
        notes: r.notes,
      };
    });

    if (created.next_due_date) {
      this.calendarSync.dispatchVaccinationBestEffort(orgId, created.id);
    }
    return created;
  }

  async createConsent(
    auth: AuthContext,
    dto: CreateConsentDto,
    correlationId?: string,
  ): Promise<ConsentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const consentId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CreateEncounterQueryRow>(CREATE_CONSENT_INSERT_CONSENTS_SQL, [
        orgId,
        branchId,
        dto.pet_id,
        dto.customer_id,
        dto.encounter_id ?? null,
        dto.surgery_id ?? null,
        dto.admission_id ?? null,
        dto.title.trim(),
        dto.rendered_content,
      ]);
      const id = res.rows[0]!.id;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'consent.created',
        resourceType: 'CONSENT',
        resourceId: id,
        outcome: 'SUCCESS',
        correlationId,
      });
      return id;
    });

    return this.getConsentById(auth, consentId);
  }

  async getConsentById(auth: AuthContext, consentId: string): Promise<ConsentView> {
    const orgId = auth.organizationId as string;
    const view = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GetConsentByIdQueryRow>(
        GET_CONSENT_BY_ID_SELECT_CONSENTS_SQL,
        [consentId, orgId],
      );
      const c = res.rows[0];
      if (!c) return null;

      const sigRes = await client.query<GetConsentByIdQueryRow2>(
        GET_CONSENT_BY_ID_SELECT_CONSENT_SIGNATURES_SQL,
        [orgId, consentId],
      );

      return {
        id: c.id,
        organization_id: c.organization_id,
        branch_id: c.branch_id,
        pet_id: c.pet_id,
        customer_id: c.customer_id,
        encounter_id: c.encounter_id,
        surgery_id: c.surgery_id,
        admission_id: c.admission_id,
        title: c.title,
        rendered_content: c.rendered_content,
        status: c.status,
        signed_at: c.signed_at ? c.signed_at.toISOString() : null,
        signatures: sigRes.rows.map((s) => ({
          id: s.id,
          signer_name: s.signer_name,
          signer_role: s.signer_role,
          signature_method: s.signature_method,
          signature_hash: s.signature_hash,
          signed_at: s.signed_at.toISOString(),
        })),
        created_at: c.created_at.toISOString(),
      };
    });

    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Formulir persetujuan medis tidak ditemukan.',
      });
    }
    return view;
  }

  async signConsent(
    auth: AuthContext,
    consentId: string,
    dto: SignConsentDto,
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<ConsentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const cRes = await client.query<SignConsentQueryRow>(SIGN_CONSENT_SELECT_CONSENTS_SQL, [
        consentId,
        orgId,
      ]);
      const c = cRes.rows[0];
      if (!c) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Formulir persetujuan medis tidak ditemukan.',
        });
      }
      if (c.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Formulir persetujuan milik cabang lain.',
        });
      }
      if (c.status === 'SIGNED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Formulir persetujuan medis ini sudah ditandatangani.',
        });
      }
      if (c.status === 'REVOKED' || c.status === 'EXPIRED' || c.status === 'DECLINED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Formulir persetujuan medis yang telah dicabut, kedaluwarsa, atau ditolak tidak dapat ditandatangani.',
        });
      }

      const sigHash = sha256Hex(`${consentId}:${dto.signer_name}:${dto.signature_payload}`);
      await client.query(SIGN_CONSENT_INSERT_CONSENT_SIGNATURES_SQL, [
        orgId,
        consentId,
        dto.signer_name.trim(),
        dto.signer_role,
        dto.signature_method,
        sigHash,
        meta?.ipAddress ?? null,
      ]);

      await client.query(SIGN_CONSENT_UPDATE_CONSENTS_SQL, [consentId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'consent.signed',
        resourceType: 'CONSENT',
        resourceId: consentId,
        outcome: 'SUCCESS',
        correlationId: meta?.correlationId,
      });
    });

    return this.getConsentById(auth, consentId);
  }

  async createReferral(auth: AuthContext, dto: CreateReferralDto): Promise<ReferralView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      let encounterId = dto.encounter_id;
      if (!encounterId) {
        const latestEnc = await client.query<{ id: string }>(
          `SELECT id FROM encounters WHERE organization_id = $1 AND pet_id = $2 ORDER BY occurred_at DESC LIMIT 1`,
          [orgId, dto.pet_id],
        );
        encounterId = latestEnc.rows[0]?.id;
        if (!encounterId) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Pasien belum memiliki riwayat kunjungan klinis. Buka kunjungan klinis terlebih dahulu sebelum menerbitkan surat rujukan.',
          });
        }
      }
      const res = await client.query<CreateReferralQueryRow>(CREATE_REFERRAL_INSERT_REFERRALS_SQL, [
        orgId,
        branchId,
        dto.pet_id,
        encounterId,
        dto.referred_to_name.trim(),
        dto.referred_to_clinic?.trim() ?? null,
        dto.reason.trim(),
        dto.clinical_summary.trim(),
        auth.userId,
      ]);
      const r = res.rows[0]!;
      return {
        ...r,
        created_at: r.created_at.toISOString(),
      };
    });
  }

  async getReferralById(auth: AuthContext, referralId: string): Promise<ReferralView> {
    const orgId = auth.organizationId as string;
    const row = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CreateReferralQueryRow>(
        GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL,
        [referralId, orgId],
      );
      const r = res.rows[0];
      return r ? { ...r, created_at: r.created_at.toISOString() } : null;
    });
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Surat rujukan tidak ditemukan.',
      });
    }
    return row;
  }

  async createDischargeSummary(
    auth: AuthContext,
    dto: CreateDischargeSummaryDto,
  ): Promise<DischargeSummaryView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CreateDischargeSummaryQueryRow>(
        CREATE_DISCHARGE_SUMMARY_INSERT_DISCHARGE_SUMMARIES_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          dto.encounter_id ?? null,
          dto.admission_id ?? null,
          dto.diagnosis_summary.trim(),
          dto.home_care_instructions.trim(),
          dto.medication_summary?.trim() ?? null,
          dto.follow_up_date ? dto.follow_up_date.slice(0, 10) : null,
          auth.userId,
          dto.is_shared_with_customer ?? true,
        ],
      );
      const r = res.rows[0]!;
      return {
        ...r,
        follow_up_date: formatDateOnly(r.follow_up_date),
        finalized_at: r.finalized_at ? r.finalized_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });
  }

  async getDischargeSummaryById(
    auth: AuthContext,
    dischargeId: string,
  ): Promise<DischargeSummaryView> {
    const orgId = auth.organizationId as string;
    const row = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CreateDischargeSummaryQueryRow>(
        GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL,
        [dischargeId, orgId],
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        ...r,
        follow_up_date: formatDateOnly(r.follow_up_date),
        finalized_at: r.finalized_at ? r.finalized_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ringkasan pulang tidak ditemukan.',
      });
    }
    return row;
  }

  private async lockMutableEncounterInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    encounterId: string,
    auth: AuthContext,
    action: string,
    correlationId?: string,
    expectedVersion?: number,
  ): Promise<{ id: string; branch_id: string; pet_id: string; status: string; version: number }> {
    const res = await client.query<LockMutableEncounterInTxQueryRow>(
      LOCK_MUTABLE_ENCOUNTER_IN_TX_SELECT_ENCOUNTERS_SQL,
      [encounterId, orgId],
    );
    const enc = res.rows[0];
    if (!enc) {
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action,
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        outcome: 'DENIED',
        reason: 'RESOURCE_NOT_FOUND',
        correlationId,
      });
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kunjungan klinis tidak ditemukan.',
      });
    }
    if (enc.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Kunjungan klinis ini milik cabang lain.',
      });
    }
    if (enc.status === 'FINALIZED' || enc.status === 'AMENDED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'ENCOUNTER_FINALIZED',
        message:
          'Rekam medis sudah difinalisasi dan terkunci secara permanen. Gunakan amandemen medis untuk menambahkan koreksi atau catatan lanjutan.',
      });
    }
    if (enc.status === 'VOIDED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_STATE_TRANSITION',
        message: 'Kunjungan klinis yang telah di-void tidak dapat diubah.',
      });
    }
    if (expectedVersion !== undefined && enc.version !== expectedVersion) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'OPTIMISTIC_LOCK_CONFLICT',
        subCode: 'STALE_VERSION',
        message: 'Catatan SOAP telah diperbarui di sesi/tab lain. Muat ulang versi terbaru.',
        details: [
          {
            field: 'version',
            message: `Versi server terbaru: ${enc.version} (status: ${enc.status}).`,
          },
        ],
      });
    }
    return enc;
  }

  private async loadEncounterDetailInTx(
    client: PoolClient,
    orgId: string,
    encounterId: string,
  ): Promise<EncounterDetailView | null> {
    const res = await client.query<LoadEncounterDetailInTxQueryRow>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTERS_SQL,
      [encounterId, orgId],
    );
    const e = res.rows[0];
    if (!e) return null;

    const obsRes = await client.query<AddObservationQueryRow>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_OBSERVATIONS_SQL,
      [orgId, encounterId],
    );

    const diagRes = await client.query<LoadEncounterDetailInTxQueryRow2>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTER_DIAGNOSES_SQL,
      [orgId, encounterId],
    );

    const tpRes = await client.query<LoadEncounterDetailInTxQueryRow3>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLANS_SQL,
      [orgId, encounterId],
    );

    const treatmentPlans: TreatmentPlanView[] = [];
    for (const tp of tpRes.rows) {
      const itemsRes = await client.query<TreatmentPlanItemView>(
        LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLAN_ITEMS_SQL,
        [orgId, tp.id],
      );
      treatmentPlans.push({
        id: tp.id,
        title: tp.title,
        status: tp.status,
        notes: tp.notes,
        estimated_total: tp.estimated_total,
        currency_code: tp.currency_code,
        items: itemsRes.rows,
        created_at: tp.created_at.toISOString(),
      });
    }

    const procRes = await client.query<AddProcedureExecutionQueryRow>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_PROCEDURE_EXECUTIONS_SQL,
      [orgId, encounterId],
    );

    const amendRes = await client.query<LoadEncounterDetailInTxQueryRow4>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_MEDICAL_AMENDMENTS_SQL,
      [orgId, encounterId],
    );

    const fileRes = await client.query<LoadEncounterDetailInTxQueryRow5>(
      LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_FILE_ASSETS_SQL,
      [orgId, encounterId],
    );

    return {
      id: e.id,
      organization_id: e.organization_id,
      branch_id: e.branch_id,
      branch_name: e.branch_name,
      pet_id: e.pet_id,
      pet_name: e.pet_name,
      species_name: e.species_name,
      owner_name: e.owner_name,
      appointment_id: e.appointment_id,
      admission_id: e.admission_id,
      status: e.status,
      occurred_at: e.occurred_at.toISOString(),
      chief_complaint: e.chief_complaint,
      subjective: e.subjective,
      objective: e.objective,
      assessment: e.assessment,
      plan: e.plan,
      author_user_id: e.author_user_id,
      author_name: e.author_name,
      finalized_at: e.finalized_at ? e.finalized_at.toISOString() : null,
      finalized_by_user_id: e.finalized_by_user_id,
      finalization_note: e.finalization_note,
      attestation_confirmed: e.attestation_confirmed,
      voided_at: e.voided_at ? e.voided_at.toISOString() : null,
      void_reason: e.void_reason,
      is_shared_with_customer: e.is_shared_with_customer,
      version: e.version,
      observations: obsRes.rows.map<ObservationView>((o) => ({
        ...o,
        observed_at: o.observed_at.toISOString(),
      })),
      diagnoses: diagRes.rows.map<EncounterDiagnosisView>((d) => ({
        ...d,
        created_at: d.created_at.toISOString(),
      })),
      treatment_plans: treatmentPlans,
      procedures: procRes.rows.map<ProcedureExecutionView>((p) => ({
        ...p,
        performed_at: p.performed_at ? p.performed_at.toISOString() : null,
        created_at: p.created_at.toISOString(),
      })),
      amendments: amendRes.rows.map<MedicalAmendmentView>((a) => ({
        ...a,
        created_at: a.created_at.toISOString(),
      })),
      attachments: fileRes.rows.map<EncounterAttachmentView>((f) => ({
        ...f,
        created_at: f.created_at.toISOString(),
      })),
      created_at: e.created_at.toISOString(),
      updated_at: e.updated_at.toISOString(),
    };
  }
}
