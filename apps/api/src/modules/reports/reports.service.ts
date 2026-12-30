import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgContext } from '../../common/utils/context.util';
import { PrismaService } from '../../database/prisma.service';
import { buildExcelFriendlyCsv, buildMultiSheetExcelWorkbook } from './reports.helpers';
import {
  EXPORT_CSV_SELECT_LAB_ORDERS_SQL,
  EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL,
  SELECT_INVENTORY_VALUATION_SQL,
  SELECT_ORG_CURRENCY_SQL,
  SELECT_REPORTS_BY_BRANCH_SQL,
  SELECT_REPORTS_TOTALS_SQL,
  buildSelectInventoryValuationSql,
  buildSelectInventoryValuationSummarySql,
} from './reports.queries';
import type {
  BranchPerformanceRow,
  GetOverviewQueryRow,
  InventoryValuationRow,
  InventoryValuationSummaryRow,
  ReportExportDataset,
  ReportsOverviewView,
} from './reports.types';

const VALID_EXPORT_DATASETS: ReadonlySet<string> = new Set([
  'revenue',
  'inventory',
  'lab',
  'ecommerce',
]);
const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveBranchScope(
    auth: AuthContext,
    requestedBranchId?: string,
  ): { branchFilter: string | null; allowedBranchIds: string[] | null } {
    const branchFilter = requestedBranchId?.trim() || null;
    if (auth.branchScopeMode === 'EXPLICIT') {
      if (branchFilter) {
        if (!auth.allowedBranchIds.includes(branchFilter)) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message: 'Anda tidak memiliki akses laporan ke cabang yang dipilih.',
          });
        }
        return { branchFilter, allowedBranchIds: [branchFilter] };
      }
      return { branchFilter: null, allowedBranchIds: auth.allowedBranchIds };
    }
    return { branchFilter, allowedBranchIds: null };
  }

  private parseDateBound(
    raw: string | undefined,
    fieldName: string,
    fallback: Date,
    endOfDay: boolean,
  ): string {
    if (!raw || raw.trim() === '') {
      return fallback.toISOString();
    }
    const trimmed = raw.trim();
    const ymdMatch = ISO_DATE_ONLY_REGEX.exec(trimmed);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      const probe = new Date(Date.UTC(year, month - 1, day));
      if (
        Number.isNaN(probe.getTime()) ||
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day
      ) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: `Parameter tanggal '${fieldName}' tidak valid pada kalender.`,
        });
      }
      return endOfDay
        ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999)).toISOString()
        : probe.toISOString();
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Format parameter tanggal '${fieldName}' tidak valid.`,
      });
    }
    return parsed.toISOString();
  }

  private resolveDateRange(from?: string, to?: string): { rangeFrom: string; rangeTo: string } {
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const rangeFrom = this.parseDateBound(from, 'from', defaultFrom, false);
    const rangeTo = this.parseDateBound(to, 'to', now, true);
    if (Date.parse(rangeFrom) > Date.parse(rangeTo)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Parameter tanggal mulai (from) tidak boleh melebihi tanggal akhir (to).',
      });
    }
    return { rangeFrom, rangeTo };
  }

  private sanitizeFilenameSlug(raw: string | null | undefined): string {
    const cleaned = (raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    return cleaned || 'laporan';
  }

  private async getOrgReportMeta(
    orgId: string,
  ): Promise<{ currencyCode: string; fileSlug: string; orgName: string }> {
    const row = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GetOverviewQueryRow>(SELECT_ORG_CURRENCY_SQL, [orgId]);
      return res.rows[0] ?? null;
    });
    return {
      currencyCode: row?.currency_code ?? 'IDR',
      fileSlug: this.sanitizeFilenameSlug(row?.slug || row?.name),
      orgName: row?.name?.trim() || 'Report Export',
    };
  }

  async getOverview(
    auth: AuthContext,
    query: { from?: string; to?: string; branch_id?: string },
  ): Promise<ReportsOverviewView> {
    const orgId = requireOrgContext(auth);
    const { branchFilter, allowedBranchIds } = this.resolveBranchScope(auth, query.branch_id);
    const { rangeFrom, rangeTo } = this.resolveDateRange(query.from, query.to);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const orgRes = await client.query<GetOverviewQueryRow>(SELECT_ORG_CURRENCY_SQL, [orgId]);
      const totalsRes = await client.query<ReportsOverviewView['totals']>(
        SELECT_REPORTS_TOTALS_SQL,
        [orgId, branchFilter, rangeFrom, rangeTo, allowedBranchIds],
      );
      const branchRes = await client.query<BranchPerformanceRow>(SELECT_REPORTS_BY_BRANCH_SQL, [
        orgId,
        rangeFrom,
        rangeTo,
        branchFilter,
        allowedBranchIds,
      ]);

      return {
        organization_id: orgId,
        currency_code: orgRes.rows[0]?.currency_code ?? 'IDR',
        range_from: rangeFrom,
        range_to: rangeTo,
        totals: totalsRes.rows[0] ?? {
          paid_revenue: '0.0000',
          operating_expenses: '0.0000',
          net_margin: '0.0000',
          invoices_count: 0,
          encounters_count: 0,
          storefront_orders_count: 0,
          storefront_revenue: '0.0000',
          lab_orders_count: 0,
          active_reservations_count: 0,
        },
        by_branch: branchRes.rows,
      };
    });
  }

  private async listAllInventoryValuationRows(
    auth: AuthContext,
    branchId?: string,
  ): Promise<InventoryValuationRow[]> {
    const orgId = requireOrgContext(auth);
    const { branchFilter, allowedBranchIds } = this.resolveBranchScope(auth, branchId);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<InventoryValuationRow>(SELECT_INVENTORY_VALUATION_SQL, [
        orgId,
        branchFilter,
        allowedBranchIds,
      ]);
      return res.rows;
    });
  }

  async getInventoryValuation(
    auth: AuthContext,
    branchId?: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<InventoryValuationRow[] | EnvelopedPayload<InventoryValuationRow[]>> {
    const orgId = requireOrgContext(auth);
    const { branchFilter, allowedBranchIds } = this.resolveBranchScope(auth, branchId);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = [
        'sb.organization_id = $1',
        '($2::uuid IS NULL OR w.branch_id = $2)',
        '($3::uuid[] IS NULL OR w.branch_id = ANY($3::uuid[]))',
      ];
      const params: unknown[] = [orgId, branchFilter, allowedBranchIds];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(w.name ILIKE $${idx} OR pv.sku ILIKE $${idx} OR p.name ILIKE $${idx} OR pv.name ILIKE $${idx})`,
        );
      }

      const whereClause = clauses.join(' AND ');
      const { rows, meta } = await queryPaginatedRows<InventoryValuationRow>(
        client,
        buildSelectInventoryValuationSql(whereClause),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 200 },
      );

      if (!meta) {
        return rows;
      }

      const summaryRes = await client.query<InventoryValuationSummaryRow>(
        buildSelectInventoryValuationSummarySql(whereClause),
        params,
      );
      const summary: InventoryValuationSummaryRow = summaryRes.rows[0] ?? {
        total_sku_count: meta.total,
        total_quantity_on_hand: '0.0000',
        total_quantity_reserved: '0.0000',
        total_quantity_available: '0.0000',
        total_retail_value: '0.0000',
      };

      return {
        data: rows,
        meta: {
          ...meta,
          summary,
        },
      };
    });
  }

  async exportCsv(
    auth: AuthContext,
    dataset: ReportExportDataset,
    query: { from?: string; to?: string; branch_id?: string },
  ): Promise<{ filename: string; content: string }> {
    const orgId = requireOrgContext(auth);
    if (!VALID_EXPORT_DATASETS.has(dataset)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Parameter dataset ekspor tidak valid. Gunakan revenue, inventory, lab, atau ecommerce.',
      });
    }
    const { branchFilter, allowedBranchIds } = this.resolveBranchScope(auth, query.branch_id);
    const dateRange =
      query.from || query.to ? this.resolveDateRange(query.from, query.to) : null;

    const orgMeta = await this.getOrgReportMeta(orgId);
    const stamp = new Date().toISOString().slice(0, 10);

    if (dataset === 'inventory') {
      const rows = await this.listAllInventoryValuationRows(auth, query.branch_id);
      return {
        filename: `${orgMeta.fileSlug}-valuasi-stok-${stamp}.csv`,
        content: buildExcelFriendlyCsv(
          [
            'Gudang',
            'SKU',
            'Produk',
            'Stok Fisik',
            'Terreservasi',
            'Tersedia Bersih',
            'Harga Jual',
            'Estimasi Nilai Ritel',
          ],
          rows.map((r) => [
            r.warehouse_name,
            r.sku,
            r.product_name,
            r.quantity_on_hand,
            r.quantity_reserved,
            r.quantity_available,
            r.unit_sell_price,
            r.estimated_retail_value,
          ]),
        ),
      };
    }

    if (dataset === 'lab') {
      const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(EXPORT_CSV_SELECT_LAB_ORDERS_SQL, [
          orgId,
          branchFilter,
          allowedBranchIds,
          dateRange?.rangeFrom ?? null,
          dateRange?.rangeTo ?? null,
        ]);
        return res.rows;
      });
      return {
        filename: `${orgMeta.fileSlug}-laboratorium-${stamp}.csv`,
        content: buildExcelFriendlyCsv(
          ['No Order Lab', 'Pasien', 'Panel', 'Prioritas', 'Status', 'Dibuat', 'Diverifikasi'],
          rows.map((r) => [
            r.order_number,
            r.pet_name,
            r.panel_name,
            r.priority,
            r.status,
            r.created_at,
            r.verified_at ?? '',
          ]),
        ),
      };
    }

    if (dataset === 'ecommerce') {
      const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(
          EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL,
          [
            orgId,
            branchFilter,
            allowedBranchIds,
            dateRange?.rangeFrom ?? null,
            dateRange?.rangeTo ?? null,
          ],
        );
        return res.rows;
      });
      return {
        filename: `${orgMeta.fileSlug}-toko-online-${stamp}.csv`,
        content: buildExcelFriendlyCsv(
          [
            'No Pesanan',
            'Pelanggan',
            'Telepon',
            'Status',
            'Metode',
            'Kurir',
            'Ongkir',
            'Total',
            'No Resi',
            'Tanggal',
          ],
          rows.map((r) => [
            r.order_number,
            r.customer_name,
            r.customer_phone,
            r.status,
            r.delivery_method,
            r.courier_provider,
            r.shipping_fee,
            r.total_amount,
            r.tracking_number ?? '',
            r.created_at,
          ]),
        ),
      };
    }

    const overview = await this.getOverview(auth, query);
    return {
      filename: `${orgMeta.fileSlug}-ringkasan-cabang-${stamp}.csv`,
      content: buildExcelFriendlyCsv(
        [
          'Kode Cabang',
          'Nama Cabang',
          'Pendapatan Terbayar',
          'Biaya Operasional',
          'Margin Bersih',
          'Kunjungan Klinis',
          'Pesanan Toko Online',
          'Order Lab',
        ],
        overview.by_branch.map((b) => [
          b.branch_code,
          b.branch_name,
          b.paid_revenue,
          b.operating_expenses,
          b.net_margin,
          b.encounters_count,
          b.storefront_orders_count,
          b.lab_orders_count,
        ]),
      ),
    };
  }

  async exportXlsx(
    auth: AuthContext,
    query: { from?: string; to?: string; branch_id?: string },
  ): Promise<{ filename: string; buffer: Buffer }> {
    const orgId = requireOrgContext(auth);
    const { branchFilter, allowedBranchIds } = this.resolveBranchScope(auth, query.branch_id);
    const { rangeFrom, rangeTo } = this.resolveDateRange(query.from, query.to);

    const stamp = new Date().toISOString().slice(0, 10);
    const [orgMeta, overview, valuation, ecommerceRows, labRows] = await Promise.all([
      this.getOrgReportMeta(orgId),
      this.getOverview(auth, query),
      this.listAllInventoryValuationRows(auth, query.branch_id),
      this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(
          EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL,
          [orgId, branchFilter, allowedBranchIds, rangeFrom, rangeTo],
        );
        return res.rows;
      }),
      this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(EXPORT_CSV_SELECT_LAB_ORDERS_SQL, [
          orgId,
          branchFilter,
          allowedBranchIds,
          rangeFrom,
          rangeTo,
        ]);
        return res.rows;
      }),
    ]);

    const buffer = await buildMultiSheetExcelWorkbook(
      [
        {
          name: 'Ringkasan Cabang',
          headers: [
            'Kode Cabang',
            'Nama Cabang',
            'Pendapatan Terbayar',
            'Biaya Operasional',
            'Margin Bersih',
            'Kunjungan Klinis',
            'Pesanan Toko Online',
            'Order Lab',
          ],
          rows: overview.by_branch.map((b) => [
            b.branch_code,
            b.branch_name,
            Number(b.paid_revenue),
            Number(b.operating_expenses),
            Number(b.net_margin),
            b.encounters_count,
            b.storefront_orders_count,
            b.lab_orders_count,
          ]),
        },
        {
          name: 'Valuasi Stok',
          headers: [
            'Gudang',
            'SKU',
            'Produk',
            'Stok Fisik',
            'Terreservasi',
            'Tersedia Bersih',
            'Harga Jual',
            'Estimasi Nilai Ritel',
          ],
          rows: valuation.map((r) => [
            r.warehouse_name,
            r.sku,
            r.product_name,
            Number(r.quantity_on_hand),
            Number(r.quantity_reserved),
            Number(r.quantity_available),
            Number(r.unit_sell_price),
            Number(r.estimated_retail_value),
          ]),
        },
        {
          name: 'Toko Online',
          headers: [
            'No Pesanan',
            'Pelanggan',
            'Telepon',
            'Status',
            'Metode',
            'Kurir',
            'Ongkir',
            'Total',
            'No Resi',
            'Tanggal',
          ],
          rows: ecommerceRows.map((r) => [
            r.order_number,
            r.customer_name,
            r.customer_phone,
            r.status,
            r.delivery_method,
            r.courier_provider,
            Number(r.shipping_fee ?? 0),
            Number(r.total_amount ?? 0),
            r.tracking_number ?? '',
            r.created_at,
          ]),
        },
        {
          name: 'Laboratorium',
          headers: ['No Order Lab', 'Pasien', 'Panel', 'Prioritas', 'Status', 'Dibuat', 'Verifikasi'],
          rows: labRows.map((r) => [
            r.order_number,
            r.pet_name,
            r.panel_name,
            r.priority,
            r.status,
            r.created_at,
            r.verified_at ?? '',
          ]),
        },
      ],
      { creator: orgMeta.orgName },
    );

    return {
      filename: `${orgMeta.fileSlug}-laporan-lengkap-${stamp}.xlsx`,
      buffer,
    };
  }
}
