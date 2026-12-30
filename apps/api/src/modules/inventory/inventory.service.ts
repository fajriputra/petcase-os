import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { ClamavScannerService } from '../files/clamav-scanner.service';
import { detectMimeFromMagicBytes } from '../files/files.constants';
import { stripImageMetadata } from '../files/image-sanitizer.util';
import {
  MANUAL_REVERSIBLE_MOVEMENT_TYPE_SET,
  PRODUCT_KINDS,
  STOCK_COUNT_DOC_TYPE,
  STOCK_MOVEMENT_TYPES,
  STOCK_TRANSFER_DOC_TYPE,
} from './inventory.constants';
import { isValidCalendarDateString } from './inventory.dto';
import type {
  CorrectStockMovementDto,
  CreateProductDto,
  CreateProductVariantInputDto,
  CreateStockCountDto,
  CreateStockTransferDto,
  CreateWarehouseDto,
  CreateWarehouseLocationDto,
  ReverseStockMovementDto,
  StockAdjustmentDto,
  StockVersionDto,
  TransferLineInputDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateStockCountLinesDto,
  UpdateStockTransferDto,
  UpdateWarehouseDto,
  UpdateWarehouseLocationDto,
  UploadProductImageDto,
} from './inventory.dto';
import {
  assertSufficientAvailableStockInTx,
  checkAvailableStockInTx,
  isPgForeignKeyViolation,
  resolveProductSkuInTx,
  resolveVariantSkuInTx,
  resolveWarehouseCodeInTx,
  resolveWarehouseLocationCodeInTx,
} from './inventory-code.util';
import {
  ACQUIRE_MOVEMENT_ADVISORY_LOCK_SQL,
  CHECK_PRODUCT_LEVEL_REFERENCES_SQL,
  CHECK_VARIANTS_REFERENCES_SQL,
  CHECK_WAREHOUSE_REFERENCES_SQL,
  COMPARE_NUMERIC_EXACT_SQL,
  COUNT_PRODUCT_VARIANTS_SQL,
  DELETE_PRODUCT_SQL,
  DELETE_PRODUCT_VARIANT_SQL,
  DELETE_PRODUCT_VARIANTS_BY_PRODUCT_SQL,
  DELETE_STOCK_TRANSFER_LINES_SQL,
  DELETE_STOCK_TRANSFER_SQL,
  DELETE_WAREHOUSE_LOCATION_SQL,
  DELETE_WAREHOUSE_SQL,
  EXISTS_MOVEMENT_REVERSAL_SQL,
  EXISTS_UNREVERSED_OPENING_MOVEMENT_SQL,
  EXISTS_VARIANT_BARCODE_SQL,
  EXISTS_WAREHOUSE_LOCATION_NAME_SQL,
  EXISTS_WAREHOUSE_NAME_SQL,
  LOCK_STOCK_TRANSFER_FOR_EDIT_SQL,
  SELECT_ACTIVE_WAREHOUSE_IN_ORG_SQL,
  SELECT_BRANCH_BY_ID_SQL,
  SELECT_PRODUCT_HEADER_SQL,
  SELECT_PRODUCT_VARIANT_IDS_SQL,
  SELECT_STOCK_MOVEMENT_BY_ID_SQL,
  SELECT_VARIANT_FOR_DELETE_SQL,
  SELECT_VARIANT_TRACKING_INFO_SQL,
  SELECT_WAREHOUSE_BY_ID_FOR_UPDATE_SQL,
  SELECT_WAREHOUSE_LOCATION_FOR_UPDATE_SQL,
  UPDATE_STOCK_TRANSFER_HEADER_SQL,
  buildUpdateWarehouseLocationSql,
  buildUpdateWarehouseSql,
} from './inventory-crud.queries';
import type {
  ApproveStockCountQueryRow,
  ApproveStockCountQueryRow2,
  AssertWarehouseAccessibleInTxQueryRow,
  CorrectStockMovementResult,
  CreateStockCountQueryRow,
  CreateStockCountQueryRow2,
  InventoryFifoWacValuationItemView,
  InventoryFifoWacValuationResponse,
  InventoryFifoWacValuationSummaryView,
  ListBalancesQueryRow,
  ListMovementsQueryRow,
  ListProductsQueryRow,
  ListWarehousesQueryRow,
  LoadStockCountInTxQueryRow,
  LoadStockCountInTxQueryRow2,
  LoadStockTransferInTxQueryRow,
  PostMovementsBatchCheckRow,
  PostMovementsInTxQueryRow,
  PostMovementsInTxQueryRow2,
  PostMovementsInTxQueryRow3,
  PostMovementsInTxQueryRow4,
  PostMovementsInTxQueryRow5,
  PostMovementsInTxQueryRow6,
  PostedStockMovementResult,
  ProductVariantView,
  ProductView,
  ReceiveStockTransferQueryRow,
  ReceiveStockTransferQueryRow2,
  ReceiveStockTransferQueryRow3,
  ReverseStockMovementResult,
  ShipStockTransferQueryRow,
  ShipStockTransferQueryRow2,
  StockBalanceView,
  StockCountLineView,
  StockCountView,
  StockMovementDetailRow,
  StockMovementLineInput,
  StockMovementView,
  StockTransferLineView,
  StockTransferView,
  SubmitStockCountQueryRow,
  TransferUnitCostRow,
  UpdateStockCountLinesQueryRow,
  VariantTrackingInfoRow,
  WarehouseLocationRow,
  WarehouseLocationView,
  WarehouseView,
  WeightedAvgCostRow,
} from './inventory.types';
import {
  ADVISORY_LOCK_STOCK_RESERVATION_CHECK_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNT_LINES_SQL,
  APPROVE_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL,
  ASSERT_WAREHOUSE_ACCESSIBLE_IN_TX_SELECT_WAREHOUSES_SQL,
  CHECK_OUTBOUND_WITH_ACTIVE_RESERVATIONS_SQL,
  COMPUTE_WEIGHTED_AVG_UNIT_COST_SQL,
  CONSUME_COST_LAYER_FIFO_SQL,
  CREATE_PRODUCT_INSERT_PRODUCTS_SQL,
  CREATE_STOCK_COUNT_INSERT_STOCK_COUNTS_SQL,
  CREATE_STOCK_COUNT_INSERT_STOCK_COUNT_LINES_SQL,
  CREATE_STOCK_COUNT_SELECT_ORGANIZATION_LOCALIZATIONS_SQL,
  CREATE_STOCK_COUNT_SELECT_STOCK_BALANCES_SQL,
  CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFERS_SQL,
  CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFER_LINES_SQL,
  INSERT_WAREHOUSE_LOCATION_SQL,
  CREATE_WAREHOUSE_INSERT_WAREHOUSES_SQL,
  INSERT_COST_LAYER_FIFO_SQL,
  INSERT_VARIANT_IN_TX_INSERT_PRODUCT_VARIANTS_SQL,
  LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_SQL,
  LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_WITH_STOCK_SQL,
  LIST_STOCK_COUNTS_SCOPED_SELECT_STOCK_COUNTS_SQL,
  LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
  LIST_STOCK_TRANSFERS_SCOPED_SELECT_STOCK_TRANSFERS_SQL,
  LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNTS_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNT_LINES_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFERS_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFER_LINES_SQL,
  LOCK_OPEN_COST_LAYERS_FIFO_SQL,
  LOCK_VARIANT_STOCK_BALANCES_FOR_RESERVATION_CHECK_SQL,
  POST_MOVEMENTS_BATCH_SAFETY_CHECK_SQL,
  POST_MOVEMENTS_IN_TX_INSERT_STOCK_BALANCES_SQL,
  POST_MOVEMENTS_IN_TX_INSERT_STOCK_MOVEMENTS_SQL,
  POST_MOVEMENTS_IN_TX_SELECT_RECORDS_SQL,
  POST_MOVEMENTS_IN_TX_SELECT_SQL,
  POST_MOVEMENTS_IN_TX_SELECT_STOCK_BALANCES_SQL,
  POST_MOVEMENTS_IN_TX_UPDATE_STOCK_BALANCES_SQL,
  RECEIVE_STOCK_TRANSFER_INSERT_PRODUCT_BATCHES_SQL,
  RECEIVE_STOCK_TRANSFER_SELECT_PRODUCT_BATCHES_SQL,
  RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
  RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
  RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL,
  RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL,
  SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL,
  SELECT_FALLBACK_UNIT_COST_SQL,
  SELECT_ORGANIZATION_TIMEZONE_SQL,
  SELECT_TRANSFER_CARRY_FORWARD_UNIT_COST_SQL,
  SELECT_WAREHOUSE_BRANCH_FOR_SCOPE_SQL,
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL,
  SUBMIT_STOCK_COUNT_COUNT_UNCOUNTED_LINES_SQL,
  SUBMIT_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
  SUBMIT_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL,
  UPDATE_STOCK_COUNT_LINES_SELECT_STOCK_COUNTS_SQL,
  UPDATE_STOCK_COUNT_LINES_UPDATE_STOCK_COUNT_LINES_SQL,
  buildCountProductsSELECTSql,
  buildGetValuationFifoWacWITHStockBalancesSql,
  buildGetValuationFifoWacWITHStockBalancesSql2,
  buildListBalancesSELECTStockBalancesSql,
  buildListMovementsSELECTStockMovementsSql,
  buildListProductsSELECTProductsSql,
  buildListWarehouseLocationsSql,
  buildListWarehousesSql,
  buildUpdateProductUPDATEProductsSql,
  buildUpdateProductVariantUPDATEProductVariantsSql,
} from './inventory.queries';

