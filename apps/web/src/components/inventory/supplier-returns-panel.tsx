'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Trash2, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ProductItem,
  SupplierItem,
  SupplierReturnItem,
  SupplierReturnsPanelProps,
  WarehouseItem,
} from '@/components/inventory/inventory.types';
import { SupplierReturnDrawer } from '@/components/inventory/supplier-return-drawer';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function SupplierReturnsPanel({
  orgId,
  branchId,
  suppliers: suppliersProp,
  canReceive,
  canReadSuppliers = true,
}: SupplierReturnsPanelProps) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRtv, setEditingRtv] = useState<SupplierReturnItem | null>(null);
  const [shippingRtv, setShippingRtv] = useState<SupplierReturnItem | null>(null);
  const [deletingRtv, setDeletingRtv] = useState<SupplierReturnItem | null>(null);
  const pagination = useServerPagination(10);

  const returnsQuery = useQuery({
    queryKey: [
      'procurement',
      orgId,
      branchId,
      'supplier-returns',
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId && canReceive),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<{ items: SupplierReturnItem[] }>(`/supplier-returns?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const suppliersQuery = useQuery({
    queryKey: ['procurement', orgId, 'suppliers', 'rtv-lookup'],
    enabled: canReceive && canReadSuppliers && !suppliersProp,
    retry: false,
    queryFn: async () => {
      try {
        return extractList<SupplierItem>(
          (
            await apiRequest<unknown>('/suppliers?page=1&page_size=100', {
              organizationId: orgId,
            })
          ).data,
        );
      } catch {
        return [];
      }
    },
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'rtv-lookup'],
    enabled: canReceive,
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'rtv-lookup'],
    enabled: canReceive,
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const branchWarehouses = useMemo(() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return [];
    return all.filter(
      (w) =>
        w.is_active !== false &&
        (w.branch_id === branchId || (w.branch_id === null && w.warehouse_type === 'CENTRAL')),
    );
  }, [warehousesQuery.data, branchId]);

  const supplierList = suppliersProp ?? suppliersQuery.data ?? [];
  const variants = useMemo(
    () =>
      (productsQuery.data ?? []).flatMap((p) =>
        p.variants.map((v) => ({ value: v.id, label: `${v.sku} — ${p.name} (${v.name})` })),
      ),
    [productsQuery.data],
  );

  const returnItems = extractList<SupplierReturnItem>(returnsQuery.data?.data);
  const meta = pagination.resolveMeta(returnsQuery.data?.meta, returnItems.length);

  const shipMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/supplier-returns/${id}/ship`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `ship-rtv-${id}`,
      }),
    onSuccess: () => {
      toast.success('Retur pemasok dikirim dan pergerakan stok RETURN tercatat.');
      setShippingRtv(null);
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'supplier-returns'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal mengirim retur pemasok.'));
      setShippingRtv(null);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/supplier-returns/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Draf retur pemasok berhasil dihapus.');
      setDeletingRtv(null);
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'supplier-returns'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus retur pemasok.'));
      setDeletingRtv(null);
    },
  });

  if (!canReceive) return <TabAccessDenied />;

  return (
    <>
      <Panel
        title={`Retur Barang ke Pemasok (RTV · ${meta.totalItems})`}
        description="Catat pengembalian barang rusak atau mendekati kedaluwarsa ke pemasok dan potong stok gudang cabang secara atomik."
        actions={
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditingRtv(null);
              setDrawerOpen(true);
            }}
          >
            Buat Retur Pemasok
          </Button>
        }
      >
        {returnsQuery.isLoading && returnItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar retur pemasok…</p>
        ) : returnsQuery.isError ? (
          <ErrorState error={returnsQuery.error} onRetry={() => void returnsQuery.refetch()} />
        ) : returnItems.length === 0 ? (
          <EmptyState
            compact
            icon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada retur pemasok"
            description="Dokumen retur barang ke pemasok akan tampil di sini."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {returnItems.map((rtv) => (
                <div
                  key={rtv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-4 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-ink">{rtv.return_number}</span>
                      <Badge tone={rtv.status === 'SHIPPED' ? 'forest' : 'ochre'}>
                        {formatEnumLabel(rtv.status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-soft">
                      {rtv.supplier_name} · {rtv.warehouse_name} · {rtv.reason}
                    </p>
                    {rtv.lines.length > 0 && (
                      <p className="text-xs text-ink-mute">
                        Item:{' '}
                        {rtv.lines.map((l) => `${l.variant_name} (${Number(l.quantity)})`).join(', ')}
                      </p>
                    )}
                    <p className="text-[11px] text-ink-mute">{formatDateTime(rtv.created_at)}</p>
                  </div>
                  {rtv.status === 'DRAFT' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setEditingRtv(rtv);
                          setDrawerOpen(true);
                        }}
                      >
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus retur ${rtv.return_number}`}
                        onClick={() => setDeletingRtv(rtv)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={shipMut.isPending}
                        iconLeft={<Truck className="h-3.5 w-3.5" />}
                        onClick={() => setShippingRtv(rtv)}
                      >
                        Kirim Retur
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <SupplierReturnDrawer
        open={drawerOpen}
        orgId={orgId}
        branchId={branchId}
        editingRtv={editingRtv}
        branchWarehouses={branchWarehouses}
        suppliers={supplierList}
        variantOptions={variants}
        onClose={() => {
          setDrawerOpen(false);
          setEditingRtv(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(shippingRtv)}
        tone="primary"
        title="Kirim retur barang ke pemasok?"
        description={
          shippingRtv ? (
            <>
              Retur <strong>{shippingRtv.return_number}</strong> ke{' '}
              <strong>{shippingRtv.supplier_name}</strong> dari gudang{' '}
              <strong>{shippingRtv.warehouse_name}</strong> ({shippingRtv.lines.length} baris item)
              akan dikirim dan langsung memotong stok gudang di buku besar secara permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, kirim retur"
        loading={shipMut.isPending}
        onCancel={() => {
          if (!shipMut.isPending) setShippingRtv(null);
        }}
        onConfirm={() => {
          if (shippingRtv) shipMut.mutate(shippingRtv.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingRtv)}
        tone="danger"
        title="Hapus draf retur pemasok?"
        description={
          deletingRtv ? (
            <>
              Draf retur <strong>{deletingRtv.return_number}</strong> ({deletingRtv.supplier_name})
              akan dihapus permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus retur"
        loading={deleteMut.isPending}
        onCancel={() => setDeletingRtv(null)}
        onConfirm={() => {
          if (deletingRtv) deleteMut.mutate(deletingRtv.id);
        }}
      />
    </>
  );
}
