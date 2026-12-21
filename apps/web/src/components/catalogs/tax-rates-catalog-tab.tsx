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
import type { TaxRateRow } from './catalogs.types';

interface TaxRatesCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

export function TaxRatesCatalogTab({ orgId, orgSlug, canManage }: TaxRatesCatalogTabProps) {
  const query = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-tax-rates'),
    queryFn: async () =>
      (await apiRequest<TaxRateRow[]>('/catalogs/tax-rates', { organizationId: orgId })).data,
    retry: false,
  });

  const columns = useMemo<ColumnDef<TaxRateRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama pajak',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'rate_percent',
        header: 'Tarif',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {Number(row.original.rate_percent).toString()}%{' '}
            {row.original.is_inclusive ? '(inklusif)' : '(eksklusif)'}
          </span>
        ),
      },
      {
        accessorKey: 'effective_from',
        header: 'Berlaku sejak',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">
            {row.original.effective_from}
            {row.original.effective_until ? ` s/d ${row.original.effective_until}` : ''}
          </span>
        ),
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

  return (
    <Panel
      title="Tarif pajak bertanggal efektif"
      description="Tarif pajak lama tetap tersimpan agar riwayat faktur sebelumnya selalu akurat."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/settings/catalogs/new/tax-rate`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah tarif pajak
          </Link>
        ) : undefined
      }
      flush
    >
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={query.data ?? []}
          isLoading={query.isLoading}
          searchable
          searchPlaceholder="Cari kode atau nama pajak…"
          emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada tarif pajak"
        />
      )}
    </Panel>
  );
}
