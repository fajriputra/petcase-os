import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  ComputeDemandForecastDto,
  CreateAiDraftDto,
  IngestSupplierEdiDto,
  ReviewAiDraftDto,
} from './intelligence.dto';
import type {
  AiAssistKind,
  AiAssistLogView,
  ComputeDemandForecastsQueryRow,
  DemandForecastView,
  IngestSupplierEdiQueryRow,
  SupplierEdiMessageView,
} from './intelligence.types';
import {
  COMPUTE_DEMAND_FORECASTS_DELETE_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_INSERT_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_SELECT_STOCK_MOVEMENTS_SQL,
  CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL,
  EXPORT_PURCHASE_ORDER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
  EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDERS_SQL,
  EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDER_LINES_SQL,
  INGEST_SUPPLIER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
  INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL,
  LIST_AI_LOGS_SELECT_AI_ASSIST_LOGS_SQL,
  LIST_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL,
  LIST_EDI_MESSAGES_SELECT_SUPPLIER_EDI_MESSAGES_SQL,
  REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL,
} from './intelligence.queries';

function buildControlledDraft(kind: AiAssistKind, inputSummary: string): string {
  const clean = inputSummary.trim();
  const header = '[DRAF AI TERKENDALI — WAJIB VERIFIKASI DOKTER HEWAN / STAF SEBELUM DIGUNAKAN]';
  switch (kind) {
    case 'SOAP_DRAFT':
      return [
        header,
        '',
        'S (Subjective):',
        `- Ringkasan keluhan berdasarkan catatan masuk: ${clean}`,
        '',
        'O (Objective):',
        '- [Lengkapi suhu tubuh, berat badan, frekuensi nadi/napas, dan temuan pemeriksaan fisik dokter hewan]',
        '',
        'A (Assessment):',
        '- [Diisi dokter hewan pemeriksa berdasarkan temuan klinis & hasil penunjang]',
        '',
        'P (Plan):',
        '- [Tentukan rencana terapi, dosis obat terverifikasi, edukasi pemilik, serta jadwal kontrol]',
      ].join('\n');
    case 'DISCHARGE_SUMMARY':
      return [
        header,
        '',
        'Ringkasan Pulang Pasien:',
        `- Kondisi & latar belakang kunjungan: ${clean}`,
        '- Instruksi perawatan rumah: pastikan anabul cukup minum, istirahat di ruang tenang, dan ikuti jadwal obat sesuai resep resmi dokter hewan.',
        '- Tanda bahaya: segera hubungi klinik IGD 24 jam bila muncul muntah berulang, lemas berat, atau sesak napas.',
        '- Jadwal kontrol ulang: [Isi tanggal kontrol oleh dokter hewan].',
      ].join('\n');
    case 'ADMIN_REPLY':
      return [
        header,
        '',
        `Halo Kak, terima kasih telah menghubungi cabang kami terkait: "${clean}".`,
        'Tim kami siap membantu pengecekan jadwal layanan / ketersediaan produk tersebut. Mohon konfirmasi nama anabul serta waktu kunjungan yang diinginkan agar dapat langsung kami bantu jadwalkan.',
      ].join('\n');
    case 'CLINICAL_SUMMARY':
      return [
        header,
        '',
        'Ikhtisar Kronologis Kasus:',
        `- Pokok catatan klinis: ${clean}`,
        '- Poin tindak lanjut: konfirmasi kelengkapan hasil lab, kepatuhan terapi, dan jadwal evaluasi berikutnya bersama dokter hewan penanggung jawab.',
      ].join('\n');
  }
}

