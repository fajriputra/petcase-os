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
import { Input } from '@/components/ui/field';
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
import { PROCEDURE_CATEGORY_PRESETS } from './catalogs.constants';
import type { ProcedureCatalogRow } from './catalogs.types';
import { ProcedureCreateForm } from './procedure-create-form';

const PROCEDURE_FORM_ID = 'catalog-procedure-drawer-form';

export function ProceduresCatalogTab({
  orgId,
  orgSlug,
  currencyCode = 'IDR',
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  currencyCode?: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [procSearch, setProcSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ProcedureCatalogRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<ProcedureCatalogRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProcedureCatalogRow | null>(null);
  const debouncedProcSearch = useDebouncedValue(procSearch, 350);
  const filterKey = `${debouncedProcSearch.trim()}|${categoryFilter}`;
  const procPag = useServerPagination(10, filterKey);

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: ProcedureCatalogRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const procQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-procedures'),
      debouncedProcSearch.trim(),
      categoryFilter,
      procPag.page,
      procPag.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(procPag.page),
        page_size: String(procPag.pageSize),
      });
      if (debouncedProcSearch.trim()) qs.set('q', debouncedProcSearch.trim());
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      const res = await apiRequest<ProcedureCatalogRow[]>(
        `/catalogs/procedures?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<ProcedureCatalogRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ProcedureCatalogRow) =>
      apiRequest(`/catalogs/procedures/${row.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !row.is_active },
      }),
    onSuccess: () => {
      setPendingToggle(null);
      toast.success('Status prosedur klinis diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-procedures'),
      });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status prosedur.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: ProcedureCatalogRow) =>
      apiRequest(`/catalogs/procedures/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Prosedur klinis berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-procedures'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus prosedur.'));
    },
  });

  const procCols = useMemo<ColumnDef<ProcedureCatalogRow, unknown>[]>(() => {
    const cols: ColumnDef<ProcedureCatalogRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama prosedur',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">{row.original.name}</span>
            {row.original.category && <Badge tone="forest">{row.original.category}</Badge>}
          </div>
        ),
      },
      {
        accessorKey: 'default_price',
        header: 'Tarif standar',
        cell: ({ row }) => {
          const isFree = Number(row.original.default_price) === 0;
          if (isFree) {
            return <Badge tone="ok">Gratis</Badge>;
          }
          return (
            <span className="font-mono text-xs tabular-nums">
              {formatCurrencyString(row.original.default_price, row.original.currency_code)}
            </span>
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

  const procItems = procQuery.data?.items ?? [];
  const procMeta = procPag.resolveMeta(procQuery.data?.meta, procItems.length);

  return (
    <>
      <Panel
        title={`Katalog prosedur tindakan (${procMeta.totalItems})`}
        description="Tindakan medis terstandar beserta kategori dan tarif awalnya."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={procSearch}
                onChange={(e) => setProcSearch(e.target.value)}
                placeholder="Cari prosedur…"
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
                Tambah Prosedur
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
          {PROCEDURE_CATEGORY_PRESETS.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {procQuery.isError ? (
          <ErrorState error={procQuery.error} onRetry={() => void procQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={procCols}
              data={procItems}
              isLoading={procQuery.isLoading && procItems.length === 0}
              disablePagination
              emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada katalog prosedur sesuai filter"
              emptyDescription="Tambahkan tindakan medis standar seperti Scaling Gigi, Jahit Luka, atau Sterilisasi."
            />
            {procItems.length > 0 && (
              <TablePagination
                {...procMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={procPag.setPage}
                onPageSizeChange={procPag.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Prosedur Klinis' : 'Tambah Prosedur Klinis'}
        description={
          editing
            ? 'Perbarui kode, nama, kategori, tarif standar, atau status prosedur.'
            : 'Tambahkan tindakan medis standar beserta tarif awalnya.'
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
            <Button type="submit" form={PROCEDURE_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <ProcedureCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          currencyCode={currencyCode}
          initialData={editing}
          formId={PROCEDURE_FORM_ID}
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
        title="Nonaktifkan prosedur klinis ini?"
        description={`Prosedur "${pendingToggle?.name ?? ''}" tidak akan muncul pada pilihan tindakan baru, tetapi riwayat medis pasien tetap utuh.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMutation.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMutation.mutate(pendingToggle)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus prosedur klinis ini?"
        description={`Prosedur "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen. Jika sudah digunakan pada rencana perawatan atau rekam tindakan pasien, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
