'use client';

import { useMutation } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { formatBoardingDateRange } from './boarding.utils';
import { BOARDING_PAYMENT_METHOD_OPTIONS } from './pet-services.constants';
import {
  confirmBoardingDepositSchema,
  type ConfirmBoardingDepositFormValues,
} from './pet-services.schemas';
import type { BoardingDepositInfo, BoardingReservationItem } from './pet-services.types';

function formatEditableAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(4)));
}

function buildInitialValues(
  reservation: BoardingReservationItem | null,
): ConfirmBoardingDepositFormValues {
  const required = Math.max(0, Number(reservation?.deposit?.deposit_amount ?? 0));
  const paid = Math.max(0, Number(reservation?.deposit?.deposit_paid_amount ?? 0));
  const remaining = Math.max(0, required - paid);
  return {
    amount_paid: formatEditableAmount(remaining > 0 ? remaining : required),
    payment_method: 'QRIS',
    reference_note: '',
  };
}

export function BoardingConfirmDepositDrawer({
  reservation,
  orgId,
  branchId,
  onClose,
  onConfirmed,
}: {
  reservation: BoardingReservationItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onConfirmed: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const syncedKeyRef = useRef('');

  const form = useZodForm(confirmBoardingDepositSchema, buildInitialValues(reservation));
  const resetForm = form.reset;

  useEffect(() => {
    if (!reservation) {
      syncedKeyRef.current = '';
      return;
    }
    const key = `${reservation.id}:${reservation.deposit?.deposit_amount ?? ''}:${reservation.deposit?.deposit_paid_amount ?? ''}`;
    if (syncedKeyRef.current !== key) {
      syncedKeyRef.current = key;
      setServerError(null);
      resetForm(buildInitialValues(reservation));
    }
  }, [reservation, resetForm]);

  const depositSummary = useMemo(() => {
    const required = Math.max(0, Number(reservation?.deposit?.deposit_amount ?? 0));
    const paid = Math.max(0, Number(reservation?.deposit?.deposit_paid_amount ?? 0));
    const remaining = Math.max(0, required - paid);
    return { required, paid, remaining };
  }, [reservation]);

  const parsedInputAmount = Number(form.values.amount_paid.trim());
  const isPartialPreview =
    Number.isFinite(parsedInputAmount) &&
    parsedInputAmount > 0 &&
    depositSummary.remaining > 0 &&
    parsedInputAmount < depositSummary.remaining;

  const confirmMut = useMutation({
    mutationFn: async (vals: ConfirmBoardingDepositFormValues) => {
      if (!reservation) return null;
      const numericAmount = Number(vals.amount_paid.trim());
      const res = await apiRequest<BoardingDepositInfo>(
        `/boarding-reservations/${reservation.id}/confirm-deposit`,
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {
            amount_paid: numericAmount.toFixed(4),
            payment_method: vals.payment_method,
            reference_note: vals.reference_note?.trim() || undefined,
          },
        },
      );
      return res.data;
    },
    onSuccess: async (data) => {
      setServerError(null);
      if (data?.deposit_status === 'PAID') {
        toast.success('Pembayaran DP penitipan berhasil dikonfirmasi lunas.');
      } else {
        toast.success('Pembayaran DP sebagian berhasil dicatat.');
      }
      syncedKeyRef.current = '';
      onClose();
      await onConfirmed();
    },
    onError: (err) => {
      setServerError(describeApiError(err, 'Gagal mengonfirmasi pembayaran DP reservasi.'));
    },
  });

  const handleClose = () => {
    if (confirmMut.isPending) return;
    syncedKeyRef.current = '';
    setServerError(null);
    onClose();
  };

  const formId = 'boarding-confirm-deposit-form';

  return (
    <Drawer
      open={Boolean(reservation)}
      onClose={handleClose}
      size="md"
      title="Konfirmasi Pembayaran DP Penitipan"
      description="Catat nominal, metode pembayaran, dan nomor referensi uang muka (DP) untuk reservasi Pet Hotel."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={confirmMut.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={confirmMut.isPending}
            loadingText="Menyimpan…"
            disabled={!branchId || !reservation}
          >
            Konfirmasi DP
          </Button>
        </>
      }
    >
      {reservation && (
        <form
          id={formId}
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((vals) => {
            setServerError(null);
            confirmMut.mutate(vals);
          })}
        >
          {serverError && <Alert tone="danger">{serverError}</Alert>}

          {/* Ringkasan Reservasi & DP */}
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4 text-sm">
            <div className="flex items-start gap-2.5">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{reservation.pet_name ?? '—'}</p>
                <p className="text-xs text-ink-soft">
                  Pemilik: {reservation.customer_name ?? '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-mute">
                  {formatBoardingDateRange(
                    reservation.planned_check_in,
                    reservation.planned_check_out,
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-line pt-3 text-xs">
              <div className="flex items-center justify-between gap-2 text-ink-soft">
                <span>DP Diwajibkan</span>
                <span className="font-mono font-medium text-ink">
                  {formatMoney(String(depositSummary.required))}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-ink-soft">
                <span>Sudah Dibayar</span>
                <span className="font-mono font-medium text-forest-700">
                  {formatMoney(String(depositSummary.paid))}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2 text-sm">
                <span className="font-semibold text-ink">Sisa DP Belum Dibayar</span>
                <span className="font-mono font-bold text-ink">
                  {formatMoney(String(depositSummary.remaining))}
                </span>
              </div>
            </div>
          </div>

          <Field
            label="Nominal DP Diterima (Rp)"
            error={form.errors.amount_paid}
            required
            hint={
              isPartialPreview
                ? `Nominal kurang dari sisa DP (${formatMoney(String(depositSummary.remaining))}); status DP akan tetap Menunggu DP sampai lunas.`
                : 'Masukkan nominal uang muka yang diterima saat ini (harus lebih dari Rp 0).'
            }
          >
            <Input
              type="text"
              inputMode="decimal"
              value={form.values.amount_paid}
              hasError={Boolean(form.errors.amount_paid)}
              onChange={(e) => form.setValue('amount_paid', e.target.value)}
              placeholder="Contoh: 100000"
            />
          </Field>

          <Field
            label="Metode Pembayaran DP"
            error={form.errors.payment_method}
            required
            hint="Metode ini otomatis tercatat sebagai referensi saat DP dipotong pada faktur check-out."
          >
            <Select
              value={form.values.payment_method}
              hasError={Boolean(form.errors.payment_method)}
              options={BOARDING_PAYMENT_METHOD_OPTIONS.map((opt) => ({
                value: opt.value,
                label: opt.label,
              }))}
              onChange={(e) =>
                form.setValue(
                  'payment_method',
                  e.target.value as ConfirmBoardingDepositFormValues['payment_method'],
                )
              }
            />
          </Field>

          <Field
            label="Catatan / No. Referensi Pembayaran (Opsional)"
            error={form.errors.reference_note}
            hint="Maksimal 200 karakter. Mis. No. Ref Transfer / Bukti QRIS / Nama Pengirim."
          >
            <Input
              maxLength={200}
              value={form.values.reference_note}
              hasError={Boolean(form.errors.reference_note)}
              onChange={(e) => form.setValue('reference_note', e.target.value)}
              placeholder="Mis. No. Ref Transfer / Bukti QRIS"
            />
          </Field>
        </form>
      )}
    </Drawer>
  );
}
