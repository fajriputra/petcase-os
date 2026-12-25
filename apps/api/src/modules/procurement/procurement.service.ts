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
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
import { GRN_DOC_TYPE, PO_DOC_TYPE } from './procurement.constants';
import type {
  CreatePurchaseOrderDto,
  CreateSupplierDto,
  CreateSupplierReturnDto,
  PoVersionDto,
  ReceivePurchaseOrderDto,
} from './procurement.dto';
import type {
  ApprovePurchaseOrderQueryRow,
  GoodsReceiptView,
  ListPurchaseOrdersQueryRow,
  ListSuppliersQueryRow,
  LoadPoInTxQueryRow,
  PurchaseOrderLineView,
  PurchaseOrderView,
  ReceivePurchaseOrderQueryRow,
  ReceivePurchaseOrderQueryRow2,
  ReceivePurchaseOrderQueryRow3,
  ReceivePurchaseOrderQueryRow4,
  ReceivePurchaseOrderQueryRow5,
  ShipSupplierReturnRow,
  SupplierReturnLineView,
  SupplierReturnRow,
  SupplierReturnView,
  SupplierView,
} from './procurement.types';
import {
  APPROVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL,
  APPROVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL,
  CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDERS_SQL,
  CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDER_LINES_SQL,
  CREATE_PURCHASE_ORDER_SELECT_SUPPLIERS_SQL,
  CREATE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL,
  CREATE_SUPPLIER_INSERT_SUPPLIERS_SQL,
  FIND_SUPPLIER_RETURN_BY_ID_SQL,
  INSERT_SUPPLIER_RETURN_LINE_SQL,
  INSERT_SUPPLIER_RETURN_SQL,
  LIST_PURCHASE_ORDERS_SELECT_PURCHASE_ORDERS_SQL,
  LIST_SUPPLIER_RETURNS_SQL,
  LIST_SUPPLIER_RETURN_LINES_SQL,
  LIST_SUPPLIERS_SELECT_SUPPLIERS_SQL,
  LOAD_PO_IN_TX_SELECT_PURCHASE_ORDERS_SQL,
  LOAD_PO_IN_TX_SELECT_PURCHASE_ORDER_LINES_SQL,
  LOCK_SUPPLIER_RETURN_FOR_SHIP_SQL,
  MARK_SUPPLIER_RETURN_SHIPPED_SQL,
  RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPTS_SQL,
  RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPT_LINES_SQL,
  RECEIVE_PURCHASE_ORDER_INSERT_PRODUCT_BATCHES_SQL,
  RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL,
  RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_2_SQL,
  RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_SQL,
  RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL,
  RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL,
  RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDER_LINES_SQL,
} from './procurement.queries';

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly idempotency: IdempotencyService,
    private readonly inventory: InventoryService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async listSuppliers(auth: AuthContext): Promise<{ items: SupplierView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListSuppliersQueryRow>(LIST_SUPPLIERS_SELECT_SUPPLIERS_SQL, [
        orgId,
      ]);
      return { items: res.rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() })) };
    });
  }

  async createSupplier(auth: AuthContext, dto: CreateSupplierDto): Promise<SupplierView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListSuppliersQueryRow>(CREATE_SUPPLIER_INSERT_SUPPLIERS_SQL, [
        orgId,
        dto.code.trim().toUpperCase(),
        dto.name.trim(),
        dto.email?.trim().toLowerCase() ?? null,
        dto.phone?.trim() ?? null,
        dto.address?.trim() ?? null,
        dto.tax_id?.trim() ?? null,
      ]);
      const r = res.rows[0]!;
      return { ...r, created_at: r.created_at.toISOString() };
    });
  }

  async listPurchaseOrders(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: PurchaseOrderView[] } | EnvelopedPayload<{ items: PurchaseOrderView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListPurchaseOrdersQueryRow>(
        client,
        LIST_PURCHASE_ORDERS_SELECT_PURCHASE_ORDERS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: PurchaseOrderView[] = [];
      for (const r of rows) {
        const view = await this.loadPoInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createPurchaseOrder(
    auth: AuthContext,
    dto: CreatePurchaseOrderDto,
  ): Promise<PurchaseOrderView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const poId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const supRes = await client.query<ListPurchaseOrdersQueryRow>(
        CREATE_PURCHASE_ORDER_SELECT_SUPPLIERS_SQL,
        [dto.supplier_id, orgId],
      );
      if (!supRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemasok tidak ditemukan.',
        });
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId,
        documentType: PO_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'PO',
      });

      const poRes = await client.query<ListPurchaseOrdersQueryRow>(
        CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDERS_SQL,
        [
          orgId,
          branchId,
          dto.supplier_id,
          seq.formattedCode,
          dto.currency_code?.trim().toUpperCase() ?? 'IDR',
          dto.expected_at ? dto.expected_at.slice(0, 10) : null,
          dto.notes?.trim() ?? null,
          auth.userId,
        ],
      );
      const id = poRes.rows[0]!.id;

      for (const line of dto.lines) {
        await client.query(CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDER_LINES_SQL, [
          orgId,
          id,
          line.product_variant_id,
          line.quantity_ordered,
          line.unit_cost,
          line.tax_amount ?? '0',
        ]);
      }

      // Hitung subtotal, pajak, dan total eksak menggunakan NUMERIC PostgreSQL
      await client.query(CREATE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL, [orgId, id]);

      return id;
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadPoInTx(c, orgId, poId),
    ))!;
  }

  async approvePurchaseOrder(
    auth: AuthContext,
    poId: string,
    dto: PoVersionDto,
  ): Promise<PurchaseOrderView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ApprovePurchaseOrderQueryRow>(
        APPROVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL,
        [poId, orgId],
      );
      const po = res.rows[0];
      if (!po) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pesanan pembelian (PO) tidak ditemukan.',
        });
      }
      if (po.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'PO milik cabang lain.',
        });
      }
      if (po.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi PO sudah berubah.',
        });
      }
      if (po.status !== 'DRAFT' && po.status !== 'SUBMITTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Hanya pesanan pembelian berstatus draf atau diajukan yang dapat disetujui.',
        });
      }
      await client.query(APPROVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL, [poId, orgId]);
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadPoInTx(c, orgId, poId),
    ))!;
  }

  async receivePurchaseOrder(
    auth: AuthContext,
    poId: string,
    dto: ReceivePurchaseOrderDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<GoodsReceiptView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<GoodsReceiptView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/purchase-orders/${poId}/receive`,
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          const poRes = await client.query<ReceivePurchaseOrderQueryRow>(
            RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL,
            [poId, orgId],
          );
          const po = poRes.rows[0];
          if (!po) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pesanan pembelian (PO) tidak ditemukan.',
            });
          }
          if (po.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'PO ini milik cabang lain.',
            });
          }
          if (
            po.status !== 'APPROVED' &&
            po.status !== 'SENT_TO_SUPPLIER' &&
            po.status !== 'PARTIALLY_RECEIVED'
          ) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: `PO berstatus ${po.status} belum dapat menerima barang. Setujui PO terlebih dahulu.`,
            });
          }

          const whRes = await client.query<ReceivePurchaseOrderQueryRow2>(
            RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL,
            [dto.warehouse_id, orgId],
          );
          const wh = whRes.rows[0];
          if (!wh) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Gudang penerima tidak ditemukan.',
            });
          }
          if (wh.branch_id && wh.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'WAREHOUSE_BRANCH_MISMATCH',
              message: 'Gudang penerima bukan milik cabang aktif.',
            });
          }

          const seq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: GRN_DOC_TYPE,
            periodKey: this.sequences.currentYearMonthPeriod(),
            prefix: 'GRN',
          });

          const grnRes = await client.query<ReceivePurchaseOrderQueryRow3>(
            RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPTS_SQL,
            [
              orgId,
              branchId,
              wh.id,
              po.supplier_id,
              po.id,
              seq.formattedCode,
              auth.userId,
              dto.notes?.trim() ?? null,
            ],
          );
          const grn = grnRes.rows[0]!;

          const movements: StockMovementLineInput[] = [];
          const grnLines: GoodsReceiptView['lines'] = [];

          for (const inputLine of dto.lines) {
            const poLineRes = await client.query<ReceivePurchaseOrderQueryRow4>(
              RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_SQL,
              [inputLine.purchase_order_line_id, poId, orgId, inputLine.quantity_received],
            );
            const poLine = poLineRes.rows[0];
            if (!poLine) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Baris PO tidak ditemukan.',
              });
            }
            if (poLine.exceeds) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message: 'Kuantitas penerimaan melebihi kuantitas pada pesanan pembelian (PO).',
              });
            }

            let batchId: string | null = null;
            if (inputLine.batch_number?.trim()) {
              const bRes = await client.query<ListPurchaseOrdersQueryRow>(
                RECEIVE_PURCHASE_ORDER_INSERT_PRODUCT_BATCHES_SQL,
                [
                  orgId,
                  poLine.product_variant_id,
                  wh.id,
                  inputLine.batch_number.trim(),
                  inputLine.manufactured_at ? inputLine.manufactured_at.slice(0, 10) : null,
                  inputLine.expires_at ? inputLine.expires_at.slice(0, 10) : null,
                ],
              );
              batchId = bRes.rows[0]!.id;
            }

            const glRes = await client.query<ListPurchaseOrdersQueryRow>(
              RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPT_LINES_SQL,
              [
                orgId,
                grn.id,
                poLine.id,
                poLine.product_variant_id,
                batchId,
                inputLine.batch_number?.trim() ?? null,
                inputLine.expires_at ? inputLine.expires_at.slice(0, 10) : null,
                inputLine.quantity_received,
                poLine.unit_cost,
              ],
            );

            await client.query(RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDER_LINES_SQL, [
              poLine.id,
              poId,
              orgId,
              inputLine.quantity_received,
            ]);

            movements.push({
              warehouseId: wh.id,
              branchId,
              productVariantId: poLine.product_variant_id,
              batchId,
              movementType: 'PURCHASE_RECEIPT',
              quantityDelta: inputLine.quantity_received,
              unitCost: poLine.unit_cost,
              referenceType: 'GOODS_RECEIPT',
              referenceId: grn.id,
              reason: `Penerimaan ${seq.formattedCode} (${po.po_number})`,
            });

            grnLines.push({
              id: glRes.rows[0]!.id,
              product_variant_id: poLine.product_variant_id,
              product_batch_id: batchId,
              batch_number: inputLine.batch_number?.trim() ?? null,
              expires_at: inputLine.expires_at ? inputLine.expires_at.slice(0, 10) : null,
              quantity_received: inputLine.quantity_received,
              unit_cost: poLine.unit_cost,
            });
          }

          await this.inventory.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: movements,
          });

          const remainRes = await client.query<ReceivePurchaseOrderQueryRow5>(
            RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_2_SQL,
            [orgId, poId],
          );
          const nextPoStatus =
            Number(remainRes.rows[0]?.remaining ?? '0') === 0 ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

          await client.query(RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL, [
            poId,
            orgId,
            nextPoStatus,
          ]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'procurement.goods_received',
            resourceType: 'GOODS_RECEIPT',
            resourceId: grn.id,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { receipt_number: seq.formattedCode, po_number: po.po_number },
          });

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'GoodsReceipt',
            aggregateId: grn.id,
            eventType: 'procurement.goods_received',
            correlationId,
            payload: { goods_receipt_id: grn.id, purchase_order_id: poId },
          });

          return {
            id: grn.id,
            branch_id: branchId,
            warehouse_id: wh.id,
            supplier_id: po.supplier_id,
            purchase_order_id: poId,
            receipt_number: seq.formattedCode,
            status: 'POSTED',
            received_at: grn.received_at.toISOString(),
            lines: grnLines,
          };
        },
      });
    });

    return exec.body;
  }

  private async loadPoInTx(
    client: PoolClient,
    orgId: string,
    poId: string,
  ): Promise<PurchaseOrderView | null> {
    const res = await client.query<LoadPoInTxQueryRow>(LOAD_PO_IN_TX_SELECT_PURCHASE_ORDERS_SQL, [
      poId,
      orgId,
    ]);
    const po = res.rows[0];
    if (!po) return null;

    const lineRes = await client.query<PurchaseOrderLineView>(
      LOAD_PO_IN_TX_SELECT_PURCHASE_ORDER_LINES_SQL,
      [orgId, poId],
    );

    return {
      ...po,
      expected_at: formatDateOnly(po.expected_at),
      lines: lineRes.rows,
      created_at: po.created_at.toISOString(),
    };
  }

  async listSupplierReturns(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: SupplierReturnView[] } | EnvelopedPayload<{ items: SupplierReturnView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<SupplierReturnRow>(
        client,
        LIST_SUPPLIER_RETURNS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: SupplierReturnView[] = [];
      for (const row of rows) {
        const lineRes = await client.query<SupplierReturnLineView>(LIST_SUPPLIER_RETURN_LINES_SQL, [
          orgId,
          row.id,
        ]);
        items.push({
          ...row,
          lines: lineRes.rows,
          created_at: row.created_at.toISOString(),
        });
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createSupplierReturn(
    auth: AuthContext,
    dto: CreateSupplierReturnDto,
  ): Promise<SupplierReturnView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const whRes = await client.query<ReceivePurchaseOrderQueryRow2>(
        RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL,
        [dto.warehouse_id, orgId],
      );
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang retur pemasok tidak ditemukan atau tidak aktif.',
        });
      }
      if (wh.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'WAREHOUSE_BRANCH_MISMATCH',
          message: 'Gudang retur pemasok harus milik cabang aktif.',
        });
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId,
        documentType: 'SUPPLIER_RETURN',
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'RTV',
      });
      const ins = await client.query<ListPurchaseOrdersQueryRow>(INSERT_SUPPLIER_RETURN_SQL, [
        orgId,
        branchId,
        dto.warehouse_id,
        dto.supplier_id,
        dto.purchase_order_id ?? null,
        seq.formattedCode,
        dto.reason.trim(),
        auth.userId,
      ]);
      const returnId = ins.rows[0]!.id;
      for (const line of dto.lines) {
        await client.query(INSERT_SUPPLIER_RETURN_LINE_SQL, [
          orgId,
          returnId,
          line.product_variant_id,
          line.product_batch_id ?? null,
          line.quantity,
          line.unit_cost,
          line.reason?.trim() ?? null,
        ]);
      }
      return (await this.loadSupplierReturnInTx(client, orgId, returnId))!;
    });
  }

  async shipSupplierReturn(
    auth: AuthContext,
    returnId: string,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<SupplierReturnView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<SupplierReturnView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/supplier-returns/${returnId}/ship`,
        idempotencyKey,
        payload: { return_id: returnId },
        statusCode: 200,
        handler: async () => {
          const lockRes = await client.query<ShipSupplierReturnRow>(
            LOCK_SUPPLIER_RETURN_FOR_SHIP_SQL,
            [returnId, orgId],
          );
          const sr = lockRes.rows[0];
          if (!sr) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Retur pemasok tidak ditemukan.',
            });
          }
          if (sr.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Retur pemasok milik cabang lain.',
            });
          }
          if (sr.status !== 'DRAFT') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: 'Hanya retur berstatus draf yang dapat dikirim.',
            });
          }

          const whRes = await client.query<ReceivePurchaseOrderQueryRow2>(
            RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL,
            [sr.warehouse_id, orgId],
          );
          const wh = whRes.rows[0];
          if (!wh) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Gudang retur pemasok tidak ditemukan atau tidak aktif.',
            });
          }
          if (wh.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'WAREHOUSE_BRANCH_MISMATCH',
              message: 'Gudang retur pemasok harus milik cabang aktif.',
            });
          }

          const lineRes = await client.query<SupplierReturnLineView>(
            LIST_SUPPLIER_RETURN_LINES_SQL,
            [orgId, returnId],
          );
          const moveLines: StockMovementLineInput[] = lineRes.rows.map((l) => ({
            warehouseId: sr.warehouse_id,
            branchId,
            productVariantId: l.product_variant_id,
            batchId: l.product_batch_id,
            movementType: 'RETURN',
            quantityDelta: `-${l.quantity}`,
            referenceType: 'SUPPLIER_RETURN',
            referenceId: sr.id,
            reason: `Retur ke pemasok ${sr.return_number}`,
          }));
          if (moveLines.length > 0) {
            await this.inventory.postMovementsInTx(client, {
              organizationId: orgId,
              actorUserId: auth.userId,
              correlationId,
              lines: moveLines,
            });
          }

          await client.query(MARK_SUPPLIER_RETURN_SHIPPED_SQL, [returnId, orgId]);
          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'procurement.supplier_return.shipped',
            resourceType: 'SUPPLIER_RETURN',
            resourceId: returnId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { return_number: sr.return_number },
          });
          return (await this.loadSupplierReturnInTx(client, orgId, returnId))!;
        },
      });
    });
    return exec.body;
  }

  private async loadSupplierReturnInTx(
    client: PoolClient,
    orgId: string,
    returnId: string,
  ): Promise<SupplierReturnView | null> {
    const res = await client.query<SupplierReturnRow>(FIND_SUPPLIER_RETURN_BY_ID_SQL, [
      returnId,
      orgId,
    ]);
    const row = res.rows[0];
    if (!row) return null;
    const lineRes = await client.query<SupplierReturnLineView>(LIST_SUPPLIER_RETURN_LINES_SQL, [
      orgId,
      returnId,
    ]);
    return {
      ...row,
      lines: lineRes.rows,
      created_at: row.created_at.toISOString(),
    };
  }
}
