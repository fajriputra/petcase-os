import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { ErrorSubCode } from '@petcare/types';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { GeminiAssistClient } from './gemini-assist.client';
import {
  AI_ASSIST_KINDS,
  AI_REVIEW_STATUSES,
  EDI_MESSAGE_DIRECTIONS,
  EDI_MESSAGE_TYPES,
  type ComputeDemandForecastDto,
  type CreateAiDraftDto,
  type IngestSupplierEdiDto,
  type ReviewAiDraftDto,
  type UpdateSupplierEdiDto,
} from './intelligence.dto';
import type {
  AiAssistKind,
  AiAssistLogView,
  ComputeDemandForecastsQueryRow,
  DemandForecastView,
  EdiSupplierOption,
  EligibleEdiPurchaseOrderView,
  ForecastWarehouseOption,
  IngestSupplierEdiQueryRow,
  SupplierEdiMessageView,
} from './intelligence.types';
import {
  CHECK_DUPLICATE_EDI_DOC_SQL,
  COMPUTE_DEMAND_FORECASTS_DELETE_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_INSERT_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL,
  COMPUTE_DEMAND_FORECASTS_SELECT_STOCK_MOVEMENTS_SQL,
  CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL,
  DELETE_SUPPLIER_EDI_MESSAGE_SQL,
  EXPORT_PURCHASE_ORDER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
  EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDERS_SQL,
  EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDER_LINES_SQL,
  INGEST_SUPPLIER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL,
  INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL,
  LIST_FORECAST_WAREHOUSES_SQL,
  LOCK_AI_ASSIST_LOG_FOR_UPDATE_SQL,
  LOCK_EDI_MESSAGE_FOR_UPDATE_SQL,
  REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL,
  SELECT_EDI_SUPPLIERS_SQL,
  SELECT_ELIGIBLE_EDI_PURCHASE_ORDERS_SQL,
  SELECT_PO_FOR_EDI_LINK_SQL,
  SELECT_USER_FULL_NAME_SQL,
  UPDATE_SUPPLIER_EDI_MESSAGE_SQL,
  buildListAiLogsSql,
  buildListDemandForecastsSql,
  buildListEdiMessagesSql,
} from './intelligence.queries';

const MAX_EDI_PAYLOAD_BYTES = 64 * 1024;
const ELIGIBLE_EDI_PO_STATUSES = new Set([
  'APPROVED',
  'ORDERED',
  'SENT_TO_SUPPLIER',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
]);

function assertEdiPayloadSize(payload: Record<string, unknown>): string {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_EDI_PAYLOAD_BYTES) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Ukuran payload dokumen EDI tidak boleh melebihi 64 KB.',
    });
  }
  return serialized;
}

