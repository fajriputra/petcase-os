'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ProductItem,
  StockTransferItem,
  StockTransfersTabProps,
  WarehouseItem,
} from '@/components/inventory/inventory.types';
import { StockTransferDrawer } from '@/components/inventory/stock-transfer-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function StockTransfersTab({ orgId, canManage }: StockTransfersTabProps) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState<StockTransferItem | null>(null);
  const [shippingTransfer, setShippingTransfer] = useState<StockTransferItem | null>(null);
  const [receivingTransfer, setReceivingTransfer] = useState<StockTransferItem | null>(null);
  const [deletingTransfer, setDeletingTransfer] = useState<StockTransferItem | null>(null);

  const pagination = useServerPagination(10);

  const transfersQuery = useQuery({
    queryKey: ['inventory', orgId, 'stock-transfers', pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<{ items: StockTransferItem[] }>(`/stock-transfers?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const transfers = extractList<StockTransferItem>(transfersQuery.data?.data);
  const meta = pagination.resolveMeta(transfersQuery.data?.meta, transfers.length);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'transfer-lookup'],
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
    queryKey: ['products', orgId, 'transfer-lookup'],
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const variantOptions = useMemo(
    () =>
      (productsQuery.data ?? []).flatMap((p) =>
        p.variants.map((v) => ({ value: v.id, label: `${v.sku} — ${p.name} (${v.name})` })),
      ),
    [productsQuery.data],
  );

  const shipMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/stock-transfers/${id}/ship`, {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `ship-tr-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Stok keluar (Transfer Out) berhasil dikirim ke gudang tujuan.');
      setShippingTransfer(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal mengirim transfer stok.'));
      setShippingTransfer(null);
    },
  });

  const receiveMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/stock-transfers/${id}/receive`, {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `recv-tr-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Stok masuk (Transfer In) berhasil diterima di gudang tujuan.');
      setReceivingTransfer(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menerima transfer stok.'));
      setReceivingTransfer(null);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/stock-transfers/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Draf transfer stok berhasil dihapus.');
      setDeletingTransfer(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-transfers'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus transfer stok.'));
      setDeletingTransfer(null);
    },
  });

  return (
    <>
      <Panel
        title={`Daftar Pindah Stok (${meta.totalItems})`}
        description="Kirim dan terima perpindahan stok antar-gudang atau antar-cabang dengan buku besar Transfer Out/In."
        actions={
          canManage ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingTransfer(null);
                setDrawerOpen(true);
              }}
            >
              Buat Transfer Stok
            </Button>
          ) : undefined
        }
      >
        {transfers.length === 0 ? (
          <EmptyState
            compact
            icon={<ArrowRightLeft className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada transfer stok antar-cabang"
            description='Klik tombol "Buat Transfer Stok" untuk memindahkan inventaris antar gudang atau cabang.'
          />
        ) : (
          <div className="space-y-3">
            {transfers.map((tr) => {
              const isEditableDraft = tr.status === 'DRAFT' || tr.status === 'SUBMITTED';

              return (
                <div
                  key={tr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-ink">
                        {tr.transfer_number}
                      </span>
                      <Badge
                        tone={
                          tr.status === 'RECEIVED'
                            ? 'forest'
                            : tr.status === 'SHIPPED'
                              ? 'ochre'
                              : 'neutral'
                        }
                      >
                        {formatEnumLabel(tr.status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-soft">
                      {tr.source_warehouse_name} → <strong>{tr.destination_warehouse_name}</strong>{' '}
                      ·{' '}
                      {tr.lines
                        .map((l) => `${l.variant_name} (${Number(l.quantity_requested)})`)
                        .join(', ')}
                    </p>
                    {tr.notes && <p className="text-xs text-ink-mute">{tr.notes}</p>}
                    <p className="text-[11px] text-ink-mute">{formatDateTime(tr.created_at)}</p>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isEditableDraft && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditingTransfer(tr);
                              setDrawerOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus transfer ${tr.transfer_number}`}
                            onClick={() => setDeletingTransfer(tr)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={shipMut.isPending}
                            iconLeft={<Truck className="h-3.5 w-3.5" />}
                            onClick={() => setShippingTransfer(tr)}
                          >
                            Kirim (Transfer Out)
                          </Button>
                        </>
                      )}
                      {tr.status === 'SHIPPED' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={receiveMut.isPending}
                          iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => setReceivingTransfer(tr)}
                        >
                          Terima (Transfer In)
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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

      <StockTransferDrawer
        open={drawerOpen}
        orgId={orgId}
        editingTransfer={editingTransfer}
        warehouses={warehousesQuery.data ?? []}
        variantOptions={variantOptions}
        onClose={() => {
          setDrawerOpen(false);
          setEditingTransfer(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(shippingTransfer)}
        tone="primary"
        title="Kirim transfer stok (Transfer Out)?"
        description={
          shippingTransfer ? (
            <>
              Transfer <strong>{shippingTransfer.transfer_number}</strong> dari{' '}
              <strong>{shippingTransfer.source_warehouse_name}</strong> ke{' '}
              <strong>{shippingTransfer.destination_warehouse_name}</strong> (
              {shippingTransfer.lines.length} baris item) akan dikirim dan langsung mengurangi stok
              gudang asal di buku besar secara permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, kirim stok"
        loading={shipMut.isPending}
        onCancel={() => {
          if (!shipMut.isPending) setShippingTransfer(null);
        }}
        onConfirm={() => {
          if (shippingTransfer) {
            shipMut.mutate({ id: shippingTransfer.id, version: shippingTransfer.version });
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(receivingTransfer)}
        tone="primary"
        title="Terima transfer stok (Transfer In)?"
        description={
          receivingTransfer ? (
            <>
              Transfer <strong>{receivingTransfer.transfer_number}</strong> dari{' '}
              <strong>{receivingTransfer.source_warehouse_name}</strong> akan dicatat masuk ke
              gudang tujuan <strong>{receivingTransfer.destination_warehouse_name}</strong> (
              {receivingTransfer.lines.length} baris item) dan menambah saldo stok secara permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, terima stok"
        loading={receiveMut.isPending}
        onCancel={() => {
          if (!receiveMut.isPending) setReceivingTransfer(null);
        }}
        onConfirm={() => {
          if (receivingTransfer) {
            receiveMut.mutate({ id: receivingTransfer.id, version: receivingTransfer.version });
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTransfer)}
        tone="danger"
        title="Hapus draf transfer stok?"
        description={
          deletingTransfer ? (
            <>
              Draf transfer <strong>{deletingTransfer.transfer_number}</strong> (
              {deletingTransfer.source_warehouse_name} →{' '}
              {deletingTransfer.destination_warehouse_name}) akan dihapus permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus transfer"
        loading={deleteMut.isPending}
        onCancel={() => setDeletingTransfer(null)}
        onConfirm={() => {
          if (deletingTransfer) deleteMut.mutate(deletingTransfer.id);
        }}
      />
    </>
  );
}
