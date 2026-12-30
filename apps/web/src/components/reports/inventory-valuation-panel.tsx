'use client';

import type { ResponseMeta } from '@petcare/types';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Search } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import type {
  InventoryValuationItem,
  InventoryValuationPanelProps,
  InventoryValuationSummary,
} from './reports.types';
import { formatFixedQuantity, toFiniteNumber } from './reports.utils';

type ValuationResponseMeta = ResponseMeta & {
  summary?: InventoryValuationSummary;
};

function deriveFallbackSummary(
  items: readonly InventoryValuationItem[],
  totalItems: number,
): InventoryValuationSummary {
  let totalOnHand = 0;
  let totalReserved = 0;
  let totalAvailable = 0;
  let totalRetail = 0;
  for (const row of items) {
    totalOnHand += toFiniteNumber(row.quantity_on_hand);
    totalReserved += toFiniteNumber(row.quantity_reserved);
    totalAvailable += toFiniteNumber(row.quantity_available);
    totalRetail += toFiniteNumber(row.estimated_retail_value);
  }
  return {
    total_sku_count: totalItems,
    total_quantity_on_hand: totalOnHand.toFixed(4),
    total_quantity_reserved: totalReserved.toFixed(4),
    total_quantity_available: totalAvailable.toFixed(4),
    total_retail_value: totalRetail.toFixed(4),
  };
}

export function InventoryValuationPanel({
  orgId,
  currencyCode = 'IDR',
  branches: branchesProp,
}: InventoryValuationPanelProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${selectedBranchId}`;
  const pagination = useServerPagination(10, filterKey);

  const cachedOrg = queryClient
    .getQueryData<MyOrganizationSummary[]>(['me', 'organizations'])
    ?.find((o) => o.organization_id === orgId);
  const activeBranches = (branchesProp ?? cachedOrg?.branches ?? []).filter((b) => b.is_active);

  const valuationQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, selectedBranchId || null, 'reports-inventory-valuation'),
      debouncedSearch.trim(),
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
      if (selectedBranchId) qs.set('branch_id', selectedBranchId);
      const res = await apiRequest<InventoryValuationItem[]>(
        `/reports/inventory-valuation?${qs.toString()}`,
        { organizationId: orgId },
      );
      const metaWithSummary = res.meta as ValuationResponseMeta;
      return {
        items: extractList<InventoryValuationItem>(res.data),
        meta: metaWithSummary,
        summary: metaWithSummary.summary,
      };
    },
  });

  const items = valuationQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(valuationQuery.data?.meta, items.length);
  const summary =
    valuationQuery.data?.summary ?? deriveFallbackSummary(items, meta.totalItems);

  return (
    <div className="space-y-6">
      {valuationQuery.isLoading && !valuationQuery.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !valuationQuery.isError ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total SKU / Varian Gudang
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-ink sm:text-2xl">
              {toFiniteNumber(summary.total_sku_count).toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs text-ink-mute">Pada filter aktif</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total Stok Fisik
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-ink sm:text-2xl">
              {formatFixedQuantity(summary.total_quantity_on_hand)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">
              Tersedia bersih: {formatFixedQuantity(summary.total_quantity_available)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total Terreservasi
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-warn-600 sm:text-2xl">
              {formatFixedQuantity(summary.total_quantity_reserved)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">Reservasi aktif belum kedaluwarsa</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Total Nilai Ritel
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-forest-800 sm:text-2xl">
              {formatMoney(summary.total_retail_value ?? '0', currencyCode)}
            </p>
            <p className="mt-1 text-xs text-ink-mute">Estimasi berdasarkan harga jual aktif</p>
          </div>
        </div>
      ) : null}

      <Panel
        title={`Valuasi Stok Ritel & Reservasi Aktif (${meta.totalItems})`}
        description="Ringkasan stok fisik, kuantitas terreservasi (pesanan online/bedah), stok tersedia bersih, dan estimasi nilai ritel."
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
              placeholder="Cari gudang, produk, SKU…"
              className="h-9 pl-9"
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
              className="w-full sm:w-60"
              aria-label="Filter cabang valuasi stok ritel"
            />
          )}
        </div>

        {valuationQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : valuationQuery.isError ? (
          <ErrorState error={valuationQuery.error} onRetry={() => void valuationQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada saldo stok untuk dinilai"
            description="Lakukan penerimaan barang atau penyesuaian saldo awal di modul Inventaris."
            compact
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5 md:hidden">
              {items.map((row) => {
                const unitSuffix = row.base_unit?.trim() ? ` ${row.base_unit.trim()}` : '';
                return (
                  <div
                    key={`${row.warehouse_id}-${row.product_variant_id}`}
                    className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{row.product_name || '—'}</p>
                      <p className="font-mono text-[11px] text-ink-mute">
                        {row.sku || '—'} · {row.warehouse_name || '—'}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                      <div>
                        <p className="text-[11px] text-ink-mute">Stok Fisik</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatFixedQuantity(row.quantity_on_hand)}
                          {unitSuffix}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Terreservasi</p>
                        <p className="font-mono font-semibold text-warn-600">
                          {formatFixedQuantity(row.quantity_reserved)}
                          {unitSuffix}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Tersedia Bersih</p>
                        <p className="font-mono font-semibold text-forest-800">
                          {formatFixedQuantity(row.quantity_available)}
                          {unitSuffix}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Harga Jual</p>
                        <p className="font-mono font-semibold text-ink">
                          {formatMoney(row.unit_sell_price ?? '0', currencyCode)}
                        </p>
                      </div>
                      <div className="col-span-2 border-t border-line/60 pt-2">
                        <p className="text-[11px] text-ink-mute">Estimasi Nilai Ritel</p>
                        <p className="font-mono text-sm font-bold text-ink">
                          {formatMoney(row.estimated_retail_value ?? '0', currencyCode)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-line text-xs text-ink-mute">
                  <tr>
                    <th className="py-2 pr-3">Gudang</th>
                    <th className="py-2 pr-3">Produk</th>
                    <th className="py-2 pr-3 text-right">Fisik</th>
                    <th className="py-2 pr-3 text-right">Terreservasi</th>
                    <th className="py-2 pr-3 text-right">Tersedia Bersih</th>
                    <th className="py-2 pr-3 text-right">Harga Jual</th>
                    <th className="py-2 text-right">Nilai Ritel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((row) => {
                    const unitSuffix = row.base_unit?.trim() ? ` ${row.base_unit.trim()}` : '';
                    return (
                      <tr key={`${row.warehouse_id}-${row.product_variant_id}`}>
                        <td className="py-2.5 pr-3 text-xs text-ink-soft">
                          {row.warehouse_name || '—'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-ink">{row.product_name || '—'}</p>
                          <p className="font-mono text-[11px] text-ink-mute">{row.sku || '—'}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs">
                          {formatFixedQuantity(row.quantity_on_hand)}
                          {unitSuffix}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs text-warn-600">
                          {formatFixedQuantity(row.quantity_reserved)}
                          {unitSuffix}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold text-forest-800">
                          {formatFixedQuantity(row.quantity_available)}
                          {unitSuffix}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs">
                          {formatMoney(row.unit_sell_price ?? '0', currencyCode)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs font-semibold text-ink">
                          {formatMoney(row.estimated_retail_value ?? '0', currencyCode)}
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
