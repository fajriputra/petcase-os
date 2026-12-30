'use client';

import { Minus, Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { PosProductTileProps } from './pos-product-tile.types';

const LOW_STOCK_THRESHOLD = 5;

/**
 * Kartu produk POS modern tanpa clutter SKU mentah:
 * - Gambar rasio bersih dengan elevasi halus saat hover
 * - Pil stok berkode warna (emerald normal / amber tipis <= 5 / rose Habis)
 * - Judul produk + varian bersih, harga ringkas 1 baris + satuan
 * - Saat sudah di keranjang: badge jumlah emerald + kontrol cepat - [input qty] + langsung di kartu
 */
export function PosProductTile({
  variant,
  inCartQty,
  onAdd,
  onDecrement,
  onSetQty,
}: PosProductTileProps) {
  const [draftQty, setDraftQty] = useState(String(inCartQty));

  useEffect(() => {
    setDraftQty(String(inCartQty));
  }, [inCartQty]);

  const hasStockInfo = variant.availableStock !== null;
  const stockQty = variant.availableStock ?? 0;
  const isOutOfStock = hasStockInfo && stockQty <= 0;
  const isLowStock = hasStockInfo && stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD;
  const reachedMax = hasStockInfo && !isOutOfStock && inCartQty >= stockQty;

  const stockPillClass = isOutOfStock
    ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/25'
    : isLowStock
      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/25'
      : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20';

  const stockPillText = isOutOfStock
    ? 'Habis'
    : isLowStock
      ? `Sisa ${stockQty} ${variant.baseUnit}`
      : `Stok ${stockQty} ${variant.baseUnit}`;

  function handleQtyChange(rawValue: string) {
    const digits = rawValue.replace(/[^\d]/g, '');
    if (digits === '') {
      setDraftQty('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    if (Number.isNaN(parsed)) {
      setDraftQty('');
      return;
    }
    if (parsed === 0) {
      setDraftQty('0');
      return;
    }
    if (hasStockInfo && parsed > stockQty) {
      setDraftQty(String(stockQty));
      onSetQty(variant, parsed);
      return;
    }
    setDraftQty(String(parsed));
    onSetQty(variant, parsed);
  }

  function commitDraftQty() {
    const trimmed = draftQty.trim();
    if (trimmed === '') {
      setDraftQty(String(inCartQty));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraftQty(String(inCartQty));
      return;
    }
    if (parsed <= 0) {
      onSetQty(variant, 0);
      return;
    }
    if (hasStockInfo && parsed > stockQty) {
      setDraftQty(String(stockQty));
      onSetQty(variant, parsed);
      return;
    }
    setDraftQty(String(parsed));
    if (parsed !== inCartQty) {
      onSetQty(variant, parsed);
    }
  }

  return (
    <div
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border bg-white text-left transition-all duration-150',
        inCartQty > 0
          ? 'border-emerald-600 shadow-sm ring-1 ring-emerald-600/20'
          : 'border-line',
        isOutOfStock
          ? 'cursor-not-allowed bg-paper/55 opacity-65'
          : 'hover:-translate-y-0.5 hover:border-forest-500 hover:shadow-md',
      )}
    >
      {/* Area klik utama (gambar + informasi produk) */}
      <button
        type="button"
        disabled={isOutOfStock || reachedMax}
        onClick={() => onAdd(variant)}
        className={cn(
          'flex flex-1 flex-col text-left focus:outline-none',
          isOutOfStock || reachedMax ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-paper-deep/35">
          <ProductThumbnail
            imageUrl={variant.imageUrl}
            alt={variant.name}
            className={cn(
              'h-full w-full rounded-none border-0 transition-transform duration-200',
              isOutOfStock ? 'grayscale-[65%]' : 'group-hover:scale-[1.03]',
            )}
            iconClassName="h-9 w-9"
          />

          {hasStockInfo && (
            <span
              className={cn(
                'absolute left-2.5 top-2.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-[2px]',
                stockPillClass,
              )}
            >
              {stockPillText}
            </span>
          )}

          {inCartQty > 0 && (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 font-mono text-xs font-bold text-white shadow-sm">
              <ShoppingCart className="h-3 w-3" aria-hidden="true" />
              {inCartQty}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-3.5 pb-2.5">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
            {variant.name}
          </p>
        </div>
      </button>

      {/* Footer harga & kontrol keranjang */}
      <div className="flex items-center justify-between gap-2 border-t border-line/70 px-3 py-2.5">
        <div className="min-w-0">
          <p className="whitespace-nowrap font-mono text-sm font-bold leading-none text-forest-800">
            {formatMoney(variant.price)}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-mute">per {variant.baseUnit}</p>
        </div>

        {isOutOfStock ? (
          <span className="shrink-0 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
            Habis
          </span>
        ) : inCartQty > 0 ? (
          <div className="inline-flex shrink-0 items-center rounded-lg border border-emerald-600/35 bg-emerald-50/70">
            <button
              type="button"
              aria-label={`Kurangi ${variant.name}`}
              onClick={() => onDecrement(variant.variantId)}
              className="inline-flex h-8 w-7 items-center justify-center rounded-l-lg text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={`Jumlah ${variant.name}`}
              value={draftQty}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => handleQtyChange(e.target.value)}
              onBlur={commitDraftQty}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setDraftQty(String(inCartQty));
                  e.currentTarget.blur();
                }
              }}
              className="h-8 w-9 border-x border-emerald-600/20 bg-white/80 text-center font-mono text-xs font-bold text-emerald-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-inset focus:ring-emerald-600"
            />
            <button
              type="button"
              aria-label={`Tambah ${variant.name}`}
              disabled={reachedMax}
              onClick={() => onAdd(variant)}
              className="inline-flex h-8 w-7 items-center justify-center rounded-r-lg text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdd(variant)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-forest-700 px-3 py-1.5 text-xs font-semibold text-paper transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah
          </button>
        )}
      </div>
    </div>
  );
}
