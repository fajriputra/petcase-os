import crypto from 'node:crypto';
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
import { STOCK_COUNT_DOC_TYPE, STOCK_TRANSFER_DOC_TYPE } from './inventory.constants';
import type {
  CreateProductDto,
  CreateProductVariantInputDto,
  CreateStockCountDto,
  CreateStockTransferDto,
  CreateWarehouseDto,
  CreateWarehouseLocationDto,
  StockAdjustmentDto,
  StockVersionDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateStockCountLinesDto,
  UploadProductImageDto,
} from './inventory.dto';
import type {
  ApproveStockCountQueryRow,
  ApproveStockCountQueryRow2,
  AssertWarehouseAccessibleInTxQueryRow,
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
  ShipStockTransferQueryRow,
  ShipStockTransferQueryRow2,
  StockBalanceView,
  StockCountLineView,
  StockCountView,
  StockMovementLineInput,
  StockMovementView,
  StockTransferLineView,
  StockTransferView,
  SubmitStockCountQueryRow,
  TransferUnitCostRow,
  UpdateStockCountLinesQueryRow,
  WarehouseLocationRow,
  WarehouseLocationView,
  WarehouseView,
  WeightedAvgCostRow,
} from './inventory.types';
import {
  ADD_PRODUCT_VARIANT_SELECT_PRODUCTS_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNT_LINES_SQL,
  APPROVE_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL,
  ASSERT_WAREHOUSE_ACCESSIBLE_IN_TX_SELECT_WAREHOUSES_SQL,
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
  LIST_WAREHOUSE_LOCATIONS_SQL,
  CREATE_WAREHOUSE_INSERT_WAREHOUSES_SQL,
  INSERT_COST_LAYER_FIFO_SQL,
  INSERT_VARIANT_IN_TX_INSERT_PRODUCT_VARIANTS_SQL,
  LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_SQL,
  LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_WITH_STOCK_SQL,
  LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
  LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
  LIST_WAREHOUSES_SELECT_WAREHOUSES_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNTS_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNT_LINES_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFERS_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFER_LINES_SQL,
  LOCK_OPEN_COST_LAYERS_FIFO_SQL,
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
  SELECT_FALLBACK_UNIT_COST_SQL,
  SELECT_TRANSFER_CARRY_FORWARD_UNIT_COST_SQL,
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL,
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
  buildUpdateProductUPDATEProductsSql,
  buildUpdateProductVariantUPDATEProductVariantsSql,
} from './inventory.queries';

