import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  queryPaginatedRows,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateStockReservationDto } from './stock-reservations.dto';
import {
  ADVISORY_LOCK_STOCK_RESERVATION_SQL,
  CREATE_SELECT_STOCK_BALANCES_SQL,
  INSERT_MANUAL_STOCK_RESERVATION_SQL,
  LOCK_STOCK_BALANCES_FOR_RESERVATION_SQL,
  RELEASE_UPDATE_STOCK_RESERVATIONS_SQL,
  SELECT_STOCK_RESERVATION_VIEW_SQL,
  SELECT_WAREHOUSE_FOR_RESERVATION_SQL,
  buildListStockReservationsSql,
} from './stock-reservations.queries';
import type {
  CreateQueryRow,
  CreateQueryRow2,
  ReleaseQueryRow,
  StockReservationSource,
  StockReservationStatus,
  StockReservationView,
  WarehouseBranchCheckRow,
} from './stock-reservations.types';

@Injectable()
export class StockReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    auth: AuthContext,
    status?: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<StockReservationView[] | EnvelopedPayload<{ items: StockReservationView[] }>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['sr.organization_id = $1', 'sr.branch_id = $2'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (status?.trim()) {
        conds.push(`sr.status::text = $${idx++}`);
        vals.push(status.trim());
      }
      if (query.q?.trim()) {
        conds.push(
          `(p.name ILIKE $${idx} OR pv.name ILIKE $${idx} OR pv.sku ILIKE $${idx} OR w.name ILIKE $${idx} OR sr.source_id ILIKE $${idx} OR COALESCE(sr.notes, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        buildListStockReservationsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      const items = rows.map((r) => this.mapRow(r));
      if (meta) {
        return envelopedPaginated({ items }, meta.page, meta.page_size, meta.total);
      }
      return items;
    });
  }

  async create(
    auth: AuthContext,
    dto: CreateStockReservationDto,
    correlationId: string,
  ): Promise<StockReservationView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const whRes = await client.query<WarehouseBranchCheckRow>(
        SELECT_WAREHOUSE_FOR_RESERVATION_SQL,
        [dto.warehouse_id, orgId],
      );
      const wh = whRes.rows[0];
      if (!wh) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Gudang tidak ditemukan atau tidak aktif.',
        });
      }
      if (wh.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'WAREHOUSE_BRANCH_MISMATCH',
          message: 'Gudang reservasi stok harus milik cabang aktif.',
        });
      }

      // Kunci serialisasi per kombinasi (org, warehouse, variant) dan kunci baris saldo FOR UPDATE
      await client.query(ADVISORY_LOCK_STOCK_RESERVATION_SQL, [
        orgId,
        dto.warehouse_id,
        dto.product_variant_id,
      ]);
      await client.query(LOCK_STOCK_BALANCES_FOR_RESERVATION_SQL, [
        orgId,
        dto.warehouse_id,
        dto.product_variant_id,
      ]);

      const availRes = await client.query<CreateQueryRow>(CREATE_SELECT_STOCK_BALANCES_SQL, [
        orgId,
        dto.warehouse_id,
        dto.product_variant_id,
        dto.quantity,
      ]);
      const avail = availRes.rows[0];
      if (!avail || avail.is_insufficient) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_STOCK',
          message: 'Saldo tersedia bersih setelah dikurangi reservasi aktif tidak mencukupi.',
        });
      }

      const ins = await client.query<CreateQueryRow2>(INSERT_MANUAL_STOCK_RESERVATION_SQL, [
        orgId,
        branchId,
        dto.warehouse_id,
        dto.product_variant_id,
        dto.source_type ?? 'MANUAL',
        dto.source_id.trim(),
        dto.quantity,
        dto.notes?.trim() ?? null,
      ]);
      const id = ins.rows[0]?.id as string;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'STOCK_RESERVATION_CREATED',
        resourceType: 'StockReservation',
        resourceId: id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { quantity: dto.quantity, source_id: dto.source_id },
      });

      const viewRes = await client.query<Record<string, unknown>>(
        SELECT_STOCK_RESERVATION_VIEW_SQL,
        [orgId, id],
      );
      return this.mapRow(viewRes.rows[0] as Record<string, unknown>);
    });
  }

  async release(
    auth: AuthContext,
    reservationId: string,
    correlationId: string,
  ): Promise<StockReservationView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<ReleaseQueryRow>(RELEASE_UPDATE_STOCK_RESERVATIONS_SQL, [
        orgId,
        reservationId,
        branchId,
      ]);
      if (!upd.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reservasi stok aktif tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'STOCK_RESERVATION_RELEASED',
        resourceType: 'StockReservation',
        resourceId: reservationId,
        outcome: 'SUCCESS',
        correlationId,
      });

      const viewRes = await client.query<Record<string, unknown>>(
        SELECT_STOCK_RESERVATION_VIEW_SQL,
        [orgId, reservationId],
      );
      return this.mapRow(viewRes.rows[0] as Record<string, unknown>);
    });
  }

  private mapRow(row: Record<string, unknown>): StockReservationView {
    return {
      id: String(row.id),
      branch_id: String(row.branch_id),
      warehouse_id: String(row.warehouse_id),
      warehouse_name: String(row.warehouse_name),
      product_variant_id: String(row.product_variant_id),
      product_name: String(row.product_name),
      sku: String(row.sku),
      source_type: String(row.source_type) as StockReservationSource,
      source_id: String(row.source_id),
      quantity: String(row.quantity),
      status: String(row.status) as StockReservationStatus,
      notes: row.notes ? String(row.notes) : null,
      expires_at: row.expires_at ? new Date(String(row.expires_at)).toISOString() : null,
      released_at: row.released_at ? new Date(String(row.released_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }
}
