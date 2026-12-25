'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown, Package, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { INVENTORY_TABS } from '@/components/inventory/inventory.constants';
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
import { Badge } from '@/components/ui/badge';
import { Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';

export function InventoryPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  const {
    visibleTabs,
    activeTab: tab,
    setActiveTab: setTab,
  } = useAuthorizedTabs(INVENTORY_TABS, can);

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    enabled: tab === 'products',
    queryFn: async () =>
      (await apiRequest<{ items: ProductItem[] }>('/products', { organizationId: orgId })).data
        .items,
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses'],
    enabled: tab === 'opname',
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

  const balancesQuery = useQuery({
    queryKey: ['inventory', orgId, 'balances'],
    enabled: tab === 'stock',
    queryFn: async () =>
      (
        await apiRequest<{ items: StockBalanceItem[] }>('/inventory/balances', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const productCols = useMemo<ColumnDef<ProductItem>[]>(
    () => [
      {
        accessorKey: 'sku',
        header: 'SKU',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku}</span>,
      },
      { accessorKey: 'name', header: 'Produk' },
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
        <Panel flush>
          <DataTable
            columns={productCols}
            data={productsQuery.data ?? []}
            isLoading={productsQuery.isLoading}
            emptyIcon={<Package className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada produk"
            emptyDescription="Tambahkan produk ritel, obat hewan, atau bahan habis pakai."
          />
        </Panel>
      )}

      {tab === 'stock' && (
        <Panel flush>
          <DataTable
            columns={balanceCols}
            data={balancesQuery.data ?? []}
            isLoading={balancesQuery.isLoading}
            emptyIcon={<Package className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada saldo stok"
            emptyDescription="Catat saldo awal atau lakukan penerimaan barang untuk mulai mengisi stok gudang."
          />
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