const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const OUTBOUND_WRITEOFF_MOVEMENT_TYPES = new Set<string>(['RETURN', 'WASTAGE', 'ADJUSTMENT']);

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
    },
  ): Promise<PostedStockMovementResult[]> {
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
  ): Promise<InventoryFifoWacValuationResponse> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['keys.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (warehouseId) {
        conds.push(`keys.warehouse_id = $${idx++}`);
        vals.push(warehouseId);
      }
      if (productVariantId) {
        conds.push(`keys.product_variant_id = $${idx++}`);
        vals.push(productVariantId);
      }

      const itemsRes = await client.query<InventoryFifoWacValuationItemView>(
        buildGetValuationFifoWacWITHStockBalancesSql(conds.join(' AND ')),
        vals,
      );

      const summaryRes = await client.query<InventoryFifoWacValuationSummaryView>(
        buildGetValuationFifoWacWITHStockBalancesSql2(conds.join(' AND ')),
        vals,
      );

      return {
        summary: summaryRes.rows[0] ?? {
          total_fifo_value: '0.0000',
          total_legacy_estimated_value: '0.0000',
          grand_total_value: '0.0000',
          total_active_layers: 0,
        },
        items: itemsRes.rows,
      };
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

    return this.prisma.withTenantTransaction(orgId, async (client) => {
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
      if (kind) {
        conds.push(`p.kind = $${idx++}::"ProductKind"`);
        vals.push(kind);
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
        const pRes = await client.query<ListProductsQueryRow>(CREATE_PRODUCT_INSERT_PRODUCTS_SQL, [
          orgId,
          dto.category_id ?? null,
          dto.sku.trim().toUpperCase(),
          dto.name.trim(),
          dto.kind,
          dto.description?.trim() ?? null,
          imageUrl,
          dto.track_batch ?? dto.kind === 'DRUG',
          dto.track_expiry ?? dto.kind === 'DRUG',
        ]);
        const prod = pRes.rows[0]!;
        const variants: ProductVariantView[] = [];
        const inputVariants =
          dto.variants && dto.variants.length > 0
            ? dto.variants
            : [
                {
                  sku: `${dto.sku.trim().toUpperCase()}-STD`,
                  name: dto.name.trim(),
                  base_unit: 'PCS',
                  sell_price: '0.0000',
                },
              ];

        for (const v of inputVariants) {
          variants.push(await this.insertVariantInTx(client, orgId, prod.id, v));
        }

        return { ...prod, variants, created_at: prod.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU atau barcode produk sudah terdaftar pada organisasi ini.',
          });
        }
        throw err;
      }
    });
  }

  async updateProduct(auth: AuthContext, productId: string, dto: UpdateProductDto) {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [productId, orgId];
      let idx = 3;
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.description !== undefined) {
        sets.push(`description = $${idx++}`);
        vals.push(dto.description);
      }
      if (dto.image_url !== undefined) {
        sets.push(`image_url = $${idx++}`);
        vals.push(this.sanitizeProductImageUrl(dto.image_url));
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }
      const res = await client.query(buildUpdateProductUPDATEProductsSql(sets.join(', ')), vals);
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk tidak ditemukan.',
        });
      }
      return res.rows[0];
    });
  }

  async addProductVariant(
    auth: AuthContext,
    productId: string,
    dto: CreateProductVariantInputDto,
  ): Promise<ProductVariantView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const pRes = await client.query<PostMovementsInTxQueryRow3>(
        ADD_PRODUCT_VARIANT_SELECT_PRODUCTS_SQL,
        [productId, orgId],
      );
      if (!pRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Produk induk tidak ditemukan.',
        });
      }
      try {
        return await this.insertVariantInTx(client, orgId, productId, dto);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'SKU atau barcode varian sudah digunakan.',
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
      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [variantId, orgId];
      let idx = 3;
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.sell_price !== undefined) {
        sets.push(`sell_price = $${idx++}::numeric(20,4)`);
        vals.push(dto.sell_price);
      }
      if (dto.barcode !== undefined) {
        sets.push(`barcode = $${idx++}`);
        vals.push(dto.barcode);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }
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
      return res.rows[0];
    });
  }

  async listWarehouses(auth: AuthContext): Promise<{ items: WarehouseView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListWarehousesQueryRow>(
        LIST_WAREHOUSES_SELECT_WAREHOUSES_SQL,
        [orgId],
      );
      return {
        items: res.rows.map((w) => ({ ...w, created_at: w.created_at.toISOString() })),
      };
    });
  }

  async createWarehouse(auth: AuthContext, dto: CreateWarehouseDto): Promise<WarehouseView> {
    const orgId = auth.organizationId as string;
    const branchId = dto.branch_id === undefined ? auth.activeBranchId : dto.branch_id;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query<ListWarehousesQueryRow>(
          CREATE_WAREHOUSE_INSERT_WAREHOUSES_SQL,
          [
            orgId,
            branchId ?? null,
            dto.code.trim().toUpperCase(),
            dto.name.trim(),
            dto.warehouse_type,
            dto.blind_stock_opname ?? null,
          ],
        );
        const w = res.rows[0]!;
        return { ...w, created_at: w.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode gudang sudah digunakan pada organisasi ini.',
          });
        }
        throw err;
      }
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
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: StockMovementView[] } | EnvelopedPayload<{ items: StockMovementView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['sm.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (warehouseId) {
        conds.push(`sm.warehouse_id = $${idx++}`);
        vals.push(warehouseId);
      }
      if (productVariantId) {
        conds.push(`sm.product_variant_id = $${idx++}`);
        vals.push(productVariantId);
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

  async listStockCounts(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: StockCountView[] } | EnvelopedPayload<{ items: StockCountView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<PostMovementsInTxQueryRow3>(
        client,
        LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
        [orgId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: StockCountView[] = [];
      for (const r of rows) {
        const view = await this.loadStockCountInTx(client, orgId, r.id);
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
      this.loadStockCountInTx(client, orgId, countId),
    );
    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Dokumen stock opname tidak ditemukan.',
      });
    }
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

          return (await this.loadStockCountInTx(client, orgId, countId))!;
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<PostMovementsInTxQueryRow3>(
        client,
        LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
        [orgId],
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
    if (dto.source_warehouse_id === dto.destination_warehouse_id) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Gudang asal dan gudang tujuan transfer tidak boleh sama.',
      });
    }

    const transferId = await this.prisma.withTenantTransaction(orgId, async (client) => {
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
      return id;
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadStockTransferInTx(c, orgId, transferId),
    ))!;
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

          await this.assertWarehouseAccessibleInTx(client, orgId, tr.source_warehouse_id, auth);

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

          await this.assertWarehouseAccessibleInTx(client, orgId, tr.destination_warehouse_id, auth);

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

  private async insertVariantInTx(
    client: PoolClient,
    orgId: string,
    productId: string,
    v: CreateProductVariantInputDto,
  ): Promise<ProductVariantView> {
    const res = await client.query<ProductVariantView>(
      INSERT_VARIANT_IN_TX_INSERT_PRODUCT_VARIANTS_SQL,
      [
        orgId,
        productId,
        v.unit_of_measure_id ?? null,
        v.sku.trim().toUpperCase(),
        v.barcode?.trim() || null,
        v.name.trim(),
        v.base_unit.trim().toUpperCase(),
        v.sell_price,
        v.currency_code?.trim().toUpperCase() ?? 'IDR',
        v.tax_rate_id ?? null,
        v.reorder_level ?? null,
      ],
    );
    return res.rows[0]!;
  }

  private async assertWarehouseAccessibleInTx(
    client: PoolClient,
    orgId: string,
    warehouseId: string,
    auth: AuthContext,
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
    if (wh.branch_id && auth.activeBranchId && wh.branch_id !== auth.activeBranchId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WAREHOUSE_BRANCH_MISMATCH',
        message: 'Gudang yang dipilih bukan milik cabang aktif.',
      });
    }
    return wh;
  }

  private async loadStockCountInTx(
    client: PoolClient,
    orgId: string,
    countId: string,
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
    // Hilangkan system_quantity & variance_quantity secara eksplisit bila is_blind_count = true & status DRAFT/IN_PROGRESS!
    const hideSystem = sc.is_blind_count && (sc.status === 'DRAFT' || sc.status === 'IN_PROGRESS');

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
  ): Promise<{ items: WarehouseLocationView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.assertWarehouseAccessibleInTx(client, orgId, warehouseId, auth);
      const res = await client.query<WarehouseLocationRow>(LIST_WAREHOUSE_LOCATIONS_SQL, [
        orgId,
        warehouseId,
      ]);
      return {
        items: res.rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() })),
      };
    });
  }

  async createWarehouseLocation(
    auth: AuthContext,
    warehouseId: string,
    dto: CreateWarehouseLocationDto,
  ): Promise<WarehouseLocationView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.assertWarehouseAccessibleInTx(client, orgId, warehouseId, auth);
      try {
        const res = await client.query<WarehouseLocationRow>(INSERT_WAREHOUSE_LOCATION_SQL, [
          orgId,
          warehouseId,
          dto.code.trim().toUpperCase(),
          dto.name.trim(),
        ]);
        const r = res.rows[0]!;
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
}
