'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Info,
  Landmark,
  QrCode,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { INVOICE_STATUS_LABELS } from './finance.constants';
import type {
  InvoiceListItem,
  InvoicePaymentDrawerProps,
  InvoicePaymentMethod,
} from './finance.types';

export type { InvoicePaymentDrawerProps } from './finance.types';

interface PaymentMethodCardOption {
  method: InvoicePaymentMethod;
  qrisMode?: 'STATIC';
  label: string;
  description: string;
  icon: typeof Banknote;
}

const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodCardOption[] = [
  {
    method: 'CASH',
    label: 'Tunai (Wajib Sesi Kas)',
    description: 'Pembayaran uang tunai tercatat otomatis ke sesi kas aktif cabang.',
    icon: Banknote,
  },
  {
    method: 'QRIS',
    qrisMode: 'STATIC',
    label: 'QRIS Statis Cabang',
    description: 'Pelanggan scan QRIS statis cabang dan staf verifikasi mutasi.',
    icon: QrCode,
  },
  {
    method: 'CARD',
    label: 'Kartu Debit / Kredit (EDC)',
    description: 'Pembayaran melalui terminal mesin EDC kartu debit atau kredit.',
    icon: CreditCard,
  },
  {
    method: 'BANK_TRANSFER',
    label: 'Transfer Bank',
    description: 'Transfer ke rekening bank cabang yang telah dikonfirmasi masuk.',
    icon: Landmark,
  },
  {
    method: 'EWALLET',
    label: 'E-Wallet Manual',
    description: 'GoPay, OVO, DANA, ShopeePay, atau dompet digital manual.',
    icon: Wallet,
  },
];

interface CreatePaymentRequestPayload {
  payment_method: InvoicePaymentMethod;
  qris_mode?: 'STATIC';
  provider: 'MANUAL';
  provider_ref?: string;
  currency_code: string;
  amount: string;
  allocations: Array<{ invoice_id: string; amount: string }>;
}

interface PaymentSubmitVariables {
  invoiceId: string;
  submitKey: string;
  formattedAmount: string;
  currencyCode: string;
  body: CreatePaymentRequestPayload;
}

function roundMoney4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function computeRemainingBalance(invoice: InvoiceListItem | null): number {
  if (!invoice) return 0;
  const grandTotal = Number(invoice.grand_total);
  const amountPaid = Number(invoice.amount_paid);
  const amountCredited = Number(invoice.amount_credited ?? 0);
  if (!Number.isFinite(grandTotal) || !Number.isFinite(amountPaid)) return 0;
  const safeCredited = Number.isFinite(amountCredited) ? amountCredited : 0;
  const collectibleTotal = Math.max(0, grandTotal - safeCredited);
  return roundMoney4(Math.max(0, collectibleTotal - amountPaid));
}

function parseNumberInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function InvoicePaymentDrawer({
  invoice,
  orgId,
  branchId,
  onClose,
  onPaid,
}: InvoicePaymentDrawerProps) {
  const queryClient = useQueryClient();
  const submitCounterRef = useRef(0);

  const remaining = useMemo(() => computeRemainingBalance(invoice), [invoice]);
  const currencyCode = invoice?.currency_code || 'IDR';
  const amountCreditedNum = Number(invoice?.amount_credited ?? 0);

  const [amountInput, setAmountInput] = useState('');
  const [touchedAmount, setTouchedAmount] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<InvoicePaymentMethod>('CASH');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [providerRef, setProviderRef] = useState('');

  useEffect(() => {
    if (!invoice) return;
    setAmountInput(remaining > 0 ? String(remaining) : '');
    setTouchedAmount(false);
    setPaymentMethod('CASH');
    setCashReceivedInput('');
    setProviderRef('');
  }, [invoice, remaining]);

  const parsedAmount = useMemo(() => parseNumberInput(amountInput), [amountInput]);
  const roundedAmount = useMemo(
    () => (Number.isFinite(parsedAmount) ? roundMoney4(parsedAmount) : Number.NaN),
    [parsedAmount],
  );

  const amountValidationError = useMemo(() => {
    if (!invoice) return null;
    if (remaining <= 0) {
      return 'Faktur ini sudah tidak memiliki sisa tagihan.';
    }
    if (amountInput.trim() === '') {
      return 'Nominal pembayaran wajib diisi.';
    }
    if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
      return 'Nominal pembayaran harus lebih besar dari Rp 0.';
    }
    if (roundedAmount > remaining) {
      return `Nominal pembayaran tidak boleh melebihi sisa tagihan (${formatMoney(String(remaining), currencyCode)}).`;
    }
    return null;
  }, [amountInput, currencyCode, invoice, remaining, roundedAmount]);

  const isAmountEdited = useMemo(() => {
    if (!invoice || remaining <= 0) return false;
    if (amountInput.trim() === '' || !Number.isFinite(roundedAmount)) return true;
    return Math.abs(roundedAmount - remaining) > 0.0001;
  }, [amountInput, invoice, remaining, roundedAmount]);

  const isFullPayment = useMemo(
    () =>
      !amountValidationError &&
      Number.isFinite(roundedAmount) &&
      Math.abs(roundedAmount - remaining) <= 0.0001,
    [amountValidationError, remaining, roundedAmount],
  );

  const remainingAfterPayment = useMemo(() => {
    if (amountValidationError || !Number.isFinite(roundedAmount)) return remaining;
    return roundMoney4(Math.max(0, remaining - roundedAmount));
  }, [amountValidationError, remaining, roundedAmount]);

  const effectiveCashTarget = useMemo(() => {
    if (!amountValidationError && Number.isFinite(roundedAmount) && roundedAmount > 0) {
      return roundedAmount;
    }
    return remaining;
  }, [amountValidationError, remaining, roundedAmount]);

  const cashReceivedNum = useMemo(() => {
    const cleaned = cashReceivedInput.replace(/[^\d.]/g, '');
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [cashReceivedInput]);

  const hasCashReceived = cashReceivedInput.trim() !== '';
  const cashDiff = roundMoney4(cashReceivedNum - effectiveCashTarget);

  const quickCashChips = useMemo(
    () => [
      { id: 'exact', amount: effectiveCashTarget, label: 'Uang Pas' },
      { id: '50k', amount: 50000, label: 'Rp 50rb' },
      { id: '100k', amount: 100000, label: 'Rp 100rb' },
      { id: '200k', amount: 200000, label: 'Rp 200rb' },
    ],
    [effectiveCashTarget],
  );

  const payMutation = useMutation({
    mutationFn: ({ invoiceId, submitKey, body }: PaymentSubmitVariables) =>
      apiRequest('/payments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `pay-inv-${invoiceId}-${submitKey}`,
        body,
      }),
    onSuccess: async (_res, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'invoices'],
      });
      toast.success(
        `Pembayaran sebesar ${formatMoney(variables.formattedAmount, variables.currencyCode)} berhasil dicatat! Status faktur diperbarui.`,
      );
      onClose();
      await onPaid();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mencatat pembayaran faktur.'));
    },
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!invoice || payMutation.isPending) return;
    setTouchedAmount(true);
    if (amountValidationError || !Number.isFinite(roundedAmount)) return;

    const formattedAmount = roundedAmount.toFixed(4);
    const trimmedRef = providerRef.trim();
    const selectedOption = PAYMENT_METHOD_OPTIONS.find((opt) => opt.method === paymentMethod);
    submitCounterRef.current += 1;
    const submitKey = `${Date.now()}-${submitCounterRef.current}`;

    const body: CreatePaymentRequestPayload = {
      payment_method: paymentMethod,
      ...(selectedOption?.qrisMode ? { qris_mode: selectedOption.qrisMode } : {}),
      provider: 'MANUAL',
      ...(trimmedRef ? { provider_ref: trimmedRef } : {}),
      currency_code: currencyCode,
      amount: formattedAmount,
      allocations: [{ invoice_id: invoice.id, amount: formattedAmount }],
    };

    payMutation.mutate({
      invoiceId: invoice.id,
      submitKey,
      formattedAmount,
      currencyCode,
      body,
    });
  };

  return (
    <Drawer
      open={Boolean(invoice)}
      onClose={() => {
        if (!payMutation.isPending) onClose();
      }}
      size="md"
      title={invoice ? `Catat Pembayaran ${invoice.invoice_number}` : 'Catat Pembayaran Faktur'}
      description="Catat pelunasan penuh atau pembayaran sebagian untuk faktur cabang ini."
      footer={
        invoice ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={payMutation.isPending}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="invoice-payment-form"
              variant="primary"
              className="bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-emerald-600/50"
              loading={payMutation.isPending}
              loadingText="Menyimpan…"
              disabled={Boolean(amountValidationError) || remaining <= 0}
              iconLeft={<CheckCircle2 className="h-4 w-4" />}
            >
              {isFullPayment ? 'Lunasi Faktur' : 'Catat Pembayaran'}
            </Button>
          </>
        ) : undefined
      }
    >
      {invoice && (
        <form id="invoice-payment-form" noValidate onSubmit={handleSubmit} className="space-y-5">
          {/* Ringkasan Faktur & Sisa Tagihan */}
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-[11px] text-ink-mute">Nomor Faktur</p>
                <p className="font-mono text-sm font-semibold text-ink">
                  {invoice.invoice_number}
                </p>
              </div>
              <Badge tone={invoice.status === 'PAID' ? 'forest' : 'ochre'}>
                {INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status}
              </Badge>
            </div>

            <div className="border-t border-line pt-2.5">
              <p className="text-[11px] text-ink-mute">Pelanggan</p>
              <p className="font-medium text-ink">
                {invoice.customer_name ?? 'Pelanggan Walk-In'}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-line pt-2.5">
              <div className="flex items-center justify-between text-ink-soft">
                <span>Total Tagihan</span>
                <span className="font-mono font-medium text-ink">
                  {formatMoney(invoice.grand_total, currencyCode)}
                </span>
              </div>
              {amountCreditedNum > 0 && (
                <div className="flex items-center justify-between text-ink-soft">
                  <span>Nota Kredit</span>
                  <span className="font-mono text-forest-700">
                    -{formatMoney(invoice.amount_credited, currencyCode)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-ink-soft">
                <span>Sudah Dibayar</span>
                <span className="font-mono text-forest-700">
                  {formatMoney(invoice.amount_paid, currencyCode)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-emerald-600/25 bg-emerald-50/80 px-3 py-2.5">
              <span className="text-xs font-semibold text-emerald-900">Sisa Tagihan</span>
              <span className="font-mono text-base font-bold text-emerald-800">
                {formatMoney(String(remaining), currencyCode)}
              </span>
            </div>
          </div>

          {/* Nominal Pembayaran */}
          <Field
            label="Nominal Pembayaran (Rp)"
            htmlFor="inv-payment-amount"
            required
            error={touchedAmount ? (amountValidationError ?? undefined) : undefined}
            hint={
              !amountValidationError
                ? isFullPayment
                  ? 'Pelunasan penuh — status faktur akan otomatis diperbarui menjadi Lunas.'
                  : `Pembayaran sebagian — sisa tagihan setelah pembayaran: ${formatMoney(String(remainingAfterPayment), currencyCode)}.`
                : undefined
            }
          >
            <div className="flex items-center gap-2">
              <Input
                id="inv-payment-amount"
                type="number"
                min="0"
                max={String(remaining)}
                step="any"
                placeholder={String(remaining)}
                invalid={Boolean(touchedAmount && amountValidationError)}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setTouchedAmount(true);
                }}
                onBlur={() => setTouchedAmount(true)}
                className="font-mono font-semibold"
              />
              {isAmountEdited && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setAmountInput(String(remaining));
                    setTouchedAmount(false);
                  }}
                >
                  Isi Sisa Penuh
                </Button>
              )}
            </div>
          </Field>

          {/* Metode Pembayaran — 2 Kolom Selectable Cards */}
          <div className="space-y-2.5">
            <p className="text-[13px] font-medium text-ink">
              Metode Pembayaran <span className="text-danger-600">*</span>
            </p>
            <div
              role="radiogroup"
              aria-label="Metode Pembayaran"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {PAYMENT_METHOD_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = paymentMethod === opt.method;
                return (
                  <button
                    key={opt.method}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPaymentMethod(opt.method)}
                    className={cn(
                      'flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      selected
                        ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700/20'
                        : 'border-line bg-white hover:bg-paper/45',
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <Icon
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          selected ? 'text-emerald-700' : 'text-ink-mute',
                        )}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-snug text-ink">{opt.label}</p>
                        <p className="mt-0.5 text-[11px] leading-tight text-ink-mute">
                          {opt.description}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2',
                        selected
                          ? 'border-emerald-700 bg-emerald-700 shadow-[inset_0_0_0_2px_#fff]'
                          : 'border-line-strong bg-white',
                      )}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Helper Tunai & Kembalian */}
          {paymentMethod === 'CASH' && (
            <div className="space-y-3 rounded-xl border border-emerald-600/25 bg-emerald-50/35 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                <Banknote className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Hitung Uang Tunai &amp; Kembalian (Opsional)
              </div>

              <Field label="Uang Diterima (Rp)" htmlFor="inv-payment-cash-received">
                <Input
                  id="inv-payment-cash-received"
                  type="number"
                  min="0"
                  step="500"
                  placeholder="Masukkan nominal uang tunai yang diterima…"
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  className="font-mono"
                />
              </Field>

              <div className="flex flex-wrap gap-1.5">
                {quickCashChips.map((chip) => {
                  const isSelected = hasCashReceived && Math.abs(cashReceivedNum - chip.amount) < 0.0001;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setCashReceivedInput(String(chip.amount))}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors',
                        isSelected
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-line bg-white text-ink hover:border-emerald-600 hover:bg-emerald-50',
                      )}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {hasCashReceived && (
                <div
                  role="status"
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5',
                    cashDiff >= 0
                      ? 'border-emerald-600/25 bg-emerald-50 text-emerald-800'
                      : 'border-rose-600/30 bg-rose-50 text-rose-700',
                  )}
                >
                  <div className="flex items-center gap-2">
                    {cashDiff >= 0 ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    )}
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide">
                        {cashDiff >= 0 ? 'Kembalian' : 'Kurang Bayar'}
                      </p>
                      {cashDiff < 0 && (
                        <p className="text-[11px]">
                          Uang diterima masih kurang dari nominal pembayaran.
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-base font-bold">
                    {formatMoney(String(Math.abs(cashDiff)), currencyCode)}
                  </span>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Pembayaran <strong>Tunai</strong> memerlukan <strong>Sesi Kas terbuka (OPEN)</strong>{' '}
                  pada cabang ini di menu <strong>Kasir (POS)</strong> agar arus kas tercatat rapi.
                </span>
              </div>
            </div>
          )}

          {/* No. Referensi / Catatan (Opsional) */}
          <Field
            label="No. Referensi / Catatan (Opsional)"
            htmlFor="inv-payment-provider-ref"
            hint="Contoh: Nomor approval EDC, ID mutasi QRIS, atau nama pengirim transfer bank."
          >
            <Input
              id="inv-payment-provider-ref"
              maxLength={160}
              placeholder="Opsional — mis. EDC-004821 / Transfer BCA a.n. Budi"
              value={providerRef}
              onChange={(e) => setProviderRef(e.target.value)}
            />
          </Field>
        </form>
      )}
    </Drawer>
  );
}
