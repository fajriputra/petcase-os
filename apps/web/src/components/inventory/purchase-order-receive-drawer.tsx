'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PackageCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { PurchaseOrderItem, WarehouseItem } from './inventory.types';

interface GrnLineInput {
  purchase_order_line_id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  remaining: number;
  trackBatch: boolean;
  trackExpiry: boolean;
  quantity_received: string;
  batch_number: string;
  expires_at: string;
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;

export function PurchaseOrderReceiveDrawer({
  orgId,
  branchId,
  receivingPo,
  branchWarehouses,
  variantTrackingById,
  onClose,
}: {
  orgId: string;
  branchId: string | undefined;
  receivingPo: PurchaseOrderItem | null;
  branchWarehouses: readonly WarehouseItem[];
  variantTrackingById: ReadonlyMap<string, { trackBatch: boolean; trackExpiry: boolean }>;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [grnWarehouseId, setGrnWarehouseId] = useState('');
  const [grnNotes, setGrnNotes] = useState('');
  const [grnLines, setGrnLines] = useState<GrnLineInput[]>([]);
  const [grnError, setGrnError] = useState<string | null>(null);

  useEffect(() => {
    if (!receivingPo) return;
    setGrnError(null);
    setGrnNotes('');
    setGrnWarehouseId(branchWarehouses[0]?.id ?? '');
    const initialLines: GrnLineInput[] = (receivingPo.lines ?? [])
      .map((ln) => {
        const remaining = Math.max(0, Number(ln.quantity_ordered) - Number(ln.quantity_received));
        const tracking = variantTrackingById.get(ln.product_variant_id) ?? {
          trackBatch: false,
          trackExpiry: false,
        };
        return {
          purchase_order_line_id: ln.id,
          product_variant_id: ln.product_variant_id,
          variant_sku: ln.variant_sku,
          variant_name: ln.variant_name,
          remaining,
          trackBatch: tracking.trackBatch,
          trackExpiry: tracking.trackExpiry,
          quantity_received: remaining > 0 ? String(remaining) : '0',
          batch_number: '',
          expires_at: '',
        };
      })
      .filter((ln) => ln.remaining > 0);
    setGrnLines(initialLines);
  }, [receivingPo, branchWarehouses, variantTrackingById]);

  const receivePoMutation = useMutation({
    mutationFn: (payload: {
      poId: string;
      warehouse_id: string;
      notes?: string;
      lines: Array<{
        purchase_order_line_id: string;
        quantity_received: string;
        batch_number?: string;
        expires_at?: string;
      }>;
    }) =>
      apiRequest(`/purchase-orders/${payload.poId}/receive`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `grn-${payload.poId}-${Date.now()}`,
        body: {
          warehouse_id: payload.warehouse_id,
          notes: payload.notes,
          lines: payload.lines,
        },
      }),
    onSuccess: () => {
      toast.success(
        'Barang (GRN) berhasil diterima! Saldo stok, batch FEFO, dan MAR langsung terbarui.',
      );
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'pos'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId] });
      onClose();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menerima barang (GRN).');
      setGrnError(msg);
      toast.error(msg);
    },
  });

  function handleGrnSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGrnError(null);
    if (!receivingPo) return;
    if (!grnWarehouseId) {
      setGrnError('Pilih gudang penerima milik cabang aktif terlebih dahulu.');
      return;
    }

    const activeLines = grnLines.filter((ln) => Number(ln.quantity_received) > 0);
    if (activeLines.length === 0) {
      setGrnError('Isi minimal 1 item dengan kuantitas diterima lebih dari 0.');
      return;
    }

    for (const ln of activeLines) {
      if (!DEC_POS.test(ln.quantity_received.trim())) {
        setGrnError(`Kuantitas diterima untuk ${ln.variant_name} tidak valid.`);
        return;
      }
      if (Number(ln.quantity_received) > ln.remaining) {
        setGrnError(
          `Kuantitas diterima untuk ${ln.variant_name} (${ln.quantity_received}) melebihi sisa PO (${ln.remaining}).`,
        );
        return;
      }
      if ((ln.trackBatch || ln.trackExpiry) && !ln.batch_number.trim()) {
        setGrnError(
          `Produk "${ln.variant_name}" melacak batch/kedaluwarsa — isi Nomor Batch agar masuk antrean FEFO & MAR.`,
        );
        return;
      }
      if (ln.trackExpiry && !ln.expires_at.trim()) {
        setGrnError(`Produk "${ln.variant_name}" melacak kedaluwarsa — isi Tanggal Kedaluwarsa.`);
        return;
      }
    }

    receivePoMutation.mutate({
      poId: receivingPo.id,
      warehouse_id: grnWarehouseId,
      notes: grnNotes.trim() || undefined,
      lines: activeLines.map((ln) => ({
        purchase_order_line_id: ln.purchase_order_line_id,
        quantity_received: ln.quantity_received.trim(),
        batch_number: ln.batch_number.trim() || undefined,
        expires_at: ln.expires_at.trim() || undefined,
      })),
    });
  }

  return (
    <Drawer
      open={Boolean(receivingPo)}
      size="lg"
      title={receivingPo ? `Terima Barang (GRN) — ${receivingPo.po_number}` : 'Terima Barang'}
      description="Masukkan jumlah barang diterima, nomor batch, dan tanggal kedaluwarsa agar stok FEFO & MAR langsung terisi."
      onClose={() => !receivePoMutation.isPending && onClose()}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={receivePoMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="receive-grn-form"
            loading={receivePoMutation.isPending}
            disabled={branchWarehouses.length === 0 || grnLines.length === 0}
            iconLeft={<PackageCheck className="h-4 w-4" />}
          >
            Konfirmasi Terima Barang
          </Button>
        </>
      }
    >
      <form id="receive-grn-form" onSubmit={handleGrnSubmit} className="space-y-5">
        {grnError && <Alert tone="danger">{grnError}</Alert>}

        {branchWarehouses.length === 0 ? (
          <Alert tone="warn">
            Belum ada gudang aktif pada cabang ini. Tambahkan gudang cabang terlebih dahulu di
            menu <strong>Daftar Gudang</strong> sebelum menerima barang.
          </Alert>
        ) : (
          <Field
            label="Gudang Penerima (Cabang Aktif)"
            htmlFor="grn-wh"
            required
            hint="Stok batch yang diterima di gudang cabang akan langsung muncul di antrean FEFO & selector MAR."
          >
            <Select
              id="grn-wh"
              value={grnWarehouseId}
              options={branchWarehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              }))}
              placeholder="Pilih gudang cabang…"
              onChange={(e) => setGrnWarehouseId(e.target.value)}
            />
          </Field>
        )}

        <Field label="Catatan Penerimaan (Opsional)" htmlFor="grn-notes">
          <Input
            id="grn-notes"
            value={grnNotes}
            placeholder="Contoh: Barang diterima dalam kondisi segel baik"
            onChange={(e) => setGrnNotes(e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-ink">Detail Item Diterima &amp; Batch FEFO</p>
          {grnLines.length === 0 ? (
            <Alert tone="info">Seluruh item pada PO ini telah diterima.</Alert>
          ) : (
            grnLines.map((ln) => (
              <div
                key={ln.purchase_order_line_id}
                className="space-y-3 rounded-xl border border-line bg-paper/35 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{ln.variant_name}</p>
                    <p className="font-mono text-xs text-ink-mute">
                      {ln.variant_sku} · Sisa belum diterima: <strong>{ln.remaining}</strong>
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {ln.trackBatch && <Badge tone="forest">Wajib Batch</Badge>}
                    {ln.trackExpiry && <Badge tone="ochre">Wajib Kedaluwarsa</Badge>}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <Field
                    label="Qty Diterima"
                    htmlFor={`grn-qty-${ln.purchase_order_line_id}`}
                    required
                  >
                    <Input
                      id={`grn-qty-${ln.purchase_order_line_id}`}
                      type="number"
                      min="0"
                      max={ln.remaining}
                      step="any"
                      value={ln.quantity_received}
                      onChange={(e) =>
                        setGrnLines((prev) =>
                          prev.map((item) =>
                            item.purchase_order_line_id === ln.purchase_order_line_id
                              ? { ...item, quantity_received: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field
                    label="Nomor Batch / Lot"
                    htmlFor={`grn-batch-${ln.purchase_order_line_id}`}
                    required={ln.trackBatch || ln.trackExpiry}
                  >
                    <Input
                      id={`grn-batch-${ln.purchase_order_line_id}`}
                      value={ln.batch_number}
                      placeholder="Mis. BATCH-2026-A1"
                      onChange={(e) =>
                        setGrnLines((prev) =>
                          prev.map((item) =>
                            item.purchase_order_line_id === ln.purchase_order_line_id
                              ? { ...item, batch_number: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field
                    label="Tanggal Kedaluwarsa"
                    htmlFor={`grn-exp-${ln.purchase_order_line_id}`}
                    required={ln.trackExpiry}
                  >
                    <Input
                      id={`grn-exp-${ln.purchase_order_line_id}`}
                      type="date"
                      value={ln.expires_at}
                      onChange={(e) =>
                        setGrnLines((prev) =>
                          prev.map((item) =>
                            item.purchase_order_line_id === ln.purchase_order_line_id
                              ? { ...item, expires_at: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                </div>
              </div>
            ))
          )}
        </div>
      </form>
    </Drawer>
  );
}
