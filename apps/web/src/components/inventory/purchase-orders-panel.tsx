'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, PackageCheck, Pencil, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type {
  ProductItem,
  PurchaseOrderItem,
  SupplierItem,
  WarehouseItem,
} from './inventory.types';
import { PurchaseOrderDrawer } from './purchase-order-drawer';
import { PurchaseOrderReceiveDrawer } from './purchase-order-receive-drawer';

function poStatusTone(status: string): 'forest' | 'ok' | 'warn' | 'ochre' | 'neutral' {
  if (status === 'RECEIVED') return 'forest';
  if (status === 'APPROVED' || status === 'SENT_TO_SUPPLIER') return 'ok';
  if (status === 'PARTIALLY_RECEIVED') return 'warn';
  return 'ochre';
}

export function PurchaseOrdersPanel({
  orgId,
  branchId,
  canManagePo,
  canApprovePo,
  canReceive,
  canReadSuppliers = true,
}: {
  orgId: string;
  branchId: string | undefined;
  canManagePo: boolean;
  canApprovePo: boolean;
  canReceive: boolean;
  canReadSuppliers?: boolean;
}) {
  const qc = useQueryClient();
  const pagination = useServerPagination(10);

  const [poDrawerOpen, setPoDrawerOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<PurchaseOrderItem | null>(null);
  const [deletingPo, setDeletingPo] = useState<PurchaseOrderItem | null>(null);
  const [receivingPo, setReceivingPo] = useState<PurchaseOrderItem | null>(null);

  const canReadPo = canManagePo || canApprovePo || canReceive;

  const poQuery = useQuery({
    queryKey: ['procurement', orgId, branchId, 'pos', pagination.page, pagination.pageSize],
    enabled: Boolean(branchId) && canReadPo,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<{ items: PurchaseOrderItem[] }>(`/purchase-orders?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const suppliersQuery = useQuery({
    queryKey: ['procurement', orgId, 'suppliers', 'po-lookup'],
    enabled: canManagePo && canReadSuppliers,
    queryFn: async () =>
      extractList<SupplierItem>(
        (
          await apiRequest<unknown>('/suppliers?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'po-lookup'],
    enabled: canManagePo || canReceive,
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'grn-lookup'],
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

  const variantTrackingById = useMemo(() => {
    const map = new Map<string, { trackBatch: boolean; trackExpiry: boolean }>();
    for (const p of productsQuery.data ?? []) {
      for (const v of p.variants) {
        map.set(v.id, {
          trackBatch: Boolean(p.track_batch),
          trackExpiry: Boolean(p.track_expiry),
        });
      }
    }
    return map;
  }, [productsQuery.data]);

  const variantOptions = useMemo(
    () =>
      (productsQuery.data ?? []).flatMap((p) =>
        p.variants.map((v) => ({
          value: v.id,
          label: `${v.sku} — ${p.name} (${v.name})`,
        })),
      ),
    [productsQuery.data],
  );

  const branchWarehouses = useMemo(() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return [];
    return all.filter(
      (w) =>
        w.is_active !== false &&
        (w.branch_id === branchId || (w.branch_id === null && w.warehouse_type === 'CENTRAL')),
    );
  }, [warehousesQuery.data, branchId]);

  const poItems = extractList<PurchaseOrderItem>(poQuery.data?.data);
  const poMeta = pagination.resolveMeta(poQuery.data?.meta, poItems.length);

  const approvePoMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/purchase-orders/${id}/approve`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Pesanan pembelian (PO) berhasil disetujui dan siap menerima barang.');
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'pos'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyetujui PO.')),
  });

  const deletePoMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/purchase-orders/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Draf Purchase Order (PO) berhasil dihapus.');
      setDeletingPo(null);
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'pos'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus PO.'));
      setDeletingPo(null);
    },
  });

  return (
    <>
      <Panel
        title={`Purchase Order (PO) & Penerimaan Barang (${poMeta.totalItems})`}
        description="Buat PO ke pemasok, setujui draf PO, lalu lakukan Terima Barang (GRN) dengan nomor batch & tanggal kedaluwarsa."
        actions={
          canManagePo ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingPo(null);
                setPoDrawerOpen(true);
              }}
            >
              Buat PO Baru
            </Button>
          ) : undefined
        }
      >
        {!canReadPo ? (
          <Alert tone="info">
            Memerlukan izin pengadaan PO (<code>procurement.po.manage</code>,{' '}
            <code>procurement.po.approve</code>, atau <code>procurement.receive</code>) untuk
            melihat daftar Purchase Order.
          </Alert>
        ) : poQuery.isLoading && poItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar Purchase Order…</p>
        ) : poQuery.isError ? (
          <ErrorState error={poQuery.error} onRetry={() => void poQuery.refetch()} />
        ) : poItems.length === 0 ? (
          <EmptyState
            compact
            icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada Purchase Order (PO)"
            description="Klik 'Buat PO Baru' untuk membuat pesanan pembelian ke pemasok dan menerima stok barang."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-3">
              {poItems.map((po) => {
                const isDraft = po.status === 'DRAFT';
                const canBeApproved =
                  canApprovePo && (po.status === 'DRAFT' || po.status === 'SUBMITTED');
                const canBeReceived =
                  canReceive &&
                  (po.status === 'APPROVED' ||
                    po.status === 'SENT_TO_SUPPLIER' ||
                    po.status === 'PARTIALLY_RECEIVED');

                return (
                  <div
                    key={po.id}
                    className="space-y-3 rounded-xl border border-line bg-white p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-ink">
                            {po.po_number}
                          </span>
                          <Badge tone={poStatusTone(po.status)}>
                            {formatEnumLabel(po.status)}
                          </Badge>
                        </div>
                        <p className="text-xs text-ink-soft">
                          Pemasok: <strong className="text-ink">{po.supplier_name}</strong> · Total:{' '}
                          <strong className="font-mono text-forest-800">
                            {formatMoney(po.total, po.currency_code)}
                          </strong>
                        </p>
                        <p className="text-[11px] text-ink-mute">
                          Dibuat: {formatDateTime(po.created_at)}
                          {po.expected_at ? ` · Estimasi tiba: ${po.expected_at}` : ''}
                          {po.notes ? ` · ${po.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canManagePo && isDraft && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              iconLeft={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setEditingPo(po);
                                setPoDrawerOpen(true);
                              }}
                            >
                              Ubah
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Hapus PO ${po.po_number}`}
                              onClick={() => setDeletingPo(po)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                            </Button>
                          </>
                        )}
                        {canBeApproved && (
                          <Button
                            size="sm"
                            variant="secondary"
                            iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                            loading={approvePoMutation.isPending}
                            onClick={() =>
                              approvePoMutation.mutate({ id: po.id, version: po.version })
                            }
                          >
                            Setujui PO
                          </Button>
                        )}
                        {canBeReceived && (
                          <Button
                            size="sm"
                            iconLeft={<PackageCheck className="h-3.5 w-3.5" />}
                            onClick={() => setReceivingPo(po)}
                          >
                            Terima Barang (GRN)
                          </Button>
                        )}
                      </div>
                    </div>

                    {po.lines && po.lines.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-line/80 bg-paper/30">
                        <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-line/70 text-[11px] uppercase text-ink-mute">
                              <th className="px-3 py-2">Produk / Varian</th>
                              <th className="px-3 py-2 text-right">Diterima / Dipesan</th>
                              <th className="px-3 py-2 text-right">HPP Satuan</th>
                              <th className="px-3 py-2 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line/60">
                            {po.lines.map((ln) => (
                              <tr key={ln.id}>
                                <td className="px-3 py-2">
                                  <span className="font-medium text-ink">{ln.variant_name}</span>{' '}
                                  <span className="font-mono text-ink-mute">
                                    ({ln.variant_sku})
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {Number(ln.quantity_received)} / {Number(ln.quantity_ordered)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatMoney(ln.unit_cost, po.currency_code)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-medium">
                                  {formatMoney(ln.line_total, po.currency_code)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...poMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <PurchaseOrderDrawer
        open={poDrawerOpen}
        orgId={orgId}
        branchId={branchId}
        editingPo={editingPo}
        suppliers={suppliersQuery.data ?? []}
        variantOptions={variantOptions}
        onClose={() => {
          setPoDrawerOpen(false);
          setEditingPo(null);
        }}
      />

      <PurchaseOrderReceiveDrawer
        orgId={orgId}
        branchId={branchId}
        receivingPo={receivingPo}
        branchWarehouses={branchWarehouses}
        variantTrackingById={variantTrackingById}
        onClose={() => setReceivingPo(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingPo)}
        tone="danger"
        title="Hapus draf Purchase Order?"
        description={
          deletingPo ? (
            <>
              Draf PO <strong>{deletingPo.po_number}</strong> ({deletingPo.supplier_name}) beserta
              seluruh itemnya akan dihapus permanen.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus PO"
        loading={deletePoMutation.isPending}
        onCancel={() => setDeletingPo(null)}
        onConfirm={() => {
          if (deletingPo) deletePoMutation.mutate(deletingPo.id);
        }}
      />
    </>
  );
}
