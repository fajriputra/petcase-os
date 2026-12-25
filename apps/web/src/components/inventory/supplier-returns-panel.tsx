'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, Truck } from 'lucide-react';
import { useState } from 'react';
import type {
  ProductItem,
  SupplierReturnItem,
  SupplierReturnsPanelProps,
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

export function SupplierReturnsPanel({
  orgId,
  branchId,
  suppliers,
  canReceive,
}: SupplierReturnsPanelProps) {
  const qc = useQueryClient();
  const [warehouseId, setWarehouseId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [qty, setQty] = useState('1');
  const [unitCost, setUnitCost] = useState('10000');
  const [reason, setReason] = useState('');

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

  const returnItems = returnsQuery.data?.data.items ?? [];
  const meta = pagination.resolveMeta(returnsQuery.data?.meta, returnItems.length);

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
    p.variants.map((v) => ({ value: v.id, label: `${v.sku} — ${p.name}` })),
  );

  const createMut = useMutation({
    mutationFn: () =>
      apiRequest('/supplier-returns', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          warehouse_id: warehouseId || warehousesQuery.data?.[0]?.id,
          supplier_id: supplierId,
          reason: reason.trim(),
          lines: [{ product_variant_id: variantId, quantity: qty, unit_cost: unitCost }],
        },
      }),
    onSuccess: () => {
      toast.success('Draf retur pemasok dibuat. Klik Kirim Retur untuk memotong stok.');
      setReason('');
      setVariantId('');
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'supplier-returns'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal membuat retur pemasok.')),
  });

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
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'supplier-returns'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim retur pemasok.')),
  });

  if (!canReceive) return null;

  return (
    <Panel
      title="Retur Barang ke Pemasok (RTV)"
      description="Catat pengembalian barang rusak atau mendekati kedaluwarsa ke pemasok dan potong stok gudang secara atomik."
    >
      <div className="mb-4 grid gap-3 rounded-xl border border-line bg-paper/45 p-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Gudang Asal" htmlFor="rtv-wh" required>
          <Select
            id="rtv-wh"
            value={warehouseId || warehousesQuery.data?.[0]?.id || ''}
            options={(warehousesQuery.data ?? []).map((w) => ({ value: w.id, label: w.name }))}
            placeholder="Pilih gudang…"
            onChange={(e) => setWarehouseId(e.target.value)}
          />
        </Field>
        <Field label="Pemasok" htmlFor="rtv-sup" required>
          <Select
            id="rtv-sup"
            value={supplierId}
            options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Pilih pemasok…"
            onChange={(e) => setSupplierId(e.target.value)}
          />
        </Field>
        <Field label="Produk" htmlFor="rtv-var" required>
          <Select
            id="rtv-var"
            value={variantId}
            options={variants}
            placeholder="Pilih produk…"
            onChange={(e) => setVariantId(e.target.value)}
          />
        </Field>
        <Field label="Qty & HPP" htmlFor="rtv-qty" required>
          <div className="flex gap-1.5">
            <Input
              id="rtv-qty"
              type="number"
              min="1"
              value={qty}
              placeholder="Qty"
              onChange={(e) => setQty(e.target.value)}
            />
            <Input
              type="number"
              min="0"
              value={unitCost}
              placeholder="Biaya"
              onChange={(e) => setUnitCost(e.target.value)}
            />
          </div>
        </Field>
        <Field label="Alasan Retur" htmlFor="rtv-reason" required>
          <Input
            id="rtv-reason"
            value={reason}
            placeholder="Kemasan rusak / mendekati exp"
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <div className="sm:col-span-2 lg:col-span-5">
          <Button
            size="sm"
            type="button"
            loading={createMut.isPending}
            disabled={!supplierId || !variantId || reason.trim().length < 3}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => createMut.mutate()}
          >
            Buat Draf Retur Pemasok
          </Button>
        </div>
      </div>

      {returnItems.length === 0 ? (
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-3.5 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-ink">{rtv.return_number}</span>
                    <Badge tone={rtv.status === 'SHIPPED' ? 'forest' : 'ochre'}>
                      {formatEnumLabel(rtv.status)}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {rtv.supplier_name} · {rtv.warehouse_name} · {rtv.reason}
                  </p>
                  <p className="text-[11px] text-ink-mute">{formatDateTime(rtv.created_at)}</p>
                </div>
                {rtv.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    loading={shipMut.isPending}
                    iconLeft={<Truck className="h-3.5 w-3.5" />}
                    onClick={() => shipMut.mutate(rtv.id)}
                  >
                    Kirim Retur
                  </Button>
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
  );
}
