'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Calendar, Download, FileSpreadsheet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, refreshSession } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import { formatMoney } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { FifoWacValuationPanel } from './fifo-wac-valuation-panel';
import { InventoryValuationPanel } from './inventory-valuation-panel';
import {
  REPORT_EXPORT_DATASETS,
  REPORTS_DATE_PRESETS,
  type ReportsSectionId,
} from './reports.constants';
import type {
  ReportBranchOption,
  ReportExportDataset,
  ReportsDatePresetId,
  ReportsOverviewPayload,
} from './reports.types';
import {
  buildReportsFilterQueryString,
  extractDownloadFilename,
  getReportsDatePresetRange,
} from './reports.utils';

export function ReportsPageContent({
  orgId,
  branchId: branchIdProp,
  orgSlug: orgSlugProp,
  branches: branchesProp,
  canExport,
  canReadFifoWac = false,
  currencyCode = 'IDR',
  section = 'overview',
}: {
  orgId: string;
  branchId?: string;
  orgSlug?: string;
  branches?: ReportBranchOption[];
  canExport: boolean;
  canReadFifoWac?: boolean;
  currencyCode?: string;
  section?: ReportsSectionId;
}) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [downloading, setDownloading] = useState<ReportExportDataset | 'xlsx' | null>(null);
  const [activePreset, setActivePreset] = useState<ReportsDatePresetId>('30d');
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>(() =>
    getReportsDatePresetRange('30d'),
  );
  const [selectedBranchId, setSelectedBranchId] = useState('');

  const cachedOrg = queryClient
    .getQueryData<MyOrganizationSummary[]>(['me', 'organizations'])
    ?.find((o) => o.organization_id === orgId);
  const activeBranches = (branchesProp ?? cachedOrg?.branches ?? []).filter((b) => b.is_active);
  const queryBranchCode = searchParams.get('branch');
  const resolvedHeaderBranchId =
    selectedBranchId ||
    branchIdProp ||
    (cachedOrg
      ? (cachedOrg.branches.find((b) => b.code === queryBranchCode) ?? cachedOrg.branches[0])?.id
      : undefined);
  const resolvedOrgSlug = (orgSlugProp || cachedOrg?.slug || 'organisasi').replace(
    /[^a-z0-9_-]/gi,
    '-',
  );

  const invalidRange = Boolean(dateRange.from && dateRange.to && dateRange.from > dateRange.to);

  const overviewQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, selectedBranchId || null, 'reports-overview'),
      dateRange.from,
      dateRange.to,
    ],
    enabled: section === 'overview' && !invalidRange,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = buildReportsFilterQueryString({
        from: dateRange.from,
        to: dateRange.to,
        branchId: selectedBranchId || undefined,
      });
      const suffix = qs ? `?${qs}` : '';
      return (
        await apiRequest<ReportsOverviewPayload>(`/reports/overview${suffix}`, {
          organizationId: orgId,
        })
      ).data;
    },
  });

  if (section === 'valuation') {
    return (
      <InventoryValuationPanel
        orgId={orgId}
        currencyCode={currencyCode}
        branches={activeBranches}
      />
    );
  }

  if (section === 'fifo-wac') {
    if (!canReadFifoWac) {
      return (
        <Alert tone="info">
          Valuasi HPP (FIFO/WAC) memerlukan modul Inventaris aktif dan izin{' '}
          <code>inventory.stock.read</code>.
        </Alert>
      );
    }
    return <FifoWacValuationPanel orgId={orgId} currencyCode={currencyCode} />;
  }

  function applyPreset(preset: Exclude<ReportsDatePresetId, 'custom'>) {
    setDateRange(getReportsDatePresetRange(preset));
    setActivePreset(preset);
  }

  async function fetchAuthenticatedReport(url: string): Promise<Response> {
    const headers: Record<string, string> = { 'X-Organization-Id': orgId };
    if (resolvedHeaderBranchId) {
      headers['X-Branch-Id'] = resolvedHeaderBranchId;
    }
    let res = await fetch(url, { credentials: 'include', headers });
    if (res.status === 401 && (await refreshSession())) {
      res = await fetch(url, { credentials: 'include', headers });
    }
    return res;
  }

  async function handleExportXlsx() {
    if (invalidRange) {
      toast.error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    try {
      setDownloading('xlsx');
      const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
      const qs = buildReportsFilterQueryString({
        from: dateRange.from,
        to: dateRange.to,
        branchId: selectedBranchId || undefined,
      });
      const res = await fetchAuthenticatedReport(
        `${base}/reports/export-xlsx${qs ? `?${qs}` : ''}`,
      );
      if (!res.ok) {
        throw new Error('Gagal mengunduh buku kerja Excel.');
      }
      const filename = extractDownloadFilename(
        res.headers.get('Content-Disposition'),
        `${resolvedOrgSlug}-laporan-lengkap.xlsx`,
      );
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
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
    if (invalidRange) {
      toast.error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    try {
      setDownloading(dataset);
      const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
      const qs = buildReportsFilterQueryString({
        dataset,
        from: dateRange.from,
        to: dateRange.to,
        branchId: selectedBranchId || undefined,
      });
      const res = await fetchAuthenticatedReport(`${base}/reports/export?${qs}`);
      if (!res.ok) {
        throw new Error('Gagal mengunduh berkas laporan.');
      }
      const filename = extractDownloadFilename(
        res.headers.get('Content-Disposition'),
        `${resolvedOrgSlug}-laporan-${dataset}.csv`,
      );
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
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

  const periodLabel =
    REPORTS_DATE_PRESETS.find((preset) => preset.id === activePreset)?.label ?? 'Periode Terpilih';

  const filterBar = (
    <div className="space-y-3.5 rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(23,33,29,0.04)]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Periode BI
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {REPORTS_DATE_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-forest-700 text-white'
                      : 'border border-line bg-paper/60 text-ink-soft hover:bg-paper-deep hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="bi-report-from" className="text-xs text-ink-mute">
              Dari
            </label>
            <Input
              id="bi-report-from"
              type="date"
              value={dateRange.from}
              onChange={(e) => {
                setDateRange((prev) => ({ ...prev, from: e.target.value }));
                setActivePreset('custom');
              }}
              className="h-9 w-40"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="bi-report-to" className="text-xs text-ink-mute">
              Sampai
            </label>
            <Input
              id="bi-report-to"
              type="date"
              value={dateRange.to}
              onChange={(e) => {
                setDateRange((prev) => ({ ...prev, to: e.target.value }));
                setActivePreset('custom');
              }}
              className="h-9 w-40"
            />
          </div>
          {activeBranches.length > 1 && (
            <Select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              options={[
                { value: '', label: 'Semua cabang' },
                ...activeBranches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                })),
              ]}
              className="w-full sm:w-52"
              aria-label="Filter cabang ringkasan BI"
            />
          )}
        </div>
      </div>

      {invalidRange && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-danger-500/30 bg-danger-50 px-3 py-2 text-xs text-danger-700"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Tanggal akhir tidak boleh lebih awal dari tanggal mulai.</span>
        </div>
      )}
    </div>
  );

  if (overviewQuery.isLoading && !overviewQuery.data) {
    return (
      <div className="space-y-4">
        {filterBar}
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <div className="space-y-4">
        {filterBar}
        {!invalidRange && (
          <ErrorState error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />
        )}
      </div>
    );
  }

  const ov = overviewQuery.data;

  return (
    <div className="space-y-6">
      {filterBar}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Pendapatan Terbayar ({periodLabel})
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-forest-800">
            {formatMoney(ov.totals.paid_revenue, ov.currency_code)}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            {ov.totals.invoices_count} faktur aktif (bersih setelah kredit/refund)
          </p>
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
            Nilai: {formatMoney(ov.totals.storefront_revenue, ov.currency_code)} · Sudah tercakup di
            pendapatan faktur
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
          description="Unduh buku kerja Excel native multi-sheet (Ringkasan, Per Cabang, Penjualan, dan Valuasi Stok) atau CSV per dataset sesuai filter aktif."
        >
          <div className="flex flex-wrap gap-2.5">
            <Button
              size="sm"
              variant="primary"
              iconLeft={<FileSpreadsheet className="h-3.5 w-3.5" />}
              loading={downloading === 'xlsx'}
              disabled={invalidRange}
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
                disabled={invalidRange}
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
        description="Agregasi pendapatan bersih, biaya, kunjungan klinis, toko online, dan order laboratorium per cabang aktif."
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
    </div>
  );
}
