import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { sha256Hex } from '../../common/security/crypto.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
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
  ListDischargeSummariesQueryDto,
  ListEncounterSubItemsQueryDto,
  ListEncountersQueryDto,
  ListReferralsQueryDto,
  ListVaccinationsQueryDto,
  SignConsentDto,
  SubmitReviewDto,
  UpdateDischargeSummaryDto,
  UpdateEncounterDiagnosisDto,
  UpdateEncounterDraftDto,
  UpdateObservationDto,
  UpdateProcedureExecutionDto,
  UpdateReferralDto,
  UpdateTreatmentPlanDto,
  UpdateVaccinationDto,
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
  CREATE_ENCOUNTER_SELECT_ADMISSIONS_SQL,
  CREATE_ENCOUNTER_SELECT_APPOINTMENTS_SQL,
  CREATE_ENCOUNTER_SELECT_PETS_SQL,
  CREATE_REFERRAL_INSERT_REFERRALS_SQL,
  CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLANS_SQL,
  CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLAN_ITEMS_SQL,
  CREATE_TREATMENT_PLAN_UPDATE_TREATMENT_PLANS_SQL,
  CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL,
  DELETE_DISCHARGE_SUMMARY_SQL,
  DELETE_ENCOUNTER_DIAGNOSIS_SQL,
  DELETE_OBSERVATION_SQL,
  DELETE_PROCEDURE_EXECUTION_SQL,
  DELETE_REFERRAL_SQL,
  DELETE_VACCINATION_SQL,
  DEMOTE_PRIMARY_DIAGNOSES_SQL,
  FINALIZE_ENCOUNTER_UPDATE_ENCOUNTERS_SQL,
  FINALIZE_ENCOUNTER_UPDATE_FILE_ASSETS_SQL,
  FIND_DUPLICATE_DIAGNOSIS_SQL,
  FIND_DUPLICATE_OBSERVATION_SQL,
  FIND_DUPLICATE_PROCEDURE_SQL,
  GET_CONSENT_BY_ID_SELECT_CONSENTS_SQL,
  GET_CONSENT_BY_ID_SELECT_CONSENT_SIGNATURES_SQL,
  GET_DIAGNOSIS_CATALOG_FOR_ENCOUNTER_SQL,
  GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL,
  GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL,
  GET_VACCINATION_BY_ID_SQL,
  LIST_ENCOUNTER_DIAGNOSES_DESC_SQL,
  LIST_ENCOUNTER_OBSERVATIONS_DESC_SQL,
  LIST_ENCOUNTER_PROCEDURES_DESC_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTERS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTER_DIAGNOSES_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_FILE_ASSETS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_MEDICAL_AMENDMENTS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_OBSERVATIONS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_PROCEDURE_EXECUTIONS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLANS_SQL,
  LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLAN_ITEMS_SQL,
  LOCK_MUTABLE_ENCOUNTER_IN_TX_SELECT_ENCOUNTERS_SQL,
  SELECT_DISCHARGE_SUMMARY_FOR_UPDATE_SQL,
  SELECT_ENCOUNTER_DIAGNOSIS_FOR_UPDATE_SQL,
  SELECT_ENCOUNTER_FOR_ACCESS_SQL,
  SELECT_EXISTING_PROCEDURES_BY_IDS_SQL,
  SELECT_OBSERVATION_FOR_UPDATE_SQL,
  SELECT_PROCEDURE_EXECUTION_FOR_UPDATE_SQL,
  SELECT_REFERRAL_FOR_UPDATE_SQL,
  SELECT_VACCINATION_FOR_UPDATE_SQL,
  SIGN_CONSENT_INSERT_CONSENT_SIGNATURES_SQL,
  SIGN_CONSENT_SELECT_CONSENTS_SQL,
  SIGN_CONSENT_UPDATE_CONSENTS_SQL,
  SUBMIT_REVIEW_UPDATE_ENCOUNTERS_SQL,
  VALIDATE_OBSERVATION_TYPE_SQL,
  VOID_ENCOUNTER_SELECT_ENCOUNTERS_SQL,
  VOID_ENCOUNTER_UPDATE_ENCOUNTERS_SQL,
  buildCountEncountersSql,
  buildListDischargeSummariesSql,
  buildListEncountersSELECTEncountersSql,
  buildListReferralsSql,
  buildListVaccinationsSql,
  buildUpdateDischargeSummarySql,
  buildUpdateDraftUPDATEEncountersSql,
  buildUpdateEncounterDiagnosisSql,
  buildUpdateObservationSql,
  buildUpdateProcedureExecutionSql,
  buildUpdateReferralSql,
  buildUpdateTreatmentPlanUPDATETreatmentPlansSql,
  buildUpdateVaccinationSql,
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
        invoice_id: r.invoice_id ?? null,
        invoice_number: r.invoice_number ?? null,
        invoice_status: r.invoice_status ?? null,
        deposit_paid_amount: r.deposit_paid_amount ?? null,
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

      if (dto.admission_id) {
        const admRes = await client.query<CreateEncounterQueryRow>(
          CREATE_ENCOUNTER_SELECT_ADMISSIONS_SQL,
          [dto.admission_id, orgId, branchId, dto.pet_id],
        );
        if (!admRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Sesi rawat inap tertaut tidak ditemukan atau tidak sesuai dengan pasien dan cabang aktif.',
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

      const normalizedCode = dto.code.trim();
      const dupRes = await client.query<{ id: string }>(FIND_DUPLICATE_OBSERVATION_SQL, [
        orgId,
        encounterId,
        normalizedCode,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Observasi dengan kode '${normalizedCode.toUpperCase()}' sudah tercatat pada kunjungan ini. Gunakan tombol Ubah untuk memperbarui nilainya.`,
        });
      }

      if (dto.observation_type_id) {
        const obsTypeRes = await client.query<{ id: string }>(VALIDATE_OBSERVATION_TYPE_SQL, [
          dto.observation_type_id,
          orgId,
        ]);
        if (!obsTypeRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tipe observasi tidak ditemukan pada katalog organisasi.',
          });
        }
      }

      let res;
      try {
        res = await client.query<AddObservationQueryRow>(ADD_OBSERVATION_INSERT_OBSERVATIONS_SQL, [
          orgId,
          encounterId,
          dto.observation_type_id ?? null,
          normalizedCode,
          dto.display_name.trim(),
          dto.value ?? null,
          dto.value_text?.trim() ?? null,
          dto.unit?.trim() ?? null,
          dto.provenance ?? 'CLINICIAN_VERIFIED',
          dto.observed_at ?? null,
          auth.userId,
        ]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Referensi kunjungan atau tipe observasi tidak ditemukan.',
          });
        }
        throw err;
      }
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

  async updateObservation(
    auth: AuthContext,
    encounterId: string,
    obsId: string,
    dto: UpdateObservationDto,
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
        'encounter.observation.update',
        correlationId,
      );

      const existingRes = await client.query<AddObservationQueryRow>(
        SELECT_OBSERVATION_FOR_UPDATE_SQL,
        [obsId, encounterId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Observasi tanda vital tidak ditemukan.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [obsId, encounterId, orgId];
      let idx = 4;

      if (dto.display_name !== undefined) {
        sets.push(`display_name = $${idx++}`);
        vals.push(dto.display_name.trim());
      }
      if (dto.value !== undefined) {
        sets.push(`value = $${idx++}::numeric(20,6)`);
        vals.push(dto.value ? dto.value.trim() : null);
      }
      if (dto.value_text !== undefined) {
        sets.push(`value_text = $${idx++}`);
        vals.push(dto.value_text ? dto.value_text.trim() : null);
      }
      if (dto.unit !== undefined) {
        sets.push(`unit = $${idx++}`);
        vals.push(dto.unit ? dto.unit.trim() : null);
      }
      if (dto.observed_at !== undefined) {
        sets.push(`observed_at = $${idx++}::timestamptz`);
        vals.push(dto.observed_at);
      }

      let r = existing;
      if (sets.length > 0) {
        const updRes = await client.query<AddObservationQueryRow>(
          buildUpdateObservationSql(sets.join(', ')),
          vals,
        );
        r = updRes.rows[0] ?? existing;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.observation.updated',
        resourceType: 'OBSERVATION',
        resourceId: obsId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, code: r.code },
      });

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

  async deleteObservation(
    auth: AuthContext,
    encounterId: string,
    obsId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.observation.delete',
        correlationId,
      );

      const delRes = await client.query<{ id: string; code: string }>(DELETE_OBSERVATION_SQL, [
        obsId,
        encounterId,
        orgId,
      ]);
      const deleted = delRes.rows[0];
      if (!deleted) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Observasi tanda vital tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.observation.deleted',
        resourceType: 'OBSERVATION',
        resourceId: obsId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, code: deleted.code },
      });

      return { id: obsId, deleted: true };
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

      const dupRes = await client.query<{ id: string }>(FIND_DUPLICATE_DIAGNOSIS_SQL, [
        orgId,
        encounterId,
        dto.diagnosis_id,
        null,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Diagnosis ini sudah tercatat pada kunjungan ini. Gunakan tombol Ubah untuk mengubah kepastian atau catatannya.',
        });
      }

      if (dto.is_primary === true) {
        await client.query(DEMOTE_PRIMARY_DIAGNOSES_SQL, [orgId, encounterId, null]);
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

  async updateDiagnosis(
    auth: AuthContext,
    encounterId: string,
    diagId: string,
    dto: UpdateEncounterDiagnosisDto,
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
        'encounter.diagnosis.update',
        correlationId,
      );

      const existingRes = await client.query<AddDiagnosisQueryRow2 & { diagnosis_id: string }>(
        SELECT_ENCOUNTER_DIAGNOSIS_FOR_UPDATE_SQL,
        [diagId, encounterId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Diagnosis kunjungan tidak ditemukan.',
        });
      }

      const targetDiagnosisId = dto.diagnosis_id ?? existing.diagnosis_id;
      const isChangingDiagnosis =
        dto.diagnosis_id !== undefined && dto.diagnosis_id !== existing.diagnosis_id;
      const catRes = await client.query<AddDiagnosisQueryRow>(
        isChangingDiagnosis
          ? ADD_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL
          : GET_DIAGNOSIS_CATALOG_FOR_ENCOUNTER_SQL,
        [targetDiagnosisId, orgId],
      );
      const diag = catRes.rows[0];
      if (!diag) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Katalog diagnosis tidak ditemukan.',
        });
      }

      if (dto.diagnosis_id !== undefined) {
        const dupRes = await client.query<{ id: string }>(FIND_DUPLICATE_DIAGNOSIS_SQL, [
          orgId,
          encounterId,
          dto.diagnosis_id,
          diagId,
        ]);
        if (dupRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Diagnosis ini sudah tercatat pada kunjungan ini. Gunakan tombol Ubah untuk mengubah kepastian atau catatannya.',
          });
        }
      }

      if (dto.is_primary === true) {
        await client.query(DEMOTE_PRIMARY_DIAGNOSES_SQL, [orgId, encounterId, diagId]);
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [diagId, encounterId, orgId];
      let idx = 4;

      if (dto.diagnosis_id !== undefined) {
        sets.push(`diagnosis_id = $${idx++}`);
        vals.push(dto.diagnosis_id);
      }
      if (dto.certainty !== undefined) {
        sets.push(`certainty = $${idx++}::"DiagnosisCertainty"`);
        vals.push(dto.certainty);
      }
      if (dto.is_primary !== undefined) {
        sets.push(`is_primary = $${idx++}`);
        vals.push(dto.is_primary);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }

      const updRes = await client.query<AddDiagnosisQueryRow2 & { diagnosis_id: string }>(
        buildUpdateEncounterDiagnosisSql(sets.join(', ')),
        vals,
      );
      const row = updRes.rows[0] ?? existing;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.diagnosis.updated',
        resourceType: 'ENCOUNTER_DIAGNOSIS',
        resourceId: diagId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, diagnosis_id: targetDiagnosisId },
      });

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

  async deleteDiagnosis(
    auth: AuthContext,
    encounterId: string,
    diagId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.diagnosis.delete',
        correlationId,
      );

      const delRes = await client.query<{ id: string; diagnosis_id: string }>(
        DELETE_ENCOUNTER_DIAGNOSIS_SQL,
        [diagId, encounterId, orgId],
      );
      const deleted = delRes.rows[0];
      if (!deleted) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Diagnosis kunjungan tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.diagnosis.deleted',
        resourceType: 'ENCOUNTER_DIAGNOSIS',
        resourceId: diagId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, diagnosis_id: deleted.diagnosis_id },
      });

      return { id: diagId, deleted: true };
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

      const requestedProcIds = [
        ...new Set(
          (dto.items ?? [])
            .map((item) => item.procedure_id)
            .filter((procId): procId is string => Boolean(procId)),
        ),
      ];
      if (requestedProcIds.length > 0) {
        const procRes = await client.query<{ id: string }>(SELECT_EXISTING_PROCEDURES_BY_IDS_SQL, [
          requestedProcIds,
          orgId,
        ]);
        const validProcIds = new Set(procRes.rows.map((r) => r.id));
        for (const procId of requestedProcIds) {
          if (!validProcIds.has(procId)) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Salah satu prosedur pada rencana perawatan tidak ditemukan di katalog prosedur.',
            });
          }
        }
      }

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
      try {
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
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Katalog prosedur pada item rencana perawatan tidak ditemukan.',
          });
        }
        throw err;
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

      const procedureId = dto.procedure_id ?? null;
      const trimmedCode = dto.code?.trim() || null;
      const trimmedName = dto.name.trim();

      const dupRes = await client.query<{ id: string }>(FIND_DUPLICATE_PROCEDURE_SQL, [
        orgId,
        encounterId,
        procedureId,
        trimmedCode,
        trimmedName,
        null,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Prosedur '${trimmedName}' sudah tercatat pada kunjungan ini. Gunakan tombol Ubah jika perlu memperbaiki catatan.`,
        });
      }

      let res;
      try {
        res = await client.query<AddProcedureExecutionQueryRow>(
          ADD_PROCEDURE_EXECUTION_INSERT_PROCEDURE_EXECUTIONS_SQL,
          [
            orgId,
            encounterId,
            procedureId,
            trimmedCode,
            trimmedName,
            dto.notes?.trim() ?? null,
            dto.performed_at ?? null,
            auth.userId,
          ],
        );
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Katalog prosedur tidak ditemukan.',
          });
        }
        throw err;
      }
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

  async updateProcedureExecution(
    auth: AuthContext,
    encounterId: string,
    procId: string,
    dto: UpdateProcedureExecutionDto,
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
        'encounter.procedure.update',
        correlationId,
      );

      const existingRes = await client.query<AddProcedureExecutionQueryRow>(
        SELECT_PROCEDURE_EXECUTION_FOR_UPDATE_SQL,
        [procId, encounterId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Prosedur kunjungan tidak ditemukan.',
        });
      }

      const nextProcedureId =
        dto.procedure_id !== undefined ? dto.procedure_id : existing.procedure_id;
      const nextCode =
        dto.code !== undefined ? (dto.code ? dto.code.trim() : null) : existing.code;
      const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;

      const dupRes = await client.query<{ id: string }>(FIND_DUPLICATE_PROCEDURE_SQL, [
        orgId,
        encounterId,
        nextProcedureId,
        nextCode,
        nextName,
        procId,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Prosedur '${nextName}' sudah tercatat pada kunjungan ini. Gunakan tombol Ubah jika perlu memperbaiki catatan.`,
        });
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [procId, encounterId, orgId];
      let idx = 4;

      if (dto.procedure_id !== undefined) {
        sets.push(`procedure_id = $${idx++}`);
        vals.push(dto.procedure_id);
      }
      if (dto.code !== undefined) {
        sets.push(`code = $${idx++}`);
        vals.push(dto.code ? dto.code.trim() : null);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }
      if (dto.performed_at !== undefined) {
        sets.push(`performed_at = $${idx++}::timestamptz`);
        vals.push(dto.performed_at);
      }

      let updRes;
      try {
        updRes = await client.query<AddProcedureExecutionQueryRow>(
          buildUpdateProcedureExecutionSql(sets.join(', ')),
          vals,
        );
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Katalog prosedur tidak ditemukan.',
          });
        }
        throw err;
      }
      const r = updRes.rows[0] ?? existing;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.procedure.updated',
        resourceType: 'PROCEDURE_EXECUTION',
        resourceId: procId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, name: r.name },
      });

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

  async deleteProcedureExecution(
    auth: AuthContext,
    encounterId: string,
    procId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableEncounterInTx(
        client,
        orgId,
        branchId,
        encounterId,
        auth,
        'encounter.procedure.delete',
        correlationId,
      );

      const delRes = await client.query<{ id: string; name: string }>(
        DELETE_PROCEDURE_EXECUTION_SQL,
        [procId, encounterId, orgId],
      );
      const deleted = delRes.rows[0];
      if (!deleted) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Prosedur kunjungan tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'encounter.procedure.deleted',
        resourceType: 'PROCEDURE_EXECUTION',
        resourceId: procId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { encounter_id: encounterId, name: deleted.name },
      });

      return { id: procId, deleted: true };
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

  async listEncounterObservations(
    auth: AuthContext,
    encounterId: string,
    query: ListEncounterSubItemsQueryDto,
    metaCtx?: { correlationId?: string; ipAddress?: string },
  ): Promise<{ items: ObservationView[] } | EnvelopedPayload<{ items: ObservationView[] }>> {
    const orgId = auth.organizationId as string;
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await client.query<{ id: string; branch_id: string; pet_id: string }>(
        SELECT_ENCOUNTER_FOR_ACCESS_SQL,
        [encounterId, orgId],
      );
      const enc = exists.rows[0];
      if (!enc) return null;
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? enc.branch_id,
        actorUserId: auth.userId,
        petId: enc.pet_id,
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        accessAction: 'VIEW',
        correlationId: metaCtx?.correlationId,
        ipAddress: metaCtx?.ipAddress,
      });
      const { rows, meta } = await queryPaginatedRows<AddObservationQueryRow>(
        client,
        LIST_ENCOUNTER_OBSERVATIONS_DESC_SQL,
        [orgId, encounterId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      return {
        items: rows.map((o) => ({
          id: o.id,
          observation_type_id: o.observation_type_id,
          code: o.code,
          display_name: o.display_name,
          value: o.value,
          value_text: o.value_text,
          unit: o.unit,
          provenance: o.provenance,
          observed_at: o.observed_at.toISOString(),
          recorded_by: o.recorded_by,
        })),
        meta,
      };
    });
    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kunjungan klinis tidak ditemukan.',
      });
    }
    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async listEncounterDiagnoses(
    auth: AuthContext,
    encounterId: string,
    query: ListEncounterSubItemsQueryDto,
    metaCtx?: { correlationId?: string; ipAddress?: string },
  ): Promise<
    { items: EncounterDiagnosisView[] } | EnvelopedPayload<{ items: EncounterDiagnosisView[] }>
  > {
    const orgId = auth.organizationId as string;
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await client.query<{ id: string; branch_id: string; pet_id: string }>(
        SELECT_ENCOUNTER_FOR_ACCESS_SQL,
        [encounterId, orgId],
      );
      const enc = exists.rows[0];
      if (!enc) return null;
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? enc.branch_id,
        actorUserId: auth.userId,
        petId: enc.pet_id,
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        accessAction: 'VIEW',
        correlationId: metaCtx?.correlationId,
        ipAddress: metaCtx?.ipAddress,
      });
      const { rows, meta } = await queryPaginatedRows<LoadEncounterDetailInTxQueryRow2>(
        client,
        LIST_ENCOUNTER_DIAGNOSES_DESC_SQL,
        [orgId, encounterId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      return {
        items: rows.map((d) => ({
          id: d.id,
          diagnosis_id: d.diagnosis_id,
          code: d.code,
          display_name: d.display_name,
          certainty: d.certainty,
          is_primary: d.is_primary,
          notes: d.notes,
          created_at: d.created_at.toISOString(),
        })),
        meta,
      };
    });
    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kunjungan klinis tidak ditemukan.',
      });
    }
    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async listEncounterProcedures(
    auth: AuthContext,
    encounterId: string,
    query: ListEncounterSubItemsQueryDto,
    metaCtx?: { correlationId?: string; ipAddress?: string },
  ): Promise<
    { items: ProcedureExecutionView[] } | EnvelopedPayload<{ items: ProcedureExecutionView[] }>
  > {
    const orgId = auth.organizationId as string;
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await client.query<{ id: string; branch_id: string; pet_id: string }>(
        SELECT_ENCOUNTER_FOR_ACCESS_SQL,
        [encounterId, orgId],
      );
      const enc = exists.rows[0];
      if (!enc) return null;
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? enc.branch_id,
        actorUserId: auth.userId,
        petId: enc.pet_id,
        resourceType: 'ENCOUNTER',
        resourceId: encounterId,
        accessAction: 'VIEW',
        correlationId: metaCtx?.correlationId,
        ipAddress: metaCtx?.ipAddress,
      });
      const { rows, meta } = await queryPaginatedRows<AddProcedureExecutionQueryRow>(
        client,
        LIST_ENCOUNTER_PROCEDURES_DESC_SQL,
        [orgId, encounterId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      return {
        items: rows.map((p) => ({
          id: p.id,
          procedure_id: p.procedure_id,
          code: p.code,
          name: p.name,
          notes: p.notes,
          performed_at: p.performed_at ? p.performed_at.toISOString() : null,
          performed_by: p.performed_by,
          created_at: p.created_at.toISOString(),
        })),
        meta,
      };
    });
    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kunjungan klinis tidak ditemukan.',
      });
    }
    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async listVaccinations(
    auth: AuthContext,
    query: ListVaccinationsQueryDto,
  ): Promise<
    { items: VaccinationCreatedView[] } | EnvelopedPayload<{ items: VaccinationCreatedView[] }>
  > {
    const orgId = auth.organizationId as string;
    const branchFilter = query.pet_id ? null : auth.activeBranchId;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['v.organization_id = $1'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (branchFilter) {
        conditions.push(`v.branch_id = $${idx++}`);
        params.push(branchFilter);
      }
      if (query.pet_id) {
        conditions.push(`v.pet_id = $${idx++}`);
        params.push(query.pet_id);
      }
      if (query.due_filter === 'OVERDUE') {
        conditions.push(`v.next_due_date IS NOT NULL AND v.next_due_date < CURRENT_DATE`);
      } else if (query.due_filter === 'UPCOMING') {
        conditions.push(
          `v.next_due_date IS NOT NULL AND v.next_due_date >= CURRENT_DATE AND v.next_due_date <= CURRENT_DATE + INTERVAL '30 days'`,
        );
      }
      if (query.q?.trim()) {
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR v.vaccine_name ILIKE $${idx} OR COALESCE(v.batch_number, '') ILIKE $${idx} OR COALESCE(v.manufacturer, '') ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<CreateVaccinationQueryRow>(
        client,
        buildListVaccinationsSql(conditions.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      return {
        items: rows.map((r) => ({
          id: r.id,
          organization_id: r.organization_id,
          branch_id: r.branch_id,
          branch_name: r.branch_name ?? null,
          pet_id: r.pet_id,
          pet_name: r.pet_name,
          species_name: r.species_name ?? null,
          owner_name: r.owner_name ?? null,
          encounter_id: r.encounter_id,
          vaccine_name: r.vaccine_name,
          manufacturer: r.manufacturer,
          batch_number: r.batch_number,
          dose_description: r.dose_description,
          administered_at: r.administered_at.toISOString(),
          next_due_date: formatDateOnly(r.next_due_date),
          administered_by_user_id: r.administered_by_user_id ?? null,
          administered_by_name: r.administered_by_name ?? null,
          provenance: r.provenance,
          is_shared_with_customer: r.is_shared_with_customer ?? true,
          notes: r.notes,
        })),
        meta,
      };
    });

    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  private assertValidVaccinationDateRange(
    administeredAt: Date | string | null | undefined,
    nextDueDate: Date | string | null | undefined,
  ): void {
    if (!administeredAt || !nextDueDate) return;
    const administeredDateOnly =
      administeredAt instanceof Date
        ? administeredAt.toISOString().slice(0, 10)
        : /^\d{4}-\d{2}-\d{2}/.test(administeredAt.trim())
          ? administeredAt.trim().slice(0, 10)
          : formatDateOnly(new Date(administeredAt));
    const nextDueDateOnly =
      nextDueDate instanceof Date
        ? nextDueDate.toISOString().slice(0, 10)
        : /^\d{4}-\d{2}-\d{2}/.test(nextDueDate.trim())
          ? nextDueDate.trim().slice(0, 10)
          : formatDateOnly(new Date(nextDueDate));
    if (!administeredDateOnly || !nextDueDateOnly) return;
    if (nextDueDateOnly < administeredDateOnly) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Tanggal jadwal vaksin berikutnya (booster) tidak boleh lebih awal dari tanggal pemberian vaksin.',
      });
    }
  }

  async createVaccination(
    auth: AuthContext,
    dto: CreateVaccinationDto,
    correlationId?: string,
  ): Promise<VaccinationCreatedView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    if (dto.next_due_date) {
      this.assertValidVaccinationDateRange(dto.administered_at ?? new Date(), dto.next_due_date);
    }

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

      let res;
      try {
        res = await client.query<CreateVaccinationQueryRow>(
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
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Referensi pasien, kunjungan, produk vaksin, atau batch tidak ditemukan.',
          });
        }
        throw err;
      }
      const inserted = res.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'vaccination.recorded',
        resourceType: 'VACCINATION',
        resourceId: inserted.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: dto.pet_id, vaccine_name: inserted.vaccine_name },
      });

      const fullRes = await client.query<CreateVaccinationQueryRow>(GET_VACCINATION_BY_ID_SQL, [
        inserted.id,
        orgId,
      ]);
      const r = fullRes.rows[0] ?? inserted;

      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        branch_name: r.branch_name ?? null,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        species_name: r.species_name ?? null,
        owner_name: r.owner_name ?? null,
        encounter_id: r.encounter_id,
        vaccine_name: r.vaccine_name,
        manufacturer: r.manufacturer,
        batch_number: r.batch_number,
        dose_description: r.dose_description,
        administered_at: r.administered_at.toISOString(),
        next_due_date: formatDateOnly(r.next_due_date),
        administered_by_user_id: r.administered_by_user_id ?? null,
        administered_by_name: r.administered_by_name ?? null,
        provenance: r.provenance,
        is_shared_with_customer: r.is_shared_with_customer ?? true,
        notes: r.notes,
      };
    });

    if (created.next_due_date) {
      this.calendarSync.dispatchVaccinationBestEffort(orgId, created.id);
    }
    return created;
  }

  async updateVaccination(
    auth: AuthContext,
    vaccinationId: string,
    dto: UpdateVaccinationDto,
    correlationId?: string,
  ): Promise<VaccinationCreatedView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
        vaccine_name: string;
        administered_at: Date;
        next_due_date: Date | null;
      }>(SELECT_VACCINATION_FOR_UPDATE_SQL, [vaccinationId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan vaksinasi tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan vaksinasi ini milik cabang lain.',
        });
      }

      const effectiveAdministeredAt =
        dto.administered_at !== undefined ? dto.administered_at : existing.administered_at;
      const effectiveNextDueDate =
        dto.next_due_date !== undefined ? dto.next_due_date : existing.next_due_date;
      this.assertValidVaccinationDateRange(effectiveAdministeredAt, effectiveNextDueDate);

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [vaccinationId, orgId, branchId];
      let idx = 4;

      if (dto.vaccine_name !== undefined) {
        sets.push(`vaccine_name = $${idx++}`);
        vals.push(dto.vaccine_name.trim());
      }
      if (dto.manufacturer !== undefined) {
        sets.push(`manufacturer = $${idx++}`);
        vals.push(dto.manufacturer ? dto.manufacturer.trim() : null);
      }
      if (dto.batch_number !== undefined) {
        sets.push(`batch_number = $${idx++}`);
        vals.push(dto.batch_number ? dto.batch_number.trim() : null);
      }
      if (dto.dose_description !== undefined) {
        sets.push(`dose_description = $${idx++}`);
        vals.push(dto.dose_description ? dto.dose_description.trim() : null);
      }
      if (dto.administered_at !== undefined) {
        sets.push(`administered_at = $${idx++}::timestamptz`);
        vals.push(dto.administered_at);
      }
      if (dto.next_due_date !== undefined) {
        sets.push(`next_due_date = $${idx++}::date`);
        vals.push(dto.next_due_date ? dto.next_due_date.slice(0, 10) : null);
      }
      if (dto.is_shared_with_customer !== undefined) {
        sets.push(`is_shared_with_customer = $${idx++}`);
        vals.push(dto.is_shared_with_customer);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }

      await client.query(buildUpdateVaccinationSql(sets.join(', ')), vals);

      const fullRes = await client.query<CreateVaccinationQueryRow>(GET_VACCINATION_BY_ID_SQL, [
        vaccinationId,
        orgId,
      ]);
      const r = fullRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'vaccination.updated',
        resourceType: 'VACCINATION',
        resourceId: vaccinationId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id, vaccine_name: r.vaccine_name },
      });

      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        branch_name: r.branch_name ?? null,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        species_name: r.species_name ?? null,
        owner_name: r.owner_name ?? null,
        encounter_id: r.encounter_id,
        vaccine_name: r.vaccine_name,
        manufacturer: r.manufacturer,
        batch_number: r.batch_number,
        dose_description: r.dose_description,
        administered_at: r.administered_at.toISOString(),
        next_due_date: formatDateOnly(r.next_due_date),
        administered_by_user_id: r.administered_by_user_id ?? null,
        administered_by_name: r.administered_by_name ?? null,
        provenance: r.provenance,
        is_shared_with_customer: r.is_shared_with_customer ?? true,
        notes: r.notes,
      };
    });

    if (updated.next_due_date) {
      this.calendarSync.dispatchVaccinationBestEffort(orgId, updated.id);
    }
    return updated;
  }

  async deleteVaccination(
    auth: AuthContext,
    vaccinationId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
        vaccine_name: string;
      }>(SELECT_VACCINATION_FOR_UPDATE_SQL, [vaccinationId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan vaksinasi tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan vaksinasi ini milik cabang lain.',
        });
      }

      await client.query(DELETE_VACCINATION_SQL, [vaccinationId, orgId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'vaccination.deleted',
        resourceType: 'VACCINATION',
        resourceId: vaccinationId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id, vaccine_name: existing.vaccine_name },
      });

      return { id: vaccinationId, deleted: true };
    });
  }

  async createConsent(
    auth: AuthContext,
    dto: CreateConsentDto,
    correlationId?: string,
  ): Promise<ConsentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const consentId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      let res;
      try {
        res = await client.query<CreateEncounterQueryRow>(CREATE_CONSENT_INSERT_CONSENTS_SQL, [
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
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Referensi pasien, pemilik, kunjungan, pembedahan, atau rawat inap tidak ditemukan.',
          });
        }
        throw err;
      }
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

  async listReferrals(
    auth: AuthContext,
    query: ListReferralsQueryDto,
  ): Promise<{ items: ReferralView[] } | EnvelopedPayload<{ items: ReferralView[] }>> {
    const orgId = auth.organizationId as string;
    const branchFilter = query.pet_id ? null : auth.activeBranchId;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['r.organization_id = $1'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (branchFilter) {
        conditions.push(`r.branch_id = $${idx++}`);
        params.push(branchFilter);
      }
      if (query.pet_id) {
        conditions.push(`r.pet_id = $${idx++}`);
        params.push(query.pet_id);
      }
      if (query.q?.trim()) {
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR r.referred_to_name ILIKE $${idx} OR COALESCE(r.referred_to_clinic, '') ILIKE $${idx} OR r.reason ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<CreateReferralQueryRow>(
        client,
        buildListReferralsSql(conditions.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      return {
        items: rows.map((r) => ({
          ...r,
          created_at: r.created_at.toISOString(),
        })),
        meta,
      };
    });

    return wrapOptionalPagination({ items: result.items }, result.meta);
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
      let res;
      try {
        res = await client.query<CreateReferralQueryRow>(CREATE_REFERRAL_INSERT_REFERRALS_SQL, [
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
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien atau kunjungan klinis rujukan tidak ditemukan.',
          });
        }
        throw err;
      }
      const inserted = res.rows[0]!;
      const fullRes = await client.query<CreateReferralQueryRow>(
        GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL,
        [inserted.id, orgId],
      );
      const r = fullRes.rows[0] ?? inserted;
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

  async updateReferral(
    auth: AuthContext,
    referralId: string,
    dto: UpdateReferralDto,
    correlationId?: string,
  ): Promise<ReferralView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
        referred_to_name: string;
        status: string;
      }>(SELECT_REFERRAL_FOR_UPDATE_SQL, [referralId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Surat rujukan tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Surat rujukan ini milik cabang lain.',
        });
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [referralId, orgId, branchId];
      let idx = 4;

      if (dto.referred_to_name !== undefined) {
        sets.push(`referred_to_name = $${idx++}`);
        vals.push(dto.referred_to_name.trim());
      }
      if (dto.referred_to_clinic !== undefined) {
        sets.push(`referred_to_clinic = $${idx++}`);
        vals.push(dto.referred_to_clinic ? dto.referred_to_clinic.trim() : null);
      }
      if (dto.reason !== undefined) {
        sets.push(`reason = $${idx++}`);
        vals.push(dto.reason.trim());
      }
      if (dto.clinical_summary !== undefined) {
        sets.push(`clinical_summary = $${idx++}`);
        vals.push(dto.clinical_summary.trim());
      }
      if (dto.status !== undefined) {
        sets.push(`status = $${idx++}`);
        vals.push(dto.status);
      }

      await client.query(buildUpdateReferralSql(sets.join(', ')), vals);

      const fullRes = await client.query<CreateReferralQueryRow>(
        GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL,
        [referralId, orgId],
      );
      const r = fullRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'referral.updated',
        resourceType: 'REFERRAL',
        resourceId: referralId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id, status: r.status },
      });

      return {
        ...r,
        created_at: r.created_at.toISOString(),
      };
    });
  }

  async deleteReferral(
    auth: AuthContext,
    referralId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
        referred_to_name: string;
      }>(SELECT_REFERRAL_FOR_UPDATE_SQL, [referralId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Surat rujukan tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Surat rujukan ini milik cabang lain.',
        });
      }

      await client.query(DELETE_REFERRAL_SQL, [referralId, orgId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'referral.deleted',
        resourceType: 'REFERRAL',
        resourceId: referralId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id, referred_to_name: existing.referred_to_name },
      });

      return { id: referralId, deleted: true };
    });
  }

  async listDischargeSummaries(
    auth: AuthContext,
    query: ListDischargeSummariesQueryDto,
  ): Promise<
    { items: DischargeSummaryView[] } | EnvelopedPayload<{ items: DischargeSummaryView[] }>
  > {
    const orgId = auth.organizationId as string;
    const branchFilter = query.pet_id ? null : auth.activeBranchId;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['d.organization_id = $1'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (branchFilter) {
        conditions.push(`d.branch_id = $${idx++}`);
        params.push(branchFilter);
      }
      if (query.pet_id) {
        conditions.push(`d.pet_id = $${idx++}`);
        params.push(query.pet_id);
      }
      if (query.q?.trim()) {
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR d.diagnosis_summary ILIKE $${idx} OR d.home_care_instructions ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<CreateDischargeSummaryQueryRow>(
        client,
        buildListDischargeSummariesSql(conditions.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      return {
        items: rows.map((r) => ({
          ...r,
          follow_up_date: formatDateOnly(r.follow_up_date),
          finalized_at: r.finalized_at ? r.finalized_at.toISOString() : null,
          created_at: r.created_at.toISOString(),
        })),
        meta,
      };
    });

    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async createDischargeSummary(
    auth: AuthContext,
    dto: CreateDischargeSummaryDto,
  ): Promise<DischargeSummaryView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      let res;
      try {
        res = await client.query<CreateDischargeSummaryQueryRow>(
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
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Referensi pasien, kunjungan, atau sesi rawat inap tidak ditemukan.',
          });
        }
        throw err;
      }
      const inserted = res.rows[0]!;
      const fullRes = await client.query<CreateDischargeSummaryQueryRow>(
        GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL,
        [inserted.id, orgId],
      );
      const r = fullRes.rows[0] ?? inserted;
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

  async updateDischargeSummary(
    auth: AuthContext,
    dischargeId: string,
    dto: UpdateDischargeSummaryDto,
    correlationId?: string,
  ): Promise<DischargeSummaryView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
      }>(SELECT_DISCHARGE_SUMMARY_FOR_UPDATE_SQL, [dischargeId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ringkasan pulang tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Ringkasan pulang ini milik cabang lain.',
        });
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [dischargeId, orgId, branchId];
      let idx = 4;

      if (dto.diagnosis_summary !== undefined) {
        sets.push(`diagnosis_summary = $${idx++}`);
        vals.push(dto.diagnosis_summary.trim());
      }
      if (dto.home_care_instructions !== undefined) {
        sets.push(`home_care_instructions = $${idx++}`);
        vals.push(dto.home_care_instructions.trim());
      }
      if (dto.medication_summary !== undefined) {
        sets.push(`medication_summary = $${idx++}`);
        vals.push(dto.medication_summary ? dto.medication_summary.trim() : null);
      }
      if (dto.follow_up_date !== undefined) {
        sets.push(`follow_up_date = $${idx++}::date`);
        vals.push(dto.follow_up_date ? dto.follow_up_date.slice(0, 10) : null);
      }
      if (dto.is_shared_with_customer !== undefined) {
        sets.push(`is_shared_with_customer = $${idx++}`);
        vals.push(dto.is_shared_with_customer);
      }

      await client.query(buildUpdateDischargeSummarySql(sets.join(', ')), vals);

      const fullRes = await client.query<CreateDischargeSummaryQueryRow>(
        GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL,
        [dischargeId, orgId],
      );
      const r = fullRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'discharge_summary.updated',
        resourceType: 'DISCHARGE_SUMMARY',
        resourceId: dischargeId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id },
      });

      return {
        ...r,
        follow_up_date: formatDateOnly(r.follow_up_date),
        finalized_at: r.finalized_at ? r.finalized_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });
  }

  async deleteDischargeSummary(
    auth: AuthContext,
    dischargeId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        branch_id: string;
        pet_id: string;
      }>(SELECT_DISCHARGE_SUMMARY_FOR_UPDATE_SQL, [dischargeId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ringkasan pulang tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Ringkasan pulang ini milik cabang lain.',
        });
      }

      await client.query(DELETE_DISCHARGE_SUMMARY_SQL, [dischargeId, orgId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'discharge_summary.deleted',
        resourceType: 'DISCHARGE_SUMMARY',
        resourceId: dischargeId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: existing.pet_id },
      });

      return { id: dischargeId, deleted: true };
    });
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
      invoice_id: e.invoice_id ?? null,
      invoice_number: e.invoice_number ?? null,
      invoice_status: e.invoice_status ?? null,
      deposit_paid_amount: e.deposit_paid_amount ?? null,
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
