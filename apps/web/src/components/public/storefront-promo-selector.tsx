'use client';

import { Check, ChevronDown, ChevronUp, Loader2, Tag, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { StorefrontPromoSelectorProps } from './storefront-promo-selector.types';

/**
 * Widget pemilih & input kode promo/voucher pada ringkasan checkout toko online:
 * - 1-klik pilih dari daftar promo aktif cabang
 * - Ketik kode manual (untuk kode promo eksklusif dari WA/IG/kasir)
 * - Umpan balik real-time potongan diskon atau kekurangan minimal belanja
 */
export function StorefrontPromoSelector({
  promos,
  appliedCode,
  subtotalAmount,
  validation,
  validating,
  onApplyCode,
  onClearCode,
}: StorefrontPromoSelectorProps) {
  const [manualInput, setManualInput] = useState('');
  const [listOpen, setListOpen] = useState(false);

  const normalizedApplied = appliedCode.trim().toUpperCase();
  const hasDiscount = Boolean(
    validation?.valid && Number(validation.discount_amount ?? 0) > 0 && subtotalAmount > 0,
  );

  function handleApplyManual() {
    const clean = manualInput.trim().toUpperCase();
    if (!clean) return;
    onApplyCode(clean);
    setManualInput('');
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-forest-200/80 bg-forest-50/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-900">
          <Tag className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          <span>Promo &amp; Voucher Belanja</span>
        </div>
        {promos.length > 0 && (
          <button
            type="button"
            onClick={() => setListOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
          >
            <span>Pilih promo ({promos.length})</span>
            {listOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {normalizedApplied ? (
        <div
          className={cn(
            'rounded-lg border px-3 py-2 text-xs',
            validating
              ? 'border-line bg-white text-ink-soft'
              : hasDiscount
                ? 'border-forest-600/40 bg-white text-forest-900'
                : 'border-warn-600/35 bg-warn-50/80 text-warn-600',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {validating ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-forest-700" />
              ) : hasDiscount ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
              ) : (
                <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate font-mono font-semibold">{normalizedApplied}</span>
              {hasDiscount && validation && (
                <span className="shrink-0 rounded-full bg-forest-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
                  -{formatMoney(validation.discount_amount)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClearCode}
              aria-label="Hapus promo terpilih"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-mute hover:bg-paper-deep hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {validating ? (
            <p className="mt-1 text-[11px] text-ink-mute">Memeriksa syarat promo…</p>
          ) : subtotalAmount <= 0 ? (
            <p className="mt-1 text-[11px] text-ink-soft">
              Promo sudah dipasang — tambahkan produk ke keranjang agar potongan otomatis dihitung.
            </p>
          ) : hasDiscount && validation?.name ? (
            <p className="mt-1 text-[11px] text-forest-700">{validation.name} aktif di pesanan ini.</p>
          ) : validation?.reason ? (
            <p className="mt-1 text-[11px] font-medium">{validation.reason}</p>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyManual();
              }
            }}
            placeholder="Punya kode promo? Ketik di sini…"
            className="h-9 bg-white font-mono text-xs uppercase"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!manualInput.trim()}
            onClick={handleApplyManual}
          >
            Terapkan
          </Button>
        </div>
      )}

      {listOpen && promos.length > 0 && (
        <div className="space-y-1.5 border-t border-forest-200/70 pt-2.5">
          {promos.map((promo) => {
            const isSelected = promo.code.toUpperCase() === normalizedApplied;
            const minOrder = Number(promo.min_order_amount ?? 0);
            const meetsMin = subtotalAmount >= minOrder;
            return (
              <button
                key={promo.id}
                type="button"
                onClick={() => {
                  onApplyCode(promo.code.toUpperCase());
                  setListOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                  isSelected
                    ? 'border-forest-700 bg-white text-forest-900 shadow-2xs'
                    : 'border-line bg-white/90 text-ink hover:border-forest-600/50 hover:bg-white',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-forest-800">
                      {promo.code}
                    </span>
                    <span className="text-[11px] font-semibold text-forest-700">
                      {promo.discount_type === 'PERCENTAGE' || promo.discount_type === 'PERCENT'
                        ? `Diskon ${Number(promo.discount_value)}%`
                        : `Potongan ${formatMoney(promo.discount_value)}`}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-ink-soft">{promo.name}</p>
                  {minOrder > 0 && (
                    <p
                      className={cn(
                        'text-[10px]',
                        meetsMin ? 'text-ok-600' : 'text-ink-mute',
                      )}
                    >
                      Min. belanja {formatMoney(String(minOrder))}
                      {subtotalAmount > 0 && !meetsMin
                        ? ` (kurang ${formatMoney(String(minOrder - subtotalAmount))})`
                        : ''}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold',
                    isSelected
                      ? 'bg-forest-700 text-white'
                      : 'border border-forest-600/40 bg-forest-50 text-forest-800',
                  )}
                >
                  {isSelected ? 'Dipakai' : 'Pakai'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
