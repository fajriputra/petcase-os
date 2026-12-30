'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Clock,
  Filter,
  Info,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { DemandForecastItem, ForecastWarehouseOption } from './intelligence.types';

function formatCleanNumber(raw: string | number, maxFractionDigits = 2): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(num);
}

function getForecastRisk(item: DemandForecastItem): {
  label: 'Kritis' | 'Perlu Restok' | 'Aman';
  tone: 'danger' | 'warn' | 'ok';
} {
  const avgDaily = Number(item.avg_daily_usage);
  const daysOfCover = Number(item.days_of_cover);
  const reorderQty = Number(item.recommended_reorder_qty);
  if (avgDaily > 0 && daysOfCover < item.lead_time_days) {
    return { label: 'Kritis', tone: 'danger' };
  }
  if (reorderQty > 0) {
    return { label: 'Perlu Restok', tone: 'warn' };
  }
  return { label: 'Aman', tone: 'ok' };
}

function parseStrictInt(raw: string, min: number, max: number, label: string): {
  value: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: `${label} wajib diisi.` };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: `${label} harus berupa bilangan bulat.` };
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return { value: null, error: `${label} harus antara ${min} hingga ${max} hari.` };
  }
  return { value: parsed, error: null };
}

const FORMULA_EXPLANATION =
  'Pemakaian/Hari = Total penjualan, dispensing & konsumsi dalam periode histori ÷ Hari Histori (tidak menghitung transfer antar gudang, retur, atau penyusutan). Ketahanan = Stok Kini ÷ Pemakaian/Hari. Rekomendasi PO = Pembulatan ke atas dari [Pemakaian/Hari × (Lead Time + 7 hari stok pengaman) − Stok Kini].';

