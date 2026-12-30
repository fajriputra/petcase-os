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
import {
  abbreviateCodeSegment,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
import { GRN_DOC_TYPE, PO_DOC_TYPE } from './procurement.constants';
import type {
  CreatePoLineInputDto,
  CreatePurchaseOrderDto,
  CreateSupplierDto,
  CreateSupplierReturnDto,
  CreateSupplierReturnLineDto,
  PoVersionDto,
  ReceivePurchaseOrderDto,
  UpdatePurchaseOrderDto,
  UpdateSupplierDto,
  UpdateSupplierReturnDto,
} from './procurement.dto';
import {
  CHECK_PO_REFERENCES_SQL,
  CHECK_SUPPLIER_REFERENCES_SQL,
  COMPARE_RTV_NUMERIC_SQL,
  DELETE_PO_LINES_SQL,
  DELETE_PO_SQL,
  DELETE_SUPPLIER_RETURN_LINES_SQL,
  DELETE_SUPPLIER_RETURN_SQL,
  DELETE_SUPPLIER_SQL,
  EXISTS_SUPPLIER_CODE_SQL,
  EXISTS_SUPPLIER_NAME_SQL,
  LOCK_PO_FOR_EDIT_SQL,
  LOCK_SUPPLIER_RETURN_FOR_EDIT_SQL,
  SELECT_PO_FOR_RTV_SQL,
  SELECT_RTV_AVAILABLE_STOCK_ALL_BATCHES_SQL,
  SELECT_RTV_AVAILABLE_STOCK_SQL,
  SELECT_SUPPLIER_FOR_UPDATE_SQL,
  SELECT_VARIANT_LABEL_SQL,
  UPDATE_PO_HEADER_SQL,
  UPDATE_SUPPLIER_RETURN_HEADER_SQL,
  buildUpdateSupplierSql,
} from './procurement-crud.queries';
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
  SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL,
  buildListSuppliersSql,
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

  async listSuppliers(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: SupplierView[] } | EnvelopedPayload<{ items: SupplierView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1', 'deleted_at IS NULL'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(name ILIKE $${idx} OR code ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx} OR COALESCE(phone, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<ListSuppliersQueryRow>(
        client,
        buildListSuppliersSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createSupplier(auth: AuthContext, dto: CreateSupplierDto): Promise<SupplierView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const cleanName = dto.name.trim();
        const dupName = await client.query<{ found: number }>(EXISTS_SUPPLIER_NAME_SQL, [
          orgId,
          cleanName,
          null,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama pemasok sudah terdaftar pada organisasi ini.',
          });
        }

        const resolvedCode = await this.resolveSupplierCodeInTx(
          client,
          orgId,
          cleanName,
          dto.code,
          null,
        );

        const res = await client.query<ListSuppliersQueryRow>(
          CREATE_SUPPLIER_INSERT_SUPPLIERS_SQL,
          [
            orgId,
            resolvedCode,
            cleanName,
            dto.email?.trim().toLowerCase() || null,
            dto.phone?.trim() || null,
            dto.address?.trim() || null,
            dto.tax_id?.trim() || null,
          ],
        );
        const r = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'procurement.supplier.created',
          resourceType: 'SUPPLIER',
          resourceId: r.id,
          outcome: 'SUCCESS',
          metadata: { code: r.code, name: r.name },
        });

        return { ...r, created_at: r.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode pemasok sudah digunakan pada organisasi ini.',
          });
        }
        throw err;
      }
    });
  }

  async updateSupplier(
    auth: AuthContext,
    supplierId: string,
    dto: UpdateSupplierDto,
  ): Promise<SupplierView> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<ListSuppliersQueryRow>(SELECT_SUPPLIER_FOR_UPDATE_SQL, [
        supplierId,
        orgId,
      ]);
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemasok tidak ditemukan.',
        });
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
      if (dto.name !== undefined) {
        const dupName = await client.query<{ found: number }>(EXISTS_SUPPLIER_NAME_SQL, [
          orgId,
          nextName,
          supplierId,
        ]);
        if (dupName.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nama pemasok sudah terdaftar pada organisasi ini.',
          });
        }
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [supplierId, orgId];
      let idx = 3;

      if (dto.code !== undefined) {
        const resolvedCode = await this.resolveSupplierCodeInTx(
          client,
          orgId,
          nextName,
          dto.code,
          supplierId,
        );
        sets.push(`code = $${idx++}`);
        vals.push(resolvedCode);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(nextName);
      }
      if (dto.email !== undefined) {
        sets.push(`email = $${idx++}`);
        vals.push(dto.email === null ? null : dto.email.trim().toLowerCase() || null);
      }
      if (dto.phone !== undefined) {
        sets.push(`phone = $${idx++}`);
        vals.push(dto.phone === null ? null : dto.phone.trim() || null);
      }
      if (dto.address !== undefined) {
        sets.push(`address = $${idx++}`);
        vals.push(dto.address === null ? null : dto.address.trim() || null);
      }
      if (dto.tax_id !== undefined) {
        sets.push(`tax_id = $${idx++}`);
        vals.push(dto.tax_id === null ? null : dto.tax_id.trim() || null);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      try {
        const res = await client.query<ListSuppliersQueryRow>(
          buildUpdateSupplierSql(sets.join(', ')),
          vals,
        );
        const updated = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'procurement.supplier.updated',
          resourceType: 'SUPPLIER',
          resourceId: supplierId,
          outcome: 'SUCCESS',
          metadata: { code: updated.code, name: updated.name, is_active: updated.is_active },
        });
        return { ...updated, created_at: updated.created_at.toISOString() };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode pemasok sudah digunakan pada organisasi ini.',
          });
        }
        throw err;
      }
    });
  }

  async deleteSupplier(
    auth: AuthContext,
    supplierId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<ListSuppliersQueryRow>(SELECT_SUPPLIER_FOR_UPDATE_SQL, [
        supplierId,
        orgId,
      ]);
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemasok tidak ditemukan.',
        });
      }

      const refRes = await client.query<{ is_referenced: boolean }>(CHECK_SUPPLIER_REFERENCES_SQL, [
        orgId,
        supplierId,
      ]);
      if (refRes.rows[0]?.is_referenced) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Pemasok tidak dapat dihapus karena sudah memiliki riwayat Purchase Order, penerimaan barang (GRN), atau retur pemasok. Gunakan opsi Nonaktifkan untuk menonaktifkan pemasok.',
        });
      }

      try {
        await client.query(DELETE_SUPPLIER_SQL, [supplierId, orgId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Pemasok masih direferensikan oleh transaksi pengadaan. Gunakan opsi Nonaktifkan untuk menonaktifkan pemasok.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'procurement.supplier.deleted',
        resourceType: 'SUPPLIER',
        resourceId: supplierId,
        outcome: 'SUCCESS',
        metadata: { code: cur.code, name: cur.name },
      });

      return { deleted: true, id: supplierId };
    });
  }

  private async resolveSupplierCodeInTx(
    client: PoolClient,
    orgId: string,
    name: string,
    rawCode: string | undefined,
    excludeId: string | null,
  ): Promise<string> {
    const manual = normalizeManualCode(rawCode);
    if (manual) {
      if (manual.length < 2) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Kode pemasok minimal 2 karakter.',
        });
      }
      const dup = await client.query<{ found: number }>(EXISTS_SUPPLIER_CODE_SQL, [
        orgId,
        manual,
        excludeId,
      ]);
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Kode pemasok sudah digunakan pada organisasi ini.',
        });
      }
      return manual;
    }

    return generateUniqueCodeInTx(client, {
      prefix: 'SUP',
      segment: abbreviateCodeSegment(name, 3, 'SUP'),
      padLength: 3,
      alwaysIncludeSequence: true,
      maxCodeLength: 64,
      existsCheck: async (candidate, tx) => {
        const res = await tx.query<{ found: number }>(EXISTS_SUPPLIER_CODE_SQL, [
          orgId,
          candidate,
          excludeId,
        ]);
        return Boolean(res.rows[0]);
      },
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

    this.validatePoLines(dto.lines);

    const poId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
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

        await this.assertPoVariantsExistInTx(client, orgId, dto.lines);

        const seq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId,
          documentType: PO_DOC_TYPE,
          periodKey: this.sequences.currentYearMonthPeriod(),
          prefix: 'PO',
        });

        const resolvedCurrencyCode =
          dto.currency_code?.trim().toUpperCase() ||
          (
            await client.query<{ currency_code: string }>(SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL, [
              orgId,
              branchId,
            ])
          ).rows[0]?.currency_code?.trim().toUpperCase() ||
          'IDR';

        const poRes = await client.query<ListPurchaseOrdersQueryRow>(
          CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDERS_SQL,
          [
            orgId,
            branchId,
            dto.supplier_id,
            seq.formattedCode,
            resolvedCurrencyCode,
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

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'procurement.po.created',
          resourceType: 'PURCHASE_ORDER',
          resourceId: id,
          outcome: 'SUCCESS',
          metadata: { po_number: seq.formattedCode, line_count: dto.lines.length },
        });

        return id;
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pemasok atau varian produk pada pesanan pembelian (PO) tidak ditemukan.',
          });
        }
        throw err;
      }
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadPoInTx(c, orgId, poId),
    ))!;
  }

  async updatePurchaseOrder(
    auth: AuthContext,
    poId: string,
    dto: UpdatePurchaseOrderDto,
  ): Promise<PurchaseOrderView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    if (dto.lines) {
      this.validatePoLines(dto.lines);
    }

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        branch_id: string;
        supplier_id: string;
        po_number: string;
        status: string;
        expected_at: Date | null;
        notes: string | null;
        version: number;
      }>(LOCK_PO_FOR_EDIT_SQL, [poId, orgId]);
      const po = lockRes.rows[0];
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
          message: 'Versi PO sudah berubah. Muat ulang data terbaru.',
        });
      }
      if (po.status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Hanya Purchase Order berstatus Draf yang dapat diubah.',
        });
      }

      const nextSupplierId = dto.supplier_id ?? po.supplier_id;
      if (dto.supplier_id) {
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
      }

      const nextExpectedAt =
        dto.expected_at === undefined
          ? formatDateOnly(po.expected_at)
          : dto.expected_at === null || dto.expected_at === ''
            ? null
            : dto.expected_at.slice(0, 10);
      const nextNotes =
        dto.notes === undefined ? po.notes : dto.notes === null ? null : dto.notes.trim() || null;

      try {
        if (dto.lines) {
          await this.assertPoVariantsExistInTx(client, orgId, dto.lines);
          await client.query(DELETE_PO_LINES_SQL, [orgId, poId]);
          for (const line of dto.lines) {
            await client.query(CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDER_LINES_SQL, [
              orgId,
              poId,
              line.product_variant_id,
              line.quantity_ordered,
              line.unit_cost,
              line.tax_amount ?? '0',
            ]);
          }
        }

        await client.query(UPDATE_PO_HEADER_SQL, [
          poId,
          orgId,
          nextSupplierId,
          nextExpectedAt,
          nextNotes,
        ]);
        await client.query(CREATE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL, [orgId, poId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pemasok atau varian produk pada pesanan pembelian (PO) tidak ditemukan.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'procurement.po.updated',
        resourceType: 'PURCHASE_ORDER',
        resourceId: poId,
        outcome: 'SUCCESS',
        metadata: { po_number: po.po_number },
      });
    });

    return (await this.prisma.withTenantTransaction(orgId, (c) =>
      this.loadPoInTx(c, orgId, poId),
    ))!;
  }

  async deletePurchaseOrder(
    auth: AuthContext,
    poId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        branch_id: string;
        po_number: string;
        status: string;
      }>(LOCK_PO_FOR_EDIT_SQL, [poId, orgId]);
      const po = lockRes.rows[0];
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
      if (po.status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Hanya Purchase Order berstatus Draf yang dapat dihapus.',
        });
      }

      const refRes = await client.query<{ is_referenced: boolean }>(CHECK_PO_REFERENCES_SQL, [
        orgId,
        poId,
      ]);
      if (refRes.rows[0]?.is_referenced) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Purchase Order tidak dapat dihapus karena sudah terhubung dengan dokumen penerimaan atau retur.',
        });
      }

      try {
        await client.query(DELETE_PO_LINES_SQL, [orgId, poId]);
        await client.query(DELETE_PO_SQL, [poId, orgId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Purchase Order masih direferensikan oleh dokumen pengadaan lain.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'procurement.po.deleted',
        resourceType: 'PURCHASE_ORDER',
        resourceId: poId,
        outcome: 'SUCCESS',
        metadata: { po_number: po.po_number },
      });

      return { deleted: true, id: poId };
    });
  }

  private async assertPoVariantsExistInTx(
    client: PoolClient,
    orgId: string,
    lines: CreatePoLineInputDto[],
  ): Promise<void> {
    for (const line of lines) {
      const varRes = await client.query<{ id: string }>(SELECT_VARIANT_LABEL_SQL, [
        line.product_variant_id,
        orgId,
      ]);
      if (!varRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian produk pada baris pesanan pembelian (PO) tidak ditemukan.',
        });
      }
    }
  }

  private async assertRtvPurchaseOrderValidInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    supplierId: string,
    purchaseOrderId: string | null | undefined,
  ): Promise<void> {
    if (!purchaseOrderId) return;
    const poRes = await client.query<{ id: string; branch_id: string; supplier_id: string }>(
      SELECT_PO_FOR_RTV_SQL,
      [purchaseOrderId, orgId],
    );
    const po = poRes.rows[0];
    if (!po) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Purchase Order (PO) referensi retur tidak ditemukan.',
      });
    }
    if (po.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Purchase Order (PO) referensi retur bukan milik cabang aktif.',
      });
    }
    if (po.supplier_id !== supplierId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Purchase Order (PO) referensi retur tidak cocok dengan pemasok yang dipilih.',
      });
    }
  }

  private assertSupplierReturnWarehouseInScope(
    wh: ReceivePurchaseOrderQueryRow2,
    branchId: string,
  ): void {
    if (
      (wh.branch_id && wh.branch_id !== branchId) ||
      (wh.branch_id === null && wh.warehouse_type !== 'CENTRAL')
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WAREHOUSE_BRANCH_MISMATCH',
        message: 'Gudang retur pemasok harus milik cabang aktif atau gudang pusat.',
      });
    }
  }

  private validatePoLines(lines: CreatePoLineInputDto[]): void {
    const seenVariants = new Set<string>();
    for (const line of lines) {
      if (seenVariants.has(line.product_variant_id)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Produk/varian yang sama tidak boleh muncul lebih dari satu kali dalam satu Purchase Order. Gabungkan kuantitasnya pada satu baris.',
        });
      }
      seenVariants.add(line.product_variant_id);

      const qty = Number(line.quantity_ordered);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Jumlah pesanan (quantity_ordered) harus lebih dari 0.',
        });
      }

      const cost = Number(line.unit_cost);
      if (!Number.isFinite(cost) || cost < 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Harga beli satuan (unit_cost) tidak boleh bernilai negatif.',
        });
      }
    }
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

            if ((poLine.track_batch || poLine.track_expiry) && !inputLine.batch_number?.trim()) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'VALIDATION_ERROR',
                message: `Produk "${poLine.product_name}" mewajibkan nomor batch (batch_number) saat penerimaan barang.`,
                details: [
                  {
                    field: 'batch_number',
                    message:
                      'Nomor batch wajib diisi untuk produk dengan pelacakan batch atau kedaluwarsa.',
                  },
                ],
              });
            }

            if (poLine.track_expiry && !inputLine.expires_at?.trim()) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'VALIDATION_ERROR',
                message: `Produk "${poLine.product_name}" mewajibkan tanggal kedaluwarsa (expires_at) saat penerimaan barang.`,
                details: [
                  {
                    field: 'expires_at',
                    message:
                      'Tanggal kedaluwarsa wajib diisi untuk produk dengan pelacakan kedaluwarsa.',
                  },
                ],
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
      try {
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
        this.assertSupplierReturnWarehouseInScope(wh, branchId);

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

        await this.assertRtvPurchaseOrderValidInTx(
          client,
          orgId,
          branchId,
          dto.supplier_id,
          dto.purchase_order_id,
        );

        await this.validateSupplierReturnLinesInTx(client, orgId, dto.warehouse_id, dto.lines);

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

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'procurement.supplier_return.created',
          resourceType: 'SUPPLIER_RETURN',
          resourceId: returnId,
          outcome: 'SUCCESS',
          metadata: { return_number: seq.formattedCode, line_count: dto.lines.length },
        });

        return (await this.loadSupplierReturnInTx(client, orgId, returnId))!;
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Referensi gudang, pemasok, PO, varian produk, atau batch tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateSupplierReturn(
    auth: AuthContext,
    returnId: string,
    dto: UpdateSupplierReturnDto,
  ): Promise<SupplierReturnView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        branch_id: string;
        warehouse_id: string;
        supplier_id: string;
        purchase_order_id: string | null;
        return_number: string;
        status: string;
        reason: string;
      }>(LOCK_SUPPLIER_RETURN_FOR_EDIT_SQL, [returnId, orgId]);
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
          message: 'Hanya retur pemasok berstatus Draf yang dapat diubah.',
        });
      }

      const nextWarehouseId = dto.warehouse_id ?? sr.warehouse_id;
      const whRes = await client.query<ReceivePurchaseOrderQueryRow2>(
        RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL,
        [nextWarehouseId, orgId],
      );
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang retur pemasok tidak ditemukan atau tidak aktif.',
        });
      }
      this.assertSupplierReturnWarehouseInScope(wh, branchId);

      const nextSupplierId = dto.supplier_id ?? sr.supplier_id;
      if (dto.supplier_id) {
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
      }

      const nextPoId =
        dto.purchase_order_id === undefined
          ? sr.purchase_order_id
          : dto.purchase_order_id || null;
      const nextReason = dto.reason !== undefined ? dto.reason.trim() : sr.reason;

      await this.assertRtvPurchaseOrderValidInTx(
        client,
        orgId,
        branchId,
        nextSupplierId,
        nextPoId,
      );

      let effectiveLines: CreateSupplierReturnLineDto[];
      if (dto.lines) {
        effectiveLines = dto.lines;
      } else {
        const curLines = await client.query<SupplierReturnLineView>(LIST_SUPPLIER_RETURN_LINES_SQL, [
          orgId,
          returnId,
        ]);
        effectiveLines = curLines.rows.map((l) => ({
          product_variant_id: l.product_variant_id,
          product_batch_id: l.product_batch_id,
          quantity: l.quantity,
          unit_cost: l.unit_cost,
          reason: l.reason ?? undefined,
        }));
      }

      try {
        await this.validateSupplierReturnLinesInTx(client, orgId, nextWarehouseId, effectiveLines);

        if (dto.lines) {
          await client.query(DELETE_SUPPLIER_RETURN_LINES_SQL, [orgId, returnId]);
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
        }

        await client.query(UPDATE_SUPPLIER_RETURN_HEADER_SQL, [
          returnId,
          orgId,
          nextWarehouseId,
          nextSupplierId,
          nextPoId,
          nextReason,
        ]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Referensi gudang, pemasok, PO, varian produk, atau batch tidak ditemukan.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'procurement.supplier_return.updated',
        resourceType: 'SUPPLIER_RETURN',
        resourceId: returnId,
        outcome: 'SUCCESS',
        metadata: { return_number: sr.return_number },
      });

      return (await this.loadSupplierReturnInTx(client, orgId, returnId))!;
    });
  }

  async deleteSupplierReturn(
    auth: AuthContext,
    returnId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<{
        id: string;
        branch_id: string;
        return_number: string;
        status: string;
      }>(LOCK_SUPPLIER_RETURN_FOR_EDIT_SQL, [returnId, orgId]);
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
          message: 'Hanya retur pemasok berstatus Draf yang dapat dihapus.',
        });
      }

      try {
        await client.query(DELETE_SUPPLIER_RETURN_LINES_SQL, [orgId, returnId]);
        await client.query(DELETE_SUPPLIER_RETURN_SQL, [returnId, orgId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Retur pemasok tidak dapat dihapus karena masih direferensikan data lain.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'procurement.supplier_return.deleted',
        resourceType: 'SUPPLIER_RETURN',
        resourceId: returnId,
        outcome: 'SUCCESS',
        metadata: { return_number: sr.return_number },
      });

      return { deleted: true, id: returnId };
    });
  }

  private async validateSupplierReturnLinesInTx(
    client: PoolClient,
    orgId: string,
    warehouseId: string,
    lines: CreateSupplierReturnLineDto[],
  ): Promise<void> {
    const seenKeys = new Set<string>();

    for (const line of lines) {
      const batchId = line.product_batch_id || null;
      const key = `${line.product_variant_id}|${batchId ?? ''}`;
      if (seenKeys.has(key)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Produk/varian (dan batch) yang sama tidak boleh duplikat dalam satu dokumen retur pemasok.',
        });
      }
      seenKeys.add(key);

      const qty = Number(line.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Jumlah barang yang diretur harus lebih dari 0.',
        });
      }

      const cost = Number(line.unit_cost);
      if (!Number.isFinite(cost) || cost < 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'HPP satuan (unit_cost) tidak boleh bernilai negatif.',
        });
      }

      const varRes = await client.query<{ id: string; variant_name: string; product_name: string }>(
        SELECT_VARIANT_LABEL_SQL,
        [line.product_variant_id, orgId],
      );
      const varInfo = varRes.rows[0];
      if (!varInfo) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Varian produk pada baris retur tidak ditemukan.',
        });
      }

      const balRes = await client.query<{ available_qty: string }>(SELECT_RTV_AVAILABLE_STOCK_SQL, [
        orgId,
        warehouseId,
        line.product_variant_id,
        batchId,
      ]);
      const availableStr = balRes.rows[0]?.available_qty ?? '0';
      const cmpRes = await client.query<{ is_less: boolean }>(COMPARE_RTV_NUMERIC_SQL, [
        availableStr,
        line.quantity,
      ]);

      if (cmpRes.rows[0]?.is_less) {
        const availNum = Number(availableStr);
        const reqNum = Number(line.quantity);
        if (!batchId) {
          const allRes = await client.query<{ available_qty: string }>(
            SELECT_RTV_AVAILABLE_STOCK_ALL_BATCHES_SQL,
            [orgId, warehouseId, line.product_variant_id],
          );
          const allNum = Number(allRes.rows[0]?.available_qty ?? '0');
          if (allNum > availNum) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INSUFFICIENT_STOCK',
              message: `Stok non-batch untuk ${varInfo.product_name} (${varInfo.variant_name}) di gudang ini tidak mencukupi (tersedia non-batch: ${availNum}, diminta: ${reqNum}). Produk ini memiliki stok per batch (total: ${allNum}) — pilih nomor batch terlebih dahulu.`,
            });
          }
        }
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_STOCK',
          message: `Stok tersedia untuk ${varInfo.product_name} (${varInfo.variant_name}) di gudang ini tidak mencukupi (tersedia: ${availNum}, diminta: ${reqNum}).`,
        });
      }
    }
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
          this.assertSupplierReturnWarehouseInScope(wh, branchId);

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
