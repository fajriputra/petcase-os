'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, Plus, Truck } from 'lucide-react';
import { useState } from 'react';
import type {
  ProductItem,
  StockTransferItem,
  StockTransfersTabProps,
  WarehouseItem,
} from '@/components/inventory/inventory.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function StockTransfersTab({ orgId, canManage }: StockTransfersTabProps) {
  const qc = useQueryClient();
  const [sourceWhId, setSourceWhId] = useState('');
  const [destWhId, setDestWhId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [qty, setQty] = useState('1');
  const [notes, setNotes] = useState('');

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

  const transfers = transfersQuery.data?.data.items ?? [];
  const meta = pagination.resolveMeta(transfersQuery.data?.meta, transfers.length);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses'],
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: async () =>
      (await apiRequest<{ items: ProductItem[] }>('/products', { organizationId: orgId })).data
        .items,
  });

  const variants = (productsQuery.data ?? []).flatMap((p) =>
    p.variants.map((v) => ({ value: v.id, label: `${v.sku} — ${p.name} (${v.name})` })),
  );
  const warehouseOptions = (warehousesQuery.data ?? []).map((w) => ({
    value: w.id,
    label: `${w.name} (${w.code})`,
  }));

  const createMut = useMutation({
    mutationFn: () =>
      apiRequest('/stock-transfers', {
        method: 'POST',
        organizationId: orgId,
        body: {
          source_warehouse_id: sourceWhId,
          destination_warehouse_id: destWhId,
          notes: notes.trim() || undefined,
          lines: [{ product_variant_id: variantId, quantity_requested: qty }],
        },
      }),
    onSuccess: () => {
      toast.success('Permintaan pindah stok antar-cabang berhasil dibuat.');
      setVariantId('');
      setQty('1');
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-transfers'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal membuat transfer stok.')),
  });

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
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim transfer stok.')),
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
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menerima transfer stok.')),
  });

  return (
    <div className="space-y-6">
      {canManage && (
        <Panel
          title="Buat Pindah Stok Antar-Gudang / Cabang"
          description="Kirim barang dari gudang asal ke gudang cabang tujuan dengan buku besar Transfer Out dan Transfer In."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Gudang Asal" htmlFor="tr-src" required>
              <Select
                id="tr-src"
                value={sourceWhId}
                options={warehouseOptions}
                placeholder="Pilih gudang asal…"
                onChange={(e) => setSourceWhId(e.target.value)}
              />
            </Field>
            <Field label="Gudang Tujuan" htmlFor="tr-dst" required>
              <Select
                id="tr-dst"
                value={destWhId}
                options={warehouseOptions}
                placeholder="Pilih gudang tujuan…"
                onChange={(e) => setDestWhId(e.target.value)}
              />
            </Field>
            <Field label="Produk & Varian" htmlFor="tr-var" required>
              <Select
                id="tr-var"
                value={variantId}
                options={variants}
                placeholder="Pilih produk…"
                onChange={(e) => setVariantId(e.target.value)}
              />
            </Field>
            <Field label="Jumlah Dikirim" htmlFor="tr-qty" required>
              <Input
                id="tr-qty"
                type="number"
                min="1"
                value={qty}
                placeholder="1"
                onChange={(e) => setQty(e.target.value)}
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="w-full flex-1 sm:min-w-[240px]">
              <Field label="Catatan Pengiriman" htmlFor="tr-note">
                <Input
                  id="tr-note"
                  value={notes}
                  placeholder="Contoh: Restok pakan mingguan cabang selatan"
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
            </div>
            <Button
              type="button"
              loading={createMut.isPending}
              disabled={!sourceWhId || !destWhId || sourceWhId === destWhId || !variantId}
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => createMut.mutate()}
            >
              Buat Transfer Stok
            </Button>
          </div>
        </Panel>
      )}

      <Panel title={`Daftar Pindah Stok (${meta.totalItems})`}>
        {transfers.length === 0 ? (
          <EmptyState
            compact
            icon={<ArrowRightLeft className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada transfer stok antar-cabang"
            description="Buat permintaan pindah stok di atas untuk memindahkan inventaris antar gudang atau cabang."
          />
        ) : (
          <div className="space-y-3">
            {transfers.map((tr) => (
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
                    {tr.source_warehouse_name} → <strong>{tr.destination_warehouse_name}</strong> ·{' '}
                    {tr.lines
                      .map((l) => `${l.variant_name} (${Number(l.quantity_requested)})`)
                      .join(', ')}
                  </p>
                  <p className="text-[11px] text-ink-mute">{formatDateTime(tr.created_at)}</p>
                </div>
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    {tr.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        loading={shipMut.isPending}
                        iconLeft={<Truck className="h-3.5 w-3.5" />}
                        onClick={() => shipMut.mutate({ id: tr.id, version: tr.version })}
                      >
                        Kirim (Transfer Out)
                      </Button>
                    )}
                    {tr.status === 'SHIPPED' && (
                      <Button
                        size="sm"
                        loading={receiveMut.isPending}
                        iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => receiveMut.mutate({ id: tr.id, version: tr.version })}
                      >
                        Terima (Transfer In)
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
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
    </div>
  );
}
