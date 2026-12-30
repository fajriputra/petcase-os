import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { BillingPreviewQueryDto, QuickBillInvoiceDto } from './billing-integration.dto';
import {
  CHECK_LINKED_INVOICE_STATUS_SQL,
  FIND_ACTIVE_CLAIM_INVOICE_ID_SQL,
  FIND_BRANCH_OR_ORG_CURRENCY_CODE_SQL,
  FIND_CUSTOMER_BY_STOREFRONT_CONTACT_SQL,
  FIND_ORG_CURRENCY_CODE_SQL,
  FIND_TAX_RATE_BY_ID_SQL,
  INSERT_QUICK_BILL_CASH_MOVEMENT_SQL,
  INSERT_QUICK_BILL_INVOICE_LINE_SQL,
  INSERT_QUICK_BILL_INVOICE_SQL,
  INSERT_QUICK_BILL_PAYMENT_ALLOCATION_SQL,
  INSERT_QUICK_BILL_PAYMENT_SQL,
  LINK_ADMISSION_INVOICE_SQL,
  LINK_APPOINTMENT_DEPOSIT_INVOICE_SQL,
  LINK_EMERGENCY_INVOICE_SQL,
  LINK_ENCOUNTER_INVOICE_SQL,
  LINK_GROOMING_INVOICE_SQL,
  LINK_LAB_ORDER_INVOICE_SQL,
  LINK_STOREFRONT_ORDER_INVOICE_SQL,
  LINK_SURGERY_INVOICE_SQL,
  LOCK_ADMISSION_FOR_BILL_SQL,
  LOCK_APPOINTMENT_DEPOSIT_FOR_BILL_SQL,
  LOCK_EMERGENCY_FOR_BILL_SQL,
  LOCK_ENCOUNTER_FOR_BILL_SQL,
  LOCK_GROOMING_FOR_BILL_SQL,
  LOCK_LAB_ORDER_FOR_BILL_SQL,
  LOCK_STOREFRONT_ORDER_FOR_INVOICE_SQL,
  LOCK_SURGERY_FOR_BILL_SQL,
  PREVIEW_ADMISSION_BED_ASSIGNMENTS_SQL,
  PREVIEW_ADMISSION_MEDICATIONS_SQL,
  PREVIEW_ADMISSION_SQL,
  PREVIEW_EMERGENCY_SQL,
  PREVIEW_ENCOUNTER_DISPENSINGS_SQL,
  PREVIEW_ENCOUNTER_LAB_ORDERS_SQL,
  PREVIEW_ENCOUNTER_PROCEDURES_SQL,
  PREVIEW_ENCOUNTER_SQL,
  PREVIEW_ENCOUNTER_VACCINATIONS_SQL,
  PREVIEW_GROOMING_SQL,
  PREVIEW_LAB_ORDER_SQL,
  PREVIEW_SURGERY_MATERIALS_SQL,
  PREVIEW_SURGERY_SQL,
  SELECT_STOREFRONT_ORDER_ITEMS_FOR_INVOICE_SQL,
  VERIFY_CUSTOMER_IN_ORG_SQL,
} from './billing-integration.queries';
import type {
  AdmissionBedAssignmentRow,
  AdmissionMedicationRow,
  AdmissionPreviewRow,
  AppointmentDepositLockRow,
  BillingPreviewExistingInvoice,
  BillingPreviewView,
  BillingSourceType,
  BillingSuggestedLine,
  EmergencyPreviewRow,
  EncounterDispensingItemRow,
  EncounterLabOrderRow,
  EncounterPreviewRow,
  EncounterProcedureRow,
  EncounterVaccinationRow,
  EnsureStorefrontOrderInvoiceParams,
  ExistingInvoiceJoinFields,
  GroomingPreviewRow,
  InsertedIdRow,
  LabOrderPreviewRow,
  LinkedInvoiceStatusRow,
  OrgCurrencyRow,
  SourceLockRow,
  StorefrontOrderForInvoiceRow,
  StorefrontOrderItemForInvoiceRow,
  SurgeryMaterialRow,
  SurgeryPreviewRow,
  TaxRateLookupRow,
  VerifyActiveCustomerBillingRow,
} from './billing-integration.types';
import { INVOICE_DOC_TYPE, PAYMENT_DOC_TYPE } from './finance.constants';
import {
  LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL,
  LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL,
  OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
} from './finance.queries';
import type {
  InvoiceLineView,
  InvoiceView,
  LoadInvoiceInTxQueryRow,
  OpenCashSessionQueryRow,
} from './finance.types';
import {
  computeLineGrossScaled,
  computeLineTaxScaled,
  formatMoneyScaled,
  parseMoneyScaled,
  parseQtyMicros,
} from './finance.validators';

const DAY_MS = 86_400_000;
const NON_BILLABLE_SOURCE_STATUSES: ReadonlySet<string> = new Set([
  'VOIDED',
  'CANCELLED',
  'NO_SHOW',
]);

interface ComputedBillLine {
  description: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxRateId: string | null;
  taxAmount: string;
  lineTotal: string;
  headerSubtotalContribScaled: bigint;
  lineGrossScaled: bigint;
  discountScaled: bigint;
  taxAmountScaled: bigint;
  lineTotalScaled: bigint;
}

function formatCleanQty(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.includes('.')) return trimmed;
  const stripped = trimmed.replace(/\.?0+$/, '');
  return stripped === '' ? '0' : stripped;
}

function computeDaysStayed(start: Date, end: Date): number {
  const diffMs = Math.max(0, end.getTime() - start.getTime());
  return Math.max(1, Math.ceil(diffMs / DAY_MS));
}

