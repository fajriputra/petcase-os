'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, FolderTree, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import type { ProductCategoryRow } from './catalogs.types';
import { CategoryCreateForm } from './category-create-form';

const CATEGORY_FORM_ID = 'catalog-category-drawer-form';

export function CategoriesCatalogTab({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [catSearch, setCatSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ProductCategoryRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<ProductCategoryRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProductCategoryRow | null>(null);
  const debouncedCatSearch = useDebouncedValue(catSearch, 350);
  const catPag = useServerPagination(10, debouncedCatSearch.trim());

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: ProductCategoryRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const catQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-product-categories'),
      debouncedCatSearch.trim(),
      catPag.page,
      catPag.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(catPag.page),
        page_size: String(catPag.pageSize),
      });
      if (debouncedCatSearch.trim()) qs.set('q', debouncedCatSearch.trim());
      const res = await apiRequest<ProductCategoryRow[]>(
        `/catalogs/product-categories?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<ProductCategoryRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ProductCategoryRow) =>
      apiRequest(`/catalogs/product-categories/${row.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !row.is_active },
      }),
    onSuccess: () => {
      setPendingToggle(null);
      toast.success('Status kategori produk diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-product-categories'),
      });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status kategori produk.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: ProductCategoryRow) =>
      apiRequest(`/catalogs/product-categories/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Kategori produk berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-product-categories'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus kategori produk.'));
    },
  });

  const catCols = useMemo<ColumnDef<ProductCategoryRow, unknown>[]>(() => {
    const cols: ColumnDef<ProductCategoryRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama kategori',
        cell: ({ getValue }) => <span className="font-medium text-ink">{String(getValue())}</span>,
      },
      {
        id: 'parent',
        header: 'Kategori induk',
        enableSorting: false,
        cell: ({ row }) => {
          if (!row.original.parent_id) {
            return <span className="text-xs text-ink-mute">Kategori Utama</span>;
          }
          return (
            <Badge tone="forest">
              <FolderTree className="mr-1 h-3 w-3" aria-hidden="true" />
              {row.original.parent_name ?? row.original.parent_code ?? 'Induk'}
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

  const catItems = catQuery.data?.items ?? [];
  const catMeta = catPag.resolveMeta(catQuery.data?.meta, catItems.length);

  return (
    <>
      <Panel
        title={`Kategori produk (${catMeta.totalItems})`}
        description="Pengelompokan makanan, obat, aksesori, dan barang habis pakai."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Cari kategori…"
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
                Tambah Kategori
              </Button>
            )}
          </div>
        }
        flush
      >
        {catQuery.isError ? (
          <ErrorState error={catQuery.error} onRetry={() => void catQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={catCols}
              data={catItems}
              isLoading={catQuery.isLoading && catItems.length === 0}
              disablePagination
              emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada kategori produk"
              emptyAction={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                    onClick={openCreate}
                  >
                    Tambah Kategori Pertama
                  </Button>
                ) : undefined
              }
            />
            {catItems.length > 0 && (
              <TablePagination
                {...catMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={catPag.setPage}
                onPageSizeChange={catPag.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Kategori Produk' : 'Tambah Kategori Produk'}
        description={
          editing
            ? 'Perbarui kode, nama, kategori induk, atau status kategori produk.'
            : 'Kelompokkan makanan, obat, aksesori, dan barang habis pakai.'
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
            <Button type="submit" form={CATEGORY_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <CategoryCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          initialData={editing}
          formId={CATEGORY_FORM_ID}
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
        title="Nonaktifkan kategori produk ini?"
        description={`Kategori "${pendingToggle?.name ?? ''}" tidak akan tersedia untuk produk baru maupun dijadikan kategori induk, tetapi produk lama tetap terjaga.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMutation.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMutation.mutate(pendingToggle)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus kategori produk ini?"
        description={`Kategori "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen. Jika masih digunakan oleh produk atau memiliki sub-kategori, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
