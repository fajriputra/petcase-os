'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import type { ProductCategoryRow, UnitOfMeasureRow } from './catalogs.types';

interface InventoryCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

export function InventoryCatalogTab({ orgId, orgSlug, canManage }: InventoryCatalogTabProps) {
  const catQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-product-categories'),
    queryFn: async () =>
      (
        await apiRequest<ProductCategoryRow[]>('/catalogs/product-categories', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  const uomQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-uoms'),
    queryFn: async () =>
      (
        await apiRequest<UnitOfMeasureRow[]>('/catalogs/units-of-measure', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  const catCols = useMemo<ColumnDef<ProductCategoryRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama kategori',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
    ],
    [],
  );

  const uomCols = useMemo<ColumnDef<UnitOfMeasureRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama satuan',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'is_fractional',
        header: 'Pecahan desimal',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">Ya (desimal)</Badge> : <Badge>Bilangan bulat</Badge>,
      },
    ],
    [],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Kategori produk"
        description="Pengelompokan makanan, obat, aksesori, dan barang habis pakai."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/catalogs/new/category`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah kategori
            </Link>
          ) : undefined
        }
        flush
      >
        {catQuery.isError ? (
          <ErrorState error={catQuery.error} onRetry={() => void catQuery.refetch()} />
        ) : (
          <DataTable
            columns={catCols}
            data={catQuery.data ?? []}
            isLoading={catQuery.isLoading}
            searchable
            searchPlaceholder="Cari kategori…"
            emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada kategori produk"
          />
        )}
      </Panel>

      <Panel
        title="Satuan ukuran"
        description="Contoh: PCS, BOX, TAB, ML, VIAL, KG."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/catalogs/new/uom`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah satuan
            </Link>
          ) : undefined
        }
        flush
      >
        {uomQuery.isError ? (
          <ErrorState error={uomQuery.error} onRetry={() => void uomQuery.refetch()} />
        ) : (
          <DataTable
            columns={uomCols}
            data={uomQuery.data ?? []}
            isLoading={uomQuery.isLoading}
            searchable
            searchPlaceholder="Cari satuan…"
            emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada satuan ukuran"
          />
        )}
      </Panel>
    </div>
  );
}
