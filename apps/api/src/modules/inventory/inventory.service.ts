import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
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
  UpdateStockCountLinesQueryRow,
  WarehouseLocationRow,
  WarehouseLocationView,
  WarehouseView,
} from './inventory.types';
import {
  ADD_PRODUCT_VARIANT_SELECT_PRODUCTS_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
  APPROVE_STOCK_COUNT_SELECT_STOCK_COUNT_LINES_SQL,
  APPROVE_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL,
  ASSERT_WAREHOUSE_ACCESSIBLE_IN_TX_SELECT_WAREHOUSES_SQL,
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
  LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
  LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
  LIST_WAREHOUSES_SELECT_WAREHOUSES_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNTS_SQL,
  LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNT_LINES_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFERS_SQL,
  LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFER_LINES_SQL,
  LOCK_OPEN_COST_LAYERS_FIFO_SQL,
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
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL,
  SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL,
  SUBMIT_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL,
  SUBMIT_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL,
  UPDATE_STOCK_COUNT_LINES_SELECT_STOCK_COUNTS_SQL,
  UPDATE_STOCK_COUNT_LINES_UPDATE_STOCK_COUNT_LINES_SQL,
  buildGetValuationFifoWacWITHStockBalancesSql,
  buildGetValuationFifoWacWITHStockBalancesSql2,
  buildListBalancesSELECTStockBalancesSql,
  buildListMovementsSELECTStockMovementsSql,
  buildListProductsSELECTProductsSql,
  buildUpdateProductUPDATEProductsSql,
  buildUpdateProductVariantUPDATEProductVariantsSql,
} from './inventory.queries';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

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
          line.unitCost ?? null,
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

      // Lapisan biaya FIFO/WAC (ADR-0016): catat layer saat masuk, konsumsi tertua saat keluar
      if (deltaMeta.has_layer_qty) {
        if (deltaMeta.is_positive) {
          let effectiveUnitCost =
            line.unitCost !== undefined && line.unitCost !== null && line.unitCost !== ''
              ? line.unitCost
              : null;
          if (effectiveUnitCost === null) {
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
        } else if (deltaMeta.is_negative) {
          const openLayers = await client.query<PostMovementsInTxQueryRow3>(
            LOCK_OPEN_COST_LAYERS_FIFO_SQL,
            [params.organizationId, line.warehouseId, line.productVariantId],
          );
          let needQty = deltaMeta.abs_qty_4;
          for (const layer of openLayers.rows) {
            const consumed = await client.query<PostMovementsInTxQueryRow6>(
              CONSUME_COST_LAYER_FIFO_SQL,
              [layer.id, params.organizationId, needQty],
            );
            const row = consumed.rows[0];
            if (!row || row.is_done) {
              break;
            }
            needQty = row.next_need;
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
  ): Promise<{ items: ProductView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1', 'deleted_at IS NULL'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (search?.trim()) {
        conds.push(`(name ILIKE $${idx} OR sku ILIKE $${idx})`);
        vals.push(`%${search.trim()}%`);
        idx++;
      }
      if (kind) {
        conds.push(`kind = $${idx++}::"ProductKind"`);
        vals.push(kind);
      }

      const prodRes = await client.query<ListProductsQueryRow>(
        buildListProductsSELECTProductsSql(conds.join(' AND ')),
        vals,
      );

      const items: ProductView[] = [];
      for (const p of prodRes.rows) {
        const varRes = await client.query<ProductVariantView>(
          LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_SQL,
          [orgId, p.id],
        );
        items.push({
          ...p,
          variants: varRes.rows,
          created_at: p.created_at.toISOString(),
        });
      }
      return { items };
    });
  }

  async createProduct(auth: AuthContext, dto: CreateProductDto): Promise<ProductView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const pRes = await client.query<ListProductsQueryRow>(CREATE_PRODUCT_INSERT_PRODUCTS_SQL, [
          orgId,
          dto.category_id ?? null,
          dto.sku.trim().toUpperCase(),
          dto.name.trim(),
          dto.kind,
          dto.description?.trim() ?? null,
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
  ): Promise<{ items: StockBalanceView[] }> {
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

      const res = await client.query<ListBalancesQueryRow>(
        buildListBalancesSELECTStockBalancesSql(conds.join(' AND ')),
        vals,
      );

      return {
        items: res.rows.map((r) => ({
          ...r,
          expires_at: formatDateOnly(r.expires_at),
          updated_at: r.updated_at.toISOString(),
        })),
      };
    });
  }

  async listMovements(
    auth: AuthContext,
    warehouseId?: string,
    productVariantId?: string,
  ): Promise<{ items: StockMovementView[] }> {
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

      const res = await client.query<ListMovementsQueryRow>(
        buildListMovementsSELECTStockMovementsSql(conds.join(' AND ')),
        vals,
      );

      return {
        items: res.rows.map((r) => ({ ...r, occurred_at: r.occurred_at.toISOString() })),
      };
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

  async listStockCounts(auth: AuthContext): Promise<{ items: StockCountView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<PostMovementsInTxQueryRow3>(
        LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL,
        [orgId],
      );
      const items: StockCountView[] = [];
      for (const r of res.rows) {
        const view = await this.loadStockCountInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return { items };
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

  async listStockTransfers(auth: AuthContext): Promise<{ items: StockTransferView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<PostMovementsInTxQueryRow3>(
        LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL,
        [orgId],
      );
      const items: StockTransferView[] = [];
      for (const r of res.rows) {
        const view = await this.loadStockTransferInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return { items };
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

          const linesRes = await client.query<ShipStockTransferQueryRow2>(
            SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL,
            [orgId, transferId],
          );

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
                  ],
                );
                destBatchId = upsertBatch.rows[0]!.id;
              }
            }
            inLines.push({
              warehouseId: tr.destination_warehouse_id,
              productVariantId: l.product_variant_id,
              batchId: destBatchId,
              movementType: 'TRANSFER_IN',
              quantityDelta: l.quantity_shipped,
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
