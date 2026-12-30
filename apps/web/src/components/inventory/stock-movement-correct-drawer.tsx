'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { DecimalUnitInput, Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { STOCK_MOVEMENT_TYPE_LABELS } from './inventory.constants';
import { correctStockMovementSchema, type CorrectStockMovementValues } from './inventory.schemas';
import type { StockMovementItem } from './inventory.types';

const INITIAL_CORRECT: CorrectStockMovementValues = {
  quantity_delta: '',
  reason: '',
};

export function StockMovementCorrectDrawer({
  open,
  orgId,
  branchId,
  warehouseBranchId,
  movement,
  onClose,
}: {
  open: boolean;
  orgId: string;
  branchId?: string | undefined;
  warehouseBranchId?: string | null | undefined;
  movement: StockMovementItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(correctStockMovementSchema, INITIAL_CORRECT);
  const belongsToOtherBranch = Boolean(
    branchId && warehouseBranchId && warehouseBranchId !== branchId,
  );

  useEffect(() => {
    if (!open || !movement) return;
    setApiError(null);
    form.reset({
      quantity_delta: String(Number(movement.quantity_delta)),
      reason: movement.reason ?? '',
    });
  }, [open, movement, form.reset]);

  const mutation = useMutation({
    mutationFn: (v: CorrectStockMovementValues) =>
      apiRequest(`/inventory/movements/${movement!.id}/correct`, {
        method: 'POST',
        organizationId: orgId,
        branchId: warehouseBranchId === null ? undefined : branchId,
        body: {
          quantity_delta: v.quantity_delta.trim(),
          reason: v.reason.trim(),
        },
      }),
    onSuccess: () => {
      toast.success('Jurnal pembalik dan koreksi mutasi stok berhasil dicatat secara atomik.');
      setApiError(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
      onClose();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal mencatat koreksi mutasi stok.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  function handleValidated(v: CorrectStockMovementValues) {
    setApiError(null);
    if (belongsToOtherBranch) {
      setApiError(
        'Mutasi ini tercatat di gudang cabang lain. Pindah ke cabang terkait untuk melakukan koreksi.',
      );
      return;
    }
    if (movement?.movement_type === 'OPENING' && Number(v.quantity_delta) <= 0) {
      setApiError('Nilai koreksi Saldo Awal harus positif lebih dari 0.');
      return;
    }
    if (movement?.movement_type === 'WASTAGE' && Number(v.quantity_delta) >= 0) {
      setApiError('Mutasi kehilangan/rusak (WASTAGE) wajib menggunakan angka negatif.');
      return;
    }
    mutation.mutate(v);
  }

  return (
    <Drawer
      open={open && Boolean(movement)}
      onClose={() => !mutation.isPending && onClose()}
      size="md"
      title="Koreksi Mutasi Stok (Jurnal Pembalik)"
      description="Buku besar stok bersifat append-only (tidak pernah dihapus). Koreksi akan mencatat jurnal pembalik otomatis dan nilai baru dalam satu transaksi atomik."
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
            form="correct-movement-form"
            loading={mutation.isPending}
            disabled={belongsToOtherBranch}
            iconLeft={<Save className="h-4 w-4" />}
          >
            Simpan Koreksi
          </Button>
        </>
      }
    >
      {movement && (
        <form
          id="correct-movement-form"
          noValidate
          onSubmit={form.handleSubmit(handleValidated)}
          className="space-y-4"
        >
          {apiError && <Alert tone="danger">{apiError}</Alert>}
          {belongsToOtherBranch && (
            <Alert tone="warn">
              Mutasi ini milik gudang cabang lain. Pindah ke cabang terkait untuk mengoreksi mutasi
              ini.
            </Alert>
          )}

          <div className="space-y-1.5 rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {movement.product_name ?? movement.variant_name} ({movement.variant_sku})
              </span>
              <Badge tone="neutral">
                {STOCK_MOVEMENT_TYPE_LABELS[movement.movement_type] ?? movement.movement_type}
              </Badge>
            </div>
            <p className="text-ink-soft">
              Gudang: <strong>{movement.warehouse_name}</strong>
              {movement.batch_number ? ` · Batch: ${movement.batch_number}` : ''}
            </p>
            <p className="text-ink-soft">
              Delta sebelumnya:{' '}
              <strong className="font-mono text-ink">
                {Number(movement.quantity_delta) > 0
                  ? `+${Number(movement.quantity_delta)}`
                  : Number(movement.quantity_delta)}
              </strong>
              {movement.reason ? ` · "${movement.reason}"` : ''}
            </p>
          </div>

          <Alert tone="info">
            Sistem akan membalik delta lama (
            <strong>
              {Number(movement.quantity_delta) > 0
                ? `-${Number(movement.quantity_delta)}`
                : `+${Math.abs(Number(movement.quantity_delta))}`}
            </strong>
            ) lalu mencatat delta koreksi baru secara atomik agar jejak audit tetap utuh.
          </Alert>

          <Field
            label="Selisih Jumlah Baru (+/-)"
            htmlFor="corr-delta"
            required
            error={form.errors.quantity_delta}
            hint={
              movement.movement_type === 'OPENING'
                ? 'Saldo awal hasil koreksi wajib bernilai positif (> 0).'
                : movement.movement_type === 'WASTAGE'
                  ? 'Mutasi kehilangan/rusak (WASTAGE) wajib bernilai negatif (< 0).'
                  : 'Masukkan angka koreksi yang benar (positif atau negatif, bukan 0).'
            }
          >
            <DecimalUnitInput
              id="corr-delta"
              allowNegative
              maxDecimals={4}
              value={form.values.quantity_delta}
              invalid={Boolean(form.errors.quantity_delta)}
              placeholder="Contoh: 20 atau -3"
              onValueChange={(v) => form.setValue('quantity_delta', v)}
              onBlur={() => form.blur('quantity_delta')}
            />
          </Field>

          <Field
            label="Alasan Koreksi"
            htmlFor="corr-reason"
            required
            error={form.errors.reason}
          >
            <Input
              id="corr-reason"
              value={form.values.reason}
              invalid={Boolean(form.errors.reason)}
              placeholder="Contoh: Koreksi salah ketik jumlah opname awal"
              onChange={(e) => form.setValue('reason', e.target.value)}
              onBlur={() => form.blur('reason')}
            />
          </Field>
        </form>
      )}
    </Drawer>
  );
}
