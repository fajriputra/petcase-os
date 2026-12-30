import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import {
  abbreviateCodeSegment,
  formatCompoundingBatchCode,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
import { PRESCRIPTION_STATUSES } from './pharmacy.constants';
import type {
  CancelPrescriptionDto,
  CreateCompoundingFormulaDto,
  CreateCompoundingRecordDto,
  CreateDispensingDto,
  CreateDrugInteractionDto,
  CreateDrugProfileDto,
  CreateMedicationAdministrationDto,
  CreateMedicationRecallDto,
  CreatePrescriptionDto,
  PharmacyVersionDto,
  PrescriptionItemInputDto,
  UpdateCompoundingFormulaDto,
  UpdateCompoundingRecordDto,
  UpdateDrugInteractionDto,
  UpdateDrugProfileDto,
  UpdateMedicationAdministrationDto,
  UpdatePrescriptionDto,
} from './pharmacy.dto';
import type {
  ActiveMembershipExistsRow,
  AuthorizePrescriptionQueryRow,
  CompoundingFormulaUsageRow,
  CompoundingFormulaView,
  CompoundingRecordView,
  ConfirmDispensingQueryRow,
  ConfirmDispensingQueryRow2,
  ConfirmDispensingQueryRow3,
  ConfirmDispensingQueryRow4,
  ConfirmDispensingQueryRow5,
  ConfirmDispensingQueryRow6,
  ConfirmDispensingQueryRow7,
  ControlledMedicineLogView,
  CreateCompoundingRecordQueryRow,
  CreateCompoundingRecordQueryRow2,
  CreateCompoundingRecordQueryRow3,
  CreateDispensingQueryRow,
  CreateDispensingQueryRow2,
  CreateDrugProfileProductRow,
  CreateDrugProfileQueryRow,
  CreateDrugProfileQueryRow2,
  CreatePrescriptionEncounterQueryRow,
  CreateRecallQueryRow,
  DeleteDrugInteractionRow,
  DispensingAggregatedQtyRow,
  DispensingItemView,
  DispensingView,
  DrugBatchFefoView,
  DrugInteractionRuleView,
  DrugProfileInteractionUsageRow,
  DrugProfileView,
  ListCompoundingFormulasQueryRow,
  ListCompoundingRecordsQueryRow,
  ListControlledLogsQueryRow,
  ListFefoBatchesQueryRow,
  ListMedicationAdministrationsQueryRow,
  ListPrescriptionsQueryRow,
  ListRecallsQueryRow,
  LoadDispensingInTxQueryRow,
  LoadPrescriptionInTxQueryRow,
  LockCompoundingFormulaForDeleteRow,
  LockCompoundingRecordRow,
  LockDrugProfileForDeleteRow,
  LockMedAdminRow,
  LockPrescriptionForDeleteRow,
  MarDoseCompareRow,
  MarDosePosCheckRow,
  MarPrescriptionItemCheckRow,
  MarStockAvailabilityRow,
  MedicationAdministrationView,
  MedicationRecallView,
  PrescriptionItemValidationRow,
  PrescriptionItemView,
  PrescriptionProductExistsRow,
  PrescriptionUsageRow,
  PrescriptionVariantMatchRow,
  PrescriptionView,
  ProductBatchValidationRow,
  ProductBatchWarehouseRow,
  ProductVariantPolicyRow,
  RecordMedicationAdministrationQueryRow,
} from './pharmacy.types';
import {
  AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL,
  AUTHORIZE_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL,
  CANCEL_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL,
  CHECK_ACTIVE_ORG_MEMBERSHIP_SQL,
  CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_EXCL_SQL,
  CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_SQL,
  CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_EXCL_SQL,
  CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_SQL,
  CHECK_COMPOUNDING_FORMULA_USAGE_SQL,
  CHECK_DRUG_PROFILE_INTERACTION_USAGE_SQL,
  CHECK_MAR_DOSE_CHANGE_SQL,
  CHECK_MAR_DOSE_POS_SQL,
  CHECK_MAR_STOCK_AVAILABILITY_SQL,
  CHECK_PRESCRIPTION_USAGE_SQL,
  CHECK_RECENT_DUPLICATE_MAR_SQL,
  CONFIRM_DISPENSING_INSERT_CONTROLLED_MEDICINE_LOGS_SQL,
  CONFIRM_DISPENSING_SELECT_DISPENSINGS_SQL,
  CONFIRM_DISPENSING_SELECT_DISPENSING_ITEMS_SQL,
  CONFIRM_DISPENSING_SELECT_PRESCRIPTIONS_SQL,
  CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_2_SQL,
  CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_SQL,
  CONFIRM_DISPENSING_SELECT_PRODUCT_BATCHES_SQL,
  CONFIRM_DISPENSING_SELECT_PRODUCT_VARIANTS_SQL,
  CONFIRM_DISPENSING_UPDATE_DISPENSINGS_SQL,
  CONFIRM_DISPENSING_UPDATE_PRESCRIPTIONS_SQL,
  CONFIRM_DISPENSING_UPDATE_PRESCRIPTION_ITEMS_SQL,
  CREATE_COMPOUNDING_RECORD_SELECT_PETS_SQL,
  CREATE_COMPOUNDING_RECORD_SELECT_PRESCRIPTIONS_SQL,
  CREATE_COMPOUNDING_RECORD_SELECT_RECORDS_SQL,
  CREATE_DISPENSING_INSERT_DISPENSINGS_SQL,
  CREATE_DISPENSING_INSERT_DISPENSING_ITEMS_SQL,
  CREATE_DISPENSING_SELECT_PRESCRIPTIONS_SQL,
  CREATE_DISPENSING_SELECT_WAREHOUSES_SQL,
  CREATE_DRUG_INTERACTION_INSERT_DRUG_INTERACTION_RULES_SQL,
  CREATE_DRUG_PROFILE_CHECK_EXISTING_SQL,
  CREATE_DRUG_PROFILE_INSERT_DRUG_PROFILES_SQL,
  CREATE_DRUG_PROFILE_SELECT_PRODUCTS_SQL,
  CREATE_PRESCRIPTION_INSERT_PRESCRIPTIONS_SQL,
  CREATE_PRESCRIPTION_INSERT_PRESCRIPTION_ITEMS_SQL,
  CREATE_PRESCRIPTION_SELECT_ENCOUNTERS_SQL,
  CREATE_RECALL_INSERT_MEDICATION_RECALLS_SQL,
  CREATE_RECALL_SELECT_PRODUCT_VARIANTS_SQL,
  CREATE_RECALL_UPDATE_PRODUCT_BATCHES_SQL,
  DELETE_COMPOUNDING_FORMULA_SQL,
  DELETE_COMPOUNDING_RECORD_SQL,
  DELETE_DRUG_INTERACTION_SQL,
  DELETE_DRUG_PROFILE_SQL,
  DELETE_MEDICATION_ADMINISTRATION_SQL,
  DELETE_PRESCRIPTION_ITEMS_BY_RX_SQL,
  DELETE_PRESCRIPTION_SQL,
  INSERT_COMPOUNDING_FORMULA_SQL,
  INSERT_COMPOUNDING_RECORD_SQL,
  INSERT_CONTROLLED_MED_ADMIN_LOG_SQL,
  INSERT_CONTROLLED_MED_ADMIN_REVERSAL_LOG_SQL,
  LIST_CONTROLLED_LOGS_SELECT_CONTROLLED_MEDICINE_LOGS_SQL,
  LIST_MEDICATION_ADMINISTRATIONS_SQL,
  LOAD_COMPOUNDING_RECORD_BY_ID_SQL,
  LOAD_DISPENSING_IN_TX_SELECT_DISPENSINGS_SQL,
  LOAD_DISPENSING_IN_TX_SELECT_DISPENSING_ITEMS_SQL,
  LOAD_MEDICATION_ADMINISTRATION_BY_ID_SQL,
  LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTIONS_SQL,
  LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTION_ITEMS_SQL,
  LOCK_COMPOUNDING_FORMULA_FOR_DELETE_SQL,
  LOCK_COMPOUNDING_RECORD_SQL,
  LOCK_DRUG_PROFILE_FOR_DELETE_SQL,
  LOCK_MEDICATION_ADMINISTRATION_FOR_UPDATE_SQL,
  LOCK_PRESCRIPTION_FOR_DELETE_SQL,
  RECORD_MEDICATION_ADMINISTRATION_INSERT_MEDICATION_ADMINISTRATIONS_SQL,
  SELECT_ACTIVE_PET_BY_ID_SQL,
  SELECT_ADMISSION_FOR_MAR_SQL,
  SELECT_AGGREGATED_DISPENSING_QTY_SQL,
  SELECT_COMPOUNDING_FORMULA_BY_ID_SQL,
  SELECT_CONTROLLED_STOCK_BALANCE_SQL,
  SELECT_EXISTING_PRODUCTS_BY_IDS_SQL,
  SELECT_EXISTING_UOMS_BY_IDS_SQL,
  SELECT_EXISTING_VARIANTS_BY_IDS_SQL,
  SELECT_PRESCRIPTION_FOR_MAR_SQL,
  SELECT_PRESCRIPTION_ITEMS_FOR_VALIDATION_SQL,
  SELECT_PRESCRIPTION_ITEM_FOR_MAR_SQL,
  SELECT_PRODUCT_BATCH_FOR_CLINICAL_USE_SQL,
  SELECT_PRODUCT_BATCH_WAREHOUSE_SQL,
  SELECT_VARIANT_POLICY_SQL,
  buildListCompoundingFormulasSql,
  buildListCompoundingRecordsSELECTCompoundingRecordsSql,
  buildListDrugInteractionsSql,
  buildListDrugProfilesSql,
  buildListFefoBatchesSELECTProductBatchesSql,
  buildListPrescriptionsSELECTPrescriptionsSql,
  buildListRecallsSql,
  buildUpdateCompoundingFormulaSql,
  buildUpdateCompoundingRecordSql,
  buildUpdateDrugInteractionSql,
  buildUpdateDrugProfileSql,
  buildUpdateMedicationAdministrationSql,
  buildUpdatePrescriptionSql,
} from './pharmacy.queries';
import { assertNoDuplicatePrescriptionItems, isValidIsoDateOnly } from './pharmacy.utils';

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly inventory: InventoryService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async listDrugProfiles(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: DrugProfileView[] } | EnvelopedPayload<{ items: DrugProfileView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['dp.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(dp.generic_name ILIKE $${idx} OR p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR COALESCE(dp.active_ingredient, '') ILIKE $${idx} OR dp.dosage_form ILIKE $${idx} OR COALESCE(dp.strength_description, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<DrugProfileView>(
        client,
        buildListDrugProfilesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      return wrapOptionalPagination({ items: rows }, meta);
    });
  }

  async createDrugProfile(auth: AuthContext, dto: CreateDrugProfileDto): Promise<DrugProfileView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pRes = await client.query<CreateDrugProfileProductRow>(
        CREATE_DRUG_PROFILE_SELECT_PRODUCTS_SQL,
        [dto.product_id, orgId],
      );
      if (!pRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk obat tidak ditemukan.',
        });
      }

      const existingRes = await client.query<ListPrescriptionsQueryRow>(
        CREATE_DRUG_PROFILE_CHECK_EXISTING_SQL,
        [dto.product_id, orgId],
      );
      if (existingRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Produk ini sudah memiliki profil obat. Gunakan aksi Ubah untuk memperbarui profil obat tersebut.',
        });
      }

      try {
        const res = await client.query<CreateDrugProfileQueryRow2>(
          CREATE_DRUG_PROFILE_INSERT_DRUG_PROFILES_SQL,
          [
            orgId,
            dto.product_id,
            dto.generic_name.trim(),
            dto.active_ingredient?.trim() || null,
            dto.dosage_form,
            dto.strength_description?.trim() || null,
            dto.is_prescription_required ?? true,
            dto.is_controlled_substance ?? false,
            dto.controlled_schedule_code?.trim() || null,
            dto.storage_requirements?.trim() || null,
          ],
        );
        return {
          ...res.rows[0]!,
          product_name: pRes.rows[0].name,
          product_sku: pRes.rows[0].sku,
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Produk ini sudah memiliki profil obat. Gunakan aksi Ubah untuk memperbarui profil obat tersebut.',
          });
        }
        throw err;
      }
    });
  }

  async updateDrugProfile(
    auth: AuthContext,
    drugProfileId: string,
    dto: UpdateDrugProfileDto,
  ): Promise<DrugProfileView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [drugProfileId, orgId];
      let idx = 3;

      if (dto.generic_name !== undefined) {
        sets.push(`generic_name = $${idx++}`);
        vals.push(dto.generic_name.trim());
      }
      if (dto.active_ingredient !== undefined) {
        sets.push(`active_ingredient = $${idx++}`);
        vals.push(dto.active_ingredient?.trim() || null);
      }
      if (dto.dosage_form !== undefined) {
        sets.push(`dosage_form = $${idx++}`);
        vals.push(dto.dosage_form);
      }
      if (dto.strength_description !== undefined) {
        sets.push(`strength_description = $${idx++}`);
        vals.push(dto.strength_description?.trim() || null);
      }
      if (dto.is_prescription_required !== undefined) {
        sets.push(`is_prescription_required = $${idx++}`);
        vals.push(dto.is_prescription_required);
      }
      if (dto.is_controlled_substance !== undefined) {
        sets.push(`is_controlled_substance = $${idx++}`);
        vals.push(dto.is_controlled_substance);
      }
      if (dto.controlled_schedule_code !== undefined) {
        sets.push(`controlled_schedule_code = $${idx++}`);
        vals.push(dto.controlled_schedule_code?.trim() || null);
      }
      if (dto.storage_requirements !== undefined) {
        sets.push(`storage_requirements = $${idx++}`);
        vals.push(dto.storage_requirements?.trim() || null);
      }

      const res = await client.query<DrugProfileView>(
        buildUpdateDrugProfileSql(sets.join(', ')),
        vals,
      );
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Profil obat tidak ditemukan.',
        });
      }
      return res.rows[0];
    });
  }

  async deleteDrugProfile(
    auth: AuthContext,
    drugProfileId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockDrugProfileForDeleteRow>(
        LOCK_DRUG_PROFILE_FOR_DELETE_SQL,
        [drugProfileId, orgId],
      );
      const profile = lockRes.rows[0];
      if (!profile) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Profil obat tidak ditemukan.',
        });
      }

      const usageRes = await client.query<DrugProfileInteractionUsageRow>(
        CHECK_DRUG_PROFILE_INTERACTION_USAGE_SQL,
        [orgId, drugProfileId],
      );
      if (usageRes.rows[0]?.has_interactions) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Profil obat masih terhubung dengan aturan interaksi obat. Hapus aturan interaksi terkait terlebih dahulu.',
        });
      }

      await client.query(DELETE_DRUG_PROFILE_SQL, [drugProfileId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'pharmacy.drug_profile.deleted',
        resourceType: 'DRUG_PROFILE',
        resourceId: drugProfileId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { product_id: profile.product_id, generic_name: profile.generic_name },
      });

      return { deleted: true, id: drugProfileId };
    });
  }

  async createDrugInteraction(auth: AuthContext, dto: CreateDrugInteractionDto) {
    const orgId = auth.organizationId as string;
    if (dto.drug_profile_a_id === dto.drug_profile_b_id) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Profil obat A dan obat B harus berbeda.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query(CREATE_DRUG_INTERACTION_INSERT_DRUG_INTERACTION_RULES_SQL, [
          orgId,
          dto.drug_profile_a_id,
          dto.drug_profile_b_id,
          dto.severity,
          dto.clinical_guidance.trim(),
          dto.requires_override ?? true,
        ]);
        return res.rows[0];
      } catch (err) {
        const pg = getPgErrorInfo(err);
        if (pg.code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Aturan interaksi untuk pasangan obat ini sudah terdaftar.',
          });
        }
        if (pg.code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Salah satu profil obat tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateDrugInteraction(
    auth: AuthContext,
    interactionId: string,
    dto: UpdateDrugInteractionDto,
    correlationId?: string,
  ): Promise<DrugInteractionRuleView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [interactionId, orgId];
      let idx = 3;

      if (dto.severity !== undefined) {
        sets.push(`severity = $${idx++}::"SeverityLevel"`);
        vals.push(dto.severity);
      }
      if (dto.clinical_guidance !== undefined) {
        sets.push(`clinical_guidance = $${idx++}`);
        vals.push(dto.clinical_guidance.trim());
      }
      if (dto.requires_override !== undefined) {
        sets.push(`requires_override = $${idx++}`);
        vals.push(dto.requires_override);
      }

      const res = await client.query<DrugInteractionRuleView>(
        buildUpdateDrugInteractionSql(sets.join(', ')),
        vals,
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Aturan interaksi obat tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'pharmacy.drug_interaction.updated',
        resourceType: 'DRUG_INTERACTION_RULE',
        resourceId: interactionId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { severity: row.severity, requires_override: row.requires_override },
      });

      return row;
    });
  }

  async deleteDrugInteraction(
    auth: AuthContext,
    interactionId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<DeleteDrugInteractionRow>(DELETE_DRUG_INTERACTION_SQL, [
        interactionId,
        orgId,
      ]);
      const deleted = res.rows[0];
      if (!deleted) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Aturan interaksi obat tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'pharmacy.drug_interaction.deleted',
        resourceType: 'DRUG_INTERACTION_RULE',
        resourceId: interactionId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          drug_profile_a_id: deleted.drug_profile_a_id,
          drug_profile_b_id: deleted.drug_profile_b_id,
        },
      });

      return { deleted: true, id: interactionId };
    });
  }

  async listPrescriptions(
    auth: AuthContext,
    status?: string,
    petId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: PrescriptionView[] } | EnvelopedPayload<{ items: PrescriptionView[] }>> {
    const orgId = auth.organizationId as string;
    const trimmedStatus = status?.trim();
    if (trimmedStatus && !(PRESCRIPTION_STATUSES as readonly string[]).includes(trimmedStatus)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status resep tidak valid.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (trimmedStatus) {
        conds.push(`status = $${idx++}::"PrescriptionStatus"`);
        vals.push(trimmedStatus);
      }
      if (petId) {
        conds.push(`pet_id = $${idx++}`);
        vals.push(petId);
      }
      const { rows, meta } = await queryPaginatedRows<ListPrescriptionsQueryRow>(
        client,
        buildListPrescriptionsSELECTPrescriptionsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      const items: PrescriptionView[] = [];
      for (const r of rows) {
        const view = await this.loadPrescriptionInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createPrescription(
    auth: AuthContext,
    dto: CreatePrescriptionDto,
    correlationId?: string,
  ): Promise<PrescriptionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const rxId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const encRes = await client.query<CreatePrescriptionEncounterQueryRow>(
        CREATE_PRESCRIPTION_SELECT_ENCOUNTERS_SQL,
        [dto.encounter_id, orgId, dto.pet_id],
      );
      const enc = encRes.rows[0];
      if (!enc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kunjungan klinis atau pasien tidak ditemukan.',
        });
      }
      if (enc.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Kunjungan klinis milik cabang lain.',
        });
      }
      if (enc.status === 'VOIDED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Tidak dapat menerbitkan resep untuk kunjungan klinis yang sudah dibatalkan.',
        });
      }

      await this.validatePrescriptionItemsInTx(client, orgId, dto.items);

      const rxRes = await client.query<ListPrescriptionsQueryRow>(
        CREATE_PRESCRIPTION_INSERT_PRESCRIPTIONS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          dto.encounter_id,
          auth.userId,
          dto.expires_at ?? null,
          dto.notes?.trim() ?? null,
        ],
      );
      const id = rxRes.rows[0]!.id;

      try {
        for (const item of dto.items) {
          await client.query(CREATE_PRESCRIPTION_INSERT_PRESCRIPTION_ITEMS_SQL, [
            orgId,
            id,
            item.product_id,
            item.product_variant_id ?? null,
            item.unit_of_measure_id ?? null,
            item.instructions.trim(),
            item.dosage_notes?.trim() ?? null,
            item.quantity_prescribed,
          ]);
        }
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Varian obat atau satuan ukur tidak ditemukan pada organisasi aktif.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'prescription.created',
        resourceType: 'PRESCRIPTION',
        resourceId: id,
        outcome: 'SUCCESS',
        correlationId,
      });

      return id;
    });

    return this.getPrescriptionById(auth, rxId, { correlationId });
  }

  async updatePrescription(
    auth: AuthContext,
    rxId: string,
    dto: UpdatePrescriptionDto,
    correlationId?: string,
  ): Promise<PrescriptionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<AuthorizePrescriptionQueryRow>(
        AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL,
        [rxId, orgId],
      );
      const rx = res.rows[0];
      if (!rx) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resep tidak ditemukan.',
        });
      }
      if (rx.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Resep milik cabang lain.',
        });
      }
      if (rx.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi resep sudah berubah.',
        });
      }
      if (rx.status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Hanya resep berstatus DRAFT yang dapat diubah (status saat ini: ${rx.status}).`,
        });
      }

      if (dto.items !== undefined) {
        await this.validatePrescriptionItemsInTx(client, orgId, dto.items);
        await client.query(DELETE_PRESCRIPTION_ITEMS_BY_RX_SQL, [orgId, rxId]);
        try {
          for (const item of dto.items) {
            await client.query(CREATE_PRESCRIPTION_INSERT_PRESCRIPTION_ITEMS_SQL, [
              orgId,
              rxId,
              item.product_id,
              item.product_variant_id ?? null,
              item.unit_of_measure_id ?? null,
              item.instructions.trim(),
              item.dosage_notes?.trim() ?? null,
              item.quantity_prescribed,
            ]);
          }
        } catch (err) {
          if (getPgErrorInfo(err).code === '23503') {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Varian obat atau satuan ukur tidak ditemukan pada organisasi aktif.',
            });
          }
          throw err;
        }
      }

      const sets = ['version = version + 1', 'updated_at = NOW()'];
      const vals: unknown[] = [rxId, orgId];
      let idx = 3;

      if (dto.expires_at !== undefined) {
        sets.push(`expires_at = $${idx++}::timestamptz`);
        vals.push(dto.expires_at ?? null);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes?.trim() || null);
      }

      await client.query(buildUpdatePrescriptionSql(sets.join(', ')), vals);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.prescription.updated',
        resourceType: 'PRESCRIPTION',
        resourceId: rxId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          version: rx.version + 1,
          items_replaced: dto.items !== undefined,
          item_count: dto.items?.length,
        },
      });
    });

    return this.getPrescriptionById(auth, rxId, { correlationId });
  }

  async deletePrescription(
    auth: AuthContext,
    rxId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockPrescriptionForDeleteRow>(
        LOCK_PRESCRIPTION_FOR_DELETE_SQL,
        [rxId, orgId],
      );
      const rx = lockRes.rows[0];
      if (!rx) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resep tidak ditemukan.',
        });
      }
      if (rx.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Resep milik cabang lain.',
        });
      }
      if (rx.status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Hanya resep berstatus DRAFT yang dapat dihapus (status saat ini: ${rx.status}).`,
        });
      }

      const usageRes = await client.query<PrescriptionUsageRow>(CHECK_PRESCRIPTION_USAGE_SQL, [
        orgId,
        rxId,
      ]);
      const usage = usageRes.rows[0];
      if (usage?.has_dispensings || usage?.has_compounding || usage?.has_mar) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Resep tidak dapat dihapus karena masih terhubung dengan catatan dispensing, batch racikan, atau pemberian obat (MAR).',
        });
      }

      await client.query(DELETE_PRESCRIPTION_ITEMS_BY_RX_SQL, [orgId, rxId]);
      await client.query(DELETE_PRESCRIPTION_SQL, [rxId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.prescription.deleted',
        resourceType: 'PRESCRIPTION',
        resourceId: rxId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { pet_id: rx.pet_id, previous_status: rx.status },
      });

      return { deleted: true, id: rxId };
    });
  }

  async getPrescriptionById(
    auth: AuthContext,
    rxId: string,
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<PrescriptionView> {
    const orgId = auth.organizationId as string;
    const view = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const loaded = await this.loadPrescriptionInTx(client, orgId, rxId);
      if (!loaded) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'prescription.read',
          resourceType: 'PRESCRIPTION',
          resourceId: rxId,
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
        resourceType: 'PRESCRIPTION',
        resourceId: rxId,
        accessAction: 'VIEW',
        correlationId: meta?.correlationId,
        ipAddress: meta?.ipAddress,
      });
      return loaded;
    });

    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Resep tidak ditemukan.',
      });
    }
    return view;
  }

  async authorizePrescription(
    auth: AuthContext,
    rxId: string,
    dto: PharmacyVersionDto,
    correlationId?: string,
  ): Promise<PrescriptionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<AuthorizePrescriptionQueryRow>(
        AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL,
        [rxId, orgId],
      );
      const rx = res.rows[0];
      if (!rx) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resep tidak ditemukan.',
        });
      }
      if (rx.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Resep milik cabang lain.',
        });
      }
      if (rx.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi resep sudah berubah.',
        });
      }
      if (rx.status !== 'DRAFT' && rx.status !== 'PENDING_REVIEW') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Resep berstatus ${rx.status} tidak dapat diotorisasi.`,
        });
      }

      await client.query(AUTHORIZE_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL, [
        rxId,
        orgId,
        auth.userId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'prescription.authorized',
        resourceType: 'PRESCRIPTION',
        resourceId: rxId,
        outcome: 'SUCCESS',
        correlationId,
      });
    });

    return this.getPrescriptionById(auth, rxId, { correlationId });
  }

  async cancelPrescription(
    auth: AuthContext,
    rxId: string,
    dto: CancelPrescriptionDto,
    correlationId?: string,
  ): Promise<PrescriptionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<AuthorizePrescriptionQueryRow>(
        AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL,
        [rxId, orgId],
      );
      const rx = res.rows[0];
      if (!rx) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resep tidak ditemukan.',
        });
      }
      if (rx.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Resep milik cabang lain.',
        });
      }
      if (rx.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi resep sudah berubah.',
        });
      }
      if (
        rx.status === 'DISPENSED' ||
        rx.status === 'PARTIALLY_DISPENSED' ||
        rx.status === 'CANCELLED'
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Resep yang sudah di-dispense atau dibatalkan tidak dapat dibatalkan ulang.',
        });
      }

      await client.query(CANCEL_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL, [
        rxId,
        orgId,
        auth.userId,
        dto.cancel_reason.trim(),
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'prescription.cancelled',
        resourceType: 'PRESCRIPTION',
        resourceId: rxId,
        outcome: 'SUCCESS',
        reason: dto.cancel_reason.trim(),
        correlationId,
      });
    });

    return this.getPrescriptionById(auth, rxId, { correlationId });
  }

  async createDispensing(
    auth: AuthContext,
    rxId: string,
    dto: CreateDispensingDto,
  ): Promise<DispensingView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const dispId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const rxRes = await client.query<CreateDispensingQueryRow>(
        CREATE_DISPENSING_SELECT_PRESCRIPTIONS_SQL,
        [rxId, orgId],
      );
      const rx = rxRes.rows[0];
      if (!rx) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resep tidak ditemukan.',
        });
      }
      if (rx.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Resep milik cabang lain.',
        });
      }
      if (rx.status !== 'AUTHORIZED' && rx.status !== 'PARTIALLY_DISPENSED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'PRESCRIPTION_NOT_AUTHORIZED',
          message: 'Resep belum diotorisasi sehingga belum dapat dibuatkan dispensing.',
        });
      }

      const whRes = await client.query<CreateDispensingQueryRow2>(
        CREATE_DISPENSING_SELECT_WAREHOUSES_SQL,
        [dto.warehouse_id, orgId],
      );
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang farmasi tidak ditemukan.',
        });
      }
      if (wh.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'WAREHOUSE_BRANCH_MISMATCH',
          message: 'Gudang dispensing harus milik cabang aktif.',
        });
      }

      // Validasi kesesuaian varian dengan item resep serta kewajiban pemilihan batch/kedaluwarsa
      const rxItemsRes = await client.query<PrescriptionItemValidationRow>(
        SELECT_PRESCRIPTION_ITEMS_FOR_VALIDATION_SQL,
        [orgId, rxId],
      );
      const rxItemById = new Map(rxItemsRes.rows.map((r) => [r.id, r]));

      const variantIds = [...new Set(dto.items.map((i) => i.product_variant_id))];
      const variantPoliciesRes = await client.query<ProductVariantPolicyRow>(
        SELECT_VARIANT_POLICY_SQL,
        [orgId, variantIds],
      );
      const variantPolicyById = new Map(variantPoliciesRes.rows.map((v) => [v.id, v]));

      for (const item of dto.items) {
        const rxItem = rxItemById.get(item.prescription_item_id);
        if (!rxItem) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Item resep tidak ditemukan pada resep yang dipilih.',
          });
        }
        const variant = variantPolicyById.get(item.product_variant_id);
        if (!variant) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Varian produk obat tidak ditemukan.',
          });
        }
        if (variant.product_id !== rxItem.product_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Varian obat yang diserahkan tidak sesuai dengan produk pada resep dokter.',
          });
        }
        if (rxItem.product_variant_id && rxItem.product_variant_id !== item.product_variant_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Varian obat yang diserahkan harus sesuai dengan varian spesifik pada resep.',
          });
        }
        if ((variant.track_batch || variant.track_expiry) && !item.product_batch_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Produk obat ini mewajibkan pemilihan batch untuk validasi kedaluwarsa dan penarikan obat.',
          });
        }
      }

      const dRes = await client.query<ListPrescriptionsQueryRow>(
        CREATE_DISPENSING_INSERT_DISPENSINGS_SQL,
        [orgId, branchId, wh.id, rxId, auth.userId],
      );
      const id = dRes.rows[0]!.id;

      for (const item of dto.items) {
        await client.query(CREATE_DISPENSING_INSERT_DISPENSING_ITEMS_SQL, [
          orgId,
          id,
          item.prescription_item_id,
          item.product_variant_id,
          item.product_batch_id ?? null,
          item.quantity,
        ]);
      }

      return id;
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadDispensingInTx(c, orgId, dispId),
    ))!;
  }

  async confirmDispensing(
    auth: AuthContext,
    dispensingId: string,
    dto: PharmacyVersionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<DispensingView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<DispensingView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/dispensings/${dispensingId}/confirm`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const dRes = await client.query<ConfirmDispensingQueryRow>(
            CONFIRM_DISPENSING_SELECT_DISPENSINGS_SQL,
            [dispensingId, orgId],
          );
          const disp = dRes.rows[0];
          if (!disp) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Catatan dispensing tidak ditemukan.',
            });
          }
          if (disp.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Dispensing ini milik cabang lain.',
            });
          }
          if (disp.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi dispensing sudah berubah.',
            });
          }
          if (disp.status !== 'DRAFT') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: `Dispensing berstatus ${disp.status} tidak dapat dikonfirmasi lagi.`,
            });
          }

          // Kunci Prescription + PrescriptionItems
          const rxRes = await client.query<ConfirmDispensingQueryRow2>(
            CONFIRM_DISPENSING_SELECT_PRESCRIPTIONS_SQL,
            [disp.prescription_id, orgId],
          );
          const rx = rxRes.rows[0]!;
          if (rx.status !== 'AUTHORIZED' && rx.status !== 'PARTIALLY_DISPENSED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'PRESCRIPTION_NOT_AUTHORIZED',
              message: 'Resep tidak berstatus AUTHORIZED / PARTIALLY_DISPENSED.',
            });
          }
          if (rx.is_expired) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'PRESCRIPTION_EXPIRED',
              message: 'Masa berlaku resep telah kedaluwarsa.',
            });
          }

          const itemsRes = await client.query<ConfirmDispensingQueryRow3>(
            CONFIRM_DISPENSING_SELECT_DISPENSING_ITEMS_SQL,
            [orgId, dispensingId],
          );

          // Validasi kesesuaian varian terhadap resep & kebijakan pelacakan batch/kedaluwarsa
          const rxItemsRes = await client.query<PrescriptionItemValidationRow>(
            SELECT_PRESCRIPTION_ITEMS_FOR_VALIDATION_SQL,
            [orgId, disp.prescription_id],
          );
          const rxItemById = new Map(rxItemsRes.rows.map((r) => [r.id, r]));

          const uniqueVariantIds = [...new Set(itemsRes.rows.map((i) => i.product_variant_id))];
          const variantPolicyRes =
            uniqueVariantIds.length > 0
              ? await client.query<ProductVariantPolicyRow>(SELECT_VARIANT_POLICY_SQL, [
                  orgId,
                  uniqueVariantIds,
                ])
              : { rows: [] as ProductVariantPolicyRow[] };
          const variantPolicyById = new Map(variantPolicyRes.rows.map((v) => [v.id, v]));

          // 1. Agregasi total kuantitas per prescription_item_id SEBELUM cek over-dispense (aman untuk split-batch)
          const aggregatedRes = await client.query<DispensingAggregatedQtyRow>(
            SELECT_AGGREGATED_DISPENSING_QTY_SQL,
            [orgId, dispensingId],
          );
          for (const agg of aggregatedRes.rows) {
            const piRes = await client.query<ConfirmDispensingQueryRow4>(
              CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_SQL,
              [agg.prescription_item_id, disp.prescription_id, orgId, agg.total_quantity],
            );
            if (!piRes.rows[0]) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Item resep tidak ditemukan.',
              });
            }
            if (piRes.rows[0].over_dispense) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'PRESCRIPTION_OVER_DISPENSE',
                message: 'Jumlah obat yang diserahkan melebihi jumlah pada resep dokter.',
              });
            }
          }

          const movements: StockMovementLineInput[] = [];

          for (const item of itemsRes.rows) {
            const rxItem = rxItemById.get(item.prescription_item_id);
            const variant = variantPolicyById.get(item.product_variant_id);
            if (!rxItem || !variant) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Item resep atau varian obat tidak ditemukan.',
              });
            }
            if (variant.product_id !== rxItem.product_id) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Varian obat yang diserahkan tidak sesuai dengan produk pada resep dokter.',
              });
            }
            if (
              rxItem.product_variant_id &&
              rxItem.product_variant_id !== item.product_variant_id
            ) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Varian obat yang diserahkan harus sesuai dengan varian spesifik pada resep.',
              });
            }
            if ((variant.track_batch || variant.track_expiry) && !item.product_batch_id) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Produk obat ini mewajibkan pemilihan batch untuk validasi kedaluwarsa dan penarikan obat.',
              });
            }

            // 2. Validasi batch: blokir BATCH_RECALLED dan BATCH_EXPIRED (ADR-0004 & keselamatan klinis)
            if (item.product_batch_id) {
              const bRes = await client.query<ConfirmDispensingQueryRow5>(
                CONFIRM_DISPENSING_SELECT_PRODUCT_BATCHES_SQL,
                [item.product_batch_id, orgId, disp.warehouse_id, item.product_variant_id],
              );
              const batch = bRes.rows[0];
              if (!batch) {
                throw new DomainException({
                  status: HttpStatus.NOT_FOUND,
                  code: 'RESOURCE_NOT_FOUND',
                  message: 'Batch obat tidak ditemukan pada gudang yang dipilih.',
                });
              }
              if (batch.is_recalled) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  subCode: 'BATCH_RECALLED',
                  message:
                    'Batch obat ini sedang dalam status penarikan (RECALL) dan dilarang diserahkan.',
                });
              }
              if (batch.is_expired) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  subCode: 'BATCH_EXPIRED',
                  message:
                    'Batch obat ini telah melewati tanggal kedaluwarsa dan dilarang diserahkan.',
                });
              }
            }

            movements.push({
              warehouseId: disp.warehouse_id,
              branchId,
              productVariantId: item.product_variant_id,
              batchId: item.product_batch_id,
              movementType: 'DISPENSING',
              quantityDelta: `-${item.quantity}`,
              referenceType: 'DISPENSING',
              referenceId: dispensingId,
              reason: `Dispensing resep ${disp.prescription_id}`,
            });
          }

          // 3. Kurangi stok secara atomik via InventoryService facade
          const posted = await this.inventory.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: movements,
          });

          // 4. Perbarui quantity_dispensed (per item resep teragregasi) & tulis ControlledMedicineLog bila obat terkontrol
          for (const agg of aggregatedRes.rows) {
            await client.query(CONFIRM_DISPENSING_UPDATE_PRESCRIPTION_ITEMS_SQL, [
              agg.prescription_item_id,
              disp.prescription_id,
              orgId,
              agg.total_quantity,
            ]);
          }

          for (const item of itemsRes.rows) {
            const ctrlRes = await client.query<ConfirmDispensingQueryRow6>(
              CONFIRM_DISPENSING_SELECT_PRODUCT_VARIANTS_SQL,
              [item.product_variant_id, orgId],
            );
            if (ctrlRes.rows[0]?.is_controlled) {
              const matched = posted.find(
                (p) =>
                  p.product_variant_id === item.product_variant_id &&
                  p.batch_id === item.product_batch_id,
              );
              const balanceAfter =
                matched?.balance_after ??
                (await this.resolveWarehouseStockBalanceInTx(
                  client,
                  orgId,
                  disp.warehouse_id,
                  item.product_variant_id,
                  item.product_batch_id,
                ));
              await client.query(CONFIRM_DISPENSING_INSERT_CONTROLLED_MEDICINE_LOGS_SQL, [
                orgId,
                branchId,
                disp.warehouse_id,
                item.product_variant_id,
                item.product_batch_id,
                `-${item.quantity}`,
                balanceAfter,
                dispensingId,
                auth.userId,
              ]);
            }
          }

          const remRes = await client.query<ConfirmDispensingQueryRow7>(
            CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_2_SQL,
            [orgId, disp.prescription_id],
          );
          const nextRxStatus =
            Number(remRes.rows[0]?.rem ?? '0') === 0 ? 'DISPENSED' : 'PARTIALLY_DISPENSED';

          await client.query(CONFIRM_DISPENSING_UPDATE_PRESCRIPTIONS_SQL, [
            disp.prescription_id,
            orgId,
            nextRxStatus,
          ]);

          await client.query(CONFIRM_DISPENSING_UPDATE_DISPENSINGS_SQL, [dispensingId, orgId]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'dispensing.confirmed',
            resourceType: 'DISPENSING',
            resourceId: dispensingId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: {
              prescription_id: disp.prescription_id,
              next_prescription_status: nextRxStatus,
            },
          });

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Dispensing',
            aggregateId: dispensingId,
            eventType: 'dispensing.confirmed',
            correlationId,
            payload: { dispensing_id: dispensingId, prescription_id: disp.prescription_id },
          });

          return (await this.loadDispensingInTx(client, orgId, dispensingId))!;
        },
      });
    });

    return exec.body;
  }

  async recordMedicationAdministration(
    auth: AuthContext,
    dto: CreateMedicationAdministrationDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ) {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx(client, {
        organizationId: orgId,
        endpointKey: 'POST:/medication-administrations',
        idempotencyKey: idempotencyKey ?? `medadmin-${auth.userId}-${Date.now()}`,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          // 0. Validasi dosis positif
          const dosePosRes = await client.query<MarDosePosCheckRow>(CHECK_MAR_DOSE_POS_SQL, [
            dto.dose_quantity,
          ]);
          if (!dosePosRes.rows[0]?.is_pos) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'VALIDATION_ERROR',
              message: 'Jumlah dosis pemberian obat harus lebih besar dari nol.',
            });
          }

          // 0b. Validasi referensi pasien, sesi rawat inap, dan resep milik tenant/pasien aktif
          const petRes = await client.query<ListPrescriptionsQueryRow>(
            SELECT_ACTIVE_PET_BY_ID_SQL,
            [dto.pet_id, orgId],
          );
          if (!petRes.rows[0]) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pasien hewan tidak ditemukan.',
            });
          }

          if (dto.admission_id) {
            const admRes = await client.query<ListPrescriptionsQueryRow>(
              SELECT_ADMISSION_FOR_MAR_SQL,
              [dto.admission_id, orgId, branchId, dto.pet_id],
            );
            if (!admRes.rows[0]) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message:
                  'Sesi rawat inap tidak ditemukan atau bukan milik pasien dan cabang aktif.',
              });
            }
          }

          if (dto.prescription_id) {
            const rxRes = await client.query<ListPrescriptionsQueryRow>(
              SELECT_PRESCRIPTION_FOR_MAR_SQL,
              [dto.prescription_id, orgId, dto.pet_id],
            );
            if (!rxRes.rows[0]) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Resep tidak ditemukan atau bukan milik pasien yang dipilih.',
              });
            }
          }

          let rxItem: MarPrescriptionItemCheckRow | undefined;
          if (dto.prescription_item_id) {
            const rxItemRes = await client.query<MarPrescriptionItemCheckRow>(
              SELECT_PRESCRIPTION_ITEM_FOR_MAR_SQL,
              [dto.prescription_item_id, orgId, dto.pet_id],
            );
            rxItem = rxItemRes.rows[0];
            if (!rxItem || (dto.prescription_id && rxItem.prescription_id !== dto.prescription_id)) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message:
                  'Item resep tidak ditemukan atau tidak sesuai dengan resep dan pasien yang dipilih.',
              });
            }
            if (rxItem.product_variant_id && rxItem.product_variant_id !== dto.product_variant_id) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Varian obat yang diberikan tidak sesuai dengan varian spesifik pada item resep yang dipilih.',
              });
            }
          }

          // 1. Validasi gudang sumber milik cabang aktif & aktif
          if (dto.source_warehouse_id) {
            const whRes = await client.query<CreateDispensingQueryRow2>(
              CREATE_DISPENSING_SELECT_WAREHOUSES_SQL,
              [dto.source_warehouse_id, orgId],
            );
            const wh = whRes.rows[0];
            if (!wh) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Gudang sumber obat tidak ditemukan atau tidak aktif.',
              });
            }
            if (wh.branch_id !== branchId) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'WAREHOUSE_BRANCH_MISMATCH',
                message: 'Gudang sumber pemberian obat harus milik cabang aktif.',
              });
            }
          }

          // 2. Cek kebijakan pelacakan batch/kedaluwarsa & status obat terkontrol
          const variantRes = await client.query<ProductVariantPolicyRow>(
            SELECT_VARIANT_POLICY_SQL,
            [orgId, [dto.product_variant_id]],
          );
          const variant = variantRes.rows[0];
          if (!variant) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Varian obat tidak ditemukan.',
            });
          }
          if (rxItem && variant.product_id !== rxItem.product_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Varian obat yang diberikan tidak sesuai dengan produk obat pada item resep yang dipilih.',
            });
          }
          if ((variant.track_batch || variant.track_expiry) && !dto.product_batch_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Obat ini mewajibkan pemilihan batch untuk validasi kedaluwarsa dan penarikan obat.',
            });
          }

          let batchWarehouseId: string | null = null;
          if (dto.product_batch_id) {
            const batchRes = await client.query<ProductBatchValidationRow>(
              SELECT_PRODUCT_BATCH_FOR_CLINICAL_USE_SQL,
              [dto.product_batch_id, orgId],
            );
            const batch = batchRes.rows[0];
            if (
              !batch ||
              batch.product_variant_id !== dto.product_variant_id ||
              (dto.source_warehouse_id && batch.warehouse_id !== dto.source_warehouse_id)
            ) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Batch obat tidak ditemukan pada varian/gudang yang dipilih.',
              });
            }
            if (batch.is_recalled) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'BATCH_RECALLED',
                message:
                  'Batch obat ini sedang dalam status penarikan (RECALL) dan dilarang diberikan kepada pasien.',
              });
            }
            if (batch.is_expired) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'BATCH_EXPIRED',
                message:
                  'Batch obat ini telah melewati tanggal kedaluwarsa dan dilarang diberikan kepada pasien.',
              });
            }
            batchWarehouseId = batch.warehouse_id;
          }

          const logWarehouseId = dto.source_warehouse_id ?? batchWarehouseId;
          if (variant.is_controlled && !logWarehouseId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Obat terkontrol wajib mencantumkan gudang sumber untuk pencatatan log obat terkontrol.',
            });
          }

          // 3. Guard anti-double-click 5 menit untuk pasien, varian, dan dosis yang identik
          const dupMarRes = await client.query<RecordMedicationAdministrationQueryRow>(
            CHECK_RECENT_DUPLICATE_MAR_SQL,
            [orgId, branchId, dto.pet_id, dto.product_variant_id, dto.dose_quantity],
          );
          if (dupMarRes.rows[0]) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              message:
                'Pemberian obat untuk pasien, varian, dan dosis yang sama baru saja tercatat dalam 5 menit terakhir. Periksa daftar MAR atau ubah catatan yang ada.',
            });
          }

          // 4. Validasi ketersediaan stok gudang (on_hand - reserved >= dose_quantity) sebelum memotong stok
          if (dto.source_warehouse_id) {
            const stockCheckRes = await client.query<MarStockAvailabilityRow>(
              CHECK_MAR_STOCK_AVAILABILITY_SQL,
              [
                orgId,
                dto.source_warehouse_id,
                dto.product_variant_id,
                dto.product_batch_id ?? null,
                dto.dose_quantity,
              ],
            );
            const stockRow = stockCheckRes.rows[0];
            if (!stockRow || stockRow.is_insufficient) {
              const availableNum = stockRow ? Number(stockRow.available_qty) : 0;
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'INSUFFICIENT_STOCK',
                message: `Stok gudang tidak mencukupi untuk pemberian obat ini (stok tersedia: ${availableNum}, dosis diminta: ${Number(dto.dose_quantity)}).`,
              });
            }
          }

          let ins;
          try {
            ins = await client.query<RecordMedicationAdministrationQueryRow>(
              RECORD_MEDICATION_ADMINISTRATION_INSERT_MEDICATION_ADMINISTRATIONS_SQL,
              [
                orgId,
                branchId,
                dto.pet_id,
                dto.admission_id ?? null,
                dto.prescription_id ?? null,
                dto.prescription_item_id ?? null,
                dto.product_variant_id,
                dto.product_batch_id ?? null,
                dto.source_warehouse_id ?? null,
                dto.dose_quantity,
                dto.dose_unit.trim(),
                dto.route,
                auth.userId,
                dto.notes?.trim() ?? null,
              ],
            );
          } catch (err) {
            if (getPgErrorInfo(err).code === '23503') {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message:
                  'Referensi pasien, rawat inap, resep, varian obat, batch, atau gudang tidak ditemukan.',
              });
            }
            throw err;
          }
          const rec = ins.rows[0]!;

          let balanceAfter: string | null = null;
          if (dto.source_warehouse_id) {
            const posted = await this.inventory.postMovementsInTx(client, {
              organizationId: orgId,
              actorUserId: auth.userId,
              correlationId,
              lines: [
                {
                  warehouseId: dto.source_warehouse_id,
                  branchId,
                  productVariantId: dto.product_variant_id,
                  batchId: dto.product_batch_id ?? null,
                  movementType: 'CONSUMPTION',
                  quantityDelta: `-${dto.dose_quantity}`,
                  referenceType: 'MED_ADMIN',
                  referenceId: rec.id,
                  reason: `Pemberian obat kepada pasien ${dto.pet_id}`,
                },
              ],
            });
            balanceAfter = posted[0]?.balance_after ?? null;
          }

          if (variant.is_controlled && logWarehouseId) {
            const resolvedBalance =
              balanceAfter ??
              (await this.resolveWarehouseStockBalanceInTx(
                client,
                orgId,
                logWarehouseId,
                dto.product_variant_id,
                dto.product_batch_id ?? null,
              ));
            await client.query(INSERT_CONTROLLED_MED_ADMIN_LOG_SQL, [
              orgId,
              branchId,
              logWarehouseId,
              dto.product_variant_id,
              dto.product_batch_id ?? null,
              `-${dto.dose_quantity}`,
              resolvedBalance,
              rec.id,
              auth.userId,
            ]);
          }

          return {
            id: rec.id,
            pet_id: dto.pet_id,
            product_variant_id: dto.product_variant_id,
            source_warehouse_id: dto.source_warehouse_id ?? null,
            dose_quantity: dto.dose_quantity,
            dose_unit: dto.dose_unit,
            route: dto.route,
            administered_at: rec.administered_at.toISOString(),
          };
        },
      });
    });

    return exec.body;
  }

  async updateMedicationAdministration(
    auth: AuthContext,
    marId: string,
    dto: UpdateMedicationAdministrationDto,
    correlationId?: string,
  ): Promise<MedicationAdministrationView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockMedAdminRow>(
        LOCK_MEDICATION_ADMINISTRATION_FOR_UPDATE_SQL,
        [marId, orgId],
      );
      const rec = lockRes.rows[0];
      if (!rec) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan pemberian obat (MAR) tidak ditemukan.',
        });
      }
      if (rec.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan MAR milik cabang lain.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [marId, orgId];
      let idx = 3;

      if (dto.dose_quantity !== undefined) {
        const cmpRes = await client.query<MarDoseCompareRow>(CHECK_MAR_DOSE_CHANGE_SQL, [
          dto.dose_quantity,
          rec.dose_quantity,
        ]);
        const cmp = cmpRes.rows[0];
        if (!cmp?.is_pos) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Jumlah dosis pemberian obat harus lebih besar dari nol.',
          });
        }
        if ((rec.source_warehouse_id !== null || rec.has_controlled_log) && cmp.is_changed) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Catatan MAR yang sudah memotong stok gudang atau tercatat pada buku besar obat terkontrol tidak dapat diubah jumlah dosisnya secara langsung. Gunakan tombol Hapus (jurnal pembalik akan dibuat otomatis) lalu catat ulang dosis yang benar.',
          });
        }
        if (rec.source_warehouse_id === null && !rec.has_controlled_log && cmp.is_changed) {
          sets.push(`dose_quantity = $${idx++}::numeric(20,6)`);
          vals.push(dto.dose_quantity);
        }
      }

      if (dto.dose_unit !== undefined) {
        sets.push(`dose_unit = $${idx++}`);
        vals.push(dto.dose_unit.trim());
      }
      if (dto.route !== undefined) {
        sets.push(`route = $${idx++}::"AdministrationRoute"`);
        vals.push(dto.route);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes?.trim() || null);
      }

      if (sets.length > 0) {
        await client.query(buildUpdateMedicationAdministrationSql(sets.join(', ')), vals);
      }

      const loadedRes = await client.query<ListMedicationAdministrationsQueryRow>(
        LOAD_MEDICATION_ADMINISTRATION_BY_ID_SQL,
        [marId, orgId],
      );
      const updated = loadedRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.mar.updated',
        resourceType: 'MEDICATION_ADMINISTRATION',
        resourceId: marId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          pet_id: rec.pet_id,
          product_variant_id: rec.product_variant_id,
          source_warehouse_id: rec.source_warehouse_id,
          dose_quantity: updated.dose_quantity,
          dose_unit: updated.dose_unit,
          route: updated.route,
        },
      });

      return {
        ...updated,
        administered_at: updated.administered_at.toISOString(),
      };
    });
  }

  async deleteMedicationAdministration(
    auth: AuthContext,
    marId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string; stock_reversed: boolean }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockMedAdminRow>(
        LOCK_MEDICATION_ADMINISTRATION_FOR_UPDATE_SQL,
        [marId, orgId],
      );
      const rec = lockRes.rows[0];
      if (!rec) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan pemberian obat (MAR) tidak ditemukan.',
        });
      }
      if (rec.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan MAR milik cabang lain.',
        });
      }

      let balanceAfter: string | null = null;
      let logWarehouseId: string | null = rec.source_warehouse_id;

      if (rec.source_warehouse_id !== null) {
        const posted = await this.inventory.postMovementsInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          correlationId,
          lines: [
            {
              warehouseId: rec.source_warehouse_id,
              branchId,
              productVariantId: rec.product_variant_id,
              batchId: rec.product_batch_id,
              movementType: 'RETURN',
              quantityDelta: String(rec.dose_quantity),
              referenceType: 'MED_ADMIN_REVERSAL',
              referenceId: rec.id,
              reason: 'Pembalik pembatalan catatan MAR',
            },
          ],
        });
        balanceAfter = posted[0]?.balance_after ?? null;
      } else if (rec.product_batch_id !== null) {
        const batchWhRes = await client.query<ProductBatchWarehouseRow>(
          SELECT_PRODUCT_BATCH_WAREHOUSE_SQL,
          [rec.product_batch_id, orgId],
        );
        logWarehouseId = batchWhRes.rows[0]?.warehouse_id ?? rec.controlled_log_warehouse_id;
      } else if (rec.has_controlled_log) {
        logWarehouseId = rec.controlled_log_warehouse_id;
      }

      const controlledLogReversed = Boolean(logWarehouseId && rec.has_controlled_log);
      if (controlledLogReversed && logWarehouseId) {
        const resolvedBalance =
          balanceAfter ??
          (await this.resolveWarehouseStockBalanceInTx(
            client,
            orgId,
            logWarehouseId,
            rec.product_variant_id,
            rec.product_batch_id,
          ));
        await client.query(INSERT_CONTROLLED_MED_ADMIN_REVERSAL_LOG_SQL, [
          orgId,
          branchId,
          logWarehouseId,
          rec.product_variant_id,
          rec.product_batch_id,
          String(rec.dose_quantity),
          resolvedBalance,
          rec.id,
          auth.userId,
        ]);
      }

      await client.query(DELETE_MEDICATION_ADMINISTRATION_SQL, [marId, orgId]);

      const stockReversed = Boolean(rec.source_warehouse_id);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.mar.deleted',
        resourceType: 'MEDICATION_ADMINISTRATION',
        resourceId: marId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          stock_reversed: stockReversed,
          controlled_log_reversed: controlledLogReversed,
          previous: {
            pet_id: rec.pet_id,
            product_variant_id: rec.product_variant_id,
            product_batch_id: rec.product_batch_id,
            source_warehouse_id: rec.source_warehouse_id,
            dose_quantity: rec.dose_quantity,
            dose_unit: rec.dose_unit,
            route: rec.route,
            administered_at: rec.administered_at.toISOString(),
            notes: rec.notes,
          },
        },
      });

      return { deleted: true, id: marId, stock_reversed: stockReversed };
    });
  }

  async listFefoBatches(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: DrugBatchFefoView[] } | EnvelopedPayload<{ items: DrugBatchFefoView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = [
        'pb.organization_id = $1',
        'w.branch_id = $2',
        'w.deleted_at IS NULL',
        'sb.quantity_on_hand > 0',
      ];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      const cleanWarehouseId = warehouseId?.trim();
      if (cleanWarehouseId) {
        conds.push(`pb.warehouse_id = $${idx++}`);
        vals.push(cleanWarehouseId);
      }
      const cleanVariantId = productVariantId?.trim();
      if (cleanVariantId) {
        conds.push(`pb.product_variant_id = $${idx++}`);
        vals.push(cleanVariantId);
      }
      const { rows, meta } = await queryPaginatedRows<ListFefoBatchesQueryRow>(
        client,
        buildListFefoBatchesSELECTProductBatchesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        batch_id: r.batch_id || r.id,
        expires_at: formatDateOnly(r.expires_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listDrugInteractions(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    { items: DrugInteractionRuleView[] } | EnvelopedPayload<{ items: DrugInteractionRuleView[] }>
  > {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['dir.organization_id = $1', 'dir.is_active = true'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(dpa.generic_name ILIKE $${idx} OR dpb.generic_name ILIKE $${idx} OR dir.clinical_guidance ILIKE $${idx} OR dir.severity::text ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<DrugInteractionRuleView>(
        client,
        buildListDrugInteractionsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      return wrapOptionalPagination({ items: rows }, meta);
    });
  }

  async listMedicationAdministrations(
    auth: AuthContext,
    petId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    | { items: MedicationAdministrationView[] }
    | EnvelopedPayload<{ items: MedicationAdministrationView[] }>
  > {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListMedicationAdministrationsQueryRow>(
        client,
        LIST_MEDICATION_ADMINISTRATIONS_SQL,
        [orgId, branchId, petId?.trim() || null],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      const items = rows.map((r) => ({
        ...r,
        administered_at: r.administered_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listControlledLogs(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    | { items: ControlledMedicineLogView[] }
    | EnvelopedPayload<{ items: ControlledMedicineLogView[] }>
  > {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListControlledLogsQueryRow>(
        client,
        LIST_CONTROLLED_LOGS_SELECT_CONTROLLED_MEDICINE_LOGS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({ ...r, occurred_at: r.occurred_at.toISOString() }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listRecalls(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    { items: MedicationRecallView[] } | EnvelopedPayload<{ items: MedicationRecallView[] }>
  > {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['mr.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(pv.name ILIKE $${idx} OR mr.batch_number ILIKE $${idx} OR mr.recall_reason ILIKE $${idx} OR COALESCE(mr.authority_ref, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<ListRecallsQueryRow>(
        client,
        buildListRecallsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        issued_at: r.issued_at.toISOString(),
        resolved_at: r.resolved_at ? r.resolved_at.toISOString() : null,
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createRecall(
    auth: AuthContext,
    dto: CreateMedicationRecallDto,
    correlationId?: string,
  ): Promise<MedicationRecallView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pvRes = await client.query<CreateDrugProfileQueryRow>(
        CREATE_RECALL_SELECT_PRODUCT_VARIANTS_SQL,
        [dto.product_variant_id, orgId],
      );
      if (!pvRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian obat tidak ditemukan.',
        });
      }

      if (dto.product_batch_id) {
        const batchRes = await client.query<ProductBatchValidationRow>(
          SELECT_PRODUCT_BATCH_FOR_CLINICAL_USE_SQL,
          [dto.product_batch_id, orgId],
        );
        const batch = batchRes.rows[0];
        if (!batch) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Batch obat tidak ditemukan pada organisasi aktif.',
          });
        }
        if (batch.product_variant_id !== dto.product_variant_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Batch obat yang dipilih tidak sesuai dengan varian produk yang ditarik.',
          });
        }
      }

      // Tandai seluruh batch yang cocok sebagai is_recalled = true secara atomik
      await client.query(CREATE_RECALL_UPDATE_PRODUCT_BATCHES_SQL, [
        orgId,
        dto.product_variant_id,
        dto.product_batch_id ?? null,
        dto.batch_number.trim(),
      ]);

      const res = await client.query<CreateRecallQueryRow>(
        CREATE_RECALL_INSERT_MEDICATION_RECALLS_SQL,
        [
          orgId,
          dto.product_variant_id,
          dto.product_batch_id ?? null,
          dto.batch_number.trim(),
          dto.recall_reason.trim(),
          dto.authority_ref?.trim() ?? null,
        ],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'pharmacy.recall.issued',
        resourceType: 'MEDICATION_RECALL',
        resourceId: res.rows[0]!.id,
        outcome: 'SUCCESS',
        reason: dto.recall_reason.trim(),
        correlationId,
        metadata: { batch_number: dto.batch_number.trim() },
      });

      return {
        id: res.rows[0]!.id,
        product_variant_id: dto.product_variant_id,
        variant_name: pvRes.rows[0].name,
        product_batch_id: dto.product_batch_id ?? null,
        batch_number: dto.batch_number.trim(),
        recall_reason: dto.recall_reason.trim(),
        authority_ref: dto.authority_ref?.trim() ?? null,
        issued_at: res.rows[0]!.issued_at.toISOString(),
        resolved_at: null,
      };
    });
  }

  // ===========================================================================
  // OBAT RACIKAN / COMPOUNDING (ADR-0015)
  // ===========================================================================

  async listCompoundingFormulas(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    { items: CompoundingFormulaView[] } | EnvelopedPayload<{ items: CompoundingFormulaView[] }>
  > {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(code ILIKE $${idx} OR name ILIKE $${idx} OR dosage_form ILIKE $${idx} OR strength_label ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<ListCompoundingFormulasQueryRow>(
        client,
        buildListCompoundingFormulasSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({
        ...r,
        created_at: r.created_at.toISOString(),
        updated_at: r.updated_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createCompoundingFormula(
    auth: AuthContext,
    dto: CreateCompoundingFormulaDto,
    correlationId?: string,
  ): Promise<CompoundingFormulaView> {
    const orgId = auth.organizationId as string;
    if (typeof dto.ingredients_json !== 'object' || dto.ingredients_json === null) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'ingredients_json harus berupa array atau objek JSON komposisi bahan.',
      });
    }

    const trimmedName = dto.name.trim();

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const dupNameRes = await client.query<ListPrescriptionsQueryRow>(
        CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_SQL,
        [orgId, trimmedName],
      );
      if (dupNameRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Nama formula racikan '${trimmedName}' sudah terdaftar.`,
        });
      }

      const manualCode = normalizeManualCode(dto.code);
      let finalCode: string;
      if (manualCode) {
        const dupCodeRes = await client.query<ListPrescriptionsQueryRow>(
          CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_SQL,
          [orgId, manualCode],
        );
        if (dupCodeRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode formula racikan '${manualCode}' sudah terdaftar pada organisasi ini.`,
          });
        }
        finalCode = manualCode;
      } else {
        finalCode = await generateUniqueCodeInTx(client, {
          prefix: 'CMP',
          segment: abbreviateCodeSegment(trimmedName, 3, 'RCK'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<ListPrescriptionsQueryRow>(
              CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_SQL,
              [orgId, candidate],
            );
            return Boolean(existsRes.rows[0]);
          },
        });
      }

      try {
        const res = await client.query<ListCompoundingFormulasQueryRow>(
          INSERT_COMPOUNDING_FORMULA_SQL,
          [
            orgId,
            finalCode,
            trimmedName,
            dto.dosage_form.trim().toUpperCase(),
            dto.strength_label.trim(),
            JSON.stringify(dto.ingredients_json),
            dto.beyond_use_days ?? 14,
            dto.instructions?.trim() ?? null,
          ],
        );
        const row = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'pharmacy.compounding.formula_created',
          resourceType: 'COMPOUNDING_FORMULA',
          resourceId: row.id,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { code: row.code, beyond_use_days: row.beyond_use_days },
        });

        return {
          ...row,
          created_at: row.created_at.toISOString(),
          updated_at: row.updated_at.toISOString(),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode formula racikan sudah terdaftar pada organisasi ini.',
          });
        }
        throw err;
      }
    });
  }

  async updateCompoundingFormula(
    auth: AuthContext,
    formulaId: string,
    dto: UpdateCompoundingFormulaDto,
    correlationId?: string,
  ): Promise<CompoundingFormulaView> {
    const orgId = auth.organizationId as string;
    if (
      dto.ingredients_json !== undefined &&
      (typeof dto.ingredients_json !== 'object' || dto.ingredients_json === null)
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'ingredients_json harus berupa array atau objek JSON komposisi bahan.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [formulaId, orgId];
      let idx = 3;

      if (dto.code !== undefined) {
        const normalizedCode = normalizeManualCode(dto.code);
        if (!normalizedCode) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Kode formula racikan tidak boleh kosong.',
          });
        }
        const dupCodeRes = await client.query<ListPrescriptionsQueryRow>(
          CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_EXCL_SQL,
          [orgId, normalizedCode, formulaId],
        );
        if (dupCodeRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode formula racikan '${normalizedCode}' sudah terdaftar pada organisasi ini.`,
          });
        }
        sets.push(`code = $${idx++}`);
        vals.push(normalizedCode);
      }
      if (dto.name !== undefined) {
        const trimmedName = dto.name.trim();
        const dupNameRes = await client.query<ListPrescriptionsQueryRow>(
          CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_EXCL_SQL,
          [orgId, trimmedName, formulaId],
        );
        if (dupNameRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Nama formula racikan '${trimmedName}' sudah terdaftar.`,
          });
        }
        sets.push(`name = $${idx++}`);
        vals.push(trimmedName);
      }
      if (dto.dosage_form !== undefined) {
        sets.push(`dosage_form = $${idx++}`);
        vals.push(dto.dosage_form.trim().toUpperCase());
      }
      if (dto.strength_label !== undefined) {
        sets.push(`strength_label = $${idx++}`);
        vals.push(dto.strength_label.trim());
      }
      if (dto.ingredients_json !== undefined) {
        sets.push(`ingredients_json = $${idx++}::jsonb`);
        vals.push(JSON.stringify(dto.ingredients_json));
      }
      if (dto.beyond_use_days !== undefined) {
        sets.push(`beyond_use_days = $${idx++}`);
        vals.push(dto.beyond_use_days);
      }
      if (dto.instructions !== undefined) {
        sets.push(`instructions = $${idx++}`);
        vals.push(dto.instructions?.trim() || null);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      try {
        const res = await client.query<ListCompoundingFormulasQueryRow>(
          buildUpdateCompoundingFormulaSql(sets.join(', ')),
          vals,
        );
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Formula racikan tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'pharmacy.compounding.formula_updated',
          resourceType: 'COMPOUNDING_FORMULA',
          resourceId: formulaId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { code: row.code, is_active: row.is_active },
        });

        return {
          ...row,
          created_at: row.created_at.toISOString(),
          updated_at: row.updated_at.toISOString(),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode formula racikan sudah terdaftar pada organisasi ini.',
          });
        }
        throw err;
      }
    });
  }

  async deleteCompoundingFormula(
    auth: AuthContext,
    formulaId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockCompoundingFormulaForDeleteRow>(
        LOCK_COMPOUNDING_FORMULA_FOR_DELETE_SQL,
        [formulaId, orgId],
      );
      const formula = lockRes.rows[0];
      if (!formula) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Formula racikan tidak ditemukan.',
        });
      }

      const usageRes = await client.query<CompoundingFormulaUsageRow>(
        CHECK_COMPOUNDING_FORMULA_USAGE_SQL,
        [orgId, formulaId],
      );
      if (usageRes.rows[0]?.has_records) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Formula racikan ini sudah memiliki riwayat batch peracikan sehingga tidak dapat dihapus.',
        });
      }

      await client.query(DELETE_COMPOUNDING_FORMULA_SQL, [formulaId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'pharmacy.compounding.formula_deleted',
        resourceType: 'COMPOUNDING_FORMULA',
        resourceId: formulaId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { code: formula.code, name: formula.name },
      });

      return { deleted: true, id: formulaId };
    });
  }

  async listCompoundingRecords(
    auth: AuthContext,
    formulaId?: string,
    petId?: string,
    query: { page?: string; page_size?: string; requested_branch_id?: string } = {},
  ): Promise<
    { items: CompoundingRecordView[] } | EnvelopedPayload<{ items: CompoundingRecordView[] }>
  > {
    const orgId = auth.organizationId as string;
    const requestedBranchId = query.requested_branch_id?.trim() || null;
    if (auth.branchScopeMode === 'EXPLICIT') {
      if (
        (requestedBranchId && !auth.allowedBranchIds.includes(requestedBranchId)) ||
        (auth.activeBranchId && !auth.allowedBranchIds.includes(auth.activeBranchId))
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki akses terhadap cabang yang dipilih.',
        });
      }
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['cr.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (auth.activeBranchId) {
        conds.push(`cr.branch_id = $${idx++}`);
        vals.push(auth.activeBranchId);
      } else if (auth.branchScopeMode === 'EXPLICIT') {
        conds.push(`cr.branch_id = ANY($${idx++}::uuid[])`);
        vals.push(auth.allowedBranchIds);
      }
      if (formulaId) {
        conds.push(`cr.formula_id = $${idx++}`);
        vals.push(formulaId);
      }
      if (petId) {
        conds.push(`cr.pet_id = $${idx++}`);
        vals.push(petId);
      }

      const { rows, meta } = await queryPaginatedRows<ListCompoundingRecordsQueryRow>(
        client,
        buildListCompoundingRecordsSELECTCompoundingRecordsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({
        ...r,
        beyond_use_date: formatDateOnly(r.beyond_use_date),
        created_at: r.created_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createCompoundingRecord(
    auth: AuthContext,
    dto: CreateCompoundingRecordDto,
    correlationId?: string,
  ): Promise<CompoundingRecordView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const fRes = await client.query<CreateCompoundingRecordQueryRow>(
        SELECT_COMPOUNDING_FORMULA_BY_ID_SQL,
        [dto.formula_id, orgId],
      );
      const formula = fRes.rows[0];
      if (!formula || !formula.is_active) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Formula racikan tidak ditemukan atau tidak aktif.',
        });
      }

      const qtyCheck = await client.query<CreateCompoundingRecordQueryRow2>(
        CREATE_COMPOUNDING_RECORD_SELECT_RECORDS_SQL,
        [dto.prepared_quantity],
      );
      if (!qtyCheck.rows[0]?.is_pos) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Jumlah racikan (prepared_quantity) harus lebih besar dari nol.',
        });
      }

      let petName: string | null = null;
      if (dto.pet_id) {
        const petRes = await client.query<CreateDrugProfileQueryRow>(
          CREATE_COMPOUNDING_RECORD_SELECT_PETS_SQL,
          [dto.pet_id, orgId],
        );
        if (!petRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien hewan tidak ditemukan.',
          });
        }
        petName = petRes.rows[0].name;
      }

      if (dto.prescription_id) {
        const rxRes = await client.query<ListPrescriptionsQueryRow>(
          CREATE_COMPOUNDING_RECORD_SELECT_PRESCRIPTIONS_SQL,
          [dto.prescription_id, orgId],
        );
        if (!rxRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Resep rujukan tidak ditemukan.',
          });
        }
      }

      if (dto.verified_by_user_id) {
        const verifierRes = await client.query<ActiveMembershipExistsRow>(
          CHECK_ACTIVE_ORG_MEMBERSHIP_SQL,
          [orgId, dto.verified_by_user_id],
        );
        if (!verifierRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Petugas verifikator tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const batchCode = formatCompoundingBatchCode(
        formula.code,
        ymd,
        crypto.randomBytes(3).toString('hex'),
      );

      let ins;
      try {
        ins = await client.query<CreateCompoundingRecordQueryRow3>(
          INSERT_COMPOUNDING_RECORD_SQL,
          [
            orgId,
            branchId,
            formula.id,
            dto.pet_id ?? null,
            dto.prescription_id ?? null,
            batchCode,
            dto.prepared_quantity,
            dto.unit_label.trim(),
            formula.beyond_use_days,
            auth.userId,
            dto.verified_by_user_id ?? null,
            dto.notes?.trim() ?? null,
          ],
        );
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Formula racikan, pasien, atau resep rujukan tidak ditemukan atau telah dihapus.',
          });
        }
        throw err;
      }

      const row = ins.rows[0]!;
      const budStr = formatDateOnly(row.beyond_use_date);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.compounding.recorded',
        resourceType: 'COMPOUNDING_RECORD',
        resourceId: row.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          formula_id: formula.id,
          formula_code: formula.code,
          batch_code: row.batch_code,
          beyond_use_date: budStr,
        },
      });

      return {
        ...row,
        formula_code: formula.code,
        formula_name: formula.name,
        pet_name: petName,
        beyond_use_date: budStr,
        created_at: row.created_at.toISOString(),
      };
    });
  }

  async updateCompoundingRecord(
    auth: AuthContext,
    recordId: string,
    dto: UpdateCompoundingRecordDto,
    correlationId?: string,
  ): Promise<CompoundingRecordView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockCompoundingRecordRow>(LOCK_COMPOUNDING_RECORD_SQL, [
        recordId,
        orgId,
      ]);
      const rec = lockRes.rows[0];
      if (!rec) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan batch peracikan tidak ditemukan.',
        });
      }
      if (rec.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan batch peracikan milik cabang lain.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [recordId, orgId];
      let idx = 3;

      if (dto.prepared_quantity !== undefined) {
        const qtyCheck = await client.query<CreateCompoundingRecordQueryRow2>(
          CREATE_COMPOUNDING_RECORD_SELECT_RECORDS_SQL,
          [dto.prepared_quantity],
        );
        if (!qtyCheck.rows[0]?.is_pos) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Jumlah racikan (prepared_quantity) harus lebih besar dari nol.',
          });
        }
        sets.push(`prepared_quantity = $${idx++}::numeric(20,4)`);
        vals.push(dto.prepared_quantity);
      }

      if (dto.unit_label !== undefined) {
        sets.push(`unit_label = $${idx++}`);
        vals.push(dto.unit_label.trim());
      }

      if (dto.beyond_use_date !== undefined) {
        if (!isValidIsoDateOnly(dto.beyond_use_date)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Tanggal Beyond-Use Date tidak valid (gunakan format YYYY-MM-DD).',
          });
        }
        sets.push(`beyond_use_date = $${idx++}::date`);
        vals.push(dto.beyond_use_date);
      }

      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes?.trim() || null);
      }

      if (sets.length > 0) {
        await client.query(buildUpdateCompoundingRecordSql(sets.join(', ')), vals);
      }

      const loadedRes = await client.query<ListCompoundingRecordsQueryRow>(
        LOAD_COMPOUNDING_RECORD_BY_ID_SQL,
        [recordId, orgId],
      );
      const updated = loadedRes.rows[0]!;
      const budStr = formatDateOnly(updated.beyond_use_date);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.compounding.record_updated',
        resourceType: 'COMPOUNDING_RECORD',
        resourceId: recordId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          batch_code: updated.batch_code,
          prepared_quantity: updated.prepared_quantity,
          unit_label: updated.unit_label,
          beyond_use_date: budStr,
        },
      });

      return {
        ...updated,
        beyond_use_date: budStr,
        created_at: updated.created_at.toISOString(),
      };
    });
  }

  async deleteCompoundingRecord(
    auth: AuthContext,
    recordId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockCompoundingRecordRow>(LOCK_COMPOUNDING_RECORD_SQL, [
        recordId,
        orgId,
      ]);
      const rec = lockRes.rows[0];
      if (!rec) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan batch peracikan tidak ditemukan.',
        });
      }
      if (rec.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Catatan batch peracikan milik cabang lain.',
        });
      }

      await client.query(DELETE_COMPOUNDING_RECORD_SQL, [recordId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'pharmacy.compounding.record_deleted',
        resourceType: 'COMPOUNDING_RECORD',
        resourceId: recordId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          batch_code: rec.batch_code,
          formula_id: rec.formula_id,
          prepared_quantity: rec.prepared_quantity,
          beyond_use_date: formatDateOnly(rec.beyond_use_date),
        },
      });

      return { deleted: true, id: recordId };
    });
  }

  private async resolveWarehouseStockBalanceInTx(
    client: PoolClient,
    orgId: string,
    warehouseId: string,
    productVariantId: string,
    batchId: string | null,
  ): Promise<string> {
    const res = await client.query<{ balance: string }>(SELECT_CONTROLLED_STOCK_BALANCE_SQL, [
      orgId,
      warehouseId,
      productVariantId,
      batchId,
    ]);
    return res.rows[0]?.balance ?? '0';
  }

  private async validatePrescriptionItemsInTx(
    client: PoolClient,
    orgId: string,
    items: readonly PrescriptionItemInputDto[],
  ): Promise<void> {
    if (items.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Resep wajib memiliki minimal satu baris obat.',
      });
    }

    assertNoDuplicatePrescriptionItems(items);

    for (const item of items) {
      const qty = Number(item.quantity_prescribed);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Jumlah obat pada resep harus lebih besar dari nol.',
        });
      }
    }

    const uniqueProductIds = [...new Set(items.map((i) => i.product_id))];
    const prodRes = await client.query<PrescriptionProductExistsRow>(
      SELECT_EXISTING_PRODUCTS_BY_IDS_SQL,
      [orgId, uniqueProductIds],
    );
    const existingProductIds = new Set(prodRes.rows.map((r) => r.id));
    for (const pid of uniqueProductIds) {
      if (!existingProductIds.has(pid)) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk obat tidak ditemukan pada katalog organisasi ini.',
        });
      }
    }

    const uniqueVariantIds = [
      ...new Set(items.map((i) => i.product_variant_id).filter((v): v is string => Boolean(v))),
    ];
    if (uniqueVariantIds.length > 0) {
      const varRes = await client.query<PrescriptionVariantMatchRow>(
        SELECT_EXISTING_VARIANTS_BY_IDS_SQL,
        [orgId, uniqueVariantIds],
      );
      const variantProductById = new Map(varRes.rows.map((r) => [r.id, r.product_id]));
      for (const item of items) {
        if (!item.product_variant_id) continue;
        const ownerProductId = variantProductById.get(item.product_variant_id);
        if (!ownerProductId) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Varian produk obat tidak ditemukan pada katalog organisasi ini.',
          });
        }
        if (ownerProductId !== item.product_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Varian obat tidak sesuai dengan produk yang dipilih.',
          });
        }
      }
    }

    const uniqueUomIds = [
      ...new Set(items.map((i) => i.unit_of_measure_id).filter((u): u is string => Boolean(u))),
    ];
    if (uniqueUomIds.length > 0) {
      const uomRes = await client.query<PrescriptionProductExistsRow>(
        SELECT_EXISTING_UOMS_BY_IDS_SQL,
        [orgId, uniqueUomIds],
      );
      const existingUomIds = new Set(uomRes.rows.map((r) => r.id));
      for (const uomId of uniqueUomIds) {
        if (!existingUomIds.has(uomId)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Varian obat atau satuan ukur tidak ditemukan pada organisasi aktif.',
          });
        }
      }
    }
  }

  private async loadPrescriptionInTx(
    client: PoolClient,
    orgId: string,
    rxId: string,
  ): Promise<PrescriptionView | null> {
    const res = await client.query<LoadPrescriptionInTxQueryRow>(
      LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTIONS_SQL,
      [rxId, orgId],
    );
    const rx = res.rows[0];
    if (!rx) return null;

    const itemsRes = await client.query<PrescriptionItemView>(
      LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTION_ITEMS_SQL,
      [orgId, rxId],
    );

    return {
      ...rx,
      authorized_at: rx.authorized_at ? rx.authorized_at.toISOString() : null,
      expires_at: rx.expires_at ? rx.expires_at.toISOString() : null,
      items: itemsRes.rows,
      created_at: rx.created_at.toISOString(),
    };
  }

  private async loadDispensingInTx(
    client: PoolClient,
    orgId: string,
    dispId: string,
  ): Promise<DispensingView | null> {
    const res = await client.query<LoadDispensingInTxQueryRow>(
      LOAD_DISPENSING_IN_TX_SELECT_DISPENSINGS_SQL,
      [dispId, orgId],
    );
    const d = res.rows[0];
    if (!d) return null;

    const itemsRes = await client.query<DispensingItemView>(
      LOAD_DISPENSING_IN_TX_SELECT_DISPENSING_ITEMS_SQL,
      [orgId, dispId],
    );

    return {
      ...d,
      confirmed_at: d.confirmed_at ? d.confirmed_at.toISOString() : null,
      items: itemsRes.rows,
      created_at: d.created_at.toISOString(),
    };
  }
}
