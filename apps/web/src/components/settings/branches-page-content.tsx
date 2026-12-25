'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, Plus, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import type { BranchRow } from '@/components/branches/branches.types';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';

export function BranchesPageContent({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const branchesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'branches'),
    queryFn: async () =>
      (await apiRequest<BranchRow[]>('/branches', { organizationId: orgId })).data,
    retry: false,
  });

  const columns = useMemo<ColumnDef<BranchRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama cabang',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.is_primary && <Badge tone="forest">Cabang Utama</Badge>}
          </div>
        ),
      },
      {
        accessorKey: 'is_24_hours',
        header: 'Operasional',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">24 Jam</Badge> : <Badge>Reguler</Badge>,
      },
      {
        accessorKey: 'is_emergency_ready',
        header: 'Layanan darurat',
        cell: ({ getValue }) =>
          getValue() ? (
            <Badge tone="warn">Siap IGD</Badge>
          ) : (
            <span className="text-ink-mute">—</span>
          ),
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/settings/branches/${row.original.id}/edit`}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            {canManage ? 'Kelola' : 'Lihat jam'}
          </Link>
        ),
      },
    ],
    [canManage, orgSlug],
  );

  return (
    <Panel
      title="Daftar cabang"
      description="Pilih cabang untuk melihat atau memperbarui profil serta jam operasional 7 hari."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/settings/branches/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah cabang
          </Link>
        ) : undefined
      }
      flush
    >
      {branchesQuery.isError ? (
        <ErrorState error={branchesQuery.error} onRetry={() => void branchesQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={branchesQuery.data ?? []}
          isLoading={branchesQuery.isLoading}
          searchable
          searchPlaceholder="Cari kode atau nama cabang…"
          emptyIcon={<Building2 className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada cabang"
          emptyDescription="Tambahkan cabang fisik pertama untuk mulai mengatur jam operasional dan staf."
          emptyAction={
            canManage ? (
              <Link
                href={`/org/${orgSlug}/settings/branches/new`}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah cabang pertama
              </Link>
            ) : undefined
          }
        />
      )}
    </Panel>
  );
}