const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const OUTBOUND_WRITEOFF_MOVEMENT_TYPES = new Set<string>(['RETURN', 'WASTAGE', 'ADJUSTMENT']);
const RESERVATION_PROTECTED_OUTBOUND_TYPES = new Set<string>([
  'SALE',
  'TRANSFER_OUT',
  'DISPENSING',
  'CONSUMPTION',
  'RETURN',
  'ADJUSTMENT',
]);
const PRODUCT_KIND_SET = new Set<string>(PRODUCT_KINDS);
const STOCK_MOVEMENT_TYPE_SET = new Set<string>(STOCK_MOVEMENT_TYPES);

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
    private readonly clamav: ClamavScannerService,
  ) {}

  private sanitizeProductImageUrl(raw: string | null | undefined): string | null {
    if (!raw || !raw.trim()) return null;
    const trimmed = raw.trim();
    if (trimmed.startsWith('/api/v1/public/media/')) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // Abaikan URL tidak valid
    }
    throw new DomainException({
      status: HttpStatus.BAD_REQUEST,
      code: 'VALIDATION_ERROR',
      message: 'URL gambar produk tidak valid. Gunakan gambar yang diunggah atau tautan HTTPS.',
    });
  }

  private signPublicMediaToken(objectKey: string, mimeType: string): string {
    const payloadB64 = Buffer.from(JSON.stringify({ k: objectKey, m: mimeType }), 'utf8').toString(
      'base64url',
    );
    const sig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(`pubmedia:${payloadB64}`)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  async uploadProductImage(
    auth: AuthContext,
    dto: UploadProductImageDto,
  ): Promise<{ image_url: string }> {
    const orgId = auth.organizationId as string;
    const match = /^data:([^;]+);base64,(.+)$/.exec(dto.data_url.trim());
    const rawBase64 = match ? match[2]! : dto.data_url.trim();
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_PRODUCT_IMAGE_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ukuran foto produk tidak valid (maksimal 5 MB).',
      });
    }

    const detected = detectMimeFromMagicBytes(buffer.subarray(0, 64));
    if (!detected || !['image/jpeg', 'image/png', 'image/webp'].includes(detected)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format foto produk harus JPG, PNG, atau WebP yang valid.',
      });
    }

    const scanRes = await this.clamav.scanBuffer(buffer);
    if (!scanRes.clean) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Foto produk ditolak karena terdeteksi potensi ancaman oleh pemindai keamanan.',
      });
    }

    const sanitized =
      detected === 'image/jpeg' || detected === 'image/png'
        ? stripImageMetadata(buffer, detected)
        : { buffer, stripped: false };

    const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const imageId = crypto.randomUUID();
    const objectKey = this.storage.buildTenantObjectKey(orgId, 'product-images', imageId, ext);

    await this.storage.putObjectBuffer({
      objectKey,
      body: sanitized.buffer,
      contentType: detected,
    });

    return {
      image_url: `/api/v1/public/media/${this.signPublicMediaToken(objectKey, detected)}`,
    };
  }

  /**
   * SATU-SATUNYA facade mutasi stok kanonis di seluruh Modular Monolith (ADR-0001 & ADR-0004).
   * - Mengurutkan kunci saldo target secara deterministik (anti-deadlock).
   * - Menyisipkan baris ledger append-only `stock_movements` dan memperbarui proyeksi `stock_balances`
   *   secara sinkron menggunakan aritmetika NUMERIC PostgreSQL (nol floating-point).
   */
  async postMovementsInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      actorUserId: string;
      lines: StockMovementLineInput[];
      correlationId?: string;
      consumingReservation?: boolean;
    },
    opts?: { consumingReservation?: boolean },
  ): Promise<PostedStockMovementResult[]> {
    const isConsumingReservation = Boolean(
      params.consumingReservation || opts?.consumingReservation,
    );
    const sorted = [...params.lines].sort((a, b) => {
      const ka = `${a.warehouseId}|${a.productVariantId}|${a.batchId ?? ''}`;
      const kb = `${b.warehouseId}|${b.productVariantId}|${b.batchId ?? ''}`;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });

    const results: PostedStockMovementResult[] = [];
    for (const line of sorted) {
      // Pastikan delta bukan nol dan evaluasi arah mutasi secara eksak di PostgreSQL NUMERIC
      const deltaMetaRes = await client.query<PostMovementsInTxQueryRow>(
        POST_MOVEMENTS_IN_TX_SELECT_SQL,
        [line.quantityDelta],
      );
      const deltaMeta = deltaMetaRes.rows[0];
      if (!deltaMeta || deltaMeta.is_zero) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Perubahan kuantitas stok (quantity_delta) tidak boleh nol.',
        });
      }

      // Blokir pengeluaran batch yang sedang di-recall atau sudah kedaluwarsa untuk penjualan/pemakaian/transfer
      if (
        deltaMeta.is_negative &&
        line.batchId &&
        !OUTBOUND_WRITEOFF_MOVEMENT_TYPES.has(line.movementType)
      ) {
        const batchRes = await client.query<PostMovementsBatchCheckRow>(
          POST_MOVEMENTS_BATCH_SAFETY_CHECK_SQL,
          [line.batchId, params.organizationId, line.warehouseId, line.productVariantId],
        );
        const batch = batchRes.rows[0];
        if (!batch) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Batch produk tidak ditemukan pada gudang yang dipilih.',
          });
        }
        if (batch.is_recalled) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'BATCH_RECALLED',
            message:
              'Batch produk ini sedang dalam status penarikan (recall) dan tidak dapat dikeluarkan.',
          });
        }
        if (batch.is_expired) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'BATCH_EXPIRED',
            message: 'Batch produk ini telah kedaluwarsa dan tidak dapat dikeluarkan.',
          });
        }
      }

      // Pastikan baris stock_balances ada (null-safe unique constraint uq_stock_balances_nullsafe)
      await client.query(POST_MOVEMENTS_IN_TX_INSERT_STOCK_BALANCES_SQL, [
        params.organizationId,
        line.warehouseId,
        line.productVariantId,
        line.batchId ?? null,
      ]);

      // HIGH-8: Kurangi reservasi stok aktif yang belum kedaluwarsa untuk mutasi keluar selain pemenuhan reservasi
      const enforceReservationGuard =
        deltaMeta.is_negative &&
        !isConsumingReservation &&
        RESERVATION_PROTECTED_OUTBOUND_TYPES.has(line.movementType);

      if (enforceReservationGuard) {
        await client.query(ADVISORY_LOCK_STOCK_RESERVATION_CHECK_SQL, [
          params.organizationId,
          line.warehouseId,
          line.productVariantId,
        ]);
        await client.query(LOCK_VARIANT_STOCK_BALANCES_FOR_RESERVATION_CHECK_SQL, [
          params.organizationId,
          line.warehouseId,
          line.productVariantId,
        ]);
        const resCheck = await client.query<{ exceeds_unreserved: boolean }>(
          CHECK_OUTBOUND_WITH_ACTIVE_RESERVATIONS_SQL,
          [
            params.organizationId,
            line.warehouseId,
            line.productVariantId,
            line.quantityDelta,
          ],
        );
        if (resCheck.rows[0]?.exceeds_unreserved) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INSUFFICIENT_STOCK',
            message:
              'Stok tersedia tidak mencukupi karena sebagian stok sedang direservasi untuk pesanan aktif.',
          });
        }
      }

      // Kunci baris saldo dengan FOR UPDATE & hitung saldo baru secara eksak di PostgreSQL NUMERIC
      const balRes = await client.query<PostMovementsInTxQueryRow2>(
        POST_MOVEMENTS_IN_TX_SELECT_STOCK_BALANCES_SQL,
        [
          params.organizationId,
          line.warehouseId,
          line.productVariantId,
          line.batchId ?? null,
          line.quantityDelta,
        ],
      );
      const bal = balRes.rows[0]!;
      if (bal.is_negative) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_STOCK',
          message: 'Stok gudang/batch tidak mencukupi untuk pengurangan ini.',
        });
      }

      // Konsumsi lapisan biaya FIFO terlebih dahulu untuk mutasi keluar agar unit_cost historis terekam akurat di ledger append-only
      let resolvedUnitCost: string | null =
        line.unitCost !== undefined && line.unitCost !== null && line.unitCost !== ''
          ? line.unitCost
          : null;

      if (deltaMeta.has_layer_qty && deltaMeta.is_negative) {
        const openLayers = await client.query<PostMovementsInTxQueryRow3>(
          LOCK_OPEN_COST_LAYERS_FIFO_SQL,
          [params.organizationId, line.warehouseId, line.productVariantId],
        );
        let needQty = deltaMeta.abs_qty_4;
        const consumedQtys: string[] = [];
        const consumedCosts: string[] = [];
        for (const layer of openLayers.rows) {
          const consumed = await client.query<PostMovementsInTxQueryRow6>(
            CONSUME_COST_LAYER_FIFO_SQL,
            [layer.id, params.organizationId, needQty],
          );
          const row = consumed.rows[0];
          if (!row) {
            break;
          }
          consumedQtys.push(row.consumed_qty);
          consumedCosts.push(row.unit_cost);
          if (row.is_done) {
            break;
          }
          needQty = row.next_need;
        }
        if (resolvedUnitCost === null && consumedQtys.length > 0) {
          const avgRes = await client.query<WeightedAvgCostRow>(
            COMPUTE_WEIGHTED_AVG_UNIT_COST_SQL,
            [consumedQtys, consumedCosts],
          );
          resolvedUnitCost = avgRes.rows[0]?.avg_cost ?? null;
        }
      }

      const movRes = await client.query<PostMovementsInTxQueryRow3>(
        POST_MOVEMENTS_IN_TX_INSERT_STOCK_MOVEMENTS_SQL,
        [
          params.organizationId,
          line.branchId ?? null,
          line.warehouseId,
          line.productVariantId,
          line.batchId ?? null,
          line.movementType,
          line.quantityDelta,
          resolvedUnitCost,
          line.referenceType ?? null,
          line.referenceId ?? null,
          line.reason ?? null,
          line.idempotencyKey ?? null,
          params.actorUserId,
        ],
      );

      await client.query(POST_MOVEMENTS_IN_TX_UPDATE_STOCK_BALANCES_SQL, [
        bal.id,
        bal.next_qty,
        params.organizationId,
      ]);

      const movementId = movRes.rows[0]!.id;

      // Lapisan biaya FIFO/WAC (ADR-0016): catat layer saat masuk
      if (deltaMeta.has_layer_qty && deltaMeta.is_positive) {
        let effectiveUnitCost = resolvedUnitCost;
        // Untuk TRANSFER_IN jangan fallback ke harga jual ritel (sell_price); pakai biaya carry-forward dari gudang asal
        if (effectiveUnitCost === null && line.movementType !== 'TRANSFER_IN') {
          const fbRes = await client.query<PostMovementsInTxQueryRow4>(
            SELECT_FALLBACK_UNIT_COST_SQL,
            [params.organizationId, line.productVariantId],
          );
          effectiveUnitCost = fbRes.rows[0]?.fallback_cost ?? null;
        }
        if (effectiveUnitCost !== null) {
          const nonNegCost = await client.query<PostMovementsInTxQueryRow5>(
            POST_MOVEMENTS_IN_TX_SELECT_RECORDS_SQL,
            [effectiveUnitCost],
          );
          if (nonNegCost.rows[0]?.ok) {
            await client.query(INSERT_COST_LAYER_FIFO_SQL, [
              params.organizationId,
              line.warehouseId,
              line.productVariantId,
              movementId,
              effectiveUnitCost,
              deltaMeta.abs_qty_4,
            ]);
          }
        }
      }

      results.push({
        movement_id: movementId,
        warehouse_id: line.warehouseId,
        product_variant_id: line.productVariantId,
        batch_id: line.batchId ?? null,
        quantity_delta: line.quantityDelta,
        balance_after: bal.next_qty,
      });
    }

    return results;
  }

  async getValuationFifoWac(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    InventoryFifoWacValuationResponse | EnvelopedPayload<InventoryFifoWacValuationResponse>
  > {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['keys.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (auth.branchScopeMode === 'EXPLICIT') {
        if (warehouseId?.trim()) {
          await this.assertWarehouseReadableInTx(client, orgId, warehouseId.trim(), auth);
        }
        conds.push(`(w.branch_id IS NULL OR w.branch_id = ANY($${idx++}::uuid[]))`);
        vals.push(auth.allowedBranchIds);
      }
      if (warehouseId?.trim()) {
        conds.push(`keys.warehouse_id = $${idx++}`);
        vals.push(warehouseId.trim());
      }
      if (productVariantId?.trim()) {
        conds.push(`keys.product_variant_id = $${idx++}`);
        vals.push(productVariantId.trim());
      }
      if (query.q?.trim()) {
        conds.push(
          `(w.name ILIKE $${idx} OR p.name ILIKE $${idx} OR pv.name ILIKE $${idx} OR pv.sku ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }

      const whereClause = conds.join(' AND ');
      const itemsRes = await client.query<InventoryFifoWacValuationItemView>(
        buildGetValuationFifoWacWITHStockBalancesSql(whereClause, pag.requested ? '' : 'LIMIT 500'),
        vals,
      );

      const summaryRes = await client.query<InventoryFifoWacValuationSummaryView>(
        buildGetValuationFifoWacWITHStockBalancesSql2(whereClause),
        vals,
      );

      const summary = summaryRes.rows[0] ?? {
        total_fifo_value: '0.0000',
        total_legacy_estimated_value: '0.0000',
        grand_total_value: '0.0000',
        total_active_layers: 0,
      };

      if (!pag.requested) {
        return {
          summary,
          items: itemsRes.rows,
        };
      }

      const { slice, pagination } = paginateArray(itemsRes.rows, pag.page, pag.pageSize);
      return wrapOptionalPagination({ summary, items: slice }, pagination);
    });
  }

  async listProducts(
    auth: AuthContext,
    search?: string,
    kind?: string,
    pageRaw?: string,
    pageSizeRaw?: string,
    warehouseId?: string,
  ): Promise<EnvelopedPayload<{ items: ProductView[] }>> {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(pageRaw, pageSizeRaw, {
      defaultPageSize: 100,
      maxPageSize: 100,
    });
    const cleanWarehouseId =
      warehouseId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(warehouseId.trim())
        ? warehouseId.trim()
        : null;

    const cleanKind = kind?.trim();
    if (cleanKind && !PRODUCT_KIND_SET.has(cleanKind)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Jenis produk '${cleanKind}' tidak valid. Pilih salah satu: ${PRODUCT_KINDS.join(', ')}.`,
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (cleanWarehouseId && auth.branchScopeMode === 'EXPLICIT') {
        await this.assertWarehouseReadableInTx(client, orgId, cleanWarehouseId, auth);
      }
      const conds = ['p.organization_id = $1', 'p.deleted_at IS NULL'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (search?.trim()) {
        conds.push(
          `(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR EXISTS (SELECT 1 FROM product_variants pv WHERE pv.organization_id = p.organization_id AND pv.product_id = p.id AND pv.deleted_at IS NULL AND (pv.sku ILIKE $${idx} OR pv.name ILIKE $${idx})))`,
        );
        vals.push(`%${search.trim()}%`);
        idx++;
      }
      if (cleanKind) {
        conds.push(`p.kind = $${idx++}::"ProductKind"`);
        vals.push(cleanKind);
      }

      const whereClause = conds.join(' AND ');
      const countRes = await client.query<{ total: number }>(
        buildCountProductsSELECTSql(whereClause),
        vals,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const limitVals = [...vals, pag.pageSize, safeOffset];
      const prodRes = await client.query<ListProductsQueryRow>(
        buildListProductsSELECTProductsSql(
          whereClause,
          `LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
        ),
        limitVals,
      );

      const items: ProductView[] = [];
      for (const p of prodRes.rows) {
        const varRes = cleanWarehouseId
          ? await client.query<ProductVariantView>(
              LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_WITH_STOCK_SQL,
              [orgId, p.id, cleanWarehouseId],
            )
          : await client.query<ProductVariantView>(LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_SQL, [
              orgId,
              p.id,
            ]);
        items.push({
          ...p,
          variants: varRes.rows,
          created_at: p.created_at.toISOString(),
        });
      }
      return envelopedPaginated({ items }, safePage, pag.pageSize, total);
    });
  }

  async createProduct(auth: AuthContext, dto: CreateProductDto): Promise<ProductView> {
    const orgId = auth.organizationId as string;
    const imageUrl = this.sanitizeProductImageUrl(dto.image_url);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const cleanName = dto.name.trim();
        const productSku = await resolveProductSkuInTx(client, orgId, dto.kind, cleanName, dto.sku);

        const pRes = await client.query<ListProductsQueryRow>(CREATE_PRODUCT_INSERT_PRODUCTS_SQL, [
          orgId,
          dto.category_id ?? null,
          productSku,
          cleanName,
          dto.kind,
          dto.description?.trim() ?? null,
          imageUrl,
          dto.track_batch ?? dto.kind === 'DRUG',
          dto.track_expiry ?? dto.kind === 'DRUG',
        ]);
        const prod = pRes.rows[0]!;
        const variants: ProductVariantView[] = [];
        const inputVariants: CreateProductVariantInputDto[] =
          dto.variants && dto.variants.length > 0
            ? dto.variants
            : [
                {
                  name: cleanName,
                  base_unit: 'PCS',
                  sell_price: '0.0000',
                },
              ];

        for (const v of inputVariants) {
          const variantSku = await resolveVariantSkuInTx(
            client,
            orgId,
            productSku,
            cleanName,
            v.name,
            v.sku,
          );
          if (v.barcode?.trim()) {
            const dupBarcode = await client.query<{ found: number }>(EXISTS_VARIANT_BARCODE_SQL, [
              orgId,
              v.barcode.trim(),
              null,
            ]);
            if (dupBarcode.rows[0]) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                message: 'Barcode varian sudah digunakan pada organisasi ini.',
              });
            }
          }
          variants.push(
            await this.insertVariantInTx(
              client,
              orgId,
              prod.id,
              v,
              variantSku,
              auth.activeBranchId ?? null,
            ),
          );
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'inventory.product.created',
          resourceType: 'PRODUCT',
          resourceId: prod.id,
          outcome: 'SUCCESS',
          metadata: { sku: productSku, name: cleanName, kind: dto.kind },
        });

        return { ...prod, variants, created_at: prod.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU atau barcode produk sudah terdaftar pada organisasi ini.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk, satuan, atau tarif pajak tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateProduct(auth: AuthContext, productId: string, dto: UpdateProductDto) {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{
        id: string;
        sku: string;
        name: string;
        kind: string;
        is_active: boolean;
      }>(SELECT_PRODUCT_HEADER_SQL, [productId, orgId]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk tidak ditemukan.',
        });
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [productId, orgId];
      let idx = 3;

      if (dto.sku !== undefined) {
        const resolvedSku = await resolveProductSkuInTx(
          client,
          orgId,
          dto.kind ?? existing.kind,
          dto.name ?? existing.name,
          dto.sku,
          productId,
        );
        sets.push(`sku = $${idx++}`);
        vals.push(resolvedSku);
      }
      if (dto.kind !== undefined) {
        sets.push(`kind = $${idx++}::"ProductKind"`);
        vals.push(dto.kind);
      }
      if (dto.category_id !== undefined) {
        sets.push(`category_id = $${idx++}`);
        vals.push(dto.category_id ? dto.category_id : null);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.description !== undefined) {
        sets.push(`description = $${idx++}`);
        vals.push(dto.description === null ? null : dto.description.trim() || null);
      }
      if (dto.image_url !== undefined) {
        sets.push(`image_url = $${idx++}`);
        vals.push(this.sanitizeProductImageUrl(dto.image_url));
      }
      if (dto.track_batch !== undefined) {
        sets.push(`track_batch = $${idx++}`);
        vals.push(dto.track_batch);
      }
      if (dto.track_expiry !== undefined) {
        sets.push(`track_expiry = $${idx++}`);
        vals.push(dto.track_expiry);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      try {
        const res = await client.query(buildUpdateProductUPDATEProductsSql(sets.join(', ')), vals);
        const updated = res.rows[0];
        if (!updated) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Produk tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'inventory.product.updated',
          resourceType: 'PRODUCT',
          resourceId: productId,
          outcome: 'SUCCESS',
        });
        return updated;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU produk sudah digunakan pada organisasi ini.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk, satuan, atau tarif pajak tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async deleteProduct(auth: AuthContext, productId: string): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<{ id: string; sku: string; name: string }>(
        SELECT_PRODUCT_HEADER_SQL,
        [productId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk tidak ditemukan.',
        });
      }

      const prodRef = await client.query<{ is_referenced: boolean }>(
        CHECK_PRODUCT_LEVEL_REFERENCES_SQL,
        [orgId, productId],
      );
      const varIdsRes = await client.query<{ id: string }>(SELECT_PRODUCT_VARIANT_IDS_SQL, [
        orgId,
        productId,
      ]);
      const variantIds = varIdsRes.rows.map((r) => r.id);
      let varReferenced = false;
      if (variantIds.length > 0) {
        const varRef = await client.query<{ is_referenced: boolean }>(
          CHECK_VARIANTS_REFERENCES_SQL,
          [orgId, variantIds],
        );
        varReferenced = Boolean(varRef.rows[0]?.is_referenced);
      }

      if (prodRef.rows[0]?.is_referenced || varReferenced) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Produk tidak dapat dihapus karena sudah memiliki riwayat stok, transaksi, resep, profil obat, atau catatan klinis. Gunakan opsi Nonaktifkan untuk menonaktifkan produk.',
        });
      }

      try {
        await client.query(DELETE_PRODUCT_VARIANTS_BY_PRODUCT_SQL, [orgId, productId]);
        await client.query(DELETE_PRODUCT_SQL, [productId, orgId]);
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Produk masih direferensikan oleh data transaksi lain. Gunakan opsi Nonaktifkan untuk menonaktifkan produk.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'inventory.product.deleted',
        resourceType: 'PRODUCT',
        resourceId: productId,
        outcome: 'SUCCESS',
        metadata: { sku: existing.sku, name: existing.name },
      });

      return { deleted: true, id: productId };
    });
  }

  async addProductVariant(
    auth: AuthContext,
    productId: string,
    dto: CreateProductVariantInputDto,
  ): Promise<ProductVariantView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pRes = await client.query<{ id: string; sku: string; name: string }>(
        SELECT_PRODUCT_HEADER_SQL,
        [productId, orgId],
      );
      const product = pRes.rows[0];
      if (!product) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk induk tidak ditemukan.',
        });
      }
      try {
        const variantSku = await resolveVariantSkuInTx(
          client,
          orgId,
          product.sku,
          product.name,
          dto.name,
          dto.sku,
        );
        if (dto.barcode?.trim()) {
          const dupBarcode = await client.query<{ found: number }>(EXISTS_VARIANT_BARCODE_SQL, [
            orgId,
            dto.barcode.trim(),
            null,
          ]);
          if (dupBarcode.rows[0]) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              message: 'Barcode varian sudah digunakan pada organisasi ini.',
            });
          }
        }
        const created = await this.insertVariantInTx(
          client,
          orgId,
          productId,
          dto,
          variantSku,
          auth.activeBranchId ?? null,
        );
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'inventory.product_variant.created',
          resourceType: 'PRODUCT_VARIANT',
          resourceId: created.id,
          outcome: 'SUCCESS',
          metadata: { product_id: productId, sku: created.sku },
        });
        return created;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU atau barcode varian sudah digunakan.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk, satuan, atau tarif pajak tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateProductVariant(
    auth: AuthContext,
    variantId: string,
    dto: UpdateProductVariantDto,
  ): Promise<ProductVariantView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<{
        id: string;
        product_id: string;
        sku: string;
        name: string;
      }>(SELECT_VARIANT_FOR_DELETE_SQL, [variantId, orgId]);
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian produk tidak ditemukan.',
        });
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [variantId, orgId];
      let idx = 3;

      if (dto.sku !== undefined) {
        const resolvedSku = await resolveVariantSkuInTx(
          client,
          orgId,
          cur.sku,
          cur.name,
          dto.name ?? cur.name,
          dto.sku,
          variantId,
        );
        sets.push(`sku = $${idx++}`);
        vals.push(resolvedSku);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.base_unit !== undefined) {
        sets.push(`base_unit = $${idx++}`);
        vals.push(dto.base_unit.trim().toUpperCase());
      }
      if (dto.sell_price !== undefined) {
        sets.push(`sell_price = $${idx++}::numeric(20,4)`);
        vals.push(dto.sell_price);
      }
      if (dto.barcode !== undefined) {
        const cleanBarcode = dto.barcode === null ? null : dto.barcode.trim() || null;
        if (cleanBarcode) {
          const dupBarcode = await client.query<{ found: number }>(EXISTS_VARIANT_BARCODE_SQL, [
            orgId,
            cleanBarcode,
            variantId,
          ]);
          if (dupBarcode.rows[0]) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              message: 'Barcode varian sudah digunakan pada organisasi ini.',
            });
          }
        }
        sets.push(`barcode = $${idx++}`);
        vals.push(cleanBarcode);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      try {
        const res = await client.query<ProductVariantView>(
          buildUpdateProductVariantUPDATEProductVariantsSql(sets.join(', ')),
          vals,
        );
        if (!res.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Varian produk tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'inventory.product_variant.updated',
          resourceType: 'PRODUCT_VARIANT',
          resourceId: variantId,
          outcome: 'SUCCESS',
        });
        return res.rows[0];
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU atau barcode varian sudah digunakan pada organisasi ini.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk, satuan, atau tarif pajak tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async deleteProductVariant(
    auth: AuthContext,
    variantId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<{
        id: string;
        product_id: string;
        sku: string;
        name: string;
      }>(SELECT_VARIANT_FOR_DELETE_SQL, [variantId, orgId]);
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian produk tidak ditemukan.',
        });
      }

      const countRes = await client.query<{ total: number }>(COUNT_PRODUCT_VARIANTS_SQL, [
        orgId,
        cur.product_id,
      ]);
      if (Number(countRes.rows[0]?.total ?? 0) <= 1) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Produk harus memiliki minimal 1 varian. Hapus produk induk jika ingin menghapus seluruh produk.',
        });
      }

      const refRes = await client.query<{ is_referenced: boolean }>(CHECK_VARIANTS_REFERENCES_SQL, [
        orgId,
        [variantId],
      ]);
      if (refRes.rows[0]?.is_referenced) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Varian tidak dapat dihapus karena sudah terpakai dalam stok, transaksi, atau catatan klinis. Gunakan opsi Nonaktifkan untuk menonaktifkan varian.',
        });
      }

      try {
        await client.query(DELETE_PRODUCT_VARIANT_SQL, [variantId, orgId]);
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Varian masih direferensikan oleh data transaksi lain. Gunakan opsi Nonaktifkan untuk menonaktifkan varian.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'inventory.product_variant.deleted',
        resourceType: 'PRODUCT_VARIANT',
        resourceId: variantId,
        outcome: 'SUCCESS',
        metadata: { product_id: cur.product_id, sku: cur.sku, name: cur.name },
      });

      return { deleted: true, id: variantId };
    });
  }

  async listWarehouses(
    auth: AuthContext,
    query: { branch_id?: string; q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: WarehouseView[] } | EnvelopedPayload<{ items: WarehouseView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1', 'deleted_at IS NULL'];
      const vals: unknown[] = [orgId];
      let idx = 2;

      const rawBranch = query.branch_id?.trim();
      if (auth.branchScopeMode === 'EXPLICIT') {
        conds.push(`(branch_id IS NULL OR branch_id = ANY($${idx++}::uuid[]))`);
        vals.push(auth.allowedBranchIds);
      }
      if (rawBranch) {
        const upperBranch = rawBranch.toUpperCase();
        if (upperBranch === 'ACTIVE') {
          if (auth.activeBranchId) {
            if (
              auth.branchScopeMode === 'EXPLICIT' &&
              !auth.allowedBranchIds.includes(auth.activeBranchId)
            ) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                subCode: 'BRANCH_SCOPE_MISMATCH',
                message: 'Anda tidak memiliki izin akses pada gudang cabang tersebut.',
              });
            }
            conds.push(
              `(branch_id = $${idx++}::uuid OR branch_id IS NULL OR warehouse_type = 'CENTRAL')`,
            );
            vals.push(auth.activeBranchId);
          }
        } else if (upperBranch === 'CENTRAL') {
          conds.push(`(branch_id IS NULL OR warehouse_type = 'CENTRAL')`);
        } else if (
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawBranch)
        ) {
          if (auth.branchScopeMode === 'EXPLICIT' && !auth.allowedBranchIds.includes(rawBranch)) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Anda tidak memiliki izin akses pada gudang milik cabang tersebut.',
            });
          }
          conds.push(
            `(branch_id = $${idx++}::uuid OR branch_id IS NULL OR warehouse_type = 'CENTRAL')`,
          );
          vals.push(rawBranch);
        } else {
          throw new DomainException({
            status: HttpStatus.BAD_REQUEST,
            code: 'VALIDATION_ERROR',
            message: 'Parameter branch_id harus berupa UUID yang valid.',
          });
        }
      }

      if (query.q?.trim()) {
        conds.push(`(name ILIKE $${idx} OR code ILIKE $${idx} OR warehouse_type ILIKE $${idx})`);
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<ListWarehousesQueryRow>(
        client,
        buildListWarehousesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((w) => ({ ...w, created_at: w.created_at.toISOString() }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createWarehouse(auth: AuthContext, dto: CreateWarehouseDto): Promise<WarehouseView> {
    const orgId = auth.organizationId as string;
    const branchId =
      dto.warehouse_type === 'CENTRAL'
        ? null
        : dto.branch_id === undefined
          ? auth.activeBranchId
          : dto.branch_id;

    if (dto.warehouse_type !== 'CENTRAL') {
      if (!branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Gudang cabang wajib ditautkan ke cabang (branch_id tidak boleh kosong).',
        });
      }
      if (auth.branchScopeMode === 'EXPLICIT' && !auth.allowedBranchIds.includes(branchId)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki izin membuat gudang untuk cabang tersebut.',
        });
      }
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        if (branchId) {
          const branchRes = await client.query<{ id: string }>(SELECT_BRANCH_BY_ID_SQL, [
            branchId,
            orgId,
          ]);
          if (!branchRes.rows[0]) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Cabang untuk gudang tidak ditemukan.',
            });
          }
        }

        const cleanName = dto.name.trim();
        const dupName = await client.query<{ found: number }>(EXISTS_WAREHOUSE_NAME_SQL, [
          orgId,
          cleanName,
          null,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama gudang sudah digunakan pada organisasi ini.',
          });
        }

        const resolvedCode = await resolveWarehouseCodeInTx(
          client,
          orgId,
          dto.warehouse_type,
          cleanName,
          dto.code,
        );

        const res = await client.query<ListWarehousesQueryRow>(
          CREATE_WAREHOUSE_INSERT_WAREHOUSES_SQL,
          [
            orgId,
            branchId ?? null,
            resolvedCode,
            cleanName,
            dto.warehouse_type,
            dto.blind_stock_opname ?? null,
          ],
        );
        const w = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: w.branch_id,
          actorUserId: auth.userId,
          action: 'inventory.warehouse.created',
          resourceType: 'WAREHOUSE',
          resourceId: w.id,
          outcome: 'SUCCESS',
          metadata: { code: w.code, name: w.name, warehouse_type: w.warehouse_type },
        });

        return { ...w, created_at: w.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode gudang sudah digunakan pada organisasi ini.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang untuk gudang tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateWarehouse(
    auth: AuthContext,
    warehouseId: string,
    dto: UpdateWarehouseDto,
  ): Promise<WarehouseView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<ListWarehousesQueryRow>(
        SELECT_WAREHOUSE_BY_ID_FOR_UPDATE_SQL,
        [warehouseId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang tidak ditemukan.',
        });
      }
      if (
        cur.branch_id &&
        auth.branchScopeMode === 'EXPLICIT' &&
        !auth.allowedBranchIds.includes(cur.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki izin mengelola gudang milik cabang tersebut.',
        });
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
      const nextType = dto.warehouse_type ?? cur.warehouse_type;

      if (dto.name !== undefined) {
        const dupName = await client.query<{ found: number }>(EXISTS_WAREHOUSE_NAME_SQL, [
          orgId,
          nextName,
          warehouseId,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama gudang sudah digunakan pada organisasi ini.',
          });
        }
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [warehouseId, orgId];
      let idx = 3;

      if (dto.code !== undefined) {
        const resolvedCode = await resolveWarehouseCodeInTx(
          client,
          orgId,
          nextType,
          nextName,
          dto.code,
          warehouseId,
        );
        sets.push(`code = $${idx++}`);
        vals.push(resolvedCode);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(nextName);
      }
      if (dto.warehouse_type !== undefined) {
        sets.push(`warehouse_type = $${idx++}`);
        vals.push(dto.warehouse_type);
        if (dto.warehouse_type === 'CENTRAL') {
          sets.push(`branch_id = NULL`);
        } else if (cur.branch_id === null) {
          if (!auth.activeBranchId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Pilih cabang aktif (X-Branch-Id) untuk mengubah gudang pusat menjadi gudang cabang.',
            });
          }
          if (
            auth.branchScopeMode === 'EXPLICIT' &&
            !auth.allowedBranchIds.includes(auth.activeBranchId)
          ) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Anda tidak memiliki izin menautkan gudang ke cabang tersebut.',
            });
          }
          const branchRes = await client.query<{ id: string }>(SELECT_BRANCH_BY_ID_SQL, [
            auth.activeBranchId,
            orgId,
          ]);
          if (!branchRes.rows[0]) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Cabang aktif untuk gudang tidak ditemukan.',
            });
          }
          sets.push(`branch_id = $${idx++}`);
          vals.push(auth.activeBranchId);
        }
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }
      if (dto.blind_stock_opname !== undefined) {
        sets.push(`blind_stock_opname = $${idx++}`);
        vals.push(dto.blind_stock_opname);
      }

      try {
        const res = await client.query<ListWarehousesQueryRow>(
          buildUpdateWarehouseSql(sets.join(', ')),
          vals,
        );
        const updated = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: updated.branch_id,
          actorUserId: auth.userId,
          action: 'inventory.warehouse.updated',
          resourceType: 'WAREHOUSE',
          resourceId: warehouseId,
          outcome: 'SUCCESS',
          metadata: {
            code: updated.code,
            name: updated.name,
            warehouse_type: updated.warehouse_type,
            is_active: updated.is_active,
          },
        });
        return { ...updated, created_at: updated.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode gudang sudah digunakan pada organisasi ini.',
          });
        }
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang untuk gudang tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async deleteWarehouse(
    auth: AuthContext,
    warehouseId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<ListWarehousesQueryRow>(
        SELECT_WAREHOUSE_BY_ID_FOR_UPDATE_SQL,
        [warehouseId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang tidak ditemukan.',
        });
      }
      if (
        cur.branch_id &&
        auth.branchScopeMode === 'EXPLICIT' &&
        !auth.allowedBranchIds.includes(cur.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki izin menghapus gudang milik cabang tersebut.',
        });
      }

      const refRes = await client.query<{ is_referenced: boolean }>(
        CHECK_WAREHOUSE_REFERENCES_SQL,
        [orgId, warehouseId],
      );
      if (refRes.rows[0]?.is_referenced) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Gudang tidak dapat dihapus karena masih memiliki lokasi rak, saldo/mutasi stok, opname, transfer, penerimaan, atau data klinis terkait. Gunakan opsi Nonaktifkan untuk menonaktifkan gudang.',
        });
      }

      try {
        await client.query(DELETE_WAREHOUSE_SQL, [warehouseId, orgId]);
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Gudang masih direferensikan oleh data transaksi lain. Gunakan opsi Nonaktifkan untuk menonaktifkan gudang.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: cur.branch_id,
        actorUserId: auth.userId,
        action: 'inventory.warehouse.deleted',
        resourceType: 'WAREHOUSE',
        resourceId: warehouseId,
        outcome: 'SUCCESS',
        metadata: { code: cur.code, name: cur.name },
      });

      return { deleted: true, id: warehouseId };
    });
  }

  async listBalances(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: StockBalanceView[] } | EnvelopedPayload<{ items: StockBalanceView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['sb.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (auth.branchScopeMode === 'EXPLICIT') {
        if (warehouseId) {
          await this.assertWarehouseReadableInTx(client, orgId, warehouseId, auth);
        }
        conds.push(`(w.branch_id IS NULL OR w.branch_id = ANY($${idx++}::uuid[]))`);
        vals.push(auth.allowedBranchIds);
      }
      if (warehouseId) {
        conds.push(`sb.warehouse_id = $${idx++}`);
        vals.push(warehouseId);
      }
      if (productVariantId) {
        conds.push(`sb.product_variant_id = $${idx++}`);
        vals.push(productVariantId);
      }
      if (query.q?.trim()) {
        conds.push(
          `(p.name ILIKE $${idx} OR pv.sku ILIKE $${idx} OR pv.name ILIKE $${idx} OR w.name ILIKE $${idx} OR COALESCE(pb.batch_number, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<ListBalancesQueryRow>(
        client,
        buildListBalancesSELECTStockBalancesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({
        ...r,
        expires_at: formatDateOnly(r.expires_at),
        updated_at: r.updated_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listMovements(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
    query: {
      q?: string;
      movement_type?: string;
      date_from?: string;
      date_to?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<{ items: StockMovementView[] } | EnvelopedPayload<{ items: StockMovementView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['sm.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (auth.branchScopeMode === 'EXPLICIT') {
        if (warehouseId) {
          await this.assertWarehouseReadableInTx(client, orgId, warehouseId, auth);
        }
        conds.push(`(w.branch_id IS NULL OR w.branch_id = ANY($${idx++}::uuid[]))`);
        vals.push(auth.allowedBranchIds);
      }
      if (warehouseId) {
        conds.push(`sm.warehouse_id = $${idx++}`);
        vals.push(warehouseId);
      }
      if (productVariantId) {
        conds.push(`sm.product_variant_id = $${idx++}`);
        vals.push(productVariantId);
      }
      const cleanMoveType = query.movement_type?.trim();
      if (cleanMoveType) {
        if (!STOCK_MOVEMENT_TYPE_SET.has(cleanMoveType)) {
          throw new DomainException({
            status: HttpStatus.BAD_REQUEST,
            code: 'VALIDATION_ERROR',
            message: `Jenis mutasi '${cleanMoveType}' tidak valid.`,
          });
        }
        conds.push(`sm.movement_type = $${idx++}::"StockMovementType"`);
        vals.push(cleanMoveType);
      }
      if (query.q?.trim()) {
        conds.push(
          `(p.name ILIKE $${idx} OR pv.sku ILIKE $${idx} OR pv.name ILIKE $${idx} OR COALESCE(pb.batch_number, '') ILIKE $${idx} OR w.name ILIKE $${idx} OR COALESCE(sm.reason, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const rawDateFrom = query.date_from?.trim();
      const rawDateTo = query.date_to?.trim();
      if (rawDateFrom && !isValidCalendarDateString(rawDateFrom)) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Parameter date_from harus berupa tanggal kalender yang valid (YYYY-MM-DD).',
        });
      }
      if (rawDateTo && !isValidCalendarDateString(rawDateTo)) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Parameter date_to harus berupa tanggal kalender yang valid (YYYY-MM-DD).',
        });
      }
      if (rawDateFrom || rawDateTo) {
        const orgTz = await this.resolveOrgTimezoneInTx(client, orgId);
        const tzIdx = idx++;
        vals.push(orgTz);
        if (rawDateFrom) {
          const normalizedFrom = rawDateFrom.slice(0, 10);
          conds.push(`sm.occurred_at >= ($${idx++}::date::timestamp AT TIME ZONE $${tzIdx})`);
          vals.push(normalizedFrom);
        }
        if (rawDateTo) {
          const normalizedTo = rawDateTo.slice(0, 10);
          conds.push(`sm.occurred_at < (($${idx++}::date + 1)::timestamp AT TIME ZONE $${tzIdx})`);
          vals.push(normalizedTo);
        }
      }

      const { rows, meta } = await queryPaginatedRows<ListMovementsQueryRow>(
        client,
        buildListMovementsSELECTStockMovementsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({ ...r, occurred_at: r.occurred_at.toISOString() }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async postAdjustment(
    auth: AuthContext,
    dto: StockAdjustmentDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<PostedStockMovementResult> {
    const orgId = auth.organizationId as string;
    const numericDelta = Number(dto.quantity_delta);
    if (!Number.isFinite(numericDelta) || numericDelta === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Perubahan kuantitas stok (quantity_delta) tidak boleh nol.',
      });
    }
    if (dto.movement_type === 'OPENING' && numericDelta <= 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Saldo awal harus bernilai positif lebih dari 0.',
      });
    }
    if (dto.movement_type === 'WASTAGE' && numericDelta >= 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Mutasi kehilangan/rusak (WASTAGE) wajib menggunakan angka negatif.',
      });
    }

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<PostedStockMovementResult>(client, {
        organizationId: orgId,
        endpointKey: 'POST:/inventory/adjustments',
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          const wh = await this.assertWarehouseAccessibleInTx(
            client,
            orgId,
            dto.warehouse_id,
            auth,
          );

          const varInfoRes = await client.query<VariantTrackingInfoRow>(
            SELECT_VARIANT_TRACKING_INFO_SQL,
            [dto.product_variant_id, orgId],
          );
          const varInfo = varInfoRes.rows[0];
          if (!varInfo) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Varian produk tidak ditemukan.',
            });
          }

          if ((varInfo.track_batch || varInfo.track_expiry) && !dto.batch_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: `Produk "${varInfo.product_name}" melacak nomor batch/kedaluwarsa. Pilih nomor batch terlebih dahulu sebelum melakukan penyesuaian stok.`,
            });
          }

          if (dto.batch_id) {
            const batchCheck = await client.query<PostMovementsBatchCheckRow>(
              POST_MOVEMENTS_BATCH_SAFETY_CHECK_SQL,
              [dto.batch_id, orgId, wh.id, dto.product_variant_id],
            );
            if (!batchCheck.rows[0]) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Batch produk tidak ditemukan pada gudang yang dipilih.',
              });
            }
          }

          if (dto.movement_type === 'OPENING') {
            const dupOpening = await client.query<{ id: string }>(
              EXISTS_UNREVERSED_OPENING_MOVEMENT_SQL,
              [orgId, wh.id, dto.product_variant_id, dto.batch_id ?? null],
            );
            if (dupOpening.rows[0]) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                message:
                  'Saldo awal untuk varian ini pada gudang tersebut sudah tercatat. Gunakan jenis Penyesuaian (Adjustment) untuk koreksi.',
              });
            }
          }

          if (numericDelta < 0) {
            const absDelta = dto.quantity_delta.trim().replace(/^-/, '');
            await assertSufficientAvailableStockInTx(client, {
              orgId,
              warehouseId: wh.id,
              productVariantId: dto.product_variant_id,
              batchId: dto.batch_id ?? null,
              requiredQty: absDelta,
              itemLabel: `${varInfo.product_name} (${varInfo.variant_name})`,
              contextLabel: 'gudang terpilih',
            });
          }

          const [posted] = await this.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: [
              {
                warehouseId: wh.id,
                branchId: wh.branch_id,
                productVariantId: dto.product_variant_id,
                batchId: dto.batch_id ?? null,
                movementType: dto.movement_type,
                quantityDelta: dto.quantity_delta,
                unitCost: dto.unit_cost ?? null,
                referenceType: 'MANUAL_ADJUSTMENT',
                reason: dto.reason.trim(),
              },
            ],
          });

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId: wh.branch_id,
            actorUserId: auth.userId,
            action: 'inventory.adjustment.posted',
            resourceType: 'STOCK_MOVEMENT',
            resourceId: posted!.movement_id,
            outcome: 'SUCCESS',
            reason: dto.reason.trim(),
            correlationId,
          });
          return posted!;
        },
      });
    });

    return exec.body;
  }

  async reverseStockMovement(
    auth: AuthContext,
    movementId: string,
    dto: ReverseStockMovementDto,
    correlationId?: string,
  ): Promise<ReverseStockMovementResult> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(ACQUIRE_MOVEMENT_ADVISORY_LOCK_SQL, [
        `stock_movement_rev:${orgId}:${movementId}`,
      ]);

      const orig = await this.loadReversibleManualMovementInTx(client, orgId, movementId, auth);

      if (Number(orig.negated_delta) < 0) {
        const absNeg = orig.negated_delta.replace(/^-/, '');
        await assertSufficientAvailableStockInTx(client, {
          orgId,
          warehouseId: orig.warehouse_id,
          productVariantId: orig.product_variant_id,
          batchId: orig.batch_id,
          requiredQty: absNeg,
          itemLabel: 'varian ini',
          contextLabel: 'gudang terkait untuk pembalikan mutasi',
        });
      }

      const revReason = dto?.reason?.trim()
        ? `Pembalik mutasi: ${dto.reason.trim()}`
        : 'Pembalik koreksi mutasi';

      const [reversal] = await this.postMovementsInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        correlationId,
        lines: [
          {
            warehouseId: orig.warehouse_id,
            branchId: orig.branch_id,
            productVariantId: orig.product_variant_id,
            batchId: orig.batch_id,
            movementType: 'ADJUSTMENT',
            quantityDelta: orig.negated_delta,
            unitCost: orig.unit_cost,
            referenceType: 'MOVEMENT_REVERSAL',
            referenceId: orig.id,
            reason: revReason,
          },
        ],
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: orig.branch_id,
        actorUserId: auth.userId,
        action: 'inventory.movement.reversed',
        resourceType: 'STOCK_MOVEMENT',
        resourceId: orig.id,
        outcome: 'SUCCESS',
        reason: revReason,
        correlationId,
        metadata: {
          original_movement_id: orig.id,
          reversal_movement_id: reversal!.movement_id,
          negated_delta: orig.negated_delta,
        },
      });

      return {
        original_movement_id: orig.id,
        reversal_movement: reversal!,
      };
    });
  }

  async correctStockMovement(
    auth: AuthContext,
    movementId: string,
    dto: CorrectStockMovementDto,
    correlationId?: string,
  ): Promise<CorrectStockMovementResult> {
    const orgId = auth.organizationId as string;
    const nextDeltaNum = Number(dto.quantity_delta);
    if (!Number.isFinite(nextDeltaNum) || nextDeltaNum === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Selisih jumlah koreksi tidak boleh nol.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(ACQUIRE_MOVEMENT_ADVISORY_LOCK_SQL, [
        `stock_movement_rev:${orgId}:${movementId}`,
      ]);

      const orig = await this.loadReversibleManualMovementInTx(client, orgId, movementId, auth);

      if (orig.movement_type === 'OPENING' && nextDeltaNum <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Nilai koreksi untuk Saldo Awal harus positif lebih dari 0.',
        });
      }
      if (orig.movement_type === 'WASTAGE' && nextDeltaNum >= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Mutasi kehilangan/rusak (WASTAGE) wajib menggunakan angka negatif.',
        });
      }

      const bal = await checkAvailableStockInTx(
        client,
        orgId,
        orig.warehouse_id,
        orig.product_variant_id,
        orig.batch_id,
      );

      const netRes = await client.query<{ sum_val: string }>(COMPARE_NUMERIC_EXACT_SQL, [
        orig.negated_delta,
        dto.quantity_delta,
      ]);
      const netDelta = netRes.rows[0]!.sum_val;

      const finalAvailRes = await client.query<{ sum_val: string; sum_negative: boolean }>(
        COMPARE_NUMERIC_EXACT_SQL,
        [bal.available_qty, netDelta],
      );
      if (finalAvailRes.rows[0]?.sum_negative) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_STOCK',
          message: `Koreksi ditolak karena saldo tersedia akan menjadi negatif (tersedia saat ini: ${Number(bal.available_qty)}, perubahan bersih: ${Number(netDelta)}).`,
        });
      }

      const afterRevOnHand = await client.query<{ sum_negative: boolean }>(
        COMPARE_NUMERIC_EXACT_SQL,
        [bal.on_hand_qty, orig.negated_delta],
      );

      const reversalLine: StockMovementLineInput = {
        warehouseId: orig.warehouse_id,
        branchId: orig.branch_id,
        productVariantId: orig.product_variant_id,
        batchId: orig.batch_id,
        movementType: 'ADJUSTMENT',
        quantityDelta: orig.negated_delta,
        unitCost: orig.unit_cost,
        referenceType: 'MOVEMENT_REVERSAL',
        referenceId: orig.id,
        reason: 'Pembalik koreksi mutasi',
      };

      const correctedLine: StockMovementLineInput = {
        warehouseId: orig.warehouse_id,
        branchId: orig.branch_id,
        productVariantId: orig.product_variant_id,
        batchId: orig.batch_id,
        movementType: orig.movement_type,
        quantityDelta: dto.quantity_delta,
        unitCost: dto.unit_cost ?? orig.unit_cost,
        referenceType: 'MANUAL_ADJUSTMENT',
        reason: dto.reason.trim(),
      };

      // Jika pembalikan lebih dulu membuat saldo sementara negatif (karena sebagian stok sudah terpakai),
      // posting baris koreksi positif terlebih dahulu lalu pembalikan dalam SATU transaksi atomik yang sama.
      const postCorrectedFirst =
        Boolean(afterRevOnHand.rows[0]?.sum_negative) && nextDeltaNum > 0;
      const orderedLines = postCorrectedFirst
        ? [correctedLine, reversalLine]
        : [reversalLine, correctedLine];

      const posted = await this.postMovementsInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        correlationId,
        lines: orderedLines,
      });

      const reversalPosted = postCorrectedFirst ? posted[1]! : posted[0]!;
      const correctedPosted = postCorrectedFirst ? posted[0]! : posted[1]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: orig.branch_id,
        actorUserId: auth.userId,
        action: 'inventory.movement.corrected',
        resourceType: 'STOCK_MOVEMENT',
        resourceId: orig.id,
        outcome: 'SUCCESS',
        reason: dto.reason.trim(),
        correlationId,
        metadata: {
          original_movement_id: orig.id,
          reversal_movement_id: reversalPosted.movement_id,
          corrected_movement_id: correctedPosted.movement_id,
          old_delta: orig.quantity_delta,
          new_delta: dto.quantity_delta,
        },
      });

      return {
        original_movement_id: orig.id,
        reversal_movement: reversalPosted,
        corrected_movement: correctedPosted,
      };
    });
  }

  private async loadReversibleManualMovementInTx(
    client: PoolClient,
    orgId: string,
    movementId: string,
    auth: AuthContext,
  ): Promise<StockMovementDetailRow> {
    const res = await client.query<StockMovementDetailRow>(SELECT_STOCK_MOVEMENT_BY_ID_SQL, [
      movementId,
      orgId,
    ]);
    const orig = res.rows[0];
    if (!orig) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Catatan mutasi stok tidak ditemukan.',
      });
    }

    await this.assertWarehouseAccessibleInTx(client, orgId, orig.warehouse_id, auth);

    const isManualType = MANUAL_REVERSIBLE_MOVEMENT_TYPE_SET.has(orig.movement_type);
    const isReversalEntry = orig.reference_type === 'MOVEMENT_REVERSAL';
    const isManualSource =
      orig.reference_type === null || orig.reference_type === 'MANUAL_ADJUSTMENT';

    if (!isManualType || isReversalEntry || !isManualSource) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message:
          'Hanya mutasi manual (Saldo Awal, Penyesuaian, Rusak/Susut, atau Pengembalian manual) yang dapat dibatalkan atau dikoreksi di sini.',
      });
    }

    const revCheck = await client.query<{ found: number }>(EXISTS_MOVEMENT_REVERSAL_SQL, [
      orgId,
      orig.id,
    ]);
    if (revCheck.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Mutasi stok ini sudah pernah dibatalkan atau dikoreksi sebelumnya.',
      });
    }

    return orig;
  }

  async listStockCounts(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: StockCountView[] } | EnvelopedPayload<{ items: StockCountView[] }>> {
    const orgId = auth.organizationId as string;
    const isExplicitScope = auth.branchScopeMode === 'EXPLICIT';
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<PostMovementsInTxQueryRow3>(
        client,
        isExplicitScope
          ? LIST_STOCK_COUNTS_SCOPED_SELECT_STOCK_COUNTS_SQL
          : LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
        isExplicitScope ? [orgId, auth.allowedBranchIds] : [orgId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: StockCountView[] = [];
      for (const r of rows) {
        const view = await this.loadStockCountInTx(client, orgId, r.id, auth);
        if (view) items.push(view);
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createStockCount(auth: AuthContext, dto: CreateStockCountDto): Promise<StockCountView> {
    const orgId = auth.organizationId as string;
    const countId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const wh = await this.assertWarehouseAccessibleInTx(client, orgId, dto.warehouse_id, auth);

      // Resolusi kebijakan blind_stock_opname: DTO > Warehouse > OrganizationLocalization
      let isBlind = dto.is_blind_count;
      if (isBlind === undefined) {
        if (wh.blind_stock_opname !== null) {
          isBlind = wh.blind_stock_opname;
        } else {
          const locRes = await client.query<CreateStockCountQueryRow>(
            CREATE_STOCK_COUNT_SELECT_ORGANIZATION_LOCALIZATIONS_SQL,
            [orgId],
          );
          isBlind = locRes.rows[0]?.blind_stock_opname ?? false;
        }
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: wh.branch_id,
        documentType: STOCK_COUNT_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'OPN',
      });

      const scRes = await client.query<PostMovementsInTxQueryRow3>(
        CREATE_STOCK_COUNT_INSERT_STOCK_COUNTS_SQL,
        [
          orgId,
          wh.branch_id,
          wh.id,
          seq.formattedCode,
          isBlind,
          dto.notes?.trim() ?? null,
          auth.userId,
        ],
      );
      const id = scRes.rows[0]!.id;

      // Snapshot seluruh baris saldo aktif gudang sebagai baris opname
      const balRes = await client.query<CreateStockCountQueryRow2>(
        CREATE_STOCK_COUNT_SELECT_STOCK_BALANCES_SQL,
        [orgId, wh.id],
      );

      for (const b of balRes.rows) {
        await client.query(CREATE_STOCK_COUNT_INSERT_STOCK_COUNT_LINES_SQL, [
          orgId,
          id,
          b.product_variant_id,
          b.batch_id,
          b.quantity_on_hand,
        ]);
      }

      return id;
    });

    return this.getStockCountById(auth, countId);
  }

  async getStockCountById(auth: AuthContext, countId: string): Promise<StockCountView> {
    const orgId = auth.organizationId as string;
    const view = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.loadStockCountInTx(client, orgId, countId, auth),
    );
    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Dokumen stock opname tidak ditemukan.',
      });
    }
    this.assertStockCountBranchScope(view.branch_id, auth);
    return view;
  }

  async updateStockCountLines(
    auth: AuthContext,
    countId: string,
    dto: UpdateStockCountLinesDto,
  ): Promise<StockCountView> {
    const orgId = auth.organizationId as string;
    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const scRes = await client.query<UpdateStockCountLinesQueryRow>(
        UPDATE_STOCK_COUNT_LINES_SELECT_STOCK_COUNTS_SQL,
        [countId, orgId],
      );
      const sc = scRes.rows[0];
      if (!sc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Dokumen stock opname tidak ditemukan.',
        });
      }
      this.assertStockCountBranchScope(sc.branch_id, auth);
      if (sc.status !== 'DRAFT' && sc.status !== 'IN_PROGRESS') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Baris hitungan hanya dapat diisi saat status DRAFT atau IN_PROGRESS.',
        });
      }

      for (const l of dto.lines) {
        await client.query(UPDATE_STOCK_COUNT_LINES_UPDATE_STOCK_COUNT_LINES_SQL, [
          l.line_id,
          countId,
          orgId,
          l.counted_quantity,
          l.reason?.trim() ?? null,
        ]);
      }
    });

    return this.getStockCountById(auth, countId);
  }

  async submitStockCount(
    auth: AuthContext,
    countId: string,
    dto: StockVersionDto,
  ): Promise<StockCountView> {
    const orgId = auth.organizationId as string;
    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<SubmitStockCountQueryRow>(
        SUBMIT_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
        [countId, orgId],
      );
      const sc = res.rows[0];
      if (!sc) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Dokumen stock opname tidak ditemukan.',
        });
      }
      this.assertStockCountBranchScope(sc.branch_id, auth);
      if (sc.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi dokumen stock opname sudah berubah.',
        });
      }
      if (sc.status !== 'DRAFT' && sc.status !== 'IN_PROGRESS') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Dokumen berstatus ${sc.status} tidak dapat diajukan.`,
        });
      }
      const uncountedRes = await client.query<{ uncounted: number }>(
        SUBMIT_STOCK_COUNT_COUNT_UNCOUNTED_LINES_SQL,
        [orgId, countId],
      );
      if (Number(uncountedRes.rows[0]?.uncounted ?? 0) > 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Semua baris produk pada stock opname wajib diisi jumlah hitungan fisiknya sebelum diajukan.',
        });
      }
      await client.query(SUBMIT_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL, [countId, orgId]);
    });
    return this.getStockCountById(auth, countId);
  }

  async approveStockCount(
    auth: AuthContext,
    countId: string,
    dto: StockVersionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<StockCountView> {
    const orgId = auth.organizationId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<StockCountView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/stock-counts/${countId}/approve`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const scRes = await client.query<ApproveStockCountQueryRow>(
            APPROVE_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
            [countId, orgId],
          );
          const sc = scRes.rows[0];
          if (!sc) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Dokumen stock opname tidak ditemukan.',
            });
          }
          this.assertStockCountBranchScope(sc.branch_id, auth);
          if (sc.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi stock opname sudah berubah.',
            });
          }
          if (sc.status !== 'SUBMITTED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: 'Hanya stock opname berstatus SUBMITTED yang dapat disetujui.',
            });
          }

          const linesRes = await client.query<ApproveStockCountQueryRow2>(
            APPROVE_STOCK_COUNT_SELECT_STOCK_COUNT_LINES_SQL,
            [orgId, countId],
          );

          const movements: StockMovementLineInput[] = linesRes.rows
            .filter((l) => l.is_non_zero && l.variance_quantity)
            .map((l) => ({
              warehouseId: sc.warehouse_id,
              branchId: sc.branch_id,
              productVariantId: l.product_variant_id,
              batchId: l.batch_id,
              movementType: 'ADJUSTMENT',
              quantityDelta: l.variance_quantity!,
              referenceType: 'STOCK_COUNT',
              referenceId: sc.id,
              reason: `Penyesuaian opname ${sc.count_number}`,
            }));

          if (movements.length > 0) {
            await this.postMovementsInTx(client, {
              organizationId: orgId,
              actorUserId: auth.userId,
              correlationId,
              lines: movements,
            });
          }

          await client.query(APPROVE_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL, [
            countId,
            orgId,
            auth.userId,
          ]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId: sc.branch_id,
            actorUserId: auth.userId,
            action: 'stock_count.approved',
            resourceType: 'STOCK_COUNT',
            resourceId: countId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { count_number: sc.count_number, adjustments_posted: movements.length },
          });

          return (await this.loadStockCountInTx(client, orgId, countId, auth))!;
        },
      });
    });

    return exec.body;
  }

  async listStockTransfers(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: StockTransferView[] } | EnvelopedPayload<{ items: StockTransferView[] }>> {
    const orgId = auth.organizationId as string;
    const isExplicitScope = auth.branchScopeMode === 'EXPLICIT';
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<PostMovementsInTxQueryRow3>(
        client,
        isExplicitScope
          ? LIST_STOCK_TRANSFERS_SCOPED_SELECT_STOCK_TRANSFERS_SQL
          : LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
        isExplicitScope ? [orgId, auth.allowedBranchIds] : [orgId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: StockTransferView[] = [];
      for (const r of rows) {
        const view = await this.loadStockTransferInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createStockTransfer(
    auth: AuthContext,
    dto: CreateStockTransferDto,
  ): Promise<StockTransferView> {
    const orgId = auth.organizationId as string;

    const transferId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.validateStockTransferInputInTx(
        client,
        orgId,
        auth,
        dto.source_warehouse_id,
        dto.destination_warehouse_id,
        dto.lines,
      );

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: STOCK_TRANSFER_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'TRF',
      });

      const res = await client.query<PostMovementsInTxQueryRow3>(
        CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFERS_SQL,
        [
          orgId,
          seq.formattedCode,
          dto.source_warehouse_id,
          dto.destination_warehouse_id,
          dto.notes?.trim() ?? null,
          auth.userId,
        ],
      );
      const id = res.rows[0]!.id;

      for (const l of dto.lines) {
        await client.query(CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFER_LINES_SQL, [
          orgId,
          id,
          l.product_variant_id,
          l.source_batch_id ?? null,
          l.quantity_requested,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'stock_transfer.created',
        resourceType: 'STOCK_TRANSFER',
        resourceId: id,
        outcome: 'SUCCESS',
        metadata: { transfer_number: seq.formattedCode },
      });

      return id;
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadStockTransferInTx(c, orgId, transferId),
    ))!;
  }

  async updateStockTransfer(
    auth: AuthContext,
    transferId: string,
    dto: UpdateStockTransferDto,
  ): Promise<StockTransferView> {
    const orgId = auth.organizationId as string;
    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        transfer_number: string;
        source_warehouse_id: string;
        destination_warehouse_id: string;
        status: string;
        notes: string | null;
        version: number;
      }>(LOCK_STOCK_TRANSFER_FOR_EDIT_SQL, [transferId, orgId]);
      const tr = lockRes.rows[0];
      if (!tr) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Transfer stok tidak ditemukan.',
        });
      }
      await this.assertWarehouseAccessibleInTx(client, orgId, tr.source_warehouse_id, auth, {
        allowAnyAuthorizedBranch: true,
      });
      if (tr.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi transfer stok sudah berubah.',
        });
      }
      if (tr.status !== 'DRAFT' && tr.status !== 'SUBMITTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Hanya transfer stok berstatus Draf / Diajukan yang dapat diubah.',
        });
      }

      const nextSourceWhId = dto.source_warehouse_id ?? tr.source_warehouse_id;
      const nextDestWhId = dto.destination_warehouse_id ?? tr.destination_warehouse_id;
      const nextNotes =
        dto.notes === undefined ? tr.notes : dto.notes === null ? null : dto.notes.trim() || null;

      let effectiveLines: TransferLineInputDto[];
      if (dto.lines) {
        effectiveLines = dto.lines;
      } else {
        const curLines = await client.query<ShipStockTransferQueryRow2>(
          SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
          [orgId, transferId],
        );
        effectiveLines = curLines.rows.map((l) => ({
          product_variant_id: l.product_variant_id,
          source_batch_id: l.source_batch_id ?? undefined,
          quantity_requested: l.quantity_requested,
        }));
      }

      await this.validateStockTransferInputInTx(
        client,
        orgId,
        auth,
        nextSourceWhId,
        nextDestWhId,
        effectiveLines,
      );

      if (dto.lines) {
        await client.query(DELETE_STOCK_TRANSFER_LINES_SQL, [orgId, transferId]);
        for (const l of dto.lines) {
          await client.query(CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFER_LINES_SQL, [
            orgId,
            transferId,
            l.product_variant_id,
            l.source_batch_id ?? null,
            l.quantity_requested,
          ]);
        }
      }

      await client.query(UPDATE_STOCK_TRANSFER_HEADER_SQL, [
        transferId,
        orgId,
        nextSourceWhId,
        nextDestWhId,
        nextNotes,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'stock_transfer.updated',
        resourceType: 'STOCK_TRANSFER',
        resourceId: transferId,
        outcome: 'SUCCESS',
        metadata: { transfer_number: tr.transfer_number },
      });
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadStockTransferInTx(c, orgId, transferId),
    ))!;
  }

  async deleteStockTransfer(
    auth: AuthContext,
    transferId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        transfer_number: string;
        source_warehouse_id: string;
        destination_warehouse_id: string;
        status: string;
        notes: string | null;
        version: number;
      }>(LOCK_STOCK_TRANSFER_FOR_EDIT_SQL, [transferId, orgId]);
      const tr = lockRes.rows[0];
      if (!tr) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Transfer stok tidak ditemukan.',
        });
      }
      if (tr.status !== 'DRAFT' && tr.status !== 'SUBMITTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Hanya transfer stok berstatus Draf / Diajukan yang dapat dihapus.',
        });
      }

      await this.assertWarehouseAccessibleInTx(client, orgId, tr.source_warehouse_id, auth, {
        allowAnyAuthorizedBranch: true,
      });

      try {
        await client.query(DELETE_STOCK_TRANSFER_LINES_SQL, [orgId, transferId]);
        await client.query(DELETE_STOCK_TRANSFER_SQL, [transferId, orgId]);
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Transfer stok tidak dapat dihapus karena masih direferensikan data lain.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'stock_transfer.deleted',
        resourceType: 'STOCK_TRANSFER',
        resourceId: transferId,
        outcome: 'SUCCESS',
        metadata: { transfer_number: tr.transfer_number },
      });

      return { deleted: true, id: transferId };
    });
  }

  private async validateStockTransferInputInTx(
    client: PoolClient,
    orgId: string,
    auth: AuthContext,
    sourceWarehouseId: string,
    destinationWarehouseId: string,
    lines: TransferLineInputDto[],
  ): Promise<void> {
    if (sourceWarehouseId === destinationWarehouseId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Gudang asal dan gudang tujuan transfer tidak boleh sama.',
      });
    }

    await this.assertWarehouseAccessibleInTx(client, orgId, sourceWarehouseId, auth, {
      allowAnyAuthorizedBranch: true,
    });

    const destRes = await client.query<{
      id: string;
      name: string;
      branch_id: string | null;
      is_active: boolean;
    }>(SELECT_ACTIVE_WAREHOUSE_IN_ORG_SQL, [destinationWarehouseId, orgId]);
    const dest = destRes.rows[0];
    if (!dest) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Gudang tujuan transfer tidak ditemukan.',
      });
    }
    if (!dest.is_active) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Gudang tujuan transfer sedang tidak aktif.',
      });
    }

    const seenKeys = new Set<string>();
    for (const line of lines) {
      const key = `${line.product_variant_id}|${line.source_batch_id ?? ''}`;
      if (seenKeys.has(key)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Produk/varian (dan batch) tidak boleh duplikat dalam satu dokumen transfer stok.',
        });
      }
      seenKeys.add(key);

      if (Number(line.quantity_requested) <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Jumlah barang yang diminta untuk transfer harus lebih dari 0.',
        });
      }

      const varRes = await client.query<VariantTrackingInfoRow>(SELECT_VARIANT_TRACKING_INFO_SQL, [
        line.product_variant_id,
        orgId,
      ]);
      const varInfo = varRes.rows[0];
      if (!varInfo) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian produk pada baris transfer tidak ditemukan.',
        });
      }

      await assertSufficientAvailableStockInTx(client, {
        orgId,
        warehouseId: sourceWarehouseId,
        productVariantId: line.product_variant_id,
        batchId: line.source_batch_id ?? null,
        requiredQty: line.quantity_requested,
        itemLabel: `${varInfo.product_name} (${varInfo.variant_name})`,
        contextLabel: 'gudang asal',
      });
    }
  }

  async shipStockTransfer(
    auth: AuthContext,
    transferId: string,
    dto: StockVersionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<StockTransferView> {
    const orgId = auth.organizationId as string;
    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<StockTransferView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/stock-transfers/${transferId}/ship`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const tRes = await client.query<ShipStockTransferQueryRow>(
            SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
            [transferId, orgId],
          );
          const tr = tRes.rows[0];
          if (!tr) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Transfer stok tidak ditemukan.',
            });
          }
          if (tr.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi transfer stok sudah berubah.',
            });
          }
          if (tr.status !== 'DRAFT' && tr.status !== 'SUBMITTED' && tr.status !== 'APPROVED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: `Transfer berstatus ${tr.status} tidak dapat dikirim.`,
            });
          }

          await this.assertWarehouseAccessibleInTx(client, orgId, tr.source_warehouse_id, auth, {
            allowAnyAuthorizedBranch: true,
          });

          const linesRes = await client.query<ShipStockTransferQueryRow2>(
            SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
            [orgId, transferId],
          );

          // Blokir pengiriman batch yang sedang ditarik (recall) atau kedaluwarsa sebelum mutasi stok
          for (const l of linesRes.rows) {
            if (l.source_batch_id) {
              const batchRes = await client.query<PostMovementsBatchCheckRow>(
                POST_MOVEMENTS_BATCH_SAFETY_CHECK_SQL,
                [l.source_batch_id, orgId, tr.source_warehouse_id, l.product_variant_id],
              );
              const batch = batchRes.rows[0];
              if (!batch) {
                throw new DomainException({
                  status: HttpStatus.NOT_FOUND,
                  code: 'RESOURCE_NOT_FOUND',
                  message: 'Batch asal transfer tidak ditemukan pada gudang pengirim.',
                });
              }
              if (batch.is_recalled) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  subCode: 'BATCH_RECALLED',
                  message:
                    'Batch yang sedang dalam status penarikan (recall) tidak boleh dikirim antar-gudang.',
                });
              }
              if (batch.is_expired) {
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  subCode: 'BATCH_EXPIRED',
                  message: 'Batch yang sudah kedaluwarsa tidak boleh dikirim antar-gudang.',
                });
              }
            }
          }

          await this.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: linesRes.rows.map((l) => ({
              warehouseId: tr.source_warehouse_id,
              productVariantId: l.product_variant_id,
              batchId: l.source_batch_id,
              movementType: 'TRANSFER_OUT',
              quantityDelta: `-${l.quantity_requested}`,
              referenceType: 'TRANSFER',
              referenceId: tr.id,
              reason: `Pengiriman transfer ${tr.transfer_number}`,
            })),
          });

          await client.query(SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL, [
            orgId,
            transferId,
          ]);
          await client.query(SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL, [
            transferId,
            orgId,
            auth.userId,
          ]);

          return (await this.loadStockTransferInTx(client, orgId, transferId))!;
        },
      });
    });
    return exec.body;
  }

  async receiveStockTransfer(
    auth: AuthContext,
    transferId: string,
    dto: StockVersionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<StockTransferView> {
    const orgId = auth.organizationId as string;
    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<StockTransferView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/stock-transfers/${transferId}/receive`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const tRes = await client.query<ReceiveStockTransferQueryRow>(
            RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
            [transferId, orgId],
          );
          const tr = tRes.rows[0];
          if (!tr) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Transfer stok tidak ditemukan.',
            });
          }
          if (tr.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi transfer stok sudah berubah.',
            });
          }
          if (tr.status !== 'SHIPPED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: 'Hanya transfer berstatus SHIPPED yang dapat diterima.',
            });
          }

          await this.assertWarehouseAccessibleInTx(
            client,
            orgId,
            tr.destination_warehouse_id,
            auth,
            { allowAnyAuthorizedBranch: true },
          );

          const linesRes = await client.query<ReceiveStockTransferQueryRow2>(
            RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
            [orgId, transferId],
          );

          const inLines: StockMovementLineInput[] = [];
          for (const l of linesRes.rows) {
            let destBatchId: string | null = null;
            if (l.source_batch_id) {
              const sbRes = await client.query<ReceiveStockTransferQueryRow3>(
                RECEIVE_STOCK_TRANSFER_SELECT_PRODUCT_BATCHES_SQL,
                [l.source_batch_id, orgId],
              );
              const sb = sbRes.rows[0];
              if (sb) {
                const upsertBatch = await client.query<PostMovementsInTxQueryRow3>(
                  RECEIVE_STOCK_TRANSFER_INSERT_PRODUCT_BATCHES_SQL,
                  [
                    orgId,
                    l.product_variant_id,
                    tr.destination_warehouse_id,
                    sb.batch_number,
                    sb.manufactured_at,
                    sb.expires_at,
                    sb.is_recalled,
                  ],
                );
                destBatchId = upsertBatch.rows[0]!.id;
              }
            }

            // Bawa biaya perolehan FIFO/WAC dari mutasi TRANSFER_OUT asal (hindari fallback ke harga jual ritel)
            const costRes = await client.query<TransferUnitCostRow>(
              SELECT_TRANSFER_CARRY_FORWARD_UNIT_COST_SQL,
              [
                orgId,
                tr.id,
                l.product_variant_id,
                l.source_batch_id,
                tr.source_warehouse_id,
              ],
            );
            const carriedUnitCost = costRes.rows[0]?.unit_cost ?? null;

            inLines.push({
              warehouseId: tr.destination_warehouse_id,
              productVariantId: l.product_variant_id,
              batchId: destBatchId,
              movementType: 'TRANSFER_IN',
              quantityDelta: l.quantity_shipped,
              unitCost: carriedUnitCost,
              referenceType: 'TRANSFER',
              referenceId: tr.id,
              reason: `Penerimaan transfer ${tr.transfer_number}`,
            });
          }

          await this.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: inLines,
          });

          await client.query(RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL, [
            orgId,
            transferId,
          ]);
          await client.query(RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL, [
            transferId,
            orgId,
            auth.userId,
          ]);

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            aggregateType: 'StockTransfer',
            aggregateId: transferId,
            eventType: 'stock.transfer.received',
            correlationId,
            payload: { transfer_id: transferId, transfer_number: tr.transfer_number },
          });

          return (await this.loadStockTransferInTx(client, orgId, transferId))!;
        },
      });
    });
    return exec.body;
  }

  private async resolveDefaultCurrencyCodeInTx(
    client: PoolClient,
    orgId: string,
    branchId?: string | null,
  ): Promise<string> {
    const res = await client.query<{ currency_code: string }>(
      SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL,
      [orgId, branchId ?? null],
    );
    return res.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';
  }

  private async insertVariantInTx(
    client: PoolClient,
    orgId: string,
    productId: string,
    v: CreateProductVariantInputDto,
    resolvedSku: string,
    branchId?: string | null,
  ): Promise<ProductVariantView> {
    const currencyCode =
      v.currency_code?.trim().toUpperCase() ||
      (await this.resolveDefaultCurrencyCodeInTx(client, orgId, branchId));
    const res = await client.query<ProductVariantView>(
      INSERT_VARIANT_IN_TX_INSERT_PRODUCT_VARIANTS_SQL,
      [
        orgId,
        productId,
        v.unit_of_measure_id ?? null,
        resolvedSku,
        v.barcode?.trim() || null,
        v.name.trim(),
        v.base_unit.trim().toUpperCase(),
        v.sell_price,
        currencyCode,
        v.tax_rate_id ?? null,
        v.reorder_level ?? null,
      ],
    );
    return res.rows[0]!;
  }

  private async assertWarehouseReadableInTx(
    client: PoolClient,
    orgId: string,
    warehouseId: string,
    auth: AuthContext,
  ): Promise<void> {
    if (auth.branchScopeMode !== 'EXPLICIT') return;
    const res = await client.query<{ id: string; branch_id: string | null }>(
      SELECT_WAREHOUSE_BRANCH_FOR_SCOPE_SQL,
      [warehouseId, orgId],
    );
    const wh = res.rows[0];
    if (wh && wh.branch_id && !auth.allowedBranchIds.includes(wh.branch_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki izin akses pada gudang milik cabang tersebut.',
      });
    }
  }

  private async resolveOrgTimezoneInTx(client: PoolClient, orgId: string): Promise<string> {
    const res = await client.query<{ timezone: string | null }>(SELECT_ORGANIZATION_TIMEZONE_SQL, [
      orgId,
    ]);
    const tz = res.rows[0]?.timezone?.trim();
    return tz || 'Asia/Jakarta';
  }

  private async assertWarehouseAccessibleInTx(
    client: PoolClient,
    orgId: string,
    warehouseId: string,
    auth: AuthContext,
    options?: { allowAnyAuthorizedBranch?: boolean },
  ): Promise<{ id: string; branch_id: string | null; blind_stock_opname: boolean | null }> {
    const res = await client.query<AssertWarehouseAccessibleInTxQueryRow>(
      ASSERT_WAREHOUSE_ACCESSIBLE_IN_TX_SELECT_WAREHOUSES_SQL,
      [warehouseId, orgId],
    );
    const wh = res.rows[0];
    if (!wh) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Gudang tidak ditemukan.',
      });
    }
    if (!wh.is_active) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Gudang sedang tidak aktif.',
      });
    }
    if (
      wh.branch_id &&
      auth.branchScopeMode === 'EXPLICIT' &&
      !auth.allowedBranchIds.includes(wh.branch_id)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki izin akses pada gudang milik cabang tersebut.',
      });
    }
    if (
      !options?.allowAnyAuthorizedBranch &&
      wh.branch_id &&
      auth.activeBranchId &&
      wh.branch_id !== auth.activeBranchId
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WAREHOUSE_BRANCH_MISMATCH',
        message: 'Gudang yang dipilih bukan milik cabang aktif.',
      });
    }
    return wh;
  }

  private assertStockCountBranchScope(branchId: string | null, auth: AuthContext): void {
    if (
      branchId &&
      auth.branchScopeMode === 'EXPLICIT' &&
      !auth.allowedBranchIds.includes(branchId)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki izin akses pada dokumen stock opname milik cabang tersebut.',
      });
    }
  }

  private async loadStockCountInTx(
    client: PoolClient,
    orgId: string,
    countId: string,
    auth?: AuthContext,
  ): Promise<StockCountView | null> {
    const scRes = await client.query<LoadStockCountInTxQueryRow>(
      LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNTS_SQL,
      [countId, orgId],
    );
    const sc = scRes.rows[0];
    if (!sc) return null;

    const lineRes = await client.query<LoadStockCountInTxQueryRow2>(
      LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNT_LINES_SQL,
      [orgId, countId],
    );

    // PENEGAKAN BLIND STOCK OPNAME DI WIRE (AR-29):
    // Hilangkan system_quantity & variance_quantity secara eksplisit bila is_blind_count = true
    // pada status DRAFT/IN_PROGRESS, atau SUBMITTED bila pemanggil tidak memiliki izin approve!
    const hideSystem =
      sc.is_blind_count &&
      (sc.status === 'DRAFT' ||
        sc.status === 'IN_PROGRESS' ||
        (sc.status === 'SUBMITTED' &&
          Boolean(auth) &&
          !auth!.effectivePermissions?.includes('inventory.count.approve')));

    const lines: StockCountLineView[] = lineRes.rows.map((l) => {
      const base: StockCountLineView = {
        id: l.id,
        product_variant_id: l.product_variant_id,
        variant_sku: l.variant_sku,
        variant_name: l.variant_name,
        batch_id: l.batch_id,
        batch_number: l.batch_number,
        counted_quantity: l.counted_quantity,
        reason: l.reason,
      };
      if (!hideSystem) {
        base.system_quantity = l.system_quantity;
        base.variance_quantity = l.variance_quantity;
      }
      return base;
    });

    return {
      ...sc,
      lines,
      created_at: sc.created_at.toISOString(),
    };
  }

  private async loadStockTransferInTx(
    client: PoolClient,
    orgId: string,
    transferId: string,
  ): Promise<StockTransferView | null> {
    const res = await client.query<LoadStockTransferInTxQueryRow>(
      LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFERS_SQL,
      [transferId, orgId],
    );
    const tr = res.rows[0];
    if (!tr) return null;

    const lineRes = await client.query<StockTransferLineView>(
      LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFER_LINES_SQL,
      [orgId, transferId],
    );

    return { ...tr, lines: lineRes.rows, created_at: tr.created_at.toISOString() };
  }

  async listWarehouseLocations(
    auth: AuthContext,
    warehouseId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    { items: WarehouseLocationView[] } | EnvelopedPayload<{ items: WarehouseLocationView[] }>
  > {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.assertWarehouseAccessibleInTx(client, orgId, warehouseId, auth);
      const conds = ['organization_id = $1', 'warehouse_id = $2', 'deleted_at IS NULL'];
      const vals: unknown[] = [orgId, warehouseId];
      let idx = 3;
      if (query.q?.trim()) {
        conds.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<WarehouseLocationRow>(
        client,
        buildListWarehouseLocationsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createWarehouseLocation(
    auth: AuthContext,
    warehouseId: string,
    dto: CreateWarehouseLocationDto,
  ): Promise<WarehouseLocationView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const wh = await this.assertWarehouseAccessibleInTx(client, orgId, warehouseId, auth);
      try {
        const cleanName = dto.name.trim();
        const dupName = await client.query<{ found: number }>(EXISTS_WAREHOUSE_LOCATION_NAME_SQL, [
          orgId,
          warehouseId,
          cleanName,
          null,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama rak/lokasi sudah digunakan pada gudang ini.',
          });
        }

        const resolvedCode = await resolveWarehouseLocationCodeInTx(
          client,
          orgId,
          warehouseId,
          cleanName,
          dto.code,
        );

        const res = await client.query<WarehouseLocationRow>(INSERT_WAREHOUSE_LOCATION_SQL, [
          orgId,
          warehouseId,
          resolvedCode,
          cleanName,
        ]);
        const r = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: wh.branch_id,
          actorUserId: auth.userId,
          action: 'inventory.warehouse_location.created',
          resourceType: 'WAREHOUSE_LOCATION',
          resourceId: r.id,
          outcome: 'SUCCESS',
          metadata: { warehouse_id: warehouseId, code: r.code, name: r.name },
        });

        return { ...r, created_at: r.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode rak/lokasi sudah digunakan pada gudang ini.',
          });
        }
        throw err;
      }
    });
  }

  async updateWarehouseLocation(
    auth: AuthContext,
    warehouseId: string,
    locationId: string,
    dto: UpdateWarehouseLocationDto,
  ): Promise<WarehouseLocationView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const whRes = await client.query<{
        id: string;
        name: string;
        branch_id: string | null;
        is_active: boolean;
      }>(SELECT_ACTIVE_WAREHOUSE_IN_ORG_SQL, [warehouseId, orgId]);
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang tidak ditemukan.',
        });
      }
      if (
        wh.branch_id &&
        auth.branchScopeMode === 'EXPLICIT' &&
        !auth.allowedBranchIds.includes(wh.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki izin mengelola lokasi pada gudang cabang tersebut.',
        });
      }

      const curRes = await client.query<WarehouseLocationRow>(
        SELECT_WAREHOUSE_LOCATION_FOR_UPDATE_SQL,
        [locationId, warehouseId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Lokasi rak/bin tidak ditemukan pada gudang ini.',
        });
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
      if (dto.name !== undefined) {
        const dupName = await client.query<{ found: number }>(EXISTS_WAREHOUSE_LOCATION_NAME_SQL, [
          orgId,
          warehouseId,
          nextName,
          locationId,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama rak/lokasi sudah digunakan pada gudang ini.',
          });
        }
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [locationId, warehouseId, orgId];
      let idx = 4;

      if (dto.code !== undefined) {
        const resolvedCode = await resolveWarehouseLocationCodeInTx(
          client,
          orgId,
          warehouseId,
          nextName,
          dto.code,
          locationId,
        );
        sets.push(`code = $${idx++}`);
        vals.push(resolvedCode);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(nextName);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      try {
        const res = await client.query<WarehouseLocationRow>(
          buildUpdateWarehouseLocationSql(sets.join(', ')),
          vals,
        );
        const updated = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: wh.branch_id,
          actorUserId: auth.userId,
          action: 'inventory.warehouse_location.updated',
          resourceType: 'WAREHOUSE_LOCATION',
          resourceId: locationId,
          outcome: 'SUCCESS',
          metadata: {
            warehouse_id: warehouseId,
            code: updated.code,
            name: updated.name,
            is_active: updated.is_active,
          },
        });
        return { ...updated, created_at: updated.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode rak/lokasi sudah digunakan pada gudang ini.',
          });
        }
        throw err;
      }
    });
  }

  async deleteWarehouseLocation(
    auth: AuthContext,
    warehouseId: string,
    locationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const whRes = await client.query<{
        id: string;
        name: string;
        branch_id: string | null;
        is_active: boolean;
      }>(SELECT_ACTIVE_WAREHOUSE_IN_ORG_SQL, [warehouseId, orgId]);
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang tidak ditemukan.',
        });
      }
      if (
        wh.branch_id &&
        auth.branchScopeMode === 'EXPLICIT' &&
        !auth.allowedBranchIds.includes(wh.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Anda tidak memiliki izin menghapus lokasi pada gudang cabang tersebut.',
        });
      }

      const curRes = await client.query<WarehouseLocationRow>(
        SELECT_WAREHOUSE_LOCATION_FOR_UPDATE_SQL,
        [locationId, warehouseId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Lokasi rak/bin tidak ditemukan pada gudang ini.',
        });
      }

      try {
        await client.query(DELETE_WAREHOUSE_LOCATION_SQL, [locationId, warehouseId, orgId]);
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Lokasi rak tidak dapat dihapus karena masih direferensikan oleh data penyimpanan lain. Gunakan opsi Nonaktifkan untuk menonaktifkan lokasi.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: wh.branch_id,
        actorUserId: auth.userId,
        action: 'inventory.warehouse_location.deleted',
        resourceType: 'WAREHOUSE_LOCATION',
        resourceId: locationId,
        outcome: 'SUCCESS',
        metadata: { warehouse_id: warehouseId, code: cur.code, name: cur.name },
      });

      return { deleted: true, id: locationId };
    });
  }
}
