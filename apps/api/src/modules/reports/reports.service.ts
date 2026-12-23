import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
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
} from './reports.queries';
import type {
  BranchPerformanceRow,
  GetOverviewQueryRow,
  InventoryValuationRow,
  ReportExportDataset,
  ReportsOverviewView,
} from './reports.types';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(
    auth: AuthContext,
    query: { from?: string; to?: string; branch_id?: string },
  ): Promise<ReportsOverviewView> {
    const orgId = requireOrgContext(auth);
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const rangeFrom = query.from ? new Date(query.from).toISOString() : defaultFrom.toISOString();
    const rangeTo = query.to ? new Date(query.to).toISOString() : now.toISOString();
    const branchFilter = query.branch_id?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const orgRes = await client.query<GetOverviewQueryRow>(SELECT_ORG_CURRENCY_SQL, [orgId]);
      const totalsRes = await client.query<ReportsOverviewView['totals']>(
        SELECT_REPORTS_TOTALS_SQL,
        [orgId, branchFilter, rangeFrom, rangeTo],
      );
      const branchRes = await client.query<BranchPerformanceRow>(SELECT_REPORTS_BY_BRANCH_SQL, [
        orgId,
        rangeFrom,
        rangeTo,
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

  async getInventoryValuation(
    auth: AuthContext,
    branchId?: string,
  ): Promise<InventoryValuationRow[]> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<InventoryValuationRow>(SELECT_INVENTORY_VALUATION_SQL, [
        orgId,
        branchId?.trim() || null,
      ]);
      return res.rows;
    });
  }

  async exportCsv(
    auth: AuthContext,
    dataset: ReportExportDataset,
    query: { from?: string; to?: string; branch_id?: string },
  ): Promise<{ filename: string; content: string }> {
    const orgId = requireOrgContext(auth);
    const stamp = new Date().toISOString().slice(0, 10);

    if (dataset === 'inventory') {
      const rows = await this.getInventoryValuation(auth, query.branch_id);
      return {
        filename: `pawsnora-valuasi-stok-${stamp}.csv`,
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
          query.branch_id?.trim() || null,
        ]);
        return res.rows;
      });
      return {
        filename: `pawsnora-laboratorium-${stamp}.csv`,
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
          [orgId, query.branch_id?.trim() || null],
        );
        return res.rows;
      });
      return {
        filename: `pawsnora-toko-online-${stamp}.csv`,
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
      filename: `pawsnora-ringkasan-cabang-${stamp}.csv`,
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
    const stamp = new Date().toISOString().slice(0, 10);
    const [overview, valuation, ecommerceRows, labRows] = await Promise.all([
      this.getOverview(auth, query),
      this.getInventoryValuation(auth, query.branch_id),
      this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(
          EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL,
          [orgId, query.branch_id?.trim() || null],
        );
        return res.rows;
      }),
      this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<Record<string, unknown>>(EXPORT_CSV_SELECT_LAB_ORDERS_SQL, [
          orgId,
          query.branch_id?.trim() || null,
        ]);
        return res.rows;
      }),
    ]);

    const buffer = await buildMultiSheetExcelWorkbook([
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
    ]);

    return {
      filename: `pawsnora-laporan-lengkap-${stamp}.xlsx`,
      buffer,
    };
  }
}
