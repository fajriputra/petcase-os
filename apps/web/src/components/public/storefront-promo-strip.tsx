'use client';

import { Check, ChevronLeft, ChevronRight, Copy, TicketPercent } from 'lucide-react';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { PublicPromoVoucher } from './public.types';

export interface StorefrontPromoStripProps {
  promos: PublicPromoVoucher[];
  selectedPromoCode: string;
  onApplyPromo: (code: string) => void;
  onClearPromo: () => void;
  onCopyPromo: (code: string) => void;
  onOpenAllPromos: () => void;
}

function formatCompactDiscountStub(promo: PublicPromoVoucher): {
  eyebrow: string;
  value: string;
} {
  const isPercent = promo.discount_type === 'PERCENTAGE' || promo.discount_type === 'PERCENT';
  const num = Number(promo.discount_value);
  if (isPercent) {
    return {
      eyebrow: 'DISKON',
      value: `${Number.isFinite(num) ? num : promo.discount_value}%`,
    };
  }
  if (Number.isFinite(num) && num >= 1_000_000) {
    const jt = (num / 1_000_000).toFixed(num % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
    return { eyebrow: 'HEMAT', value: `Rp${jt}jt` };
  }
  if (Number.isFinite(num) && num >= 1_000) {
    const rb = Math.round(num / 1_000);
    return { eyebrow: 'HEMAT', value: `Rp${rb}rb` };
  }
  return { eyebrow: 'HEMAT', value: formatMoney(promo.discount_value) };
}

/**
 * Etalase Kupon Promo Cabang bergaya tiket diskon taktil (potongan vertikal putus-putus,
 * badge nominal/persen tebal, tombol 1-klik "Pakai Promo" + salin kode, panah gulir, & modal semua promo).
 */
export function StorefrontPromoStrip({
  promos,
  selectedPromoCode,
  onApplyPromo,
  onClearPromo,
  onCopyPromo,
  onOpenAllPromos,
}: StorefrontPromoStripProps) {
  const stripRef = useRef<HTMLDivElement>(null);

  if (promos.length === 0) return null;

  function scrollStrip(dir: -1 | 1) {
    stripRef.current?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  }

  return (
    <section className="rounded-2xl border border-forest-200/90 bg-gradient-to-br from-forest-50/85 via-paper/75 to-amber-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-forest-700 text-white shadow-sm">
            <TicketPercent className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-forest-950">
              Kupon Promo Aktif Cabang ({promos.length})
            </h2>
            <p className="text-[11px] text-ink-soft">
              Klik &ldquo;Pakai Promo&rdquo; untuk menerapkan potongan otomatis di checkout atau
              booking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {promos.length > 2 && (
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => scrollStrip(-1)}
                aria-label="Geser kupon promo ke kiri"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest-200 bg-white text-ink-soft shadow-sm transition-colors hover:bg-paper-deep hover:text-ink"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollStrip(1)}
                aria-label="Geser kupon promo ke kanan"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest-200 bg-white text-ink-soft shadow-sm transition-colors hover:bg-paper-deep hover:text-ink"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenAllPromos}
            className="touch-press inline-flex h-8 items-center gap-1 rounded-xl border border-forest-700/30 bg-white px-3 text-xs font-semibold text-forest-800 shadow-sm transition-colors hover:bg-forest-50"
          >
            <span>Lihat Semua Promo</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={stripRef}
        className="mt-3.5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-1.5 [scrollbar-width:thin]"
      >
        {promos.slice(0, 12).map((promo) => {
          const isApplied = selectedPromoCode === promo.code;
          const stub = formatCompactDiscountStub(promo);
          const minOrder = Number(promo.min_order_amount ?? 0);

          return (
            <article
              key={promo.id}
              className={cn(
                'relative flex w-[310px] shrink-0 snap-start overflow-hidden rounded-2xl border bg-white shadow-sm transition-all sm:w-[340px]',
                isApplied
                  ? 'border-forest-700 ring-2 ring-forest-600/25'
                  : 'border-forest-200/90 hover:border-forest-500/70 hover:shadow-sm',
              )}
            >
              {/* Potongan Kiri Tiket (Badge Diskon Bold) */}
              <div
                className={cn(
                  'flex w-[94px] shrink-0 flex-col items-center justify-center px-2 py-3.5 text-center',
                  isApplied
                    ? 'bg-gradient-to-br from-forest-800 to-forest-950 text-white'
                    : 'bg-gradient-to-br from-forest-700 to-forest-800 text-white',
                )}
              >
                <span className="text-[10px] font-bold tracking-[0.14em] text-amber-300">
                  {stub.eyebrow}
                </span>
                <span className="mt-0.5 font-mono text-lg font-extrabold leading-tight tracking-tight text-white">
                  {stub.value}
                </span>
              </div>

              {/* Pemisah Vertikal Putus-Putus dengan Coakan Tiket Atas & Bawah */}
              <div className="relative flex items-center" aria-hidden="true">
                <div className="h-full border-l-2 border-dashed border-forest-200" />
                <span className="absolute -left-[7px] -top-[7px] h-3.5 w-3.5 rounded-full border border-forest-200 bg-forest-50" />
                <span className="absolute -bottom-[7px] -left-[7px] h-3.5 w-3.5 rounded-full border border-forest-200 bg-forest-50" />
              </div>

              {/* Isi Kanan Tiket */}
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{promo.name}</p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                    {minOrder > 0
                      ? `Min. belanja ${formatMoney(promo.min_order_amount ?? '0')}`
                      : 'Tanpa minimal belanja'}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="max-w-[105px] truncate rounded-md border border-dashed border-forest-600/40 bg-forest-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
                    {promo.code}
                  </span>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => (isApplied ? onClearPromo() : onApplyPromo(promo.code))}
                      className={cn(
                        'touch-press inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold transition-colors',
                        isApplied
                          ? 'bg-forest-700 text-white hover:bg-forest-800'
                          : 'border border-forest-700 bg-forest-50 text-forest-800 hover:bg-forest-100',
                      )}
                    >
                      {isApplied && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span>{isApplied ? 'Dipakai' : 'Pakai Promo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyPromo(promo.code)}
                      title={`Salin kode ${promo.code}`}
                      aria-label={`Salin kode ${promo.code}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-paper/50 text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
