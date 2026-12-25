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
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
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
} from './pharmacy.dto';
import type {
  AuthorizePrescriptionQueryRow,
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
  CreateDrugProfileQueryRow,
  CreateDrugProfileQueryRow2,
  CreatePrescriptionEncounterQueryRow,
  CreateRecallQueryRow,
  DispensingAggregatedQtyRow,
  DispensingItemView,
  DispensingView,
  DrugBatchFefoView,
  DrugInteractionRuleView,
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
  MedicationAdministrationView,
  MedicationRecallView,
  PrescriptionItemValidationRow,
  PrescriptionItemView,
  PrescriptionView,
  ProductBatchValidationRow,
  ProductVariantPolicyRow,
  RecordMedicationAdministrationQueryRow,
} from './pharmacy.types';
import {
  AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL,
  AUTHORIZE_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL,
  CANCEL_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL,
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
  LIST_DRUG_INTERACTIONS_SQL,
  LIST_MEDICATION_ADMINISTRATIONS_SQL,
  CREATE_DISPENSING_INSERT_DISPENSINGS_SQL,
  CREATE_DISPENSING_INSERT_DISPENSING_ITEMS_SQL,
  CREATE_DISPENSING_SELECT_PRESCRIPTIONS_SQL,
  CREATE_DISPENSING_SELECT_WAREHOUSES_SQL,
  CREATE_DRUG_INTERACTION_INSERT_DRUG_INTERACTION_RULES_SQL,
  CREATE_DRUG_PROFILE_INSERT_DRUG_PROFILES_SQL,
  CREATE_DRUG_PROFILE_SELECT_PRODUCTS_SQL,
  CREATE_PRESCRIPTION_INSERT_PRESCRIPTIONS_SQL,
  CREATE_PRESCRIPTION_INSERT_PRESCRIPTION_ITEMS_SQL,
  CREATE_PRESCRIPTION_SELECT_ENCOUNTERS_SQL,
  CREATE_RECALL_INSERT_MEDICATION_RECALLS_SQL,
  CREATE_RECALL_SELECT_PRODUCT_VARIANTS_SQL,
  CREATE_RECALL_UPDATE_PRODUCT_BATCHES_SQL,
  INSERT_COMPOUNDING_FORMULA_SQL,
  INSERT_COMPOUNDING_RECORD_SQL,
  INSERT_CONTROLLED_MED_ADMIN_LOG_SQL,
  LIST_COMPOUNDING_FORMULAS_SQL,
  LIST_CONTROLLED_LOGS_SELECT_CONTROLLED_MEDICINE_LOGS_SQL,
  LIST_DRUG_PROFILES_SELECT_DRUG_PROFILES_SQL,
  LIST_RECALLS_SELECT_MEDICATION_RECALLS_SQL,
  LOAD_DISPENSING_IN_TX_SELECT_DISPENSINGS_SQL,
  LOAD_DISPENSING_IN_TX_SELECT_DISPENSING_ITEMS_SQL,
  LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTIONS_SQL,
  LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTION_ITEMS_SQL,
  RECORD_MEDICATION_ADMINISTRATION_INSERT_MEDICATION_ADMINISTRATIONS_SQL,
  SELECT_AGGREGATED_DISPENSING_QTY_SQL,
  SELECT_COMPOUNDING_FORMULA_BY_ID_SQL,
  SELECT_PRESCRIPTION_ITEMS_FOR_VALIDATION_SQL,
  SELECT_PRODUCT_BATCH_FOR_CLINICAL_USE_SQL,
  SELECT_VARIANT_POLICY_SQL,
  buildListCompoundingRecordsSELECTCompoundingRecordsSql,
  buildListFefoBatchesSELECTProductBatchesSql,
  buildListPrescriptionsSELECTPrescriptionsSql,
} from './pharmacy.queries';

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly inventory: InventoryService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async listDrugProfiles(auth: AuthContext): Promise<{ items: DrugProfileView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<DrugProfileView>(LIST_DRUG_PROFILES_SELECT_DRUG_PROFILES_SQL, [
        orgId,
      ]);
      return { items: res.rows };
    });
  }

  async createDrugProfile(auth: AuthContext, dto: CreateDrugProfileDto): Promise<DrugProfileView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pRes = await client.query<CreateDrugProfileQueryRow>(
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

      const res = await client.query<CreateDrugProfileQueryRow2>(
        CREATE_DRUG_PROFILE_INSERT_DRUG_PROFILES_SQL,
        [
          orgId,
          dto.product_id,
          dto.generic_name.trim(),
          dto.active_ingredient?.trim() ?? null,
          dto.dosage_form,
          dto.strength_description?.trim() ?? null,
          dto.is_prescription_required ?? true,
          dto.is_controlled_substance ?? false,
          dto.controlled_schedule_code?.trim() ?? null,
          dto.storage_requirements?.trim() ?? null,
        ],
      );
      return { ...res.rows[0]!, product_name: pRes.rows[0].name };
    });
  }

  async createDrugInteraction(auth: AuthContext, dto: CreateDrugInteractionDto) {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query(CREATE_DRUG_INTERACTION_INSERT_DRUG_INTERACTION_RULES_SQL, [
        orgId,
        dto.drug_profile_a_id,
        dto.drug_profile_b_id,
        dto.severity,
        dto.clinical_guidance.trim(),
        dto.requires_override ?? true,
      ]);
      return res.rows[0];
    });
  }

  async listPrescriptions(
    auth: AuthContext,
    status?: string,
    petId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: PrescriptionView[] } | EnvelopedPayload<{ items: PrescriptionView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (status) {
        conds.push(`status = $${idx++}::"PrescriptionStatus"`);
        vals.push(status);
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
              await client.query(CONFIRM_DISPENSING_INSERT_CONTROLLED_MEDICINE_LOGS_SQL, [
                orgId,
                branchId,
                disp.warehouse_id,
                item.product_variant_id,
                item.product_batch_id,
                `-${item.quantity}`,
                matched?.balance_after ?? '0',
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

          const ins = await client.query<RecordMedicationAdministrationQueryRow>(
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
          const rec = ins.rows[0]!;

          let balanceAfter = '0';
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
            balanceAfter = posted[0]?.balance_after ?? '0';
          }

          if (variant.is_controlled && logWarehouseId) {
            await client.query(INSERT_CONTROLLED_MED_ADMIN_LOG_SQL, [
              orgId,
              branchId,
              logWarehouseId,
              dto.product_variant_id,
              dto.product_batch_id ?? null,
              `-${dto.dose_quantity}`,
              balanceAfter,
              rec.id,
              auth.userId,
            ]);
          }

          return {
            id: rec.id,
            pet_id: dto.pet_id,
            product_variant_id: dto.product_variant_id,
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

  async listFefoBatches(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: DrugBatchFefoView[] } | EnvelopedPayload<{ items: DrugBatchFefoView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['pb.organization_id = $1', 'w.branch_id = $2', 'sb.quantity_on_hand > 0'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (warehouseId) {
        conds.push(`pb.warehouse_id = $${idx++}`);
        vals.push(warehouseId);
      }
      if (productVariantId) {
        conds.push(`pb.product_variant_id = $${idx++}`);
        vals.push(productVariantId);
      }
      const { rows, meta } = await queryPaginatedRows<ListFefoBatchesQueryRow>(
        client,
        buildListFefoBatchesSELECTProductBatchesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({ ...r, expires_at: formatDateOnly(r.expires_at) }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listDrugInteractions(auth: AuthContext): Promise<{ items: DrugInteractionRuleView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<DrugInteractionRuleView>(LIST_DRUG_INTERACTIONS_SQL, [orgId]);
      return { items: res.rows };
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

  async listRecalls(auth: AuthContext): Promise<{ items: MedicationRecallView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListRecallsQueryRow>(
        LIST_RECALLS_SELECT_MEDICATION_RECALLS_SQL,
        [orgId],
      );
      return {
        items: res.rows.map((r) => ({
          ...r,
          issued_at: r.issued_at.toISOString(),
          resolved_at: r.resolved_at ? r.resolved_at.toISOString() : null,
        })),
      };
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

  async listCompoundingFormulas(auth: AuthContext): Promise<{ items: CompoundingFormulaView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListCompoundingFormulasQueryRow>(
        LIST_COMPOUNDING_FORMULAS_SQL,
        [orgId],
      );

      return {
        items: res.rows.map((r) => ({
          ...r,
          created_at: r.created_at.toISOString(),
          updated_at: r.updated_at.toISOString(),
        })),
      };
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

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query<ListCompoundingFormulasQueryRow>(
          INSERT_COMPOUNDING_FORMULA_SQL,
          [
            orgId,
            dto.code.trim().toUpperCase(),
            dto.name.trim(),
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

  async listCompoundingRecords(
    auth: AuthContext,
    formulaId?: string,
    petId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    { items: CompoundingRecordView[] } | EnvelopedPayload<{ items: CompoundingRecordView[] }>
  > {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['cr.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (auth.activeBranchId) {
        conds.push(`cr.branch_id = $${idx++}`);
        vals.push(auth.activeBranchId);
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

      const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const batchCode = `CMP-${formula.code.slice(0, 8)}-${ymd}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const ins = await client.query<CreateCompoundingRecordQueryRow3>(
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