@Injectable()
export class IntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly gemini: GeminiAssistClient,
  ) {}

  getAiStatus(): { configured: boolean; mode: 'AI_GENERATIVE' | 'CONTROLLED_TEMPLATE' } {
    const configured = this.gemini.isConfigured();
    return {
      configured,
      mode: configured ? 'AI_GENERATIVE' : 'CONTROLLED_TEMPLATE',
    };
  }

  async listAiLogs(
    auth: AuthContext,
    query: {
      q?: string;
      assist_kind?: string;
      review_status?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<AiAssistLogView[] | EnvelopedPayload<AiAssistLogView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);

    const assistKind = query.assist_kind?.trim();
    if (assistKind && !AI_ASSIST_KINDS.includes(assistKind as AiAssistKind)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter jenis bantuan AI (assist_kind) tidak valid.',
      });
    }

    const reviewStatus = query.review_status?.trim();
    if (
      reviewStatus &&
      !AI_REVIEW_STATUSES.includes(reviewStatus as (typeof AI_REVIEW_STATUSES)[number])
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status verifikasi AI (review_status) tidak valid.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['al.organization_id = $1', 'al.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];

      if (assistKind) {
        params.push(assistKind);
        clauses.push(`al.assist_kind = $${params.length}::"AiAssistKind"`);
      }
      if (reviewStatus) {
        params.push(reviewStatus);
        clauses.push(`al.review_status = $${params.length}::"AiReviewStatus"`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(al.assist_kind::text ILIKE $${idx} OR al.input_summary ILIKE $${idx} OR al.draft_output ILIKE $${idx} OR al.model_label ILIKE $${idx} OR al.review_status::text ILIKE $${idx} OR COALESCE(al.review_notes, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        buildListAiLogsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 80 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapAiLog(r)),
        meta,
      );
    });
  }

  async createAiDraft(
    auth: AuthContext,
    dto: CreateAiDraftDto,
    correlationId: string,
  ): Promise<AiAssistLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const trimmedInput = dto.input_summary.trim();
    if (trimmedInput.length < 10) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ringkasan masukan minimal 10 karakter agar draf AI akurat dan bermakna.',
      });
    }

    const trimmedTargetType = dto.target_resource_type?.trim() || null;
    const targetId = dto.target_resource_id ?? null;
    if (Boolean(trimmedTargetType) !== Boolean(targetId)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'target_resource_type dan target_resource_id harus diisi secara berpasangan.',
      });
    }

    const promptHash = crypto
      .createHash('sha256')
      .update(`${dto.assist_kind}:${trimmedInput}`)
      .digest('hex');

    // Panggil Gemini API DI LUAR transaksi PostgreSQL agar HTTP I/O tidak pernah menahan koneksi DB.
    const generated = await this.gemini.generateDraft(dto.assist_kind, trimmedInput);
    const draftOutput = generated.text;
    const modelLabel = generated.model;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL,
        [
          orgId,
          branchId,
          dto.assist_kind,
          trimmedTargetType,
          targetId,
          trimmedInput,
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
        metadata: {
          assist_kind: dto.assist_kind,
          prompt_hash: promptHash,
          ai_source: generated.source,
          model: modelLabel,
        },
      });
      return this.mapAiLog({ ...row, requested_by_name: auth.fullName, reviewed_by_name: null });
    });
  }

  async reviewAiDraft(
    auth: AuthContext,
    logId: string,
    dto: ReviewAiDraftDto,
    correlationId: string,
  ): Promise<AiAssistLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const reviewNotes = dto.review_notes?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{ id: string; review_status: string }>(
        LOCK_AI_ASSIST_LOG_FOR_UPDATE_SQL,
        [orgId, logId, branchId],
      );
      const existing = lockRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Log draf AI tidak ditemukan.',
        });
      }
      if (existing.review_status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'ALREADY_REVIEWED' as unknown as ErrorSubCode,
          message: 'Draf AI ini sudah ditinjau sebelumnya dan tidak dapat diubah statusnya lagi.',
        });
      }

      const res = await client.query<Record<string, unknown>>(
        REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL,
        [orgId, logId, dto.decision, auth.userId, reviewNotes, branchId],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'ALREADY_REVIEWED' as unknown as ErrorSubCode,
          message: 'Draf AI ini sudah ditinjau sebelumnya dan tidak dapat diubah statusnya lagi.',
        });
      }

      const reqUserRes = await client.query<{ full_name: string }>(SELECT_USER_FULL_NAME_SQL, [
        String(row.requested_by_user_id),
      ]);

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
        metadata: reviewNotes ? { has_review_notes: true } : undefined,
      });

      return this.mapAiLog({
        ...row,
        requested_by_name: reqUserRes.rows[0]?.full_name ?? null,
        reviewed_by_name: auth.fullName,
      });
    });
  }

  async listForecastWarehouses(auth: AuthContext): Promise<ForecastWarehouseOption[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ForecastWarehouseOption>(LIST_FORECAST_WAREHOUSES_SQL, [
        orgId,
        branchId,
      ]);
      return res.rows;
    });
  }

  async listDemandForecasts(
    auth: AuthContext,
    query: {
      q?: string;
      warehouse_id?: string;
      needs_reorder_only?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<DemandForecastView[] | EnvelopedPayload<DemandForecastView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['df.organization_id = $1', 'df.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];

      if (query.warehouse_id) {
        params.push(query.warehouse_id);
        clauses.push(`df.warehouse_id = $${params.length}`);
      }
      if (query.needs_reorder_only === 'true' || query.needs_reorder_only === '1') {
        clauses.push('df.recommended_reorder_qty > 0');
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(p.name ILIKE $${idx} OR pv.sku ILIKE $${idx} OR w.name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        buildListDemandForecastsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 2000 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapForecast(r)),
        meta,
      );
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

  async listEdiMessages(
    auth: AuthContext,
    query: {
      q?: string;
      direction?: string;
      message_type?: string;
      status?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<SupplierEdiMessageView[] | EnvelopedPayload<SupplierEdiMessageView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);

    const direction = query.direction?.trim();
    if (
      direction &&
      !EDI_MESSAGE_DIRECTIONS.includes(direction as (typeof EDI_MESSAGE_DIRECTIONS)[number])
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter arah EDI (direction) harus OUTBOUND atau INBOUND.',
      });
    }

    const messageType = query.message_type?.trim();
    if (
      messageType &&
      !EDI_MESSAGE_TYPES.includes(messageType as (typeof EDI_MESSAGE_TYPES)[number])
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter jenis dokumen EDI (message_type) tidak valid.',
      });
    }

    const status = query.status?.trim();

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['em.organization_id = $1', 'em.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];

      if (direction) {
        params.push(direction);
        clauses.push(`em.direction = $${params.length}::"EdiMessageDirection"`);
      }
      if (messageType) {
        params.push(messageType);
        clauses.push(`em.message_type = $${params.length}::"EdiMessageType"`);
      }
      if (status) {
        params.push(status);
        clauses.push(`UPPER(em.status) = UPPER($${params.length})`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(em.document_number ILIKE $${idx} OR s.name ILIKE $${idx} OR COALESCE(po.po_number, '') ILIKE $${idx} OR em.message_type::text ILIKE $${idx} OR em.status ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        buildListEdiMessagesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 80 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapEdi(r)),
        meta,
      );
    });
  }

  async listEligibleEdiPurchaseOrders(auth: AuthContext): Promise<EligibleEdiPurchaseOrderView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_ELIGIBLE_EDI_PURCHASE_ORDERS_SQL,
        [orgId, branchId],
      );
      return res.rows.map((r) => ({
        id: String(r.id),
        po_number: String(r.po_number),
        supplier_id: String(r.supplier_id),
        supplier_name: String(r.supplier_name),
        status: String(r.status),
        currency_code: String(r.currency_code ?? 'IDR'),
        total: String(r.total ?? '0'),
        expected_at: formatDateOnly(r.expected_at as Date | string | null | undefined),
        created_at: new Date(String(r.created_at)).toISOString(),
      }));
    });
  }

  async listEdiSuppliers(auth: AuthContext): Promise<EdiSupplierOption[]> {
    const { orgId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<EdiSupplierOption>(SELECT_EDI_SUPPLIERS_SQL, [orgId]);
      return res.rows;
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
      if (String(po.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Purchase Order tersebut bukan milik cabang aktif ini.',
        });
      }
      const poStatus = String(po.status);
      if (!ELIGIBLE_EDI_PO_STATUSES.has(poStatus)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Purchase Order berstatus ${poStatus} tidak dapat diekspor ke EDI. Hanya PO yang sudah disetujui, dipesan, atau diterima yang diperbolehkan.`,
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
        po_status: poStatus,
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
        metadata: { po_id: poId, po_number: String(po.po_number) },
      });
      return this.mapEdi({
        ...row,
        supplier_name: po.supplier_name,
        po_number: po.po_number,
      });
    });
  }

  async ingestSupplierEdi(
    auth: AuthContext,
    dto: IngestSupplierEdiDto,
    correlationId: string,
  ): Promise<SupplierEdiMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const trimmedDocNum = dto.document_number.trim();
    if (trimmedDocNum.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nomor dokumen EDI minimal 2 karakter.',
      });
    }
    const serializedPayload = assertEdiPayloadSize(dto.payload);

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

      let poNumber: string | null = null;
      if (dto.purchase_order_id) {
        const poRes = await client.query<{
          id: string;
          branch_id: string;
          supplier_id: string;
          po_number: string;
        }>(SELECT_PO_FOR_EDI_LINK_SQL, [orgId, dto.purchase_order_id]);
        const po = poRes.rows[0];
        if (!po || po.branch_id !== branchId) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Purchase Order tidak ditemukan pada cabang aktif ini.',
          });
        }
        if (po.supplier_id !== dto.supplier_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Purchase Order yang dipilih tidak cocok dengan pemasok yang dipilih.',
          });
        }
        poNumber = po.po_number;
      }

      const dupRes = await client.query<{ id: string }>(CHECK_DUPLICATE_EDI_DOC_SQL, [
        orgId,
        branchId,
        trimmedDocNum,
        null,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Nomor dokumen EDI "${trimmedDocNum}" sudah pernah dicatat di cabang ini.`,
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
          trimmedDocNum,
          serializedPayload,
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
        metadata: { message_type: dto.message_type, document_number: trimmedDocNum },
      });
      return this.mapEdi({
        ...row,
        supplier_name: supRes.rows[0].name,
        po_number: poNumber,
      });
    });
  }

  async updateSupplierEdi(
    auth: AuthContext,
    messageId: string,
    dto: UpdateSupplierEdiDto,
    correlationId: string,
  ): Promise<SupplierEdiMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<Record<string, unknown>>(LOCK_EDI_MESSAGE_FOR_UPDATE_SQL, [
        orgId,
        branchId,
        messageId,
      ]);
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Dokumen EDI tidak ditemukan.',
        });
      }
      if (String(cur.direction) !== 'INBOUND') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Dokumen EDI keluar (OUTBOUND) bersifat otomatis dan tidak dapat diubah manual.',
        });
      }

      const nextSupplierId = dto.supplier_id ?? String(cur.supplier_id);
      const nextPurchaseOrderId =
        dto.purchase_order_id !== undefined
          ? dto.purchase_order_id
          : cur.purchase_order_id
            ? String(cur.purchase_order_id)
            : null;
      const nextMessageType = dto.message_type ?? String(cur.message_type);
      const nextDocNumber =
        dto.document_number !== undefined
          ? dto.document_number.trim()
          : String(cur.document_number);
      if (nextDocNumber.length < 2) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Nomor dokumen EDI minimal 2 karakter.',
        });
      }
      const nextStatus = dto.status ?? String(cur.status);
      const nextPayload =
        dto.payload !== undefined
          ? assertEdiPayloadSize(dto.payload)
          : JSON.stringify(cur.payload_json ?? {});

      const supRes = await client.query<IngestSupplierEdiQueryRow>(
        INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL,
        [orgId, nextSupplierId],
      );
      if (!supRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemasok tidak ditemukan.',
        });
      }

      let poNumber: string | null = null;
      if (nextPurchaseOrderId) {
        const poRes = await client.query<{
          id: string;
          branch_id: string;
          supplier_id: string;
          po_number: string;
        }>(SELECT_PO_FOR_EDI_LINK_SQL, [orgId, nextPurchaseOrderId]);
        const po = poRes.rows[0];
        if (!po || po.branch_id !== branchId) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Purchase Order tidak ditemukan pada cabang aktif ini.',
          });
        }
        if (po.supplier_id !== nextSupplierId) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Purchase Order yang dipilih tidak cocok dengan pemasok yang dipilih.',
          });
        }
        poNumber = po.po_number;
      }

      const dupRes = await client.query<{ id: string }>(CHECK_DUPLICATE_EDI_DOC_SQL, [
        orgId,
        branchId,
        nextDocNumber,
        messageId,
      ]);
      if (dupRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Nomor dokumen EDI "${nextDocNumber}" sudah digunakan pada catatan lain di cabang ini.`,
        });
      }

      const updRes = await client.query<Record<string, unknown>>(UPDATE_SUPPLIER_EDI_MESSAGE_SQL, [
        orgId,
        branchId,
        messageId,
        nextSupplierId,
        nextPurchaseOrderId,
        nextMessageType,
        nextDocNumber,
        nextStatus,
        nextPayload,
      ]);
      const row = updRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'SUPPLIER_EDI_INBOUND_UPDATED',
        resourceType: 'SupplierEdiMessage',
        resourceId: messageId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { document_number: nextDocNumber, status: nextStatus },
      });

      return this.mapEdi({
        ...row,
        supplier_name: supRes.rows[0].name,
        po_number: poNumber,
      });
    });
  }

  async deleteSupplierEdi(
    auth: AuthContext,
    messageId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<Record<string, unknown>>(LOCK_EDI_MESSAGE_FOR_UPDATE_SQL, [
        orgId,
        branchId,
        messageId,
      ]);
      const cur = lockRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Dokumen EDI tidak ditemukan.',
        });
      }
      if (String(cur.direction) !== 'INBOUND') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Dokumen EDI keluar (OUTBOUND) tidak dapat dihapus.',
        });
      }

      await client.query(DELETE_SUPPLIER_EDI_MESSAGE_SQL, [orgId, branchId, messageId]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'SUPPLIER_EDI_INBOUND_DELETED',
        resourceType: 'SupplierEdiMessage',
        resourceId: messageId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { document_number: String(cur.document_number) },
      });

      return { deleted: true, id: messageId };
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
      requested_by_name: r.requested_by_name ? String(r.requested_by_name) : null,
      reviewed_by_user_id: r.reviewed_by_user_id ? String(r.reviewed_by_user_id) : null,
      reviewed_by_name: r.reviewed_by_name ? String(r.reviewed_by_name) : null,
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
      po_number: r.po_number ? String(r.po_number) : null,
      direction: String(r.direction) as SupplierEdiMessageView['direction'],
      message_type: String(r.message_type) as SupplierEdiMessageView['message_type'],
      document_number: String(r.document_number),
      payload: (r.payload_json ?? {}) as Record<string, unknown>,
      status: String(r.status),
      created_at: new Date(String(r.created_at)).toISOString(),
    };
  }
}