@Injectable()
export class BillingIntegrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  // ==================== 1. GET /finance/billing-preview ====================

  async getBillingPreview(
    auth: AuthContext,
    query: BillingPreviewQueryDto,
  ): Promise<BillingPreviewView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      switch (query.source_type) {
        case 'GROOMING':
          return this.previewGroomingInTx(client, orgId, branchId, query.source_id);
        case 'ADMISSION':
          return this.previewAdmissionInTx(client, orgId, branchId, query.source_id);
        case 'EMERGENCY':
          return this.previewEmergencyInTx(client, orgId, branchId, query.source_id);
        case 'ENCOUNTER':
          return this.previewEncounterInTx(client, orgId, branchId, query.source_id);
        case 'SURGERY':
          return this.previewSurgeryInTx(client, orgId, branchId, query.source_id);
        case 'LAB_ORDER':
          return this.previewLabOrderInTx(client, orgId, branchId, query.source_id);
      }
    });
  }

  private mapExistingInvoice(row: ExistingInvoiceJoinFields): BillingPreviewExistingInvoice | null {
    if (!row.existing_invoice_id || !row.existing_invoice_number || !row.existing_invoice_status) {
      return null;
    }
    return {
      id: row.existing_invoice_id,
      invoice_number: row.existing_invoice_number,
      status: row.existing_invoice_status,
      grand_total: row.existing_invoice_grand_total ?? '0.0000',
      amount_paid: row.existing_invoice_amount_paid ?? '0.0000',
      currency_code: row.existing_invoice_currency_code ?? 'IDR',
    };
  }

  private throwSourceNotFound(label: string): never {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: `${label} tidak ditemukan pada cabang aktif.`,
    });
  }

  private async previewGroomingInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<GroomingPreviewRow>(PREVIEW_GROOMING_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Booking grooming');

    return {
      source_type: 'GROOMING',
      source_id: row.id,
      source_label: `Grooming — ${row.pet_name}`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: row.deposit_paid_amount,
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: [
        {
          description: row.service_name,
          quantity: '1',
          unit_price: row.service_default_price,
          source_tag: 'GROOMING',
          ...(row.service_tax_rate_id ? { tax_rate_id: row.service_tax_rate_id } : {}),
        },
      ],
    };
  }

  private async previewAdmissionInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<AdmissionPreviewRow>(PREVIEW_ADMISSION_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Data rawat inap');

    const now = new Date();
    const totalDays = computeDaysStayed(row.admitted_at, row.discharged_at ?? now);

    const [bedRes, medRes] = await Promise.all([
      client.query<AdmissionBedAssignmentRow>(PREVIEW_ADMISSION_BED_ASSIGNMENTS_SQL, [
        orgId,
        sourceId,
      ]),
      client.query<AdmissionMedicationRow>(PREVIEW_ADMISSION_MEDICATIONS_SQL, [orgId, sourceId]),
    ]);

    const suggestedLines: BillingSuggestedLine[] = [];

    if (bedRes.rows.length > 0) {
      for (const bed of bedRes.rows) {
        const endDate = bed.released_at ?? row.discharged_at ?? now;
        const days = computeDaysStayed(bed.assigned_at, endDate);
        suggestedLines.push({
          description: `Rawat Inap — ${bed.room_name} / Bed ${bed.bed_code} (${days} hari)`,
          quantity: String(days),
          unit_price: bed.daily_rate,
          source_tag: 'ADMISSION_BED',
        });
      }
    } else {
      suggestedLines.push({
        description: `Perawatan Rawat Inap — ${row.pet_name}`,
        quantity: '1',
        unit_price: '0.0000',
        source_tag: 'ADMISSION',
      });
    }

    for (const med of medRes.rows) {
      const unitSuffix = med.dose_unit?.trim() ? ` (${med.dose_unit.trim()})` : '';
      suggestedLines.push({
        description: `Obat Rawat Inap — ${med.item_name}${unitSuffix}`,
        quantity: formatCleanQty(med.dose_quantity),
        unit_price: med.sell_price,
        source_tag: 'MEDICATION',
        ...(med.tax_rate_id ? { tax_rate_id: med.tax_rate_id } : {}),
      });
    }

    return {
      source_type: 'ADMISSION',
      source_id: row.id,
      source_label: `Rawat Inap — ${row.pet_name} (${totalDays} hari)`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: '0.0000',
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: suggestedLines,
    };
  }

  private async previewEmergencyInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<EmergencyPreviewRow>(PREVIEW_EMERGENCY_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Kasus IGD / darurat');

    const complaintSnippet = row.chief_complaint.trim().slice(0, 80);

    return {
      source_type: 'EMERGENCY',
      source_id: row.id,
      source_label: `IGD — ${row.pet_name}`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: '0.0000',
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: [
        {
          description: `Penanganan IGD / Darurat — ${complaintSnippet || row.pet_name}`,
          quantity: '1',
          unit_price: '0.0000',
          source_tag: 'EMERGENCY',
        },
      ],
    };
  }

  private async previewEncounterInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<EncounterPreviewRow>(PREVIEW_ENCOUNTER_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Kunjungan klinis (SOAP)');

    const [procRes, vacRes, dispRes, labRes] = await Promise.all([
      client.query<EncounterProcedureRow>(PREVIEW_ENCOUNTER_PROCEDURES_SQL, [orgId, sourceId]),
      client.query<EncounterVaccinationRow>(PREVIEW_ENCOUNTER_VACCINATIONS_SQL, [orgId, sourceId]),
      client.query<EncounterDispensingItemRow>(PREVIEW_ENCOUNTER_DISPENSINGS_SQL, [
        orgId,
        sourceId,
      ]),
      client.query<EncounterLabOrderRow>(PREVIEW_ENCOUNTER_LAB_ORDERS_SQL, [orgId, sourceId]),
    ]);

    const suggestedLines: BillingSuggestedLine[] = [];

    for (const proc of procRes.rows) {
      suggestedLines.push({
        description: proc.procedure_name,
        quantity: '1',
        unit_price: proc.default_price,
        source_tag: 'PROCEDURE',
      });
    }

    for (const vac of vacRes.rows) {
      suggestedLines.push({
        description: `Vaksinasi — ${vac.vaccine_name}`,
        quantity: '1',
        unit_price: vac.sell_price,
        source_tag: 'VACCINATION',
        ...(vac.tax_rate_id ? { tax_rate_id: vac.tax_rate_id } : {}),
      });
    }

    for (const item of dispRes.rows) {
      suggestedLines.push({
        description: `Obat Resep — ${item.item_name}`,
        quantity: formatCleanQty(item.quantity),
        unit_price: item.sell_price,
        source_tag: 'DISPENSING',
        ...(item.tax_rate_id ? { tax_rate_id: item.tax_rate_id } : {}),
      });
    }

    for (const lab of labRes.rows) {
      suggestedLines.push({
        description: `Pemeriksaan Lab: ${lab.panel_name}`,
        quantity: '1',
        unit_price: '0.0000',
        source_tag: 'LAB_ORDER',
      });
    }

    if (suggestedLines.length === 0) {
      suggestedLines.push({
        description: `Konsultasi & Pemeriksaan Klinis — ${row.pet_name}`,
        quantity: '1',
        unit_price: '0.0000',
        source_tag: 'ENCOUNTER',
      });
    }

    return {
      source_type: 'ENCOUNTER',
      source_id: row.id,
      source_label: `Kunjungan Klinis SOAP — ${row.pet_name}`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: row.deposit_paid_amount,
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: suggestedLines,
    };
  }

  private async previewSurgeryInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<SurgeryPreviewRow>(PREVIEW_SURGERY_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Jadwal / catatan pembedahan');

    const matRes = await client.query<SurgeryMaterialRow>(PREVIEW_SURGERY_MATERIALS_SQL, [
      orgId,
      sourceId,
    ]);

    const suggestedLines: BillingSuggestedLine[] = [
      {
        description: `Tindakan Bedah — ${row.procedure_name}`,
        quantity: '1',
        unit_price: '0.0000',
        source_tag: 'SURGERY',
      },
    ];

    for (const mat of matRes.rows) {
      suggestedLines.push({
        description: `Material Bedah — ${mat.item_name}`,
        quantity: formatCleanQty(mat.quantity),
        unit_price: mat.sell_price,
        source_tag: 'SURGERY_MATERIAL',
        ...(mat.tax_rate_id ? { tax_rate_id: mat.tax_rate_id } : {}),
      });
    }

    return {
      source_type: 'SURGERY',
      source_id: row.id,
      source_label: `Pembedahan — ${row.pet_name}`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: '0.0000',
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: suggestedLines,
    };
  }

  private async previewLabOrderInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceId: string,
  ): Promise<BillingPreviewView> {
    const res = await client.query<LabOrderPreviewRow>(PREVIEW_LAB_ORDER_SQL, [
      sourceId,
      orgId,
      branchId,
    ]);
    const row = res.rows[0];
    if (!row) this.throwSourceNotFound('Order laboratorium');

    return {
      source_type: 'LAB_ORDER',
      source_id: row.id,
      source_label: `Order Lab #${row.order_number} — ${row.pet_name}`,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_name: row.pet_name,
      deposit_paid_amount: '0.0000',
      existing_invoice: this.mapExistingInvoice(row),
      suggested_lines: [
        {
          description: `Pemeriksaan Laboratorium — ${row.panel_name} (${row.order_number})`,
          quantity: '1',
          unit_price: '0.0000',
          source_tag: 'LAB_ORDER',
        },
      ],
    };
  }

  // ==================== 2. POST /invoices/quick-bill ====================

  async quickBillInvoice(
    auth: AuthContext,
    dto: QuickBillInvoiceDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<InvoiceView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<InvoiceView>(client, {
        organizationId: orgId,
        endpointKey: 'POST:/invoices/quick-bill',
        idempotencyKey,
        payload: dto,
        statusCode: HttpStatus.CREATED,
        handler: async () => {
          const hasSourceType = Boolean(dto.source_type);
          const hasSourceId = Boolean(dto.source_id);
          if (hasSourceType !== hasSourceId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'VALIDATION_ERROR',
              message: 'Parameter source_type dan source_id harus diisi bersama-sama.',
            });
          }

          // Kunci sumber layanan terlebih dahulu bila ditautkan, validasi status & baca DP otoritatif dari DB
          let sourceCustomerId: string | null = null;
          let depositPaidScaled = 0n;
          let lockedAppointmentId: string | null = null;
          let defaultSourceTaxRateId: string | null = null;

          if (dto.source_type && dto.source_id) {
            const locked = await this.lockSourceForBillInTx(
              client,
              orgId,
              branchId,
              dto.source_type,
              dto.source_id,
            );
            if (!locked) {
              this.throwSourceNotFound('Layanan sumber penagihan');
            }

            const normalizedSourceStatus = (locked.status ?? '').trim().toUpperCase();
            if (NON_BILLABLE_SOURCE_STATUSES.has(normalizedSourceStatus)) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'INVALID_STATE_TRANSITION',
                message: `Layanan sumber berstatus ${normalizedSourceStatus} tidak dapat ditagihkan.`,
              });
            }

            if (locked.invoice_id) {
              const linkedInvRes = await client.query<LinkedInvoiceStatusRow>(
                CHECK_LINKED_INVOICE_STATUS_SQL,
                [locked.invoice_id, orgId],
              );
              const linkedInv = linkedInvRes.rows[0];
              if (linkedInv && linkedInv.status !== 'VOIDED') {
                throw new DomainException({
                  status: HttpStatus.CONFLICT,
                  code: 'CONFLICT',
                  subCode: 'DOUBLE_BILLING_CONFLICT',
                  message: 'Layanan ini sudah memiliki faktur aktif.',
                  details: [
                    {
                      code: 'ALREADY_BILLED',
                      message: 'Layanan ini sudah memiliki faktur aktif.',
                    },
                  ],
                });
              }
            }

            sourceCustomerId = locked.customer_id;
            defaultSourceTaxRateId = locked.default_tax_rate_id ?? null;

            if (dto.source_type === 'ENCOUNTER' && locked.appointment_id) {
              const apptRes = await client.query<AppointmentDepositLockRow>(
                LOCK_APPOINTMENT_DEPOSIT_FOR_BILL_SQL,
                [orgId, locked.appointment_id],
              );
              const appt = apptRes.rows[0];
              if (appt) {
                lockedAppointmentId = appt.id;
                let depositAvailable = appt.deposit_invoice_id === null;
                if (!depositAvailable && appt.deposit_invoice_id) {
                  const depInvRes = await client.query<LinkedInvoiceStatusRow>(
                    CHECK_LINKED_INVOICE_STATUS_SQL,
                    [appt.deposit_invoice_id, orgId],
                  );
                  depositAvailable = depInvRes.rows[0]?.status === 'VOIDED';
                }
                depositPaidScaled = depositAvailable
                  ? (parseMoneyScaled(appt.deposit_paid_amount) ?? 0n)
                  : 0n;
              } else {
                depositPaidScaled = 0n;
              }
            } else {
              depositPaidScaled = parseMoneyScaled(locked.deposit_paid_amount) ?? 0n;
            }
          }

          // Validasi & kalkulasi baris eksak berbasis BigInt (skala 10^4) termasuk pajak dinamis
          const computedLines = await this.validateAndComputeLinesInTx(
            client,
            orgId,
            dto.lines,
            defaultSourceTaxRateId,
          );
          let subtotalScaled = 0n;
          let discountTotalScaled = 0n;
          let taxTotalScaled = 0n;
          let grandTotalScaled = 0n;

          for (const line of computedLines) {
            subtotalScaled += line.headerSubtotalContribScaled;
            discountTotalScaled += line.discountScaled;
            taxTotalScaled += line.taxAmountScaled;
            grandTotalScaled += line.lineTotalScaled;
          }

          if (grandTotalScaled <= 0n) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Total tagihan faktur harus lebih besar dari Rp 0.',
            });
          }

          // Validasi & resolusi customer_id aktif (non-deleted & is_active = true)
          const resolvedCustomerId = dto.customer_id ?? sourceCustomerId ?? null;
          if (resolvedCustomerId) {
            const custRes = await client.query<VerifyActiveCustomerBillingRow>(
              VERIFY_CUSTOMER_IN_ORG_SQL,
              [resolvedCustomerId, orgId],
            );
            const cust = custRes.rows[0];
            if (!cust) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Pelanggan tidak ditemukan pada organisasi aktif.',
              });
            }
            if (!cust.is_active) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message: 'Pelanggan berstatus nonaktif dan tidak dapat digunakan pada faktur.',
              });
            }
          }

          // Resolusi mata uang cabang / organisasi
          const currencyCode = await this.resolveCurrencyCodeInTx(
            client,
            orgId,
            branchId,
            dto.currency_code,
          );

          // Hitung pemotongan DP & sisa tagihan eksak
          const depositAppliedScaled =
            depositPaidScaled < grandTotalScaled ? depositPaidScaled : grandTotalScaled;
          const remainingScaled = grandTotalScaled - depositAppliedScaled;

          // Validasi pelunasan langsung bila pay_now = true & sisa > 0
          let settlementCashSessionId: string | null = null;
          let paidNowScaled = 0n;

          if (dto.pay_now === true && remainingScaled > 0n) {
            if (!auth.effectivePermissions.includes('finance.payment.record')) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                message:
                  'Akun Anda tidak memiliki izin mencatat pembayaran (finance.payment.record).',
                details: [
                  {
                    code: 'INSUFFICIENT_PERMISSION',
                    message:
                      'Akun Anda tidak memiliki izin mencatat pembayaran (finance.payment.record).',
                  },
                ],
              });
            }

            if (!dto.payment_method) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'VALIDATION_ERROR',
                message: 'Metode pembayaran wajib dipilih saat menerima pelunasan langsung.',
                details: [
                  {
                    field: 'payment_method',
                    message: 'Metode pembayaran wajib dipilih.',
                  },
                ],
              });
            }

            if (dto.payment_method === 'CASH') {
              const sessRes = await client.query<OpenCashSessionQueryRow>(
                OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
                [orgId, branchId],
              );
              settlementCashSessionId = sessRes.rows[0]?.id ?? null;
              if (!settlementCashSessionId) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  subCode: 'CASH_SESSION_REQUIRED',
                  message:
                    'Buka sesi kas (CashSession OPEN) terlebih dahulu di menu Kasir (POS) untuk menerima pembayaran tunai.',
                });
              }
            }

            paidNowScaled = remainingScaled;
          }

          const totalPaidScaled = depositAppliedScaled + paidNowScaled;
          const invoiceStatus =
            totalPaidScaled >= grandTotalScaled
              ? 'PAID'
              : totalPaidScaled > 0n
                ? 'PARTIALLY_PAID'
                : 'ISSUED';

          const periodKey = this.sequences.currentYearMonthPeriod();
          const invSeq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: INVOICE_DOC_TYPE,
            periodKey,
            prefix: 'INV',
          });

          const invIns = await client.query<InsertedIdRow>(INSERT_QUICK_BILL_INVOICE_SQL, [
            orgId,
            branchId,
            resolvedCustomerId,
            invSeq.formattedCode,
            currencyCode,
            formatMoneyScaled(subtotalScaled),
            formatMoneyScaled(taxTotalScaled),
            formatMoneyScaled(discountTotalScaled),
            formatMoneyScaled(grandTotalScaled),
            formatMoneyScaled(totalPaidScaled),
            invoiceStatus,
            auth.userId,
          ]);
          const invoiceId = invIns.rows[0]!.id;

          // Sisipkan seluruh baris faktur; hanya baris ke-0 yang memegang klaim unik source_id
          try {
            for (let i = 0; i < computedLines.length; i++) {
              const line = computedLines[i]!;
              const attachClaim = i === 0 && Boolean(dto.source_type && dto.source_id);
              await client.query(INSERT_QUICK_BILL_INVOICE_LINE_SQL, [
                orgId,
                invoiceId,
                line.description,
                line.quantity,
                line.unitPrice,
                line.discountAmount,
                line.taxRateId,
                line.taxAmount,
                line.lineTotal,
                dto.source_type ?? null,
                attachClaim ? dto.source_id! : null,
                attachClaim,
              ]);
            }
          } catch (err) {
            if (isPgUniqueViolation(err)) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                subCode: 'DOUBLE_BILLING_CONFLICT',
                message: 'Layanan ini sudah memiliki faktur aktif.',
                details: [
                  {
                    code: 'ALREADY_BILLED',
                    message: 'Layanan ini sudah memiliki faktur aktif.',
                  },
                ],
              });
            }
            throw err;
          }

          // Catat pembayaran DP bila ada
          if (depositAppliedScaled > 0n) {
            const dpPaySeq = await this.sequences.nextInTx(client, {
              organizationId: orgId,
              branchId,
              documentType: PAYMENT_DOC_TYPE,
              periodKey,
              prefix: 'PAY',
            });
            const dpAmountStr = formatMoneyScaled(depositAppliedScaled);
            const dpRef = `${dpPaySeq.formattedCode}:DP:${dto.source_id ?? invoiceId}`.slice(
              0,
              160,
            );

            const dpPayIns = await client.query<InsertedIdRow>(INSERT_QUICK_BILL_PAYMENT_SQL, [
              orgId,
              branchId,
              null,
              'QRIS',
              'STATIC',
              'MANUAL',
              dpRef,
              currencyCode,
              dpAmountStr,
              auth.userId,
            ]);

            await client.query(INSERT_QUICK_BILL_PAYMENT_ALLOCATION_SQL, [
              orgId,
              dpPayIns.rows[0]!.id,
              invoiceId,
              dpAmountStr,
            ]);

            if (lockedAppointmentId) {
              await client.query(LINK_APPOINTMENT_DEPOSIT_INVOICE_SQL, [
                orgId,
                lockedAppointmentId,
                invoiceId,
              ]);
            }
          }

          // Catat pelunasan langsung bila pay_now = true & remaining > 0
          if (paidNowScaled > 0n && dto.payment_method) {
            const settlePaySeq = await this.sequences.nextInTx(client, {
              organizationId: orgId,
              branchId,
              documentType: PAYMENT_DOC_TYPE,
              periodKey,
              prefix: 'PAY',
            });
            const paidNowStr = formatMoneyScaled(paidNowScaled);
            const refSuffix = dto.payment_reference?.trim().slice(0, 60) || 'QUICKBILL';
            const settleRef =
              `${settlePaySeq.formattedCode}:${invoiceId.slice(0, 8)}:${refSuffix}`.slice(0, 160);
            const qrisMode = dto.payment_method === 'QRIS' ? 'STATIC' : null;

            const settlePayIns = await client.query<InsertedIdRow>(INSERT_QUICK_BILL_PAYMENT_SQL, [
              orgId,
              branchId,
              settlementCashSessionId,
              dto.payment_method,
              qrisMode,
              'MANUAL',
              settleRef,
              currencyCode,
              paidNowStr,
              auth.userId,
            ]);
            const settlePaymentId = settlePayIns.rows[0]!.id;

            await client.query(INSERT_QUICK_BILL_PAYMENT_ALLOCATION_SQL, [
              orgId,
              settlePaymentId,
              invoiceId,
              paidNowStr,
            ]);

            if (dto.payment_method === 'CASH' && settlementCashSessionId) {
              await client.query(INSERT_QUICK_BILL_CASH_MOVEMENT_SQL, [
                orgId,
                settlementCashSessionId,
                paidNowStr,
                settlePaymentId,
                `Pelunasan faktur ${invSeq.formattedCode}`,
                auth.userId,
              ]);
            }
          }

          // Tautkan invoice_id kembali ke tabel sumber layanan
          if (dto.source_type && dto.source_id) {
            await this.linkSourceInvoiceInTx(
              client,
              orgId,
              dto.source_type,
              dto.source_id,
              invoiceId,
            );
          }

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Invoice',
            aggregateId: invoiceId,
            eventType: 'invoice.issued',
            correlationId,
            payload: {
              invoice_id: invoiceId,
              invoice_number: invSeq.formattedCode,
              source_type: dto.source_type ?? 'MANUAL',
              source_id: dto.source_id ?? null,
              status: invoiceStatus,
            },
          });

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'invoice.quick_billed',
            resourceType: 'INVOICE',
            resourceId: invoiceId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: {
              invoice_number: invSeq.formattedCode,
              source_type: dto.source_type ?? 'MANUAL',
              source_id: dto.source_id ?? null,
              grand_total: formatMoneyScaled(grandTotalScaled),
              deposit_applied: formatMoneyScaled(depositAppliedScaled),
              paid_now: formatMoneyScaled(paidNowScaled),
              status: invoiceStatus,
            },
          });

          return (await this.loadInvoiceInTx(client, orgId, invoiceId))!;
        },
      });
    });

    return exec.body;
  }

  // ==================== 3. STOREFRONT AUTO-INVOICING (WEBHOOK) ====================

  async ensureStorefrontOrderInvoiceInTx(
    client: PoolClient,
    params: EnsureStorefrontOrderInvoiceParams,
  ): Promise<string | null> {
    const orderRes = await client.query<StorefrontOrderForInvoiceRow>(
      LOCK_STOREFRONT_ORDER_FOR_INVOICE_SQL,
      [params.orderId, params.orgId],
    );
    const order = orderRes.rows[0];
    if (!order || order.status === 'CANCELLED') return null;

    // Idempoten: bila pesanan sudah tertaut pada faktur aktif (non-VOID), kembalikan langsung
    if (order.invoice_id) {
      const invRes = await client.query<LinkedInvoiceStatusRow>(CHECK_LINKED_INVOICE_STATUS_SQL, [
        order.invoice_id,
        params.orgId,
      ]);
      if (invRes.rows[0] && invRes.rows[0].status !== 'VOIDED') {
        return order.invoice_id;
      }
    }

    const itemsRes = await client.query<StorefrontOrderItemForInvoiceRow>(
      SELECT_STOREFRONT_ORDER_ITEMS_FOR_INVOICE_SQL,
      [params.orgId, order.id],
    );

    const currencyCode = await this.resolveCurrencyCodeInTx(
      client,
      params.orgId,
      params.branchId,
    );

    // Cocokkan pelanggan CRM aktif berdasarkan nomor HP / email bila tersedia
    let customerId: string | null = null;
    if (order.customer_phone?.trim() || order.customer_email?.trim()) {
      const custRes = await client.query<InsertedIdRow>(FIND_CUSTOMER_BY_STOREFRONT_CONTACT_SQL, [
        params.orgId,
        order.customer_phone ?? '',
        order.customer_email ?? null,
      ]);
      customerId = custRes.rows[0]?.id ?? null;
    }

    interface DraftStorefrontLine {
      description: string;
      quantity: string;
      unitPrice: string;
      lineGrossScaled: bigint;
      discountScaled: bigint;
    }

    const draftLines: DraftStorefrontLine[] = itemsRes.rows.map((item) => {
      const grossScaled = parseMoneyScaled(item.line_total) ?? 0n;
      return {
        description: item.product_name.trim() || `Produk ${item.sku}`,
        quantity: formatCleanQty(item.quantity),
        unitPrice: formatMoneyScaled(parseMoneyScaled(item.unit_price) ?? 0n),
        lineGrossScaled: grossScaled,
        discountScaled: 0n,
      };
    });

    const shippingFeeScaled = parseMoneyScaled(order.shipping_fee) ?? 0n;
    if (shippingFeeScaled > 0n) {
      const courierLabel = order.courier_provider?.trim() || 'Pengiriman';
      draftLines.push({
        description: `Ongkos Kirim (${courierLabel})`,
        quantity: '1',
        unitPrice: formatMoneyScaled(shippingFeeScaled),
        lineGrossScaled: shippingFeeScaled,
        discountScaled: 0n,
      });
    }

    if (draftLines.length === 0) {
      const fallbackTotal = parseMoneyScaled(order.total_amount) ?? 0n;
      draftLines.push({
        description: `Pesanan Toko Online #${order.order_number}`,
        quantity: '1',
        unitPrice: formatMoneyScaled(fallbackTotal),
        lineGrossScaled: fallbackTotal,
        discountScaled: 0n,
      });
    }

    // Alokasikan diskon voucher ke baris produk secara deterministik agar total baris = grand_total
    let remainingDiscount = parseMoneyScaled(order.discount_amount) ?? 0n;
    for (const line of draftLines) {
      if (remainingDiscount <= 0n) break;
      const take =
        remainingDiscount < line.lineGrossScaled ? remainingDiscount : line.lineGrossScaled;
      line.discountScaled = take;
      remainingDiscount -= take;
    }

    let subtotalScaled = 0n;
    let discountTotalScaled = 0n;
    let grandTotalScaled = 0n;

    for (const line of draftLines) {
      subtotalScaled += line.lineGrossScaled;
      discountTotalScaled += line.discountScaled;
      grandTotalScaled += line.lineGrossScaled - line.discountScaled;
    }

    const periodKey = this.sequences.currentYearMonthPeriod();
    const invSeq = await this.sequences.nextInTx(client, {
      organizationId: params.orgId,
      branchId: params.branchId,
      documentType: INVOICE_DOC_TYPE,
      periodKey,
      prefix: 'INV',
    });

    let invoiceId: string;
    await client.query('SAVEPOINT sp_storefront_invoice_claim');
    try {
      const invIns = await client.query<InsertedIdRow>(INSERT_QUICK_BILL_INVOICE_SQL, [
        params.orgId,
        params.branchId,
        customerId,
        invSeq.formattedCode,
        currencyCode,
        formatMoneyScaled(subtotalScaled),
        '0.0000',
        formatMoneyScaled(discountTotalScaled),
        formatMoneyScaled(grandTotalScaled),
        formatMoneyScaled(grandTotalScaled),
        'PAID',
        params.actorUserId,
      ]);
      invoiceId = invIns.rows[0]!.id;

      for (let i = 0; i < draftLines.length; i++) {
        const line = draftLines[i]!;
        const lineTotalScaled = line.lineGrossScaled - line.discountScaled;
        const attachClaim = i === 0;
        await client.query(INSERT_QUICK_BILL_INVOICE_LINE_SQL, [
          params.orgId,
          invoiceId,
          line.description,
          line.quantity,
          line.unitPrice,
          formatMoneyScaled(line.discountScaled),
          null,
          '0.0000',
          formatMoneyScaled(lineTotalScaled),
          'STOREFRONT_ORDER',
          attachClaim ? order.id : null,
          attachClaim,
        ]);
      }
      await client.query('RELEASE SAVEPOINT sp_storefront_invoice_claim');
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT sp_storefront_invoice_claim');
      if (isPgUniqueViolation(err, 'uq_invoice_lines_active_billing_claim')) {
        const existingRes = await client.query<{ invoice_id: string }>(
          FIND_ACTIVE_CLAIM_INVOICE_ID_SQL,
          [params.orgId, 'STOREFRONT_ORDER', order.id],
        );
        const existingInvoiceId = existingRes.rows[0]?.invoice_id ?? null;
        if (existingInvoiceId) {
          await client.query(LINK_STOREFRONT_ORDER_INVOICE_SQL, [
            order.id,
            params.orgId,
            existingInvoiceId,
          ]);
          return existingInvoiceId;
        }
      }
      throw err;
    }

    if (grandTotalScaled > 0n) {
      const paySeq = await this.sequences.nextInTx(client, {
        organizationId: params.orgId,
        branchId: params.branchId,
        documentType: PAYMENT_DOC_TYPE,
        periodKey,
        prefix: 'PAY',
      });
      const payProvider = params.provider?.trim().toUpperCase() || 'MIDTRANS';
      const rawRef = params.providerRef?.trim() || `PCORD-${order.order_number}`;
      const uniqueRef = `${paySeq.formattedCode}:${rawRef}`.slice(0, 160);
      const grandStr = formatMoneyScaled(grandTotalScaled);

      const payIns = await client.query<InsertedIdRow>(INSERT_QUICK_BILL_PAYMENT_SQL, [
        params.orgId,
        params.branchId,
        null,
        params.paymentMethod,
        params.qrisMode ?? null,
        payProvider,
        uniqueRef,
        currencyCode,
        grandStr,
        params.actorUserId,
      ]);

      await client.query(INSERT_QUICK_BILL_PAYMENT_ALLOCATION_SQL, [
        params.orgId,
        payIns.rows[0]!.id,
        invoiceId,
        grandStr,
      ]);
    }

    await client.query(LINK_STOREFRONT_ORDER_INVOICE_SQL, [order.id, params.orgId, invoiceId]);

    await this.outbox.publishInTx(client, {
      organizationId: params.orgId,
      branchId: params.branchId,
      aggregateType: 'Invoice',
      aggregateId: invoiceId,
      eventType: 'invoice.issued',
      correlationId: params.correlationId,
      payload: {
        invoice_id: invoiceId,
        invoice_number: invSeq.formattedCode,
        source_type: 'STOREFRONT_ORDER',
        storefront_order_id: order.id,
        order_number: order.order_number,
      },
    });

    return invoiceId;
  }

  // ==================== INTERNAL HELPERS ====================

  private async validateAndComputeLinesInTx(
    client: PoolClient,
    orgId: string,
    lines: QuickBillInvoiceDto['lines'],
    defaultTaxRateId: string | null,
  ): Promise<ComputedBillLine[]> {
    if (!Array.isArray(lines) || lines.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Minimal 1 baris item tagihan wajib diisi.',
      });
    }

    const taxRateCache = new Map<string, TaxRateLookupRow | null>();
    const loadTaxRate = async (id: string): Promise<TaxRateLookupRow | null> => {
      if (taxRateCache.has(id)) {
        return taxRateCache.get(id) ?? null;
      }
      const res = await client.query<TaxRateLookupRow>(FIND_TAX_RATE_BY_ID_SQL, [id, orgId]);
      const found = res.rows[0] ?? null;
      taxRateCache.set(id, found);
      return found;
    };

    const result: ComputedBillLine[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const rowNum = i + 1;
      const desc = line.description.trim();
      if (desc.length < 2) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: `Deskripsi item baris #${rowNum} minimal 2 karakter.`,
        });
      }

      const qtyMicros = parseQtyMicros(line.quantity);
      if (qtyMicros === null || qtyMicros <= 0n) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: `Kuantitas item baris #${rowNum} harus lebih besar dari 0.`,
        });
      }

      const priceScaled = parseMoneyScaled(line.unit_price);
      if (priceScaled === null || priceScaled < 0n) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: `Harga satuan item baris #${rowNum} tidak boleh negatif.`,
        });
      }

      const discountScaled =
        line.discount_amount !== undefined && line.discount_amount.trim() !== ''
          ? parseMoneyScaled(line.discount_amount)
          : 0n;
      if (discountScaled === null || discountScaled < 0n) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: `Diskon item baris #${rowNum} tidak boleh negatif.`,
        });
      }

      const lineGrossScaled = computeLineGrossScaled(qtyMicros, priceScaled);
      if (discountScaled > lineGrossScaled) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Diskon baris #${rowNum} tidak boleh melebihi subtotal baris tersebut.`,
        });
      }

      let resolvedTaxRateId: string | null = null;
      let taxRatePercentScaled = 0n;
      let isInclusive = false;

      if (line.tax_rate_id) {
        const tr = await loadTaxRate(line.tax_rate_id);
        if (!tr) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: `Tarif pajak baris #${rowNum} tidak ditemukan pada organisasi aktif.`,
          });
        }
        if (!tr.is_active || !tr.is_effective) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Tarif pajak baris #${rowNum} sedang nonaktif atau di luar masa berlaku.`,
          });
        }
        resolvedTaxRateId = tr.id;
        taxRatePercentScaled = parseMoneyScaled(tr.rate_percent) ?? 0n;
        isInclusive = tr.is_inclusive;
      } else if (defaultTaxRateId && i === 0) {
        const tr = await loadTaxRate(defaultTaxRateId);
        if (tr && tr.is_active && tr.is_effective) {
          resolvedTaxRateId = tr.id;
          taxRatePercentScaled = parseMoneyScaled(tr.rate_percent) ?? 0n;
          isInclusive = tr.is_inclusive;
        }
      }

      const taxCalc = computeLineTaxScaled({
        lineGrossScaled,
        discountScaled,
        taxRatePercentScaled,
        isInclusive,
      });

      result.push({
        description: desc,
        quantity: formatCleanQty(line.quantity),
        unitPrice: formatMoneyScaled(priceScaled),
        discountAmount: formatMoneyScaled(discountScaled),
        taxRateId: resolvedTaxRateId,
        taxAmount: formatMoneyScaled(taxCalc.taxAmountScaled),
        lineTotal: formatMoneyScaled(taxCalc.lineTotalScaled),
        headerSubtotalContribScaled: taxCalc.headerSubtotalContribScaled,
        lineGrossScaled,
        discountScaled,
        taxAmountScaled: taxCalc.taxAmountScaled,
        lineTotalScaled: taxCalc.lineTotalScaled,
      });
    }

    return result;
  }

  private async lockSourceForBillInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    sourceType: BillingSourceType,
    sourceId: string,
  ): Promise<SourceLockRow | null> {
    const sqlMap: Record<BillingSourceType, string> = {
      GROOMING: LOCK_GROOMING_FOR_BILL_SQL,
      ADMISSION: LOCK_ADMISSION_FOR_BILL_SQL,
      EMERGENCY: LOCK_EMERGENCY_FOR_BILL_SQL,
      ENCOUNTER: LOCK_ENCOUNTER_FOR_BILL_SQL,
      SURGERY: LOCK_SURGERY_FOR_BILL_SQL,
      LAB_ORDER: LOCK_LAB_ORDER_FOR_BILL_SQL,
    };
    const res = await client.query<SourceLockRow>(sqlMap[sourceType], [sourceId, orgId, branchId]);
    return res.rows[0] ?? null;
  }

  private async linkSourceInvoiceInTx(
    client: PoolClient,
    orgId: string,
    sourceType: BillingSourceType,
    sourceId: string,
    invoiceId: string,
  ): Promise<void> {
    const sqlMap: Record<BillingSourceType, string> = {
      GROOMING: LINK_GROOMING_INVOICE_SQL,
      ADMISSION: LINK_ADMISSION_INVOICE_SQL,
      EMERGENCY: LINK_EMERGENCY_INVOICE_SQL,
      ENCOUNTER: LINK_ENCOUNTER_INVOICE_SQL,
      SURGERY: LINK_SURGERY_INVOICE_SQL,
      LAB_ORDER: LINK_LAB_ORDER_INVOICE_SQL,
    };
    await client.query(sqlMap[sourceType], [sourceId, orgId, invoiceId]);
  }

  private async resolveCurrencyCodeInTx(
    client: PoolClient,
    orgId: string,
    branchId?: string,
    explicitCode?: string,
  ): Promise<string> {
    if (explicitCode?.trim()) {
      return explicitCode.trim().toUpperCase();
    }
    if (branchId) {
      const branchRes = await client.query<OrgCurrencyRow>(FIND_BRANCH_OR_ORG_CURRENCY_CODE_SQL, [
        branchId,
        orgId,
      ]);
      const branchCur = branchRes.rows[0]?.currency_code?.trim().toUpperCase();
      if (branchCur) return branchCur;
    }
    const res = await client.query<OrgCurrencyRow>(FIND_ORG_CURRENCY_CODE_SQL, [orgId]);
    return res.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';
  }

  private async loadInvoiceInTx(
    client: PoolClient,
    orgId: string,
    invoiceId: string,
  ): Promise<InvoiceView | null> {
    const res = await client.query<LoadInvoiceInTxQueryRow>(
      LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL,
      [invoiceId, orgId],
    );
    const inv = res.rows[0];
    if (!inv) return null;

    const lineRes = await client.query<InvoiceLineView>(
      LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL,
      [orgId, invoiceId],
    );
    return {
      ...inv,
      issued_at: inv.issued_at ? inv.issued_at.toISOString() : null,
      voided_at: inv.voided_at ? inv.voided_at.toISOString() : null,
      lines: lineRes.rows,
      created_at: inv.created_at.toISOString(),
    };
  }
}
