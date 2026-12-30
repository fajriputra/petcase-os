'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, History, Pencil, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { STOCK_MOVEMENT_TYPE_LABELS } from './inventory.constants';
import type { StockMovementItem, WarehouseItem } from './inventory.types';
import { isManualReversibleMovement } from './inventory.utils';
import { StockMovementCorrectDrawer } from './stock-movement-correct-drawer';
import { StockMovementsBanner } from './stock-movements-banner';
import { StockMovementsToolbar } from './stock-movements-toolbar';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseUuidParam(raw: string | null): string {
  const trimmed = raw?.trim() ?? '';
  return UUID_REGEX.test(trimmed) ? trimmed : '';
}

export function StockMovementsSection({
  orgId,
  orgSlug,
  branchId,
  warehouses: warehousesProp,
  canAdjust,
}: {
  orgId: string;
  orgSlug?: string;
  branchId?: string | undefined;
  warehouses?: readonly WarehouseItem[];
  canAdjust: boolean;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchCode = searchParams.get('branch');
  const branchSuffix = branchCode ? `?branch=${encodeURIComponent(branchCode)}` : '';

  const urlWarehouseId = parseUuidParam(searchParams.get('warehouse_id'));
  const urlProductVariantId = parseUuidParam(searchParams.get('product_variant_id'));

  const [search, setSearch] = useState('');
  const [warehouseId, setWarehouseId] = useState(urlWarehouseId);
  const [productVariantId, setProductVariantId] = useState(urlProductVariantId);
  const [movementType, setMovementType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    setWarehouseId(urlWarehouseId);
  }, [urlWarehouseId]);

  useEffect(() => {
    setProductVariantId(urlProductVariantId);
  }, [urlProductVariantId]);

  const debouncedSearch = useDebouncedValue(search, 300);
  const filterKey = [
    debouncedSearch.trim(),
    warehouseId,
    productVariantId,
    movementType,
    dateFrom,
    dateTo,
  ].join('|');
  const pagination = useServerPagination(10, filterKey);

  const [correcting, setCorrecting] = useState<StockMovementItem | null>(null);
  const [reversing, setReversing] = useState<StockMovementItem | null>(null);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'movements-lookup'],
    enabled: !warehousesProp,
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehousesList = useMemo(
    () => warehousesProp ?? warehousesQuery.data ?? [],
    [warehousesProp, warehousesQuery.data],
  );

  const warehouseById = useMemo(() => {
    const map = new Map<string, WarehouseItem>();
    for (const w of warehousesList) {
      map.set(w.id, w);
    }
    return map;
  }, [warehousesList]);

  const movementsQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'movements',
      debouncedSearch.trim(),
      warehouseId,
      productVariantId,
      movementType,
      dateFrom,
      dateTo,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (warehouseId) qs.set('warehouse_id', warehouseId);
      if (productVariantId) qs.set('product_variant_id', productVariantId);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (movementType) qs.set('movement_type', movementType);
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      return apiRequest<{ items: StockMovementItem[] }>(`/inventory/movements?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const reverseMutation = useMutation({
    mutationFn: ({ id, whBranchId }: { id: string; whBranchId?: string | null }) =>
      apiRequest(`/inventory/movements/${id}/reverse`, {
        method: 'POST',
        organizationId: orgId,
        branchId: whBranchId === null ? undefined : branchId,
        body: { reason: 'Pembatalan mutasi manual' },
      }),
    onSuccess: () => {
      toast.success('Jurnal pembalik berhasil dicatat dan saldo stok telah disesuaikan.');
      setReversing(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal membatalkan mutasi stok.'));
      setReversing(null);
    },
  });

  const items = extractList<StockMovementItem>(movementsQuery.data?.data);
  const meta = pagination.resolveMeta(movementsQuery.data?.meta, items.length);

  const hasActiveFilters = Boolean(
    search.trim() || warehouseId || productVariantId || movementType || dateFrom || dateTo,
  );

  const activeVariantLabel = useMemo(() => {
    if (!productVariantId) return undefined;
    const matched = items.find((m) => m.product_variant_id === productVariantId);
    if (!matched) return undefined;
    const name = matched.product_name ?? matched.variant_name;
    return `${name} (${matched.variant_sku})`;
  }, [productVariantId, items]);

  const handleClearProductVariant = () => {
    setProductVariantId('');
    if (orgSlug && urlProductVariantId) {
      const qs = new URLSearchParams();
      if (branchCode) qs.set('branch', branchCode);
      if (warehouseId) qs.set('warehouse_id', warehouseId);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      router.replace(`/org/${orgSlug}/inventory/movements${suffix}`, { scroll: false });
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setWarehouseId('');
    setProductVariantId('');
    setMovementType('');
    setDateFrom('');
    setDateTo('');
    if (orgSlug && (urlWarehouseId || urlProductVariantId)) {
      router.replace(`/org/${orgSlug}/inventory/movements${branchSuffix}`, { scroll: false });
    }
  };

  return (
    <>
      <Panel
        title={`Kartu Mutasi Stok (${meta.totalItems})`}
        description="Buku besar pergerakan stok append-only lintas seluruh transaksi gudang."
        actions={
          orgSlug ? (
            <Link href={`/org/${orgSlug}/inventory/stock${branchSuffix}`}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<Boxes className="h-4 w-4" aria-hidden="true" />}
              >
                Saldo Stok
              </Button>
            </Link>
          ) : undefined
        }
      >
        <StockMovementsBanner />

        <StockMovementsToolbar
          search={search}
          onSearchChange={setSearch}
          warehouseId={warehouseId}
          onWarehouseChange={setWarehouseId}
          warehouses={warehousesList}
          movementType={movementType}
          onMovementTypeChange={setMovementType}
          dateFrom={dateFrom}
          onDateFromChange={setDateFrom}
          dateTo={dateTo}
          onDateToChange={setDateTo}
          productVariantId={productVariantId}
          productVariantLabel={activeVariantLabel}
          onClearProductVariant={handleClearProductVariant}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
        />

        {movementsQuery.isLoading && items.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat riwayat mutasi stok…</p>
        ) : movementsQuery.isError ? (
          <ErrorState error={movementsQuery.error} onRetry={() => void movementsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<History className="h-5 w-5" aria-hidden="true" />}
            title={
              hasActiveFilters
                ? 'Tidak ada mutasi stok yang cocok dengan filter'
                : 'Belum ada riwayat mutasi stok'
            }
            description={
              hasActiveFilters
                ? 'Ubah kata kunci pencarian, gudang, jenis mutasi, atau rentang tanggal untuk melihat riwayat lainnya.'
                : 'Setiap penerimaan, penjualan, penyesuaian, atau transfer stok akan tercatat di sini.'
            }
            action={
              hasActiveFilters ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={handleResetFilters}
                >
                  Reset Filter
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-paper/50 text-[11px] uppercase text-ink-mute">
                    <th className="px-3.5 py-2.5">Waktu</th>
                    <th className="px-3.5 py-2.5">Gudang</th>
                    <th className="px-3.5 py-2.5">Produk &amp; Varian</th>
                    <th className="px-3.5 py-2.5">Jenis</th>
                    <th className="px-3.5 py-2.5 text-right">Delta</th>
                    <th className="px-3.5 py-2.5">Alasan / Status</th>
                    {canAdjust && <th className="px-3.5 py-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((m) => {
                    const deltaNum = Number(m.quantity_delta);
                    const isPositive = deltaNum > 0;
                    const isReversalEntry = m.reference_type === 'MOVEMENT_REVERSAL';
                    const wh = warehouseById.get(m.warehouse_id);
                    const belongsToOtherBranch = Boolean(
                      branchId && wh && wh.branch_id !== null && wh.branch_id !== branchId,
                    );
                    const canActInActiveBranch =
                      !belongsToOtherBranch &&
                      (!branchId || Boolean(wh) || !warehousesQuery.isLoading);
                    const isReversible = isManualReversibleMovement(m);
                    const canCorrectOrReverse = canAdjust && isReversible && canActInActiveBranch;

                    return (
                      <tr key={m.id} className={m.is_reversed ? 'bg-paper/40 opacity-75' : ''}>
                        <td className="whitespace-nowrap px-3.5 py-3 text-ink-mute">
                          {formatDateTime(m.occurred_at)}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-ink">{m.warehouse_name}</td>
                        <td className="px-3.5 py-3">
                          <div className="font-medium text-ink">
                            {m.product_name ?? m.variant_name}
                          </div>
                          <div className="font-mono text-[11px] text-ink-mute">
                            {m.variant_sku}
                            {m.batch_number ? ` · Batch ${m.batch_number}` : ''}
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-wrap gap-1">
                            <Badge tone={isReversalEntry ? 'ochre' : 'neutral'}>
                              {isReversalEntry
                                ? 'Pembalik'
                                : (STOCK_MOVEMENT_TYPE_LABELS[m.movement_type] ?? m.movement_type)}
                            </Badge>
                            {m.is_reversed && <Badge tone="neutral">Sudah Dibalik</Badge>}
                          </div>
                        </td>
                        <td
                          className={`whitespace-nowrap px-3.5 py-3 text-right font-mono font-semibold ${
                            isPositive ? 'text-forest-800' : 'text-danger-600'
                          }`}
                        >
                          {isPositive ? `+${deltaNum}` : deltaNum} {m.base_unit ?? ''}
                        </td>
                        <td className="max-w-[240px] px-3.5 py-3 text-ink-soft">
                          <p className="truncate" title={m.reason ?? ''}>
                            {m.reason || '—'}
                          </p>
                        </td>
                        {canAdjust && (
                          <td className="whitespace-nowrap px-3.5 py-3 text-right">
                            {canCorrectOrReverse ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  iconLeft={<Pencil className="h-3 w-3" aria-hidden="true" />}
                                  onClick={() => setCorrecting(m)}
                                >
                                  Koreksi
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  iconLeft={
                                    <RotateCcw
                                      className="h-3 w-3 text-danger-600"
                                      aria-hidden="true"
                                    />
                                  }
                                  onClick={() => setReversing(m)}
                                >
                                  <span className="text-danger-600">Batalkan</span>
                                </Button>
                              </div>
                            ) : isReversible && belongsToOtherBranch ? (
                              <span
                                className="text-[11px] text-ink-mute"
                                title="Mutasi milik gudang cabang lain. Pindah ke cabang terkait untuk mengoreksi atau membatalkan."
                              >
                                Cabang lain
                              </span>
                            ) : (
                              <span className="text-[11px] text-ink-mute">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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

      <StockMovementCorrectDrawer
        open={Boolean(correcting)}
        orgId={orgId}
        branchId={branchId}
        warehouseBranchId={
          correcting ? warehouseById.get(correcting.warehouse_id)?.branch_id : undefined
        }
        movement={correcting}
        onClose={() => setCorrecting(null)}
      />

      <ConfirmDialog
        open={Boolean(reversing)}
        tone="danger"
        title="Batalkan mutasi stok dengan jurnal pembalik?"
        description={
          reversing ? (
            <>
              Buku besar mutasi bersifat <strong>append-only</strong> dan tidak pernah menghapus
              riwayat audit. Sistem akan mencatat satu <strong>entri jurnal pembalik</strong> sebesar{' '}
              <strong className="font-mono">
                {Number(reversing.quantity_delta) > 0
                  ? `-${Number(reversing.quantity_delta)}`
                  : `+${Math.abs(Number(reversing.quantity_delta))}`}
              </strong>{' '}
              untuk <strong>{reversing.product_name ?? reversing.variant_name}</strong> di{' '}
              <strong>{reversing.warehouse_name}</strong> agar saldo kembali seperti semula.
            </>
          ) : null
        }
        confirmLabel="Ya, catat jurnal pembalik"
        loading={reverseMutation.isPending}
        onCancel={() => setReversing(null)}
        onConfirm={() => {
          if (reversing) {
            reverseMutation.mutate({
              id: reversing.id,
              whBranchId: warehouseById.get(reversing.warehouse_id)?.branch_id,
            });
          }
        }}
      />
    </>
  );
}
