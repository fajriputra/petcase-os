'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, CalendarClock, Pencil, Plus, Search, Trash2, UserCheck } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { RESOURCE_TYPE_LABELS, RESOURCE_TYPE_OPTIONS } from './catalogs.constants';
import type { ResourceRow } from './catalogs.types';
import { ResourceAvailabilityDrawer } from './resource-availability-drawer';
import { ResourceCreateForm } from './resource-create-form';

const RESOURCE_FORM_ID = 'catalog-resource-drawer-form';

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
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceRow | null>(null);
  const [availabilityTarget, setAvailabilityTarget] = useState<ResourceRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<ResourceRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ResourceRow | null>(null);
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${typeFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: ResourceRow) => {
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
      ...tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
      debouncedSearch.trim(),
      typeFilter,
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
      if (typeFilter !== 'ALL') qs.set('type', typeFilter);
      const res = await apiRequest<ResourceRow[]>(`/catalogs/resources?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: extractList<ResourceRow>(res.data), meta: res.meta };
    },
    enabled: Boolean(branchId),
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ResourceRow) =>
      apiRequest(`/catalogs/resources/${row.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: { is_active: !row.is_active },
      }),
    onSuccess: () => {
      setPendingToggle(null);
      toast.success('Status sumber daya cabang diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
      });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status sumber daya.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: ResourceRow) =>
      apiRequest(`/catalogs/resources/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Sumber daya cabang berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus sumber daya.'));
    },
  });

  const columns = useMemo<ColumnDef<ResourceRow, unknown>[]>(() => {
    const cols: ColumnDef<ResourceRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama sumber daya',
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-ink">{row.original.name}</span>
            {row.original.staff_name && (
              <div className="mt-0.5 flex items-center gap-1 text-xs text-forest-700">
                <UserCheck className="h-3 w-3" aria-hidden="true" />
                <span>Staf tertaut: {row.original.staff_name}</span>
              </div>
            )}
          </div>
        ),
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
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setAvailabilityTarget(row.original)}
            >
              Jadwal
            </Button>
            {canManage && (
              <>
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
              </>
            )}
          </div>
        ),
      },
    ];
    return cols;
  }, [canManage, openEdit, toggleMutation]);

  if (!branchId) {
    return (
      <Alert tone="warn">Pilih cabang aktif pada bilah atas untuk mengelola sumber daya.</Alert>
    );
  }

  const items = query.data?.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Sumber daya cabang aktif (${meta.totalItems})`}
        description="Ruang periksa, ruang operasi, meja grooming, peralatan, atau tenaga medis beserta jadwal ketersediaannya."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari sumber daya…"
                className="h-9 pl-9"
              />
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openCreate}
              >
                Tambah Sumber Daya
              </Button>
            )}
          </div>
        }
        flush
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-paper/45 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              typeFilter === 'ALL'
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
            )}
          >
            Semua tipe
          </button>
          {RESOURCE_TYPE_OPTIONS.map((opt) => {
            const active = typeFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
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
              emptyTitle="Belum ada sumber daya di cabang ini"
              emptyDescription="Tambahkan ruang periksa, dokter, atau meja grooming agar jadwal tidak bertabrakan."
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
        title={editing ? 'Ubah Sumber Daya Cabang' : 'Tambah Sumber Daya Cabang'}
        description={
          editing
            ? 'Perbarui tipe, kode, nama, tautan staf, atau status sumber daya.'
            : 'Tambahkan ruang periksa, dokter, ruang operasi, atau meja grooming.'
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
            <Button
              type="submit"
              form={RESOURCE_FORM_ID}
              loading={isSubmitting}
              disabled={!branchId}
            >
              Simpan
            </Button>
          </>
        }
      >
        <ResourceCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          initialData={editing}
          formId={RESOURCE_FORM_ID}
          embedded
          onPendingChange={setIsSubmitting}
          onSuccess={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
          onCancel={closeDrawer}
        />
      </Drawer>

      <ResourceAvailabilityDrawer
        orgId={orgId}
        branchId={branchId}
        resource={availabilityTarget}
        canManage={canManage}
        onClose={() => setAvailabilityTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        tone="danger"
        title="Nonaktifkan sumber daya ini?"
        description={`Sumber daya "${pendingToggle?.name ?? ''}" tidak akan muncul pada penjadwalan baru, tetapi riwayat janji temu tetap tersimpan.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMutation.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMutation.mutate(pendingToggle)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus sumber daya ini?"
        description={`Sumber daya "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) beserta jadwal ketersediaannya akan dihapus secara permanen. Jika sudah tercatat pada jadwal janji temu, operasi, atau grooming, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
