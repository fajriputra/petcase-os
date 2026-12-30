'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown, History, Package, Search, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import type {
  StockAdjustmentPreset,
  StockBalanceItem,
  WarehouseItem,
} from '@/components/inventory/inventory.types';
import { StockAdjustmentForm } from '@/components/inventory/stock-adjustment-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';

export function InventoryStockPanel({
  orgId,
  orgSlug,
  branchId,
  canAdjust,
}: {
  orgId: string;
  orgSlug: string;
  branchId?: string | undefined;
  canAdjust: boolean;
}) {
  const isMobile = useIsMobile();
  const searchParams = useSearchParams();
  const branchCode = searchParams.get('branch');
  const branchSuffix = branchCode ? `?branch=${encodeURIComponent(branchCode)}` : '';

  const [balanceSearch, setBalanceSearch] = useState('');
  const [balanceWarehouseId, setBalanceWarehouseId] = useState('');
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustPreset, setAdjustPreset] = useState<StockAdjustmentPreset | null>(null);
  const [adjustSessionKey, setAdjustSessionKey] = useState(0);

  const debouncedBalanceSearch = useDebouncedValue(balanceSearch, 300);
  const balanceFilterKey = `${debouncedBalanceSearch.trim()}|${balanceWarehouseId}`;
  const balancePagination = useServerPagination(10, balanceFilterKey);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'stock-filter'],
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehouseById = useMemo(() => {
    const map = new Map<string, WarehouseItem>();
    for (const w of warehousesQuery.data ?? []) {
      map.set(w.id, w);
    }
    return map;
  }, [warehousesQuery.data]);

  const balancesQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'balances',
      debouncedBalanceSearch.trim(),
      balanceWarehouseId,
      balancePagination.page,
      balancePagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(balancePagination.page),
        page_size: String(balancePagination.pageSize),
      });
      if (debouncedBalanceSearch.trim()) qs.set('q', debouncedBalanceSearch.trim());
      if (balanceWarehouseId) qs.set('warehouse_id', balanceWarehouseId);
      return apiRequest<{ items: StockBalanceItem[] }>(`/inventory/balances?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const rawBalanceItems = extractList<StockBalanceItem>(balancesQuery.data?.data);
  const balanceItems = useMobileAccumulatedRows(rawBalanceItems, {
    page: balancePagination.page,
    filterKey: balanceFilterKey,
    isMobile,
    isPlaceholderData: balancesQuery.isPlaceholderData,
    getKey: (b) => `${b.warehouse_id}:${b.product_variant_id}:${b.batch_id ?? b.batch_number ?? ''}`,
  });
  const balanceMeta = balancePagination.resolveMeta(
    balancesQuery.data?.meta,
    rawBalanceItems.length,
  );

  const openBlankAdjustment = useCallback(() => {
    setAdjustPreset(null);
    setAdjustSessionKey((k) => k + 1);
    setAdjustOpen(true);
  }, []);

  const openRowAdjustment = useCallback((row: StockBalanceItem) => {
    setAdjustPreset({
      warehouseId: row.warehouse_id,
      productVariantId: row.product_variant_id,
      batchId: row.batch_id ?? '',
    });
    setAdjustSessionKey((k) => k + 1);
    setAdjustOpen(true);
  }, []);

  const closeAdjustmentDrawer = useCallback(() => {
    setAdjustOpen(false);
    setAdjustPreset(null);
  }, []);

  const canAdjustRow = useCallback(
    (row: StockBalanceItem): boolean => {
      if (!canAdjust) return false;
      const wh = warehouseById.get(row.warehouse_id);
      if (wh && wh.is_active === false) return false;
      if (!branchId) return true;
      const whBranchId =
        row.warehouse_branch_id !== undefined ? row.warehouse_branch_id : wh?.branch_id;
      if (whBranchId === null) return true; // Gudang pusat
      if (whBranchId === undefined) return !warehousesQuery.isLoading;
      return whBranchId === branchId;
    },
    [canAdjust, warehouseById, branchId, warehousesQuery.isLoading],
  );

  const buildMovementsHref = useCallback(
    (row: StockBalanceItem): string => {
      const qs = new URLSearchParams({
        warehouse_id: row.warehouse_id,
        product_variant_id: row.product_variant_id,
      });
      if (branchCode) qs.set('branch', branchCode);
      return `/org/${orgSlug}/inventory/movements?${qs.toString()}`;
    },
    [orgSlug, branchCode],
  );

  const balanceCols = useMemo<ColumnDef<StockBalanceItem>[]>(
    () => [
      { accessorKey: 'warehouse_name', header: 'Gudang' },
      {
        accessorKey: 'product_name',
        header: 'Produk & Varian',
        cell: ({ row }) => {
          const item = row.original;
          const showVariantName =
            item.variant_name &&
            item.variant_name.trim().toLowerCase() !== item.product_name.trim().toLowerCase();
          return (
            <div className="text-xs">
              <div className="font-medium text-ink">
                {item.product_name}
                {showVariantName ? ` — ${item.variant_name}` : ''}
              </div>
              <div className="font-mono text-[11px] text-ink-mute">{item.variant_sku}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'batch_number',
        header: 'Batch / Exp',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span>
              {row.original.batch_number ?? 'Non-batch'}
              {row.original.expires_at ? ` · ${row.original.expires_at}` : ''}
            </span>
            {row.original.is_recalled && <Badge tone="danger">Recall</Badge>}
          </div>
        ),
      },
      {
        id: 'available_quantity',
        header: 'Tersedia',
        cell: ({ row }) => {
          const onHand = Number(row.original.quantity_on_hand) || 0;
          const reserved = Number(row.original.quantity_reserved ?? '0') || 0;
          const available =
            row.original.available_quantity !== undefined
              ? Number(row.original.available_quantity)
              : Math.max(0, onHand - reserved);
          return (
            <span
              className={`font-mono text-xs font-semibold ${
                available > 0 ? 'text-forest-800' : 'text-ink-mute'
              }`}
            >
              {available} {row.original.base_unit}
            </span>
          );
        },
      },
      {
        accessorKey: 'quantity_reserved',
        header: 'Direservasi',
        cell: ({ row }) => {
          const reserved = Number(row.original.quantity_reserved ?? '0') || 0;
          return (
            <span
              className={`font-mono text-xs ${
                reserved > 0 ? 'font-semibold text-amber-700' : 'text-ink-mute'
              }`}
            >
              {reserved} {row.original.base_unit}
            </span>
          );
        },
      },
      {
        accessorKey: 'quantity_on_hand',
        header: 'Total Fisik',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-ink">
            {Number(row.original.quantity_on_hand) || 0} {row.original.base_unit}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <span className="block text-right">Aksi</span>,
        cell: ({ row }) => {
          const item = row.original;
          const adjustable = canAdjustRow(item);
          return (
            <div className="flex items-center justify-end gap-1.5">
              {adjustable && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => openRowAdjustment(item)}
                >
                  Sesuaikan Stok
                </Button>
              )}
              <Link href={buildMovementsHref(item)}>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconLeft={<History className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Lihat Mutasi
                </Button>
              </Link>
            </div>
          );
        },
      },
    ],
    [canAdjustRow, openRowAdjustment, buildMovementsHref],
  );

  return (
    <Panel
      title={`Saldo Stok (${balanceMeta.totalItems})`}
      description="Pantau saldo stok real-time per gudang, varian, dan nomor batch."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/org/${orgSlug}/inventory/movements${branchSuffix}`}>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<History className="h-4 w-4" aria-hidden="true" />}
            >
              Kartu Mutasi
            </Button>
          </Link>
          {canAdjust && (
            <Button
              type="button"
              size="sm"
              iconLeft={<ArrowUpDown className="h-4 w-4" aria-hidden="true" />}
              onClick={openBlankAdjustment}
            >
              Penyesuaian Stok
            </Button>
          )}
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full flex-1 sm:min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={balanceSearch}
            onChange={(e) => setBalanceSearch(e.target.value)}
            placeholder="Cari produk, SKU, batch, atau gudang…"
            className="pl-9"
          />
        </div>
        <Select
          value={balanceWarehouseId}
          onChange={(e) => setBalanceWarehouseId(e.target.value)}
          options={[
            { value: '', label: 'Semua gudang' },
            ...(warehousesQuery.data ?? []).map((w) => ({
              value: w.id,
              label: `${w.name} (${w.code})`,
            })),
          ]}
          className="w-full sm:w-56"
          aria-label="Filter gudang saldo stok"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <DataTable
          columns={balanceCols}
          data={balanceItems}
          isLoading={balancesQuery.isLoading && balanceItems.length === 0}
          disablePagination
          emptyIcon={<Package className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada saldo stok"
          emptyDescription="Catat saldo awal atau lakukan penerimaan barang (PO → GRN) untuk mulai mengisi stok gudang."
        />
        {balanceItems.length > 0 && (
          <TablePagination
            {...balanceMeta}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={balancePagination.setPage}
            onPageSizeChange={balancePagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: balanceItems.length,
              isLoadingMore: balancesQuery.isFetching && balancePagination.page > 1,
              onLoadMore: () => balancePagination.setPage(balancePagination.page + 1),
            }}
          />
        )}
      </div>

      <Drawer
        open={adjustOpen}
        onClose={() => {
          if (!adjustSubmitting) closeAdjustmentDrawer();
        }}
        size="lg"
        title={adjustPreset ? 'Sesuaikan Stok Produk' : 'Penyesuaian / Saldo Awal Stok'}
        description="Setiap perubahan stok akan tercatat rapi dalam buku besar Kartu Mutasi Stok."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={adjustSubmitting}
              onClick={closeAdjustmentDrawer}
            >
              Batal
            </Button>
            <Button type="submit" form="stock-adjustment-form" loading={adjustSubmitting}>
              Simpan penyesuaian
            </Button>
          </>
        }
      >
        {adjustOpen && (
          <StockAdjustmentForm
            key={adjustSessionKey}
            orgId={orgId}
            orgSlug={orgSlug}
            branchId={branchId}
            initialPreset={adjustPreset}
            embedded
            formId="stock-adjustment-form"
            hideFooter
            onSubmittingChange={setAdjustSubmitting}
            onSuccess={closeAdjustmentDrawer}
            onCancel={closeAdjustmentDrawer}
          />
        )}
      </Drawer>
    </Panel>
  );
}