export function DemandForecastPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [needsReorderOnly, setNeedsReorderOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lookbackDays, setLookbackDays] = useState('30');
  const [leadTimeDays, setLeadTimeDays] = useState('7');
  const [formTouched, setFormTouched] = useState(false);

  useEffect(() => {
    setSearch('');
    setWarehouseId('');
    setNeedsReorderOnly(false);
    setFormOpen(false);
    setConfirmOpen(false);
    setFormTouched(false);
  }, [branchId]);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${warehouseId}|${needsReorderOnly ? '1' : '0'}`;
  const pagination = useServerPagination(10, filterKey);

  const warehousesQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'forecast-warehouses'],
    enabled: Boolean(branchId),
    staleTime: 60_000,
    queryFn: async () =>
      extractList<ForecastWarehouseOption>(
        (
          await apiRequest<ForecastWarehouseOption[]>('/intelligence/forecasts/warehouses', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const forecastQuery = useQuery({
    queryKey: [
      'intelligence',
      orgId,
      branchId,
      'forecasts',
      debouncedSearch.trim(),
      warehouseId,
      needsReorderOnly,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (warehouseId) qs.set('warehouse_id', warehouseId);
      if (needsReorderOnly) qs.set('needs_reorder_only', 'true');
      const res = await apiRequest<DemandForecastItem[]>(
        `/intelligence/forecasts?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return { items: extractList<DemandForecastItem>(res.data), meta: res.meta };
    },
  });

  const lookbackCheck = parseStrictInt(lookbackDays, 7, 180, 'Periode histori');
  const leadTimeCheck = parseStrictInt(leadTimeDays, 1, 60, 'Lead time pemasok');
  const paramsValid = lookbackCheck.value !== null && leadTimeCheck.value !== null;

  const computeMutation = useMutation({
    mutationFn: () => {
      if (lookbackCheck.value === null || leadTimeCheck.value === null) {
        throw new Error('Parameter perhitungan peramalan belum valid.');
      }
      return apiRequest('/intelligence/forecasts/compute', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          lookback_days: lookbackCheck.value,
          lead_time_days: leadTimeCheck.value,
        },
      });
    },
    onSuccess: () => {
      toast.success('Peramalan stok selesai dihitung dari pemakaian aktual cabang.');
      setConfirmOpen(false);
      setFormOpen(false);
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'forecasts'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghitung peramalan stok.')),
  });

  const items = forecastQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(forecastQuery.data?.meta, items.length);

  const warehouseOptions = useMemo(
    () => [
      { value: '', label: 'Semua gudang' },
      ...(warehousesQuery.data ?? []).map((w) => ({
        value: w.id,
        label: `${w.name} (${w.code})`,
      })),
    ],
    [warehousesQuery.data],
  );

  const latestComputed = items[0]?.computed_at ?? null;
  const latestLookback = items[0]?.lookback_days ?? null;
  const latestLeadTime = items[0]?.lead_time_days ?? null;
  const pageCriticalCount = items.filter((f) => getForecastRisk(f).label === 'Kritis').length;
  const pageReorderCount = items.filter((f) => Number(f.recommended_reorder_qty) > 0).length;
  const poHref = `/org/${orgSlug}/inventory/purchase-orders`;

  return (
    <>
      <Panel
        title={`Peramalan Permintaan & Rekomendasi Restok (${meta.totalItems})`}
        description="Analisis kecukupan stok multi-batch teragregasi dari histori penjualan, dispensing, dan konsumsi aktual."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Link
              href={poHref}
              className="touch-press inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Buat PO</span>
            </Link>
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => {
                  setFormTouched(false);
                  setFormOpen(true);
                }}
              >
                Hitung Peramalan
              </Button>
            )}
          </div>
        }
      >
        {/* Pita ringkasan & rumus perhitungan */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-ink-soft">
              <Clock className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              {latestComputed ? (
                <>
                  Terakhir dihitung:{' '}
                  <strong className="font-medium text-ink">
                    {formatDateTime(latestComputed)}
                  </strong>
                  {latestLookback && latestLeadTime ? (
                    <span className="text-ink-mute">
                      {' '}
                      (histori {latestLookback} hr · lead time {latestLeadTime} hr)
                    </span>
                  ) : null}
                </>
              ) : (
                'Belum pernah dihitung untuk cabang ini'
              )}
            </span>
            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {pageCriticalCount > 0 && (
                  <Badge tone="danger">
                    <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                    {pageCriticalCount} Kritis
                  </Badge>
                )}
                {pageReorderCount > 0 && (
                  <Badge tone="warn">{pageReorderCount} Perlu Restok</Badge>
                )}
                {pageCriticalCount === 0 && pageReorderCount === 0 && (
                  <Badge tone="ok">
                    <PackageCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                    Stok Halaman Ini Aman
                  </Badge>
                )}
              </div>
            )}
          </div>
          <div className="inline-flex items-center gap-1 text-forest-800">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <TapInfoPopover
              label="Rumus Peramalan & Stok Pengaman"
              text={FORMULA_EXPLANATION}
              copyable={false}
              className="text-xs font-medium text-forest-800"
            />
          </div>
        </div>

        {/* Baris filter */}
        <div className="mb-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk, SKU, atau gudang…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter gudang"
            value={warehouseId}
            options={warehouseOptions}
            onChange={(e) => setWarehouseId(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setNeedsReorderOnly((v) => !v)}
            className={cn(
              'touch-press inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
              needsReorderOnly
                ? 'border-forest-600 bg-forest-50 text-forest-800'
                : 'border-line-strong bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
            )}
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Perlu Restok Saja</span>
          </button>
        </div>

        {forecastQuery.isError ? (
          <ErrorState error={forecastQuery.error} onRetry={() => void forecastQuery.refetch()} />
        ) : forecastQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada hasil peramalan stok"
            description={
              search || warehouseId || needsReorderOnly
                ? 'Tidak ada SKU yang cocok dengan filter peramalan saat ini.'
                : "Klik 'Hitung Peramalan' untuk menganalisis kecukupan stok seluruh SKU gudang."
            }
          />
        ) : (
          <div className="space-y-3">
            {/* Kartu Mobile */}
            <div className="space-y-2.5 md:hidden">
              {items.map((f) => {
                const risk = getForecastRisk(f);
                const avgDaily = Number(f.avg_daily_usage);
                const reorderQty = Number(f.recommended_reorder_qty);
                return (
                  <div
                    key={f.id}
                    className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{f.product_name ?? '—'}</p>
                        <p className="font-mono text-[11px] text-ink-mute">
                          {f.sku} · {f.warehouse_name}
                        </p>
                      </div>
                      <Badge tone={risk.tone}>{risk.label}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                      <div>
                        <p className="text-[11px] text-ink-mute">Stok Kini</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatCleanNumber(f.current_stock)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Pemakaian / Hari</p>
                        <p className="font-mono font-semibold text-ink">
                          {avgDaily > 0 ? formatCleanNumber(avgDaily) : 'Tidak ada pemakaian'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Ketahanan Stok</p>
                        <p className="font-mono font-semibold text-ink">
                          {avgDaily > 0
                            ? `${formatCleanNumber(f.days_of_cover, 1)} hari`
                            : 'Tidak ada pemakaian'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Rekomendasi PO</p>
                        <p className="font-mono font-bold text-forest-800">
                          {reorderQty > 0 ? formatCleanNumber(reorderQty, 0) : '0'}
                        </p>
                      </div>
                    </div>
                    {reorderQty > 0 && (
                      <div className="border-t border-line/70 pt-2">
                        <Link
                          href={poHref}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Buat PO Restok</span>
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tabel Desktop */}
            <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-paper/45 text-xs uppercase text-ink-mute">
                    <th className="px-4 py-2.5">Produk / SKU</th>
                    <th className="px-4 py-2.5">Status Risiko</th>
                    <th className="px-4 py-2.5 text-right">Stok Kini</th>
                    <th className="px-4 py-2.5 text-right">Pemakaian/Hari</th>
                    <th className="px-4 py-2.5 text-right">Ketahanan</th>
                    <th className="px-4 py-2.5 text-right">Rekomendasi PO</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 bg-white">
                  {items.map((f) => {
                    const risk = getForecastRisk(f);
                    const avgDaily = Number(f.avg_daily_usage);
                    const reorderQty = Number(f.recommended_reorder_qty);
                    return (
                      <tr key={f.id} className="hover:bg-paper/25">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-ink">{f.product_name ?? '—'}</p>
                          <p className="font-mono text-xs text-ink-mute">
                            {f.sku} · {f.warehouse_name}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone={risk.tone}>{risk.label}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {formatCleanNumber(f.current_stock)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-soft">
                          {avgDaily > 0 ? (
                            formatCleanNumber(avgDaily)
                          ) : (
                            <span className="font-sans text-xs text-ink-mute">
                              Tidak ada pemakaian
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {avgDaily > 0 ? (
                            `${formatCleanNumber(f.days_of_cover, 1)} hr`
                          ) : (
                            <span className="font-sans text-xs text-ink-mute">
                              Tidak ada pemakaian
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-forest-800">
                          {reorderQty > 0 ? formatCleanNumber(reorderQty, 0) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {reorderQty > 0 ? (
                            <Link
                              href={poHref}
                              className="inline-flex items-center gap-1 rounded-md border border-forest-200 bg-forest-50 px-2.5 py-1 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-100"
                            >
                              <ShoppingCart className="h-3 w-3" aria-hidden="true" />
                              <span>Buat PO</span>
                            </Link>
                          ) : (
                            <span className="text-xs text-ink-mute">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <Drawer
        open={formOpen}
        onClose={() => !computeMutation.isPending && setFormOpen(false)}
        size="md"
        title="Hitung Ulang Peramalan Permintaan Stok"
        description="Analisis kecukupan stok seluruh SKU aktif gudang berdasarkan penjualan, dispensing, dan konsumsi."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={computeMutation.isPending}
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={computeMutation.isPending}
              iconLeft={<RefreshCw className="h-4 w-4" />}
              onClick={() => {
                setFormTouched(true);
                if (!paramsValid) return;
                setConfirmOpen(true);
              }}
            >
              Lanjut Konfirmasi
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field
            label="Periode Histori Pemakaian (Hari)"
            htmlFor="fc-lookback"
            required
            hint="Rentang diperbolehkan: 7 hingga 180 hari."
            error={formTouched ? (lookbackCheck.error ?? undefined) : undefined}
          >
            <Input
              id="fc-lookback"
              type="number"
              min={7}
              max={180}
              step={1}
              hasError={formTouched && Boolean(lookbackCheck.error)}
              value={lookbackDays}
              onChange={(e) => setLookbackDays(e.target.value)}
              placeholder="30"
            />
          </Field>
          <Field
            label="Lead Time Pengiriman Pemasok (Hari)"
            htmlFor="fc-lead"
            required
            hint="Rentang diperbolehkan: 1 hingga 60 hari (+ otomatis 7 hari stok pengaman)."
            error={formTouched ? (leadTimeCheck.error ?? undefined) : undefined}
          >
            <Input
              id="fc-lead"
              type="number"
              min={1}
              max={60}
              step={1}
              hasError={formTouched && Boolean(leadTimeCheck.error)}
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(e.target.value)}
              placeholder="7"
            />
          </Field>
          <div className="rounded-xl border border-line bg-paper/45 p-3 text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">Catatan Perhitungan</p>
            <p className="mt-1">
              Saldo multi-batch pada gudang yang sama akan dijumlahkan terlebih dahulu. Mutasi
              non-konsumsi seperti transfer antar gudang, retur, penyesuaian, dan penyusutan
              otomatis dikecualikan.
            </p>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmOpen}
        title="Hitung ulang peramalan stok cabang?"
        description={
          <>
            Data peramalan stok sebelumnya pada cabang aktif akan diperbarui menggunakan histori{' '}
            <strong>{lookbackCheck.value ?? '—'} hari</strong> dan lead time{' '}
            <strong>{leadTimeCheck.value ?? '—'} hari</strong>.
          </>
        }
        confirmLabel="Ya, Hitung Sekarang"
        loading={computeMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => computeMutation.mutate()}
      />
    </>
  );
}
