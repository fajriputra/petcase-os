'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown, Package, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { INVENTORY_TABS, PRODUCT_KIND_OPTIONS } from '@/components/inventory/inventory.constants';
import type {
  ProductItem,
  StockBalanceItem,
  WarehouseItem,
} from '@/components/inventory/inventory.types';
import { ProcurementTab } from '@/components/inventory/procurement-tab';
import { StockCountTab } from '@/components/inventory/stock-count-tab';
import { StockReservationsTab } from '@/components/inventory/stock-reservations-tab';
import { StockTransfersTab } from '@/components/inventory/stock-transfers-tab';
import { WarehousesTab } from '@/components/inventory/warehouses-tab';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';

export function InventoryPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const {
    visibleTabs,
    activeTab: tab,
    setActiveTab: setTab,
  } = useAuthorizedTabs(INVENTORY_TABS, can, hasEntitlement);

  const isMobile = useIsMobile();
  const [productSearch, setProductSearch] = useState('');
  const [productKind, setProductKind] = useState('');
  const debouncedProductSearch = useDebouncedValue(productSearch, 300);
  const productFilterKey = `${debouncedProductSearch}|${productKind}`;
  const productPagination = useServerPagination(10, productFilterKey);
  const [balanceSearch, setBalanceSearch] = useState('');
  const [balanceWarehouseId, setBalanceWarehouseId] = useState('');
  const debouncedBalanceSearch = useDebouncedValue(balanceSearch, 300);
  const balanceFilterKey = `${debouncedBalanceSearch.trim()}|${balanceWarehouseId}`;
  const balancePagination = useServerPagination(10, balanceFilterKey);

  const productsQuery = useQuery({
    queryKey: [
      'products',
      orgId,
      debouncedProductSearch,
      productKind,
      productPagination.page,
      productPagination.pageSize,
    ],
    enabled: tab === 'products',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(productPagination.page),
        page_size: String(productPagination.pageSize),
      });
      if (debouncedProductSearch.trim()) qs.set('q', debouncedProductSearch.trim());
      if (productKind) qs.set('kind', productKind);
      return apiRequest<{ items: ProductItem[] }>(`/products?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const rawProductItems = productsQuery.data?.data.items ?? [];
  const productItems = useMobileAccumulatedRows(rawProductItems, {
    page: productPagination.page,
    filterKey: productFilterKey,
    isMobile,
    isPlaceholderData: productsQuery.isPlaceholderData,
    getKey: (p) => p.id,
  });
  const productMeta = productPagination.resolveMeta(
    productsQuery.data?.meta,
    rawProductItems.length,
  );

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses'],
    enabled: tab === 'opname' || tab === 'stock',
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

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
    enabled: tab === 'stock',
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

  const rawBalanceItems = balancesQuery.data?.data.items ?? [];
  const balanceItems = useMobileAccumulatedRows(rawBalanceItems, {
    page: balancePagination.page,
    filterKey: balanceFilterKey,
    isMobile,
    isPlaceholderData: balancesQuery.isPlaceholderData,
    getKey: (b) => `${b.warehouse_id}:${b.product_variant_id}:${b.batch_number ?? ''}`,
  });
  const balanceMeta = balancePagination.resolveMeta(
    balancesQuery.data?.meta,
    rawBalanceItems.length,
  );

  const productCols = useMemo<ColumnDef<ProductItem>[]>(
    () => [
      {
        accessorKey: 'sku',
        header: 'SKU',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Produk',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <ProductThumbnail
              imageUrl={row.original.image_url}
              alt={row.original.name}
              className="h-10 w-10 shrink-0"
              iconClassName="h-4 w-4"
            />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: 'kind',
        header: 'Jenis',
        cell: ({ row }) => <Badge tone="neutral">{formatEnumLabel(row.original.kind)}</Badge>,
      },
      {
        id: 'price',
        header: 'Harga dasar',
        cell: ({ row }) => {
          const first = row.original.variants[0];
          return first ? formatMoney(first.sell_price, first.currency_code) : '—';
        },
      },
      {
        id: 'tracking',
        header: 'Pelacakan',
        cell: ({ row }) => (
          <div className="flex gap-1">
            {row.original.track_batch && <Badge tone="forest">Batch</Badge>}
            {row.original.track_expiry && <Badge tone="ochre">Lacak Kedaluwarsa</Badge>}
          </div>
        ),
      },
    ],
    [],
  );

  const balanceCols = useMemo<ColumnDef<StockBalanceItem>[]>(
    () => [
      { accessorKey: 'warehouse_name', header: 'Gudang' },
      {
        accessorKey: 'product_name',
        header: 'Produk & Varian',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">{row.original.product_name}</div>
            <div className="text-ink-mute">{row.original.variant_sku}</div>
          </div>
        ),
      },
      {
        accessorKey: 'batch_number',
        header: 'Batch / Exp',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.batch_number ?? 'Non-batch'}
            {row.original.expires_at ? ` · ${row.original.expires_at}` : ''}
          </span>
        ),
      },
      {
        accessorKey: 'quantity_on_hand',
        header: 'Saldo tersedia',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-forest-800">
            {Number(row.original.quantity_on_hand)} {row.original.base_unit}
          </span>
        ),
      },
    ],
    [],
  );

  if (!tab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabBar tabs={visibleTabs} activeTab={tab} onChange={setTab} />

        <div className="flex shrink-0 flex-wrap gap-2">
          {tab === 'products' && can('inventory.catalog.manage') && (
            <Link
              href={`/org/${orgSlug}/inventory/products/new`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah produk
            </Link>
          )}
          {tab === 'stock' && can('inventory.movement.adjust') && (
            <Link
              href={`/org/${orgSlug}/inventory/adjustments/new`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              Penyesuaian stok
            </Link>
          )}
        </div>
      </div>

      {tab === 'products' && (
        <Panel>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative w-full flex-1 sm:min-w-[220px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Cari nama produk atau SKU…"
                className="pl-9"
              />
            </div>
            <Select
              value={productKind}
              onChange={(e) => setProductKind(e.target.value)}
              options={[{ value: '', label: 'Semua jenis produk' }, ...PRODUCT_KIND_OPTIONS]}
              className="w-full sm:w-52"
              aria-label="Filter jenis produk"
            />
          </div>

          {productsQuery.isLoading && productItems.length === 0 ? (
            <Skeleton className="h-44 w-full" />
          ) : productsQuery.isError ? (
            <ErrorState error={productsQuery.error} onRetry={() => void productsQuery.refetch()} />
          ) : productItems.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title={
                debouncedProductSearch.trim() || productKind
                  ? 'Produk tidak ditemukan'
                  : 'Belum ada produk'
              }
              description={
                debouncedProductSearch.trim() || productKind
                  ? 'Coba ubah kata kunci pencarian atau filter jenis produk.'
                  : 'Tambahkan produk ritel, obat hewan, atau bahan habis pakai.'
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <DataTable
                  columns={productCols}
                  data={productItems}
                  disablePagination
                  searchable={false}
                />
                <TablePagination
                  currentPage={productMeta.currentPage}
                  totalPages={productMeta.totalPages}
                  totalItems={productMeta.totalItems}
                  pageSize={productMeta.pageSize}
                  pageSizeOptions={[10, 25, 50]}
                  onPageChange={productPagination.setPage}
                  onPageSizeChange={productPagination.setPageSize}
                  mobileInfinite={{
                    enabled: true,
                    loadedCount: productItems.length,
                    isLoadingMore: productsQuery.isFetching && productPagination.page > 1,
                    onLoadMore: () => productPagination.setPage(productPagination.page + 1),
                  }}
                />
              </div>
            </div>
          )}
        </Panel>
      )}

      {tab === 'stock' && (
        <Panel>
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
              emptyDescription="Catat saldo awal atau lakukan penerimaan barang untuk mulai mengisi stok gudang."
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
        </Panel>
      )}

      {tab === 'warehouses' && (
        <WarehousesTab
          orgId={orgId}
          branchId={branchId}
          canManage={can('inventory.warehouse.manage')}
        />
      )}

      {tab === 'transfers' && (
        <StockTransfersTab orgId={orgId} canManage={can('inventory.transfer.manage')} />
      )}

      {tab === 'reservations' && (
        <StockReservationsTab
          orgId={orgId}
          branchId={branchId}
          canAdjust={can('inventory.movement.adjust')}
        />
      )}

      {tab === 'opname' && (
        <StockCountTab
          orgId={orgId}
          branchId={branchId}
          warehouses={warehousesQuery.data ?? []}
          canExecute={can('inventory.count.execute')}
          canApprove={can('inventory.count.approve')}
        />
      )}

      {tab === 'procurement' && (
        <ProcurementTab
          orgId={orgId}
          branchId={branchId}
          canManageSuppliers={can('procurement.supplier.manage')}
          canApprovePo={can('procurement.po.approve')}
        />
      )}
    </div>
  );
}
