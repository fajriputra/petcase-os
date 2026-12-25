'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import { formatMoney } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { REPORT_EXPORT_DATASETS } from './reports.constants';
import type {
  InventoryValuationItem,
  ReportExportDataset,
  ReportsOverviewPayload,
} from './reports.types';

export function ReportsPageContent({ orgId, canExport }: { orgId: string; canExport: boolean }) {
  const [downloading, setDownloading] = useState<ReportExportDataset | 'xlsx' | null>(null);

  const overviewQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'reports-overview'),
    queryFn: async () =>
      (await apiRequest<ReportsOverviewPayload>('/reports/overview', { organizationId: orgId }))
        .data,
  });

  const valuationQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'reports-inventory-valuation'),
    queryFn: async () =>
      (
        await apiRequest<InventoryValuationItem[]>('/reports/inventory-valuation', {
          organizationId: orgId,
        })
      ).data,
  });

  async function handleExportXlsx() {
    try {
      setDownloading('xlsx');
      const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
      const res = await fetch(`${base}/reports/export-xlsx`, {
        credentials: 'include',
        headers: { 'X-Organization-Id': orgId },
      });
      if (!res.ok) {
        throw new Error('Gagal mengunduh buku kerja Excel.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pawsnora-laporan-lengkap.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Berkas Excel (.xlsx) multi-sheet berhasil diunduh.');
    } catch {
      toast.error('Gagal mengekspor laporan Excel.');
    } finally {
      setDownloading(null);
    }
  }

  async function handleExport(dataset: ReportExportDataset) {
    try {
      setDownloading(dataset);
      const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
      const res = await fetch(`${base}/reports/export?dataset=${dataset}`, {
        credentials: 'include',
        headers: { 'X-Organization-Id': orgId },
      });
      if (!res.ok) {
        throw new Error('Gagal mengunduh berkas laporan.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pawsnora-laporan-${dataset}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Berkas CSV siap dibuka di Microsoft Excel.');
    } catch {
      toast.error('Gagal mengekspor laporan.');
    } finally {
      setDownloading(null);
    }
  }

  if (overviewQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (overviewQuery.isError || !overviewQuery.data) {
    return <ErrorState error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />;
  }

  const ov = overviewQuery.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Pendapatan Terbayar (30 Hari)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-forest-800">
            {formatMoney(ov.totals.paid_revenue, ov.currency_code)}
          </p>
          <p className="mt-1 text-xs text-ink-mute">{ov.totals.invoices_count} faktur tercatat</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Biaya Operasional
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink">
            {formatMoney(ov.totals.operating_expenses, ov.currency_code)}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            Margin bersih: {formatMoney(ov.totals.net_margin, ov.currency_code)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Pesanan Toko Online
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink">
            {ov.totals.storefront_orders_count}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            Nilai: {formatMoney(ov.totals.storefront_revenue, ov.currency_code)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Klinis, Lab & Reservasi
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink">
            {ov.totals.encounters_count} / {ov.totals.lab_orders_count}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            {ov.totals.active_reservations_count} reservasi stok aktif
          </p>
        </div>
      </div>

      {canExport && (
        <Panel
          title="Ekspor Laporan (Excel .xlsx & CSV)"
          description="Unduh buku kerja Excel native multi-sheet (Ringkasan, Per Cabang, Penjualan, dan Valuasi Stok) atau CSV per dataset."
        >
          <div className="flex flex-wrap gap-2.5">
            <Button
              size="sm"
              variant="primary"
              iconLeft={<FileSpreadsheet className="h-3.5 w-3.5" />}
              loading={downloading === 'xlsx'}
              onClick={() => void handleExportXlsx()}
            >
              Unduh Excel (.xlsx) Lengkap (4 Sheet)
            </Button>
            {REPORT_EXPORT_DATASETS.map((item) => (
              <Button
                key={item.dataset}
                size="sm"
                variant="secondary"
                iconLeft={<Download className="h-3.5 w-3.5" />}
                loading={downloading === item.dataset}
                onClick={() => void handleExport(item.dataset)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </Panel>
      )}

      <Panel
        title="Perbandingan Performa Multi-Cabang"
        description="Agregasi pendapatan, biaya, kunjungan klinis, toko online, dan order laboratorium per cabang aktif."
      >
        {ov.by_branch.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada data cabang"
            description="Tambahkan cabang aktif untuk melihat perbandingan performa lintas cabang."
            compact
          />
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {ov.by_branch.map((b) => (
                <div
                  key={b.branch_id}
                  className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{b.branch_name}</p>
                    <span className="font-mono text-[11px] text-ink-mute">{b.branch_code}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                    <div>
                      <p className="text-[11px] text-ink-mute">Pendapatan</p>
                      <p className="font-mono font-semibold text-ink">
                        {formatMoney(b.paid_revenue, ov.currency_code)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-mute">Biaya</p>
                      <p className="font-mono font-semibold text-ink">
                        {formatMoney(b.operating_expenses, ov.currency_code)}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[11px] text-ink-mute">Margin Bersih</p>
                      <p className="font-mono text-sm font-bold text-forest-800">
                        {formatMoney(b.net_margin, ov.currency_code)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-line/70 pt-2 text-[11px] text-ink-soft">
                    <span>Klinis: {b.encounters_count}</span>
                    <span>· Toko Online: {b.storefront_orders_count}</span>
                    <span>· Lab: {b.lab_orders_count}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-ink-mute">
                  <tr>
                    <th className="py-2.5 pr-4">Cabang</th>
                    <th className="py-2.5 pr-4 text-right">Pendapatan</th>
                    <th className="py-2.5 pr-4 text-right">Biaya</th>
                    <th className="py-2.5 pr-4 text-right">Margin</th>
                    <th className="py-2.5 pr-4 text-right">Klinis</th>
                    <th className="py-2.5 pr-4 text-right">Toko Online</th>
                    <th className="py-2.5 text-right">Lab</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {ov.by_branch.map((b) => (
                    <tr key={b.branch_id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink">{b.branch_name}</p>
                        <p className="font-mono text-xs text-ink-mute">{b.branch_code}</p>
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs">
                        {formatMoney(b.paid_revenue, ov.currency_code)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs">
                        {formatMoney(b.operating_expenses, ov.currency_code)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs font-semibold text-forest-800">
                        {formatMoney(b.net_margin, ov.currency_code)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs">
                        {b.encounters_count}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs">
                        {b.storefront_orders_count}
                      </td>
                      <td className="py-3 text-right font-mono text-xs">{b.lab_orders_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Panel
        title="Valuasi Stok & Reservasi Aktif"
        description="Ringkasan stok fisik, kuantitas terreservasi (pesanan online/bedah), stok tersedia bersih, dan estimasi nilai ritel."
      >
        {valuationQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : (valuationQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada saldo stok untuk dinilai"
            description="Lakukan penerimaan barang atau penyesuaian saldo awal di modul Inventaris."
            compact
          />
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {(valuationQuery.data ?? []).map((row) => (
                <div
                  key={`${row.warehouse_id}-${row.product_variant_id}`}
                  className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">{row.product_name}</p>
                    <p className="font-mono text-[11px] text-ink-mute">
                      {row.sku} · {row.warehouse_name}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                    <div>
                      <p className="text-[11px] text-ink-mute">Stok Fisik</p>
                      <p className="font-mono font-semibold text-ink">
                        {Number(row.quantity_on_hand).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-mute">Terreservasi</p>
                      <p className="font-mono font-semibold text-warn-600">
                        {Number(row.quantity_reserved).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-mute">Tersedia Bersih</p>
                      <p className="font-mono font-semibold text-forest-800">
                        {Number(row.quantity_available).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-ink-mute">Nilai Ritel</p>
                      <p className="font-mono font-bold text-ink">
                        {formatMoney(row.estimated_retail_value, ov.currency_code)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-ink-mute">
                  <tr>
                    <th className="py-2 pr-3">Gudang</th>
                    <th className="py-2 pr-3">Produk</th>
                    <th className="py-2 pr-3 text-right">Fisik</th>
                    <th className="py-2 pr-3 text-right">Terreservasi</th>
                    <th className="py-2 pr-3 text-right">Tersedia Bersih</th>
                    <th className="py-2 text-right">Nilai Ritel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(valuationQuery.data ?? []).map((row) => (
                    <tr key={`${row.warehouse_id}-${row.product_variant_id}`}>
                      <td className="py-2.5 pr-3 text-xs text-ink-soft">{row.warehouse_name}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-ink">{row.product_name}</p>
                        <p className="font-mono text-[11px] text-ink-mute">{row.sku}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs">
                        {Number(row.quantity_on_hand).toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs text-warn-600">
                        {Number(row.quantity_reserved).toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold text-forest-800">
                        {Number(row.quantity_available).toFixed(2)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs">
                        {formatMoney(row.estimated_retail_value, ov.currency_code)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
