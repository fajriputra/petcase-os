'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatCurrencyString } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  SERVICE_CATEGORY_LABELS,
  SERVICE_CATEGORY_OPTIONS,
  SERVICE_CATEGORY_TONES,
} from './catalogs.constants';
import type { ServiceCatalogRow } from './catalogs.types';
import { ServiceCreateForm } from './service-create-form';

const SERVICE_FORM_ID = 'catalog-service-drawer-form';

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Semua status' },
  { value: 'ACTIVE', label: 'Aktif saja' },
  { value: 'INACTIVE', label: 'Nonaktif saja' },
] as const;

interface ServicesCatalogTabProps {
  orgId: string;
  orgSlug: string;
  currencyCode?: string;
  canManage: boolean;
}

export function ServicesCatalogTab({
  orgId,
  orgSlug,
  currencyCode = 'IDR',
  canManage,
}: ServicesCatalogTabProps) {
  const queryClient = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCatalogRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<ServiceCatalogRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ServiceCatalogRow | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${categoryFilter}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: ServiceCatalogRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-services'),
      debouncedSearch.trim(),
      categoryFilter,
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      if (statusFilter === 'ACTIVE') qs.set('is_active', 'true');
      if (statusFilter === 'INACTIVE') qs.set('is_active', 'false');
      const res = await apiRequest<ServiceCatalogRow[]>(`/catalogs/services?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<ServiceCatalogRow>(res.data), meta: res.meta };
    },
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

  const deleteMutation = useMutation({
    mutationFn: (row: ServiceCatalogRow) =>
      apiRequest(`/catalogs/services/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Layanan berhasil dihapus dari katalog.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-services'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus layanan.'));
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
        cell: ({ getValue }) => <span className="font-medium text-ink">{String(getValue())}</span>,
      },
      {
        accessorKey: 'category',
        header: 'Kategori',
        cell: ({ getValue }) => {
          const code = String(getValue());
          return (
            <Badge tone={SERVICE_CATEGORY_TONES[code] ?? 'neutral'}>
              {SERVICE_CATEGORY_LABELS[code] ?? code}
            </Badge>
          );
        },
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
        id: 'tax_rate',
        header: 'Pajak',
        enableSorting: false,
        cell: ({ row }) => {
          if (!row.original.tax_rate_id) {
            return <span className="text-xs text-ink-mute">Bebas pajak</span>;
          }
          const pct = row.original.tax_rate_percent
            ? `${Number(row.original.tax_rate_percent)}%`
            : '';
          return (
            <Badge tone="ochre">
              {row.original.tax_rate_code ?? 'Pajak'}
              {pct ? ` (${pct})` : ''}
            </Badge>
          );
        },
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
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => openEdit(row.original)}
            >
              Ubah
            </Button>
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
            <Button
              size="sm"
              variant="ghost"
              className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
              iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setPendingDelete(row.original)}
            >
              Hapus
            </Button>
          </div>
        ),
      });
    }
    return cols;
  }, [canManage, openEdit, toggleMutation]);

  const items = query.data?.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Katalog layanan (${meta.totalItems})`}
        description="Dipakai pada penjadwalan janji temu, grooming, vaksinasi, dan kasir."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-52">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama…"
                className="h-9 pl-9"
              />
            </div>
            <div className="w-36">
              <Select
                aria-label="Filter status layanan"
                value={statusFilter}
                options={STATUS_FILTER_OPTIONS}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              />
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openCreate}
              >
                Tambah Layanan
              </Button>
            )}
          </div>
        }
        flush
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-paper/45 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              categoryFilter === 'ALL'
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
            )}
          >
            Semua kategori
          </button>
          {SERVICE_CATEGORY_OPTIONS.map((opt) => {
            const active = categoryFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setCategoryFilter(opt.value)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              isLoading={query.isLoading && items.length === 0}
              disablePagination
              emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada layanan sesuai filter"
              emptyDescription="Tambahkan layanan seperti Konsultasi Umum, Vaksin Rabies, atau Grooming Lengkap."
              emptyAction={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                    onClick={openCreate}
                  >
                    Tambah Layanan Pertama
                  </Button>
                ) : undefined
              }
            />
            {items.length > 0 && (
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Layanan' : 'Tambah Layanan Baru'}
        description={
          editing
            ? 'Perbarui kode, nama, durasi, tarif standar, pajak, atau status layanan.'
            : 'Tambahkan layanan baru beserta durasi, tarif standar, dan pajaknya.'
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={closeDrawer}
            >
              Batal
            </Button>
            <Button type="submit" form={SERVICE_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <ServiceCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          currencyCode={currencyCode}
          initialData={editing}
          formId={SERVICE_FORM_ID}
          embedded
          onPendingChange={setIsSubmitting}
          onSuccess={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
          onCancel={closeDrawer}
        />
      </Drawer>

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

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus layanan ini?"
        description={`Layanan "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen dari katalog. Jika layanan sudah pernah dipakai pada janji temu, grooming, atau permintaan booking publik, penghapusan akan ditolak agar riwayat tetap utuh.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
