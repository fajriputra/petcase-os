'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { DecimalUnitInput, Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type { StockBalanceItem, StockTransferItem, WarehouseItem } from './inventory.types';
import { computeVariantStockSummary } from './inventory.utils';

interface TransferDraftLine {
  key: string;
  product_variant_id: string;
  source_batch_id: string;
  quantity_requested: string;
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;

function makeTransferLine(): TransferDraftLine {
  return {
    key: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product_variant_id: '',
    source_batch_id: '',
    quantity_requested: '1',
  };
}

export function StockTransferDrawer({
  open,
  orgId,
  editingTransfer,
  warehouses,
  variantOptions,
  onClose,
}: {
  open: boolean;
  orgId: string;
  editingTransfer: StockTransferItem | null;
  warehouses: readonly WarehouseItem[];
  variantOptions: ReadonlyArray<{ value: string; label: string }>;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingTransfer);

  const [sourceWhId, setSourceWhId] = useState('');
  const [destWhId, setDestWhId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<TransferDraftLine[]>([makeTransferLine()]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingTransfer) {
      setSourceWhId(editingTransfer.source_warehouse_id);
      setDestWhId(editingTransfer.destination_warehouse_id);
      setNotes(editingTransfer.notes ?? '');
      const mapped = (editingTransfer.lines ?? []).map((ln, idx) => ({
        key: `edit-${ln.id}-${idx}`,
        product_variant_id: ln.product_variant_id,
        source_batch_id: ln.source_batch_id ?? '',
        quantity_requested: String(Number(ln.quantity_requested)),
      }));
      setLines(mapped.length > 0 ? mapped : [makeTransferLine()]);
    } else {
      setSourceWhId('');
      setDestWhId('');
      setNotes('');
      setLines([makeTransferLine()]);
    }
  }, [open, editingTransfer]);

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.is_active !== false),
    [warehouses],
  );

  const sourceOptions = useMemo(
    () =>
      activeWarehouses.map((w) => ({
        value: w.id,
        label: `${w.name} (${w.code})`,
      })),
    [activeWarehouses],
  );

  // Gudang tujuan otomatis menyaring gudang asal yang sedang dipilih
  const destOptions = useMemo(
    () =>
      activeWarehouses
        .filter((w) => w.id !== sourceWhId)
        .map((w) => ({
          value: w.id,
          label: `${w.name} (${w.code})`,
        })),
    [activeWarehouses, sourceWhId],
  );

  const balancesQuery = useQuery({
    queryKey: ['inventory', orgId, 'balances', 'transfer-live', sourceWhId],
    enabled: open && Boolean(sourceWhId),
    queryFn: async () => {
      const res = await apiRequest<unknown>(
        `/inventory/balances?warehouse_id=${sourceWhId}&page=1&page_size=100`,
        { organizationId: orgId },
      );
      const items = extractList<StockBalanceItem>(res.data);
      const totalPages = typeof res.meta?.total_pages === 'number' ? res.meta.total_pages : 1;
      return { items, hasMore: totalPages > 1 };
    },
  });

  const sourceBalances = balancesQuery.data?.items ?? [];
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
      'transfer-targeted',
      sourceWhId,
      selectedVariantIds.join(','),
    ],
    enabled: open && Boolean(sourceWhId) && hasMoreBalances && selectedVariantIds.length > 0,
    queryFn: async () => {
      const entries = await Promise.all(
        selectedVariantIds.map(async (vid) => {
          const res = await apiRequest<unknown>(
            `/inventory/balances?warehouse_id=${sourceWhId}&product_variant_id=${vid}&page=1&page_size=100`,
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
    if (!variantId || !sourceWhId) {
      return {
        summary: computeVariantStockSummary([], sourceWhId, variantId, batchId),
        isLoading: false,
        canValidateClientSide: false,
      };
    }
    if (!hasMoreBalances) {
      return {
        summary: computeVariantStockSummary(sourceBalances, sourceWhId, variantId, batchId),
        isLoading: balancesQuery.isLoading,
        canValidateClientSide: !balancesQuery.isLoading && !balancesQuery.isError,
      };
    }
    const targeted = targetedBalancesQuery.data?.[variantId];
    if (targeted) {
      return {
        summary: computeVariantStockSummary(targeted.items, sourceWhId, variantId, batchId),
        isLoading: false,
        canValidateClientSide: !targeted.hasMore,
      };
    }
    return {
      summary: computeVariantStockSummary(sourceBalances, sourceWhId, variantId, batchId),
      isLoading: targetedBalancesQuery.isFetching,
      canValidateClientSide: false,
    };
  }

  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ln of lines) {
      if (!ln.product_variant_id) continue;
      const k = `${ln.product_variant_id}|${ln.source_batch_id || ''}`;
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
        source_batch_id: ln.source_batch_id || undefined,
        quantity_requested: ln.quantity_requested.trim(),
      }));

      if (editingTransfer) {
        return apiRequest(`/stock-transfers/${editingTransfer.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            version: editingTransfer.version,
            source_warehouse_id: sourceWhId,
            destination_warehouse_id: destWhId,
            notes: notes.trim() || null,
            lines: payloadLines,
          },
        });
      }

      return apiRequest('/stock-transfers', {
        method: 'POST',
        organizationId: orgId,
        body: {
          source_warehouse_id: sourceWhId,
          destination_warehouse_id: destWhId,
          notes: notes.trim() || undefined,
          lines: payloadLines,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Draf transfer stok berhasil diperbarui.'
          : 'Permintaan pindah stok antar-gudang berhasil dibuat.',
      );
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-transfers'] });
      onClose();
    },
    onError: (e) => {
      const msg = describeApiError(
        e,
        isEdit ? 'Gagal memperbarui transfer stok.' : 'Gagal membuat transfer stok.',
      );
      setFormError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!sourceWhId) {
      setFormError('Pilih gudang asal terlebih dahulu.');
      return;
    }
    if (!destWhId) {
      setFormError('Pilih gudang tujuan terlebih dahulu.');
      return;
    }
    if (sourceWhId === destWhId) {
      setFormError('Gudang asal dan gudang tujuan tidak boleh sama.');
      return;
    }
    if (duplicateKeys.size > 0) {
      setFormError(
        'Produk/varian (dan batch) yang sama tidak boleh duplikat dalam satu dokumen transfer.',
      );
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i]!;
      if (!ln.product_variant_id) {
        setFormError(`Pilih produk/varian pada item #${i + 1}.`);
        return;
      }
      if (!DEC_POS.test(ln.quantity_requested.trim()) || Number(ln.quantity_requested) <= 0) {
        setFormError(`Jumlah dikirim pada item #${i + 1} harus lebih dari 0.`);
        return;
      }

      const { summary: stock, canValidateClientSide } = resolveLineStock(
        ln.product_variant_id,
        ln.source_batch_id || null,
      );
      if (canValidateClientSide && Number(ln.quantity_requested) > stock.available) {
        if (!ln.source_batch_id && stock.totalAcrossBatches > stock.available) {
          setFormError(
            `Item #${i + 1}: Stok non-batch di gudang asal tidak mencukupi (tersedia: ${stock.available}). Pilih nomor batch (total batch: ${stock.totalAcrossBatches}).`,
          );
        } else {
          setFormError(
            `Item #${i + 1}: Jumlah transfer (${ln.quantity_requested}) melebihi stok tersedia di gudang asal (${stock.available}).`,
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
          ? `Ubah Transfer Stok — ${editingTransfer?.transfer_number}`
          : 'Buat Pindah Stok Antar-Gudang / Cabang'
      }
      description="Kirim barang dari gudang asal ke gudang tujuan dengan buku besar Transfer Out dan Transfer In."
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
            form="stock-transfer-form"
            loading={mutation.isPending}
            disabled={
              !sourceWhId || !destWhId || sourceWhId === destWhId || duplicateKeys.size > 0
            }
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan Transfer' : 'Buat Transfer Stok'}
          </Button>
        </>
      }
    >
      <form id="stock-transfer-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Gudang Asal" htmlFor="tr-src" required>
            <Select
              id="tr-src"
              value={sourceWhId}
              options={sourceOptions}
              placeholder="Pilih gudang asal…"
              onChange={(e) => {
                const nextSrc = e.target.value;
                setSourceWhId(nextSrc);
                if (nextSrc && nextSrc === destWhId) {
                  setDestWhId('');
                }
                setLines((prev) => prev.map((item) => ({ ...item, source_batch_id: '' })));
              }}
            />
          </Field>
          <Field
            label="Gudang Tujuan"
            htmlFor="tr-dst"
            required
            hint="Gudang asal otomatis dikecualikan dari daftar tujuan."
          >
            <Select
              id="tr-dst"
              value={destWhId}
              options={destOptions}
              placeholder="Pilih gudang tujuan…"
              onChange={(e) => setDestWhId(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Catatan Pengiriman (Opsional)" htmlFor="tr-note">
          <Input
            id="tr-note"
            value={notes}
            placeholder="Contoh: Restok pakan mingguan cabang selatan"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">Daftar Item Transfer</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setLines((prev) => [...prev, makeTransferLine()])}
            >
              Tambah Baris
            </Button>
          </div>

          {lines.map((ln, idx) => {
            const {
              summary: stock,
              isLoading: stockLoading,
              canValidateClientSide,
            } = resolveLineStock(ln.product_variant_id, ln.source_batch_id || null);
            const rowKey = `${ln.product_variant_id}|${ln.source_batch_id || ''}`;
            const isDupRow = Boolean(ln.product_variant_id) && duplicateKeys.has(rowKey);
            const qtyNum = Number(ln.quantity_requested);
            const exceedsStock =
              Boolean(sourceWhId && ln.product_variant_id) &&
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
                      aria-label={`Hapus item transfer ${idx + 1}`}
                      onClick={() => setLines((prev) => prev.filter((item) => item.key !== ln.key))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                    </Button>
                  )}
                </div>

                <Field
                  label="Produk & Varian"
                  htmlFor={`tr-var-${ln.key}`}
                  required
                  error={
                    isDupRow
                      ? 'Produk & batch ini sudah ada pada baris lain.'
                      : undefined
                  }
                >
                  <Select
                    id={`tr-var-${ln.key}`}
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
                                source_batch_id: autoBatch,
                              }
                            : item,
                        ),
                      );
                    }}
                  />
                </Field>

                {sourceWhId && ln.product_variant_id && stock.batches.length > 0 && (
                  <Field
                    label="Nomor Batch Asal (Opsional / Pilih jika stok per batch)"
                    htmlFor={`tr-batch-${ln.key}`}
                  >
                    <Select
                      id={`tr-batch-${ln.key}`}
                      value={ln.source_batch_id}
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
                              ? { ...item, source_batch_id: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                )}

                {sourceWhId && ln.product_variant_id && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/80 bg-white px-3 py-2 text-xs">
                    <span className="text-ink-soft">Stok tersedia di gudang asal:</span>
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
                        !ln.source_batch_id &&
                        stock.totalAcrossBatches > stock.available && (
                          <span className="text-[11px] text-ochre-700">
                            (Total batch: {stock.totalAcrossBatches} — pilih batch di atas)
                          </span>
                        )}
                    </div>
                  </div>
                )}

                <Field
                  label="Jumlah Dikirim"
                  htmlFor={`tr-qty-${ln.key}`}
                  required
                  error={
                    exceedsStock
                      ? `Melebihi stok tersedia di gudang asal (${stock.available}).`
                      : undefined
                  }
                >
                  <DecimalUnitInput
                    id={`tr-qty-${ln.key}`}
                    maxDecimals={4}
                    unit={stock.baseUnit || undefined}
                    value={ln.quantity_requested}
                    invalid={exceedsStock}
                    placeholder="1"
                    onValueChange={(v) =>
                      setLines((prev) =>
                        prev.map((item) =>
                          item.key === ln.key
                            ? { ...item, quantity_requested: v }
                            : item,
                        ),
                      )
                    }
                  />
                </Field>
              </div>
            );
          })}
        </div>
      </form>
    </Drawer>
  );
}
