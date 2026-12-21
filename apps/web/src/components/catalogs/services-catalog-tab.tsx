'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatCurrencyString } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { SERVICE_CATEGORY_LABELS } from './catalogs.constants';
import type { ServiceCatalogRow } from './catalogs.types';

interface ServicesCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

export function ServicesCatalogTab({ orgId, orgSlug, canManage }: ServicesCatalogTabProps) {
  const queryClient = useQueryClient();
  const [pendingToggle, setPendingToggle] = useState<ServiceCatalogRow | null>(null);

  const query = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-services'),
    queryFn: async () =>
      (await apiRequest<ServiceCatalogRow[]>('/catalogs/services', { organizationId: orgId })).data,
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ServiceCatalogRow) =>
      apiRequest(`/catalogs/services/${row.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !row.is_active },
      }),
    onSuccess: () => {
      setPendingToggle(null);
      toast.success('Status layanan diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-services'),
      });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui layanan.'));
    },
  });

  const columns = useMemo<ColumnDef<ServiceCatalogRow, unknown>[]>(() => {
    const cols: ColumnDef<ServiceCatalogRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama layanan',
        cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span>,
      },
      {
        accessorKey: 'category',
        header: 'Kategori',
        cell: ({ getValue }) => (
          <Badge>{SERVICE_CATEGORY_LABELS[String(getValue())] ?? String(getValue())}</Badge>
        ),
      },
      {
        accessorKey: 'duration_minutes',
        header: 'Durasi',
        cell: ({ getValue }) => (
          <span className="font-mono text-xs tabular-nums">{String(getValue())} mnt</span>
        ),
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
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
    ];
    if (canManage) {
      cols.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              if (row.original.is_active) {
                setPendingToggle(row.original);
              } else {
                toggleMutation.mutate(row.original);
              }
            }}
          >
            {row.original.is_active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        ),
      });
    }
    return cols;
  }, [canManage, toggleMutation]);

  return (
    <>
      <Panel
        title="Katalog layanan"
        description="Dipakai pada penjadwalan janji temu, grooming, vaksinasi, dan kasir."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/catalogs/new/service`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah layanan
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
            searchPlaceholder="Cari kode atau nama layanan…"
            emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada layanan"
            emptyDescription="Tambahkan layanan seperti Konsultasi Umum, Vaksin Rabies, atau Grooming Lengkap."
            emptyAction={
              canManage ? (
                <Link
                  href={`/org/${orgSlug}/settings/catalogs/new/service`}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah layanan pertama
                </Link>
              ) : undefined
            }
          />
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        tone="danger"
        title="Nonaktifkan layanan ini?"
        description={`Layanan "${pendingToggle?.name ?? ''}" tidak akan muncul untuk pemesanan baru, tetapi riwayat kunjungan dan faktur lama tetap utuh.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMutation.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMutation.mutate(pendingToggle)}
      />
    </>
  );
}
