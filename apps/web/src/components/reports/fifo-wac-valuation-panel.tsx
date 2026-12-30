'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Layers, Search } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import type {
  FifoWacValuationPanelProps,
  FifoWacValuationResponse,
  FifoWacValuationSummary,
  ReportWarehouseOption,
} from './reports.types';
import {
  formatQuantity,
  formatVariantDisplayName,
  toFiniteNumber,
} from './reports.utils';

const EMPTY_SUMMARY: FifoWacValuationSummary = {
  total_fifo_value: '0.0000',
  total_legacy_estimated_value: '0.0000',
  grand_total_value: '0.0000',
  total_active_layers: 0,
};

export function FifoWacValuationPanel({
  orgId,
  currencyCode = 'IDR',
}: FifoWacValuationPanelProps) {
  const [search, setSearch] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${warehouseId}`;
  const pagination = useServerPagination(10, filterKey);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'reports-fifo-wac-filter'],
    staleTime: 60_000,
    queryFn: async () =>
      extractList<ReportWarehouseOption>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const query = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'valuation-fifo-wac',
      debouncedSearch.trim(),
      warehouseId,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (warehouseId) qs.set('warehouse_id', warehouseId);
      return apiRequest<FifoWacValuationResponse>(
        `/inventory/valuation-fifo-wac?${qs.toString()}`,
        { organizationId: orgId },
      );
    },
  });

  const payload = query.data?.data;
  const items = payload?.items ?? [];
  const summary = payload?.summary ?? EMPTY_SUMMARY;
  const meta = pagination.resolveMeta(query.data?.meta, items.length);
  const warehouses = (warehousesQuery.data ?? []).filter((w) => w.is_active !== false);

  return (
    <div className="space-y-6">
      {query.isLoading && !payload ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !query.isError ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total Nilai Lapisan FIFO
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-ink sm:text-2xl">
              {formatMoney(summary.total_fifo_value ?? '0', currencyCode)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">Dari penerimaan ber-HPP aktif</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Estimasi Stok Awal / Non-Layer
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-ink sm:text-2xl">
              {formatMoney(summary.total_legacy_estimated_value ?? '0', currencyCode)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">Stok fisik tanpa lapisan biaya</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total Valuasi HPP Persediaan
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-forest-800 sm:text-2xl">
              {formatMoney(summary.grand_total_value ?? '0', currencyCode)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">FIFO + estimasi stok non-layer</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Jumlah Layer Aktif
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-ink sm:text-2xl">
              {toFiniteNumber(summary.total_active_layers).toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs text-ink-mute">{meta.totalItems} varian/gudang dinilai</p>
          </div>
        </div>
      ) : null}

      <Panel
        title={`Valuasi Biaya Persediaan Akuntansi (FIFO & WAC) (${meta.totalItems})`}
        description="Dihitung langsung dari lapisan biaya penerimaan stok (InventoryCostLayer) beserta estimasi stok awal/non-layer."
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full flex-1 sm:min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari gudang, produk, varian, SKU…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            options={[
              { value: '', label: 'Semua gudang' },
              ...warehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              })),
            ]}
            className="w-full sm:w-60"
            aria-label="Filter gudang valuasi FIFO/WAC"
          />
        </div>

        {query.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada lapisan biaya FIFO/WAC"
            description="Lapisan biaya terbentuk otomatis setiap kali penerimaan stok atau GRN dicatat dengan harga pokok."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5 md:hidden">
              {items.map((row) => {
                const displayName = formatVariantDisplayName(row.product_name, row.variant_name);
                const sku = row.variant_sku || '—';
                const warehouseName = row.warehouse_name || '—';
                const baseUnit = row.base_unit?.trim() || '';
                const unlayeredQty = toFiniteNumber(row.legacy_unlayered_qty);
                const legacyValue = toFiniteNumber(row.legacy_estimated_value);
                return (
                  <div
                    key={`${row.warehouse_id}-${row.product_variant_id}`}
                    className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{displayName}</p>
                      <p className="font-mono text-[11px] text-ink-mute">
                        {sku} · {warehouseName}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                      <div>
                        <p className="text-[11px] text-ink-mute">Stok Fisik</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatQuantity(row.stock_on_hand_qty)}
                          {baseUnit ? ` ${baseUnit}` : ''}
                        </p>
                        {unlayeredQty > 0 && (
                          <p className="mt-0.5 text-[10px] text-ink-mute">
                            Layer: {formatQuantity(row.layer_remaining_qty)} · Non-layer:{' '}
                            {formatQuantity(row.legacy_unlayered_qty)}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Layer Aktif</p>
                        <p className="font-mono font-semibold text-ink">
                          {toFiniteNumber(row.active_layers_count)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Harga WAC</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatMoney(row.wac_unit_cost ?? '0', currencyCode)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Nilai FIFO</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatMoney(row.fifo_total_value ?? '0', currencyCode)}
                        </p>
                      </div>
                      <div className="col-span-2 border-t border-line/60 pt-2">
                        <p className="text-[11px] text-ink-mute">Total Estimasi Valuasi HPP</p>
                        <p className="font-mono text-sm font-bold text-forest-800">
                          {formatMoney(row.total_estimated_value ?? '0', currencyCode)}
                        </p>
                        {legacyValue > 0 && (
                          <p className="mt-0.5 text-[10px] text-ink-mute">
                            Termasuk {formatMoney(row.legacy_estimated_value ?? '0', currencyCode)}{' '}
                            estimasi non-layer
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-ink-mute">
                    <th className="px-4 py-2">SKU / Produk</th>
                    <th className="px-4 py-2">Gudang</th>
                    <th className="px-4 py-2 text-right">Stok Fisik</th>
                    <th className="px-4 py-2 text-right">Harga WAC</th>
                    <th className="px-4 py-2 text-right">Nilai FIFO</th>
                    <th className="px-4 py-2 text-right">Total Valuasi</th>
                    <th className="px-4 py-2 text-right">Layer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {items.map((row) => {
                    const displayName = formatVariantDisplayName(
                      row.product_name,
                      row.variant_name,
                    );
                    const sku = row.variant_sku || '—';
                    const warehouseName = row.warehouse_name || '—';
                    const baseUnit = row.base_unit?.trim() || '';
                    const unlayeredQty = toFiniteNumber(row.legacy_unlayered_qty);
                    const legacyValue = toFiniteNumber(row.legacy_estimated_value);
                    return (
                      <tr key={`${row.warehouse_id}-${row.product_variant_id}`}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-ink">{displayName}</p>
                          <p className="font-mono text-xs text-ink-mute">{sku}</p>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-ink-soft">{warehouseName}</td>
                        <td className="px-4 py-2.5 text-right">
                          <p className="font-mono text-xs font-medium text-ink">
                            {formatQuantity(row.stock_on_hand_qty)}
                            {baseUnit ? ` ${baseUnit}` : ''}
                          </p>
                          {unlayeredQty > 0 && (
                            <p className="mt-0.5 font-mono text-[11px] text-ink-mute">
                              Layer: {formatQuantity(row.layer_remaining_qty)} · Non-layer:{' '}
                              {formatQuantity(row.legacy_unlayered_qty)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          {formatMoney(row.wac_unit_cost ?? '0', currencyCode)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          {formatMoney(row.fifo_total_value ?? '0', currencyCode)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <p className="font-mono text-xs font-semibold text-forest-800">
                            {formatMoney(row.total_estimated_value ?? '0', currencyCode)}
                          </p>
                          {legacyValue > 0 && (
                            <p className="mt-0.5 font-mono text-[11px] text-ink-mute">
                              +{formatMoney(row.legacy_estimated_value ?? '0', currencyCode)}{' '}
                              non-layer
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          {toFiniteNumber(row.active_layers_count)}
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
    </div>
  );
}
