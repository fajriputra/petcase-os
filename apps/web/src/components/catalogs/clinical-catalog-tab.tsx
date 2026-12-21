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
import { formatCurrencyString } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import type { DiagnosisCatalogRow, ProcedureCatalogRow } from './catalogs.types';

interface ClinicalCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

export function ClinicalCatalogTab({ orgId, orgSlug, canManage }: ClinicalCatalogTabProps) {
  const diagQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-diagnoses'),
    queryFn: async () =>
      (await apiRequest<DiagnosisCatalogRow[]>('/catalogs/diagnoses', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const procQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-procedures'),
    queryFn: async () =>
      (await apiRequest<ProcedureCatalogRow[]>('/catalogs/procedures', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const diagCols = useMemo<ColumnDef<DiagnosisCatalogRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-xs">{row.original.code}</span>
            {row.original.code_system && (
              <span className="ml-1.5 text-[11px] text-ink-mute">{row.original.code_system}</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'display_name',
        header: 'Nama diagnosis',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'is_global',
        header: 'Sumber',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">Standar global</Badge> : <Badge>Kustom</Badge>,
      },
    ],
    [],
  );

  const procCols = useMemo<ColumnDef<ProcedureCatalogRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama prosedur',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'default_price',
        header: 'Tarif standar',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {formatCurrencyString(row.original.default_price, row.original.currency_code)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <Panel
        title="Katalog diagnosis (global + kustom)"
        description="Daftar istilah diagnosis yang tersedia saat dokter menyusun catatan pemeriksaan."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/catalogs/new/diagnosis`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah diagnosis
            </Link>
          ) : undefined
        }
        flush
      >
        {diagQuery.isError ? (
          <ErrorState error={diagQuery.error} onRetry={() => void diagQuery.refetch()} />
        ) : (
          <DataTable
            columns={diagCols}
            data={diagQuery.data ?? []}
            isLoading={diagQuery.isLoading}
            searchable
            searchPlaceholder="Cari kode atau nama diagnosis…"
            emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada katalog diagnosis"
          />
        )}
      </Panel>

      <Panel
        title="Katalog prosedur tindakan"
        description="Tindakan medis terstandar beserta tarif awal."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/catalogs/new/procedure`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah prosedur
            </Link>
          ) : undefined
        }
        flush
      >
        {procQuery.isError ? (
          <ErrorState error={procQuery.error} onRetry={() => void procQuery.refetch()} />
        ) : (
          <DataTable
            columns={procCols}
            data={procQuery.data ?? []}
            isLoading={procQuery.isLoading}
            searchable
            searchPlaceholder="Cari prosedur…"
            emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada katalog prosedur"
          />
        )}
      </Panel>
    </div>
  );
}
