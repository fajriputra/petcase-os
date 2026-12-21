'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import { RESOURCE_TYPE_LABELS } from './catalogs.constants';
import type { ResourceRow } from './catalogs.types';

interface ResourcesCatalogTabProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}

export function ResourcesCatalogTab({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: ResourcesCatalogTabProps) {
  const query = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
    queryFn: async () =>
      (
        await apiRequest<ResourceRow[]>('/catalogs/resources', {
          organizationId: orgId,
          branchId,
        })
      ).data,
    enabled: Boolean(branchId),
    retry: false,
  });

  const columns = useMemo<ColumnDef<ResourceRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama sumber daya',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'type',
        header: 'Tipe',
        cell: ({ getValue }) => (
          <Badge tone="forest">
            {RESOURCE_TYPE_LABELS[String(getValue())] ?? String(getValue())}
          </Badge>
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

  if (!branchId) {
    return (
      <Alert tone="warn">Pilih cabang aktif pada bilah atas untuk mengelola sumber daya.</Alert>
    );
  }

  return (
    <Panel
      title="Sumber daya cabang aktif"
      description="Ruang periksa, ruang operasi, meja grooming, peralatan, atau tenaga medis yang dapat dijadwalkan."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/settings/catalogs/new/resource`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah sumber daya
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
          searchPlaceholder="Cari kode atau nama sumber daya…"
          emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada sumber daya di cabang ini"
          emptyDescription="Tambahkan ruang periksa, dokter, atau meja grooming agar jadwal tidak bertabrakan."
        />
      )}
    </Panel>
  );
}
