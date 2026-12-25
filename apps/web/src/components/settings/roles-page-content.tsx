'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Copy, Eye, Lock, Pencil, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { countEffectiveRolePermissions } from '@/components/settings/role-permissions-matrix.utils';
import type { RoleRow } from '@/components/settings/settings.types';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';

export function RolesPageContent({
  orgId,
  orgSlug,
  entityLabel,
  canManage,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  entityLabel: string;
  canManage: boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const entityLower = entityLabel.toLowerCase();

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => (await apiRequest<RoleRow[]>('/roles', { organizationId: orgId })).data,
    retry: false,
  });

  const columns = useMemo<ColumnDef<RoleRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nama peran',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink">{row.original.name}</p>
            <p className="font-mono text-xs text-ink-mute">{row.original.code}</p>
          </div>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Ringkasan tanggung jawab',
        cell: ({ getValue }) => (
          <span className="text-sm text-ink-soft">{String(getValue() ?? '—')}</span>
        ),
      },
      {
        accessorKey: 'is_system',
        header: 'Sifat',
        cell: ({ row }) => {
          const isLockedOwner = row.original.is_system && row.original.code === 'ORG_OWNER';
          if (isLockedOwner) {
            return (
              <Badge tone="forest">
                <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                Pemilik (terkunci)
              </Badge>
            );
          }
          if (row.original.is_system) {
            return <Badge tone="neutral">Bawaan (dapat diedit)</Badge>;
          }
          return <Badge tone="forest">Kustom</Badge>;
        },
      },
      {
        id: 'perm_count',
        header: 'Hak akses',
        cell: ({ row }) => {
          const stats = countEffectiveRolePermissions(
            row.original.permission_codes,
            hasEntitlement,
          );
          return (
            <div className="space-y-0.5">
              <span className="font-mono text-xs tabular-nums text-ink-soft">
                {stats.activeCount} izin aktif
              </span>
              {stats.hiddenByPlanCount > 0 && (
                <p className="text-[11px] text-ink-mute">
                  +{stats.hiddenByPlanCount} di luar paket
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const isLockedOwner = row.original.is_system && row.original.code === 'ORG_OWNER';
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/org/${orgSlug}/settings/roles/${row.original.id}`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Lihat Detail
              </Link>
              {canManage && !isLockedOwner && (
                <Link
                  href={`/org/${orgSlug}/settings/roles/${row.original.id}/edit`}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/30 bg-forest-50 px-2.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-100"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Link>
              )}
              {canManage && (
                <Link
                  href={`/org/${orgSlug}/settings/roles/new?cloneFrom=${row.original.id}`}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink-soft transition-colors hover:bg-paper hover:text-ink"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Duplikat
                </Link>
              )}
            </div>
          );
        },
      },
    ],
    [canManage, hasEntitlement, orgSlug],
  );

  return (
    <div className="space-y-6">
      <Alert tone="info">
        Peran <strong>Pemilik Bisnis</strong> terlindungi permanen agar akses penuh Anda tetap aman.
        Seluruh peran bawaan lainnya serta peran kustom dapat langsung Anda{' '}
        <strong>edit hingga level Tab</strong> khusus untuk bisnis ini tanpa memengaruhi bisnis
        lain.
      </Alert>

      <Panel
        title={`Katalog peran ${entityLower}`}
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/roles/new`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Buat peran kustom
            </Link>
          ) : undefined
        }
        flush
      >
        {rolesQuery.isError ? (
          <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
        ) : (
          <DataTable
            columns={columns}
            data={rolesQuery.data ?? []}
            isLoading={rolesQuery.isLoading}
            searchable
            searchPlaceholder="Cari nama atau kode peran…"
            emptyIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada peran"
          />
        )}
      </Panel>
    </div>
  );
}
