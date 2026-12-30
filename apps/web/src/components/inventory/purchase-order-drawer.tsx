'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { PurchaseOrderItem, SupplierItem } from './inventory.types';

interface PoDraftLine {
  key: string;
  product_variant_id: string;
  quantity_ordered: string;
  unit_cost: string;
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;
const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

function makeDraftLine(): PoDraftLine {
  return {
    key: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product_variant_id: '',
    quantity_ordered: '1',
    unit_cost: '0',
  };
}

export function PurchaseOrderDrawer({
  open,
  orgId,
  branchId,
  editingPo,
  suppliers,
  variantOptions,
  onClose,
}: {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  editingPo: PurchaseOrderItem | null;
  suppliers: readonly SupplierItem[];
  variantOptions: ReadonlyArray<{ value: string; label: string }>;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingPo);
  const [supplierId, setSupplierId] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [draftLines, setDraftLines] = useState<PoDraftLine[]>([makeDraftLine()]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingPo) {
      setSupplierId(editingPo.supplier_id ?? '');
      setExpectedAt(editingPo.expected_at ? editingPo.expected_at.slice(0, 10) : '');
      setPoNotes(editingPo.notes ?? '');
      const mapped = (editingPo.lines ?? []).map((ln, idx) => ({
        key: `edit-${ln.id}-${idx}`,
        product_variant_id: ln.product_variant_id,
        quantity_ordered: String(Number(ln.quantity_ordered)),
        unit_cost: String(Number(ln.unit_cost)),
      }));
      setDraftLines(mapped.length > 0 ? mapped : [makeDraftLine()]);
    } else {
      setSupplierId('');
      setExpectedAt('');
      setPoNotes('');
      setDraftLines([makeDraftLine()]);
    }
  }, [open, editingPo]);

  const draftTotalEstimate = useMemo(
    () =>
      draftLines.reduce((sum, ln) => {
        const q = Number(ln.quantity_ordered);
        const c = Number(ln.unit_cost);
        if (!Number.isFinite(q) || !Number.isFinite(c) || q < 0 || c < 0) return sum;
        return sum + q * c;
      }, 0),
    [draftLines],
  );

  // Deteksi duplikasi varian produk secara langsung
  const duplicateVariantIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ln of draftLines) {
      if (!ln.product_variant_id) continue;
      counts.set(ln.product_variant_id, (counts.get(ln.product_variant_id) ?? 0) + 1);
    }
    const dups = new Set<string>();
    for (const [id, count] of counts) {
      if (count > 1) dups.add(id);
    }
    return dups;
  }, [draftLines]);

  const mutation = useMutation({
    mutationFn: () => {
      const payloadLines = draftLines.map((ln) => ({
        product_variant_id: ln.product_variant_id,
        quantity_ordered: ln.quantity_ordered.trim(),
        unit_cost: ln.unit_cost.trim(),
      }));

      if (editingPo) {
        return apiRequest(`/purchase-orders/${editingPo.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            version: editingPo.version,
            supplier_id: supplierId,
            expected_at: expectedAt || null,
            notes: poNotes.trim() || null,
            lines: payloadLines,
          },
        });
      }

      return apiRequest('/purchase-orders', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          supplier_id: supplierId,
          expected_at: expectedAt || undefined,
          notes: poNotes.trim() || undefined,
          lines: payloadLines,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Draf Purchase Order (PO) berhasil diperbarui.'
          : 'Purchase Order (PO) baru berhasil dibuat.',
      );
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'pos'] });
      onClose();
    },
    onError: (err) => {
      const msg = describeApiError(
        err,
        isEdit ? 'Gagal memperbarui Purchase Order.' : 'Gagal membuat Purchase Order.',
      );
      setFormError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!supplierId) {
      setFormError('Pilih pemasok terlebih dahulu.');
      return;
    }
    if (draftLines.length === 0) {
      setFormError('Tambahkan minimal 1 item produk.');
      return;
    }
    if (duplicateVariantIds.size > 0) {
      setFormError(
        'Produk/varian yang sama tidak boleh dipilih lebih dari satu kali dalam satu PO. Gabungkan jumlah pada satu baris.',
      );
      return;
    }
    for (let i = 0; i < draftLines.length; i++) {
      const ln = draftLines[i]!;
      if (!ln.product_variant_id) {
        setFormError(`Pilih produk/varian pada baris #${i + 1}.`);
        return;
      }
      if (!DEC_POS.test(ln.quantity_ordered.trim()) || Number(ln.quantity_ordered) <= 0) {
        setFormError(`Jumlah dipesan pada baris #${i + 1} harus angka positif lebih dari 0.`);
        return;
      }
      if (!DEC_MONEY.test(ln.unit_cost.trim()) || Number(ln.unit_cost) < 0) {
        setFormError(`HPP / harga beli pada baris #${i + 1} harus angka desimal valid (>= 0).`);
        return;
      }
    }
    mutation.mutate();
  }

  return (
    <Drawer
      open={open}
      size="lg"
      title={
        isEdit
          ? `Ubah Purchase Order — ${editingPo?.po_number}`
          : 'Buat Purchase Order (PO) Baru'
      }
      description={
        isEdit
          ? 'Perbarui pemasok, estimasi tiba, atau daftar item selama PO masih berstatus Draf.'
          : 'Pilih pemasok dan daftar produk beserta jumlah serta harga beli (HPP).'
      }
      onClose={() => !mutation.isPending && onClose()}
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
            form="po-form"
            loading={mutation.isPending}
            disabled={duplicateVariantIds.size > 0}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan PO' : 'Simpan Draf PO'}
          </Button>
        </>
      }
    >
      <form id="po-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        {duplicateVariantIds.size > 0 && (
          <Alert tone="warn">
            Terdapat produk/varian duplikat pada daftar item. Gabungkan kuantitas pada satu baris
            sebelum menyimpan.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pemasok (Supplier)" htmlFor="po-sup" required>
            <Select
              id="po-sup"
              value={supplierId}
              options={suppliers.map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.name}`,
              }))}
              placeholder="Pilih pemasok…"
              onChange={(e) => setSupplierId(e.target.value)}
            />
          </Field>
          <Field label="Estimasi Tanggal Tiba (Opsional)" htmlFor="po-exp">
            <Input
              id="po-exp"
              type="date"
              value={expectedAt}
              onChange={(e) => setExpectedAt(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Catatan PO (Opsional)" htmlFor="po-notes">
          <Textarea
            id="po-notes"
            rows={2}
            value={poNotes}
            placeholder="Contoh: Mohon kirim stok dengan masa kedaluwarsa > 12 bulan"
            onChange={(e) => setPoNotes(e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">Daftar Item Pembelian</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setDraftLines((prev) => [...prev, makeDraftLine()])}
            >
              Tambah Baris
            </Button>
          </div>

          <div className="space-y-3">
            {draftLines.map((ln, idx) => {
              const selectedElsewhere = new Set(
                draftLines
                  .filter((other) => other.key !== ln.key && other.product_variant_id)
                  .map((other) => other.product_variant_id),
              );
              const isDupRow =
                Boolean(ln.product_variant_id) && duplicateVariantIds.has(ln.product_variant_id);

              const rowOptions = variantOptions.map((opt) => ({
                ...opt,
                disabled: selectedElsewhere.has(opt.value),
                label: selectedElsewhere.has(opt.value)
                  ? `${opt.label} (Sudah dipilih)`
                  : opt.label,
              }));

              return (
                <div
                  key={ln.key}
                  className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-mute">Item #{idx + 1}</span>
                    {draftLines.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus baris item ${idx + 1}`}
                        onClick={() =>
                          setDraftLines((prev) => prev.filter((item) => item.key !== ln.key))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                    )}
                  </div>
                  <Field
                    label="Produk / Varian"
                    htmlFor={`po-var-${ln.key}`}
                    required
                    error={
                      isDupRow
                        ? 'Produk/varian ini sudah dipilih di baris lain.'
                        : undefined
                    }
                  >
                    <Select
                      id={`po-var-${ln.key}`}
                      value={ln.product_variant_id}
                      invalid={isDupRow}
                      options={rowOptions}
                      placeholder="Pilih produk/varian…"
                      onChange={(e) =>
                        setDraftLines((prev) =>
                          prev.map((item) =>
                            item.key === ln.key
                              ? { ...item, product_variant_id: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Jumlah Dipesan" htmlFor={`po-qty-${ln.key}`} required>
                      <Input
                        id={`po-qty-${ln.key}`}
                        type="number"
                        min="0.01"
                        step="any"
                        value={ln.quantity_ordered}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((item) =>
                              item.key === ln.key
                                ? { ...item, quantity_ordered: e.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field
                      label="HPP / Harga Beli Satuan (Rp)"
                      htmlFor={`po-cost-${ln.key}`}
                      required
                    >
                      <Input
                        id={`po-cost-${ln.key}`}
                        type="number"
                        min="0"
                        step="any"
                        value={ln.unit_cost}
                        onChange={(e) =>
                          setDraftLines((prev) =>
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

          <div className="flex items-center justify-between rounded-xl border border-forest-600/20 bg-forest-50/50 px-4 py-3 text-sm">
            <span className="font-medium text-ink">Estimasi Total PO</span>
            <span className="font-mono text-base font-bold text-forest-800">
              {formatMoney(String(draftTotalEstimate))}
            </span>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
