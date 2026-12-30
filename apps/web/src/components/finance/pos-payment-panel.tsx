'use client';

import { AlertCircle, Banknote, CheckCircle2, Info } from 'lucide-react';
import { useMemo } from 'react';
import { Field, Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { AppliedVoucherInfo, MemberQrLookup, PosPaymentOption } from './finance.types';

export interface PosPaymentPanelProps {
  paymentOptions: PosPaymentOption[];
  activePaymentOption: PosPaymentOption;
  onSelectPaymentCode: (code: string) => void;
  showQrisHint: boolean;
  totalUnits: number;
  subtotalEstimate: number;
  appliedVoucher: AppliedVoucherInfo | null;
  voucherDiscountEstimate: number;
  activeMember: MemberQrLookup | null;
  memberDiscountEstimate: number;
  taxEstimate?: number;
  grandTotalEstimate: number;
  cashReceivedInput: string;
  onCashReceivedChange: (val: string) => void;
}

export function PosPaymentPanel({
  paymentOptions,
  activePaymentOption,
  onSelectPaymentCode,
  showQrisHint,
  totalUnits,
  subtotalEstimate,
  appliedVoucher,
  voucherDiscountEstimate,
  activeMember,
  memberDiscountEstimate,
  taxEstimate = 0,
  grandTotalEstimate,
  cashReceivedInput,
  onCashReceivedChange,
}: PosPaymentPanelProps) {
  const cashReceivedNum = useMemo(() => {
    const cleaned = cashReceivedInput.replace(/[^\d.]/g, '');
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [cashReceivedInput]);

  const hasCashInput = cashReceivedInput.trim() !== '';
  const cashDiff = cashReceivedNum - grandTotalEstimate;

  const quickCashChips = useMemo(() => {
    const chips: Array<{ amount: number; label: string }> = [];
    if (grandTotalEstimate > 0) {
      chips.push({ amount: grandTotalEstimate, label: 'Uang Pas' });
    }
    const fixedPresets: Array<{ amount: number; label: string }> = [
      { amount: 50000, label: 'Rp 50rb' },
      { amount: 100000, label: 'Rp 100rb' },
      { amount: 200000, label: 'Rp 200rb' },
    ];
    for (const preset of fixedPresets) {
      if (preset.amount !== grandTotalEstimate) {
        chips.push(preset);
      }
    }
    if (grandTotalEstimate > 200000) {
      const nextRounded = Math.ceil(grandTotalEstimate / 100000) * 100000;
      if (nextRounded > grandTotalEstimate) {
        chips.push({
          amount: nextRounded,
          label: `Rp ${Math.round(nextRounded / 1000)}rb`,
        });
      }
    }
    return chips;
  }, [grandTotalEstimate]);

  return (
    <div className="space-y-5">
      {/* Metode Pembayaran — Grid 2 Kolom Ringkas */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
          Metode Pembayaran
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {paymentOptions.map((opt) => {
            const selected = opt.code === activePaymentOption.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onSelectPaymentCode(opt.code)}
                className={cn(
                  'flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                  selected
                    ? 'border-forest-700 bg-forest-50/75 ring-1 ring-forest-700/20'
                    : 'border-line bg-white hover:bg-paper/45',
                )}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-snug text-ink">{opt.label}</p>
                  {opt.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-ink-mute">
                      {opt.description}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    'mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2',
                    selected
                      ? 'border-forest-700 bg-forest-700 shadow-[inset_0_0_0_2px_#fff]'
                      : 'border-line-strong bg-white',
                  )}
                />
              </button>
            );
          })}
        </div>

        {showQrisHint && (
          <div className="flex items-start gap-2 rounded-lg border border-line bg-paper/55 px-3 py-2 text-[11px] text-ink-soft">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
            <span>
              Opsi QRIS otomatis muncul setelah Anda menghubungkan Midtrans/Xendit di menu{' '}
              <strong>Integrasi</strong> atau mengunggah QRIS Statis di menu{' '}
              <strong>Cabang</strong>.
            </span>
          </div>
        )}
      </div>

      {/* Ringkasan Live Total */}
      <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-4 text-sm">
        <div className="flex justify-between text-ink-soft">
          <span>Subtotal ({totalUnits} item)</span>
          <span className="font-mono">{formatMoney(String(subtotalEstimate))}</span>
        </div>
        {appliedVoucher && voucherDiscountEstimate > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>
              Voucher <strong className="font-mono">{appliedVoucher.code}</strong>
            </span>
            <span className="font-mono font-semibold">
              -{formatMoney(String(voucherDiscountEstimate))}
            </span>
          </div>
        )}
        {memberDiscountEstimate > 0 && activeMember && (
          <div className="flex justify-between text-forest-700">
            <span>
              Diskon Member ({activeMember.tier_name} {activeMember.discount_percent}%)
            </span>
            <span className="font-mono font-semibold">
              -{formatMoney(String(memberDiscountEstimate))}
            </span>
          </div>
        )}
        {taxEstimate > 0 && (
          <div className="flex justify-between text-ink-soft">
            <span>Pajak / PPN</span>
            <span className="font-mono">{formatMoney(String(taxEstimate))}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold text-ink">
          <span>Grand Total</span>
          <span className="font-mono text-forest-800">
            {formatMoney(String(grandTotalEstimate))}
          </span>
        </div>
      </div>

      {/* Blok Pembayaran Tunai (CASH) */}
      {activePaymentOption.payment_method === 'CASH' && (
        <div className="space-y-3 rounded-xl border border-forest-600/25 bg-forest-50/40 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-forest-900">
            <Banknote className="h-4 w-4 text-forest-700" aria-hidden="true" />
            Pembayaran Tunai &amp; Kembalian
          </div>

          <Field label="Uang Tunai Diterima (Rp)" htmlFor="pos-cash-received">
            <Input
              id="pos-cash-received"
              type="number"
              min="0"
              step="500"
              placeholder="Masukkan nominal uang diterima…"
              value={cashReceivedInput}
              onChange={(e) => onCashReceivedChange(e.target.value)}
            />
          </Field>

          <div className="flex flex-wrap gap-1.5">
            {quickCashChips.map((chip) => {
              const isSelected = hasCashInput && cashReceivedNum === chip.amount;
              return (
                <button
                  key={`${chip.label}-${chip.amount}`}
                  type="button"
                  onClick={() => onCashReceivedChange(String(chip.amount))}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors',
                    isSelected
                      ? 'border-forest-700 bg-forest-700 text-white'
                      : 'border-line bg-white text-ink hover:border-forest-600 hover:bg-forest-50',
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {hasCashInput && (
            <div
              role="status"
              className={cn(
                'flex items-center justify-between gap-3 rounded-xl border px-4 py-3',
                cashDiff >= 0
                  ? 'border-emerald-600/25 bg-emerald-50 text-emerald-800'
                  : 'border-rose-600/30 bg-rose-50 text-rose-700',
              )}
            >
              <div className="flex items-center gap-2">
                {cashDiff >= 0 ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                )}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">
                    {cashDiff >= 0 ? 'Kembalian' : 'Kurang Bayar'}
                  </p>
                  {cashDiff < 0 && (
                    <p className="text-[11px]">
                      Nominal uang diterima belum mencukupi total tagihan.
                    </p>
                  )}
                </div>
              </div>
              <span className="font-mono text-lg font-bold">
                {formatMoney(String(Math.abs(cashDiff)))}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
