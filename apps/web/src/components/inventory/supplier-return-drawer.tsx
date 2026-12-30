'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type {
  StockBalanceItem,
  SupplierRef,
  SupplierReturnItem,
  WarehouseItem,
} from './inventory.types';
import { computeVariantStockSummary } from './inventory.utils';

interface RtvDraftLine {
  key: string;
  product_variant_id: string;
  product_batch_id: string;
  quantity: string;
  unit_cost: string;
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;
const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

function makeRtvLine(): RtvDraftLine {
  return {
    key: `rtv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product_variant_id: '',
    product_batch_id: '',
    quantity: '1',
    unit_cost: '0',
  };
}

export function SupplierReturnDrawer({
  open,
  orgId,
  branchId,
  editingRtv,
  branchWarehouses,
  suppliers,
  variantOptions,
  onClose,
}: {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  editingRtv: SupplierReturnItem | null;
  branchWarehouses: readonly WarehouseItem[];
  suppliers: readonly SupplierRef[];
  variantOptions: ReadonlyArray<{ value: string; label: string }>;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingRtv);

  const [warehouseId, setWarehouseId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<RtvDraftLine[]>([makeRtvLine()]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingRtv) {
      setWarehouseId(editingRtv.warehouse_id || branchWarehouses[0]?.id || '');
      setSupplierId(editingRtv.supplier_id || '');
      setReason(editingRtv.reason || '');
      const mapped = (editingRtv.lines ?? []).map((ln, idx) => ({
        key: `edit-${ln.id}-${idx}`,
        product_variant_id: ln.product_variant_id,
        product_batch_id: ln.product_batch_id ?? '',
        quantity: String(Number(ln.quantity)),
        unit_cost: String(Number(ln.unit_cost)),
      }));
      setLines(mapped.length > 0 ? mapped : [makeRtvLine()]);
    } else {
      setWarehouseId(branchWarehouses[0]?.id ?? '');
      setSupplierId('');
      setReason('');
      setLines([makeRtvLine()]);
    }
  }, [open, editingRtv, branchWarehouses]);

  const balancesQuery = useQuery({
    queryKey: ['inventory', orgId, 'balances', 'rtv-live', warehouseId],
    enabled: open && Boolean(warehouseId),
    queryFn: async () => {
      const res = await apiRequest<unknown>(
        `/inventory/balances?warehouse_id=${warehouseId}&page=1&page_size=100`,
        { organizationId: orgId },
      );
      const items = extractList<StockBalanceItem>(res.data);
      const totalPages = typeof res.meta?.total_pages === 'number' ? res.meta.total_pages : 1;
      return { items, hasMore: totalPages > 1 };
    },
  });

  const warehouseBalances = balancesQuery.data?.items ?? [];
  const hasMoreBalances = balancesQuery.data?.hasMore ?? false;

  const selectedVariantIds = useMemo(
    () => Array.from(new Set(lines.map((ln) => ln.product_variant_id).filter(Boolean))).sort(),
    [lines],
  );

  const targetedBalancesQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'balances',
      'rtv-targeted',
      warehouseId,
      selectedVariantIds.join(','),
    ],
    enabled: open && Boolean(warehouseId) && hasMoreBalances && selectedVariantIds.length > 0,
    queryFn: async () => {
      const entries = await Promise.all(
        selectedVariantIds.map(async (vid) => {
          const res = await apiRequest<unknown>(
            `/inventory/balances?warehouse_id=${warehouseId}&product_variant_id=${vid}&page=1&page_size=100`,
            { organizationId: orgId },
          );
          const items = extractList<StockBalanceItem>(res.data);
          const totalPages = typeof res.meta?.total_pages === 'number' ? res.meta.total_pages : 1;
          return [vid, { items, hasMore: totalPages > 1 }] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<
        string,
        { items: StockBalanceItem[]; hasMore: boolean }
      >;
    },
  });

  function resolveLineStock(variantId: string, batchId: string | null) {
    if (!variantId || !warehouseId) {
      return {
        summary: computeVariantStockSummary([], warehouseId, variantId, batchId),
        isLoading: false,
        canValidateClientSide: false,
      };
    }
    if (!hasMoreBalances) {
      return {
        summary: computeVariantStockSummary(warehouseBalances, warehouseId, variantId, batchId),
        isLoading: balancesQuery.isLoading,
        canValidateClientSide: !balancesQuery.isLoading && !balancesQuery.isError,
      };
    }
    const targeted = targetedBalancesQuery.data?.[variantId];
    if (targeted) {
      return {
        summary: computeVariantStockSummary(targeted.items, warehouseId, variantId, batchId),
        isLoading: false,
        canValidateClientSide: !targeted.hasMore,
      };
    }
    return {
      summary: computeVariantStockSummary(warehouseBalances, warehouseId, variantId, batchId),
      isLoading: targetedBalancesQuery.isFetching,
      canValidateClientSide: false,
    };
  }

  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ln of lines) {
      if (!ln.product_variant_id) continue;
      const k = `${ln.product_variant_id}|${ln.product_batch_id || ''}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const dups = new Set<string>();
    for (const [k, count] of counts) {
      if (count > 1) dups.add(k);
    }
    return dups;
  }, [lines]);

