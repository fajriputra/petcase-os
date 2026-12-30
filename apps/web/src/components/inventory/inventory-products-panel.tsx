'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { PRODUCT_KIND_OPTIONS } from '@/components/inventory/inventory.constants';
import type { ProductItem } from '@/components/inventory/inventory.types';
import { ProductCreateForm } from '@/components/inventory/product-create-form';
import { ProductEditDrawer } from '@/components/inventory/product-edit-drawer';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function InventoryProductsPanel({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const isMobile = useIsMobile();
  const [productSearch, setProductSearch] = useState('');
  const [productKind, setProductKind] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductItem | null>(null);
  const debouncedProductSearch = useDebouncedValue(productSearch, 300);
  const productFilterKey = `${debouncedProductSearch}|${productKind}`;
  const productPagination = useServerPagination(10, productFilterKey);

  const productsQuery = useQuery({
    queryKey: [
      'products',
      orgId,
      debouncedProductSearch,
      productKind,
      productPagination.page,
      productPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(productPagination.page),
        page_size: String(productPagination.pageSize),
      });
      if (debouncedProductSearch.trim()) qs.set('q', debouncedProductSearch.trim());
      if (productKind) qs.set('kind', productKind);
      return apiRequest<{ items: ProductItem[] }>(`/products?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/products/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Produk berhasil dihapus.');
      setDeletingProduct(null);
      void qc.invalidateQueries({ queryKey: ['products', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus produk.'));
      setDeletingProduct(null);
    },
  });

  const rawProductItems = extractList<ProductItem>(productsQuery.data?.data);
  const productItems = useMobileAccumulatedRows(rawProductItems, {
    page: productPagination.page,
    filterKey: productFilterKey,
    isMobile,
    isPlaceholderData: productsQuery.isPlaceholderData,
    getKey: (p) => p.id,
  });
  const productMeta = productPagination.resolveMeta(
    productsQuery.data?.meta,
    rawProductItems.length,
  );

  const productCols = useMemo<ColumnDef<ProductItem>[]>(() => {
    const baseCols: ColumnDef<ProductItem>[] = [
      {
        accessorKey: 'sku',
        header: 'SKU',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Produk',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <ProductThumbnail
              imageUrl={row.original.image_url}
              alt={row.original.name}
              className="h-10 w-10 shrink-0"
              iconClassName="h-4 w-4"
            />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-ink">{row.original.name}</span>
                {!row.original.is_active && <Badge tone="neutral">Nonaktif</Badge>}
              </div>
              {row.original.variants.length > 1 && (
                <p className="text-[11px] text-ink-mute">
                  {row.original.variants.length} varian
                </p>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'kind',
        header: 'Jenis',
        cell: ({ row }) => <Badge tone="neutral">{formatEnumLabel(row.original.kind)}</Badge>,
      },
      {
        id: 'price',
        header: 'Harga dasar',
        cell: ({ row }) => {
          const first = row.original.variants[0];
          return first ? formatMoney(first.sell_price, first.currency_code) : '—';
        },
      },
      {
        id: 'tracking',
        header: 'Pelacakan',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.track_batch && <Badge tone="forest">Batch</Badge>}
            {row.original.track_expiry && <Badge tone="ochre">Lacak Kedaluwarsa</Badge>}
          </div>
        ),
      },
    ];

    if (canManage) {
      baseCols.push({
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => setEditingProduct(row.original)}
            >
              Ubah
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Hapus produk ${row.original.name}`}
              onClick={() => setDeletingProduct(row.original)}
            >
              <Trash2 className="h-3.5 w-3.5 text-danger-600" />
            </Button>
          </div>
        ),
      });
    }

    return baseCols;
  }, [canManage]);

  return (
    <Panel
      title={`Katalog Produk & Varian (${productMeta.totalItems})`}
      description="Daftar produk ritel, obat hewan, dan bahan habis pakai yang tersedia di seluruh cabang."
      actions={
        canManage ? (
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            Tambah Produk
          </Button>
        ) : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full flex-1 sm:min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Cari nama produk atau SKU…"
            className="pl-9"
          />
        </div>
        <Select
          value={productKind}
          onChange={(e) => setProductKind(e.target.value)}
          options={[{ value: '', label: 'Semua jenis produk' }, ...PRODUCT_KIND_OPTIONS]}
          className="w-full sm:w-52"
          aria-label="Filter jenis produk"
        />
      </div>

      {productsQuery.isLoading && productItems.length === 0 ? (
        <Skeleton className="h-44 w-full" />
      ) : productsQuery.isError ? (
        <ErrorState error={productsQuery.error} onRetry={() => void productsQuery.refetch()} />
      ) : productItems.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title={
            debouncedProductSearch.trim() || productKind
              ? 'Produk tidak ditemukan'
              : 'Belum ada produk'
          }
          description={
            debouncedProductSearch.trim() || productKind
              ? 'Coba ubah kata kunci pencarian atau filter jenis produk.'
              : 'Tambahkan produk ritel, obat hewan, atau bahan habis pakai.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <DataTable
            columns={productCols}
            data={productItems}
            disablePagination
            searchable={false}
          />
          <TablePagination
            currentPage={productMeta.currentPage}
            totalPages={productMeta.totalPages}
            totalItems={productMeta.totalItems}
            pageSize={productMeta.pageSize}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={productPagination.setPage}
            onPageSizeChange={productPagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: productItems.length,
              isLoadingMore: productsQuery.isFetching && productPagination.page > 1,
              onLoadMore: () => productPagination.setPage(productPagination.page + 1),
            }}
          />
        </div>
      )}

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Tambah Produk & Varian"
        description="Tambahkan produk ritel, obat hewan, atau bahan habis pakai ke katalog inventaris."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createSubmitting}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="product-create-form" loading={createSubmitting}>
              Simpan produk
            </Button>
          </>
        }
      >
        <ProductCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="product-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <ProductEditDrawer
        open={Boolean(editingProduct)}
        orgId={orgId}
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        tone="danger"
        title="Hapus produk ini?"
        description={
          deletingProduct ? (
            <>
              Produk <strong>{deletingProduct.name}</strong> ({deletingProduct.sku}) beserta seluruh
              variannya akan dihapus permanen. Jika produk sudah pernah dipakai di stok, penjualan,
              atau klinis, gunakan opsi <strong>Nonaktifkan</strong> melalui tombol Ubah.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus produk"
        loading={deleteMut.isPending}
        onCancel={() => setDeletingProduct(null)}
        onConfirm={() => {
          if (deletingProduct) deleteMut.mutate(deletingProduct.id);
        }}
      />
    </Panel>
  );
}