@Injectable()
export class IntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listAiLogs(auth: AuthContext): Promise<AiAssistLogView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        LIST_AI_LOGS_SELECT_AI_ASSIST_LOGS_SQL,
        [orgId, branchId],
      );
      return res.rows.map((r) => this.mapAiLog(r));
    });
  }

  async createAiDraft(
    auth: AuthContext,
    dto: CreateAiDraftDto,
    correlationId: string,
  ): Promise<AiAssistLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const promptHash = crypto
      .createHash('sha256')
      .update(`${dto.assist_kind}:${dto.input_summary.trim()}`)
      .digest('hex');
    const draftOutput = buildControlledDraft(dto.assist_kind, dto.input_summary);
    const modelLabel = process.env['AI_ASSIST_MODEL'] ?? 'petcare-controlled-template-v1';

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL,
        [
          orgId,
          branchId,
          dto.assist_kind,
          dto.target_resource_type ?? null,
          dto.target_resource_id ?? null,
          dto.input_summary.trim(),
          promptHash,
          draftOutput,
          modelLabel,
          auth.userId,
        ],
      );
      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'AI_ASSIST_DRAFT_GENERATED',
        resourceType: 'AiAssistLog',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
        metadata: { assist_kind: dto.assist_kind, prompt_hash: promptHash },
      });
      return this.mapAiLog(row);
    });
  }

  async reviewAiDraft(
    auth: AuthContext,
    logId: string,
    dto: ReviewAiDraftDto,
    correlationId: string,
  ): Promise<AiAssistLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL,
        [orgId, logId, dto.decision, auth.userId, dto.review_notes?.trim() ?? null, branchId],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Log draf AI tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action:
          dto.decision === 'APPROVED' ? 'AI_ASSIST_DRAFT_APPROVED' : 'AI_ASSIST_DRAFT_REJECTED',
        resourceType: 'AiAssistLog',
        resourceId: logId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapAiLog(row);
    });
  }

  async listDemandForecasts(auth: AuthContext): Promise<DemandForecastView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        LIST_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL,
        [orgId, branchId],
      );
      return res.rows.map((r) => this.mapForecast(r));
    });
  }

  async computeDemandForecasts(
    auth: AuthContext,
    dto: ComputeDemandForecastDto,
    correlationId: string,
  ): Promise<DemandForecastView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const lookbackDays = dto.lookback_days ?? 30;
    const leadTimeDays = dto.lead_time_days ?? 7;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const statsRes = await client.query<ComputeDemandForecastsQueryRow>(
        COMPUTE_DEMAND_FORECASTS_SELECT_STOCK_MOVEMENTS_SQL,
        [orgId, branchId, lookbackDays],
      );

      await client.query(COMPUTE_DEMAND_FORECASTS_DELETE_DEMAND_FORECASTS_SQL, [orgId, branchId]);

      for (const row of statsRes.rows) {
        const totalOut = Number(row.total_outflow);
        const currentStock = Number(row.current_stock);
        const avgDaily = totalOut > 0 ? totalOut / lookbackDays : 0;
        const daysOfCover = avgDaily > 0 ? Math.min(999, currentStock / avgDaily) : 999;
        // Target coverage = leadTimeDays + 7 days safety stock
        const targetQty = avgDaily * (leadTimeDays + 7);
        const recommendedReorder = Math.max(0, Math.ceil(targetQty - currentStock));

        await client.query(COMPUTE_DEMAND_FORECASTS_INSERT_DEMAND_FORECASTS_SQL, [
          orgId,
          branchId,
          row.warehouse_id,
          row.product_variant_id,
          lookbackDays,
          avgDaily.toFixed(4),
          currentStock.toFixed(4),
          daysOfCover.toFixed(2),
          recommendedReorder.toFixed(4),
          leadTimeDays,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'DEMAND_FORECAST_COMPUTED',
        resourceType: 'DemandForecast',
        resourceId: branchId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          count: statsRes.rows.length,
          lookback_days: lookbackDays,
          lead_time_days: leadTimeDays,
        },
      });

      const outRes = await client.query<Record<string, unknown>>(
        COMPUTE_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL,
        [orgId, branchId],
      );
      return outRes.rows.map((r) => this.mapForecast(r));
    });
  }

  async listEdiMessages(auth: AuthContext): Promise<SupplierEdiMessageView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        LIST_EDI_MESSAGES_SELECT_SUPPLIER_EDI_MESSAGES_SQL,
        [orgId, branchId],
      );
      return res.rows.map((r) => this.mapEdi(r));
    });
  }

  async exportPurchaseOrderEdi(
    auth: AuthContext,
    poId: string,
    correlationId: string,
  ): Promise<SupplierEdiMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const poRes = await client.query<Record<string, unknown>>(
        EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDERS_SQL,
        [orgId, poId],
      );
      const po = poRes.rows[0];
      if (!po) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Purchase Order tidak ditemukan.',
        });
      }
      const linesRes = await client.query<Record<string, unknown>>(
        EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDER_LINES_SQL,
        [orgId, poId],
      );
      const payload = {
        edi_standard: 'PETCARE-JSON-EDI-1.0',
        message_type: 'ORDERS',
        po_number: String(po.po_number),
        supplier_code: String(po.supplier_code ?? ''),
        supplier_name: String(po.supplier_name ?? ''),
        currency: String(po.currency_code ?? 'IDR'),
        generated_at: new Date().toISOString(),
        lines: linesRes.rows,
      };
      const docNum = `EDI-PO-${String(po.po_number)}`;
      const res = await client.query<Record<string, unknown>>(
        EXPORT_PURCHASE_ORDER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
        [
          orgId,
          branchId,
          String(po.supplier_id),
          poId,
          docNum,
          JSON.stringify(payload),
          auth.userId,
        ],
      );
      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'SUPPLIER_EDI_PO_EXPORTED',
        resourceType: 'SupplierEdiMessage',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapEdi({ ...row, supplier_name: po.supplier_name });
    });
  }

  async ingestSupplierEdi(
    auth: AuthContext,
    dto: IngestSupplierEdiDto,
    correlationId: string,
  ): Promise<SupplierEdiMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const supRes = await client.query<IngestSupplierEdiQueryRow>(
        INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL,
        [orgId, dto.supplier_id],
      );
      if (!supRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemasok tidak ditemukan.',
        });
      }
      const res = await client.query<Record<string, unknown>>(
        INGEST_SUPPLIER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
        [
          orgId,
          branchId,
          dto.supplier_id,
          dto.purchase_order_id ?? null,
          dto.message_type,
          dto.document_number.trim(),
          JSON.stringify(dto.payload),
          auth.userId,
        ],
      );
      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'SUPPLIER_EDI_INBOUND_RECEIVED',
        resourceType: 'SupplierEdiMessage',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapEdi({ ...row, supplier_name: supRes.rows[0].name });
    });
  }

  private mapAiLog(r: Record<string, unknown>): AiAssistLogView {
    return {
      id: String(r.id),
      assist_kind: String(r.assist_kind) as AiAssistKind,
      target_resource_type: r.target_resource_type ? String(r.target_resource_type) : null,
      target_resource_id: r.target_resource_id ? String(r.target_resource_id) : null,
      input_summary: String(r.input_summary),
      prompt_hash: String(r.prompt_hash),
      draft_output: String(r.draft_output),
      model_label: String(r.model_label),
      review_status: String(r.review_status) as AiAssistLogView['review_status'],
      requested_by_user_id: String(r.requested_by_user_id),
      reviewed_by_user_id: r.reviewed_by_user_id ? String(r.reviewed_by_user_id) : null,
      reviewed_at: r.reviewed_at ? new Date(String(r.reviewed_at)).toISOString() : null,
      review_notes: r.review_notes ? String(r.review_notes) : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    };
  }

  private mapForecast(r: Record<string, unknown>): DemandForecastView {
    return {
      id: String(r.id),
      warehouse_id: String(r.warehouse_id),
      warehouse_name: r.warehouse_name ? String(r.warehouse_name) : null,
      product_variant_id: String(r.product_variant_id),
      product_name: r.product_name ? String(r.product_name) : null,
      sku: r.sku ? String(r.sku) : null,
      lookback_days: Number(r.lookback_days),
      avg_daily_usage: String(r.avg_daily_usage),
      current_stock: String(r.current_stock),
      days_of_cover: String(r.days_of_cover),
      recommended_reorder_qty: String(r.recommended_reorder_qty),
      lead_time_days: Number(r.lead_time_days),
      computed_at: new Date(String(r.computed_at)).toISOString(),
    };
  }

  private mapEdi(r: Record<string, unknown>): SupplierEdiMessageView {
    return {
      id: String(r.id),
      supplier_id: String(r.supplier_id),
      supplier_name: r.supplier_name ? String(r.supplier_name) : null,
      purchase_order_id: r.purchase_order_id ? String(r.purchase_order_id) : null,
      direction: String(r.direction) as SupplierEdiMessageView['direction'],
      message_type: String(r.message_type) as SupplierEdiMessageView['message_type'],
      document_number: String(r.document_number),
      payload: (r.payload_json ?? {}) as Record<string, unknown>,
      status: String(r.status),
      created_at: new Date(String(r.created_at)).toISOString(),
    };
  }
}