  const mutation = useMutation({
    mutationFn: () => {
      const payloadLines = lines.map((ln) => ({
        product_variant_id: ln.product_variant_id,
        product_batch_id: ln.product_batch_id || undefined,
        quantity: ln.quantity.trim(),
        unit_cost: ln.unit_cost.trim(),
      }));

      if (editingRtv) {
        return apiRequest(`/supplier-returns/${editingRtv.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            warehouse_id: warehouseId,
            supplier_id: supplierId,
            reason: reason.trim(),
            lines: payloadLines,
          },
        });
      }

      return apiRequest('/supplier-returns', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          warehouse_id: warehouseId,
          supplier_id: supplierId,
          reason: reason.trim(),
          lines: payloadLines,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Draf retur pemasok berhasil diperbarui.'
          : 'Draf retur pemasok dibuat. Klik Kirim Retur untuk memotong stok.',
      );
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'supplier-returns'] });
      onClose();
    },
    onError: (e) => {
      const msg = describeApiError(
        e,
        isEdit ? 'Gagal memperbarui retur pemasok.' : 'Gagal membuat retur pemasok.',
      );
      setFormError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!warehouseId) {
      setFormError('Pilih gudang asal cabang terlebih dahulu.');
      return;
    }
    if (!supplierId) {
      setFormError('Pilih pemasok terlebih dahulu.');
      return;
    }
    if (reason.trim().length < 3) {
      setFormError('Alasan retur minimal 3 karakter.');
      return;
    }
    if (duplicateKeys.size > 0) {
      setFormError(
        'Produk/varian (dan batch) yang sama tidak boleh duplikat dalam satu dokumen retur.',
      );
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i]!;
      if (!ln.product_variant_id) {
        setFormError(`Pilih produk/varian pada item #${i + 1}.`);
        return;
      }
      if (!DEC_POS.test(ln.quantity.trim()) || Number(ln.quantity) <= 0) {
        setFormError(`Jumlah retur pada item #${i + 1} harus lebih dari 0.`);
        return;
      }
      if (!DEC_MONEY.test(ln.unit_cost.trim()) || Number(ln.unit_cost) < 0) {
        setFormError(`HPP satuan pada item #${i + 1} harus berupa angka valid (>= 0).`);
        return;
      }

      const { summary, canValidateClientSide } = resolveLineStock(
        ln.product_variant_id,
        ln.product_batch_id || null,
      );
      if (canValidateClientSide && Number(ln.quantity) > summary.available) {
        if (!ln.product_batch_id && summary.totalAcrossBatches > summary.available) {
          setFormError(
            `Item #${i + 1}: Stok non-batch tidak mencukupi (tersedia: ${summary.available}). Pilih nomor batch yang memiliki stok (total batch: ${summary.totalAcrossBatches}).`,
          );
        } else {
          setFormError(
            `Item #${i + 1}: Jumlah retur (${ln.quantity}) melebihi stok tersedia di gudang ini (${summary.available}).`,
          );
        }
        return;
      }
    }

    mutation.mutate();
  }

  return (
    <Drawer
      open={open}
      onClose={() => !mutation.isPending && onClose()}
      size="lg"
      title={
        isEdit
          ? `Ubah Retur Pemasok — ${editingRtv?.return_number}`
          : 'Buat Draf Retur Pemasok (RTV)'
      }
      description="Catat pengembalian barang rusak atau mendekati kedaluwarsa dari gudang cabang aktif."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="supplier-return-form"
            loading={mutation.isPending}
            disabled={branchWarehouses.length === 0 || duplicateKeys.size > 0}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan Retur' : 'Simpan Draf Retur'}
          </Button>
        </>
      }
    >
      <form id="supplier-return-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}

        {branchWarehouses.length === 0 && (
          <Alert tone="warn">
            Belum ada gudang aktif pada cabang ini atau gudang pusat. Retur pemasok hanya dapat
            dilakukan dari gudang milik cabang aktif atau gudang pusat.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Gudang Asal (Cabang Aktif / Pusat)" htmlFor="rtv-warehouse" required>
            <Select
              id="rtv-warehouse"
              value={warehouseId}
              options={branchWarehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              }))}
              placeholder="Pilih gudang cabang…"
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setLines((prev) => prev.map((item) => ({ ...item, product_batch_id: '' })));
              }}
            />
          </Field>
          <Field label="Pemasok" htmlFor="rtv-supplier" required>
            <Select
              id="rtv-supplier"
              value={supplierId}
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
              placeholder="Pilih pemasok…"
              onChange={(e) => setSupplierId(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Alasan Retur" htmlFor="rtv-reason" required>
          <Input
            id="rtv-reason"
            value={reason}
            placeholder="Kemasan rusak / mendekati tanggal kedaluwarsa"
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">Daftar Barang Diretur</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setLines((prev) => [...prev, makeRtvLine()])}
            >
              Tambah Baris
            </Button>
          </div>

          {lines.map((ln, idx) => {
            const {
              summary: stock,
              isLoading: stockLoading,
              canValidateClientSide,
            } = resolveLineStock(ln.product_variant_id, ln.product_batch_id || null);
            const rowKey = `${ln.product_variant_id}|${ln.product_batch_id || ''}`;
            const isDupRow = Boolean(ln.product_variant_id) && duplicateKeys.has(rowKey);
            const qtyNum = Number(ln.quantity);
            const exceedsStock =
              Boolean(ln.product_variant_id) &&
              canValidateClientSide &&
              Number.isFinite(qtyNum) &&
              qtyNum > stock.available;

            return (
              <div
                key={ln.key}
                className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-mute">Item #{idx + 1}</span>
                  {lines.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus item retur ${idx + 1}`}
                      onClick={() => setLines((prev) => prev.filter((item) => item.key !== ln.key))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                    </Button>
                  )}
                </div>

                <Field
                  label="Produk & Varian"
                  htmlFor={`rtv-var-${ln.key}`}
                  required
                  error={
                    isDupRow
                      ? 'Kombinasi produk & batch ini sudah ada di baris lain.'
                      : undefined
                  }
                >
                  <Select
                    id={`rtv-var-${ln.key}`}
                    value={ln.product_variant_id}
                    invalid={isDupRow}
                    options={variantOptions}
                    placeholder="Pilih produk…"
                    onChange={(e) => {
                      const nextVarId = e.target.value;
                      const { summary: nextStock, canValidateClientSide: nextReady } =
                        resolveLineStock(nextVarId, null);
                      const autoBatch =
                        nextReady && nextStock.available === 0 && nextStock.batches.length === 1
                          ? nextStock.batches[0]!.batchId
                          : '';
                      setLines((prev) =>
                        prev.map((item) =>
                          item.key === ln.key
                            ? {
                                ...item,
                                product_variant_id: nextVarId,
                                product_batch_id: autoBatch,
                              }
                            : item,
                        ),
                      );
                    }}
                  />
                </Field>

                {ln.product_variant_id && stock.batches.length > 0 && (
                  <Field
                    label="Nomor Batch (Opsional / Pilih jika stok per batch)"
                    htmlFor={`rtv-batch-${ln.key}`}
                  >
                    <Select
                      id={`rtv-batch-${ln.key}`}
                      value={ln.product_batch_id}
                      options={[
                        { value: '', label: 'Stok non-batch' },
                        ...stock.batches.map((b) => ({
                          value: b.batchId,
                          label: `${b.batchNumber}${b.expiresAt ? ` (Exp: ${b.expiresAt})` : ''} — Tersedia: ${b.available}`,
                        })),
                      ]}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((item) =>
                            item.key === ln.key
                              ? { ...item, product_batch_id: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                )}

                {ln.product_variant_id && warehouseId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/80 bg-white px-3 py-2 text-xs">
                    <span className="text-ink-soft">Stok tersedia di gudang terpilih:</span>
                    <div className="flex items-center gap-2">
                      {stockLoading ? (
                        <span className="text-ink-mute">Memeriksa saldo…</span>
                      ) : canValidateClientSide ? (
                        <Badge tone={stock.available > 0 ? 'forest' : 'danger'}>
                          {stock.available} {stock.baseUnit}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Diverifikasi server saat simpan</Badge>
                      )}
                      {canValidateClientSide &&
                        !ln.product_batch_id &&
                        stock.totalAcrossBatches > stock.available && (
                          <span className="text-[11px] text-ochre-700">
                            (Total batch: {stock.totalAcrossBatches} — pilih batch di atas)
                          </span>
                        )}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Jumlah Retur"
                    htmlFor={`rtv-qty-${ln.key}`}
                    required
                    error={
                      exceedsStock
                        ? `Melebihi stok tersedia (${stock.available}).`
                        : undefined
                    }
                  >
                    <Input
                      id={`rtv-qty-${ln.key}`}
                      type="number"
                      min="0.01"
                      step="any"
                      value={ln.quantity}
                      invalid={exceedsStock}
                      placeholder="1"
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((item) =>
                            item.key === ln.key ? { ...item, quantity: e.target.value } : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field label="HPP Satuan (Rp)" htmlFor={`rtv-cost-${ln.key}`} required>
                    <Input
                      id={`rtv-cost-${ln.key}`}
                      type="number"
                      min="0"
                      step="any"
                      value={ln.unit_cost}
                      placeholder="10000"
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((item) =>
                            item.key === ln.key ? { ...item, unit_cost: e.target.value } : item,
                          ),
                        )
                      }
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
      </form>
    </Drawer>
  );
}
