'use client';

import { MessageCircle, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { StorefrontProductCardProps } from './branch-storefront-product-card.types';

const LOW_STOCK_THRESHOLD = 5;

/**
 * Kartu produk etalase toko online per cabang bergaya modern tanpa clutter SKU mentah:
 * - Gambar 4:3 bersih dengan pil stok berkode warna (kiri atas) & badge keranjang emerald (kanan atas)
 * - Nama produk & varian bersih, harga ringkas 1 baris + satuan
 * - Tombol "+ Tambah" langsung berubah menjadi stepper "- [input manual] +" saat produk masuk keranjang
 */
export function StorefrontProductCard({
  item,
  cartQuantity,
  branchPhone,
  onAddToCart,
  onDecrementCart,
  onSetCartQuantity,
}: StorefrontProductCardProps) {
  const [draftQty, setDraftQty] = useState(String(cartQuantity));

  useEffect(() => {
    setDraftQty(String(cartQuantity));
  }, [cartQuantity]);

  const stockQty = parseAvailableStock(item.available_stock);
  const isOutOfStock = stockQty <= 0;
  const isLowStock = stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD;
  const reachedMaxStock = !isOutOfStock && cartQuantity >= stockQty;

  const stockPillClass = isOutOfStock
    ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/25'
    : isLowStock
      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/25'
      : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20';

  const stockPillText = isOutOfStock
    ? 'Habis'
    : isLowStock
      ? `Sisa ${stockQty} ${item.base_unit}`
      : `Stok ${stockQty} ${item.base_unit}`;

  const cleanVariant = item.variant_name?.trim() ?? '';
  const showVariantSubtitle =
    Boolean(cleanVariant) &&
    cleanVariant.toLowerCase() !== item.product_name.trim().toLowerCase() &&
    !['standar', 'standard', 'default'].includes(cleanVariant.toLowerCase());

  const cleanWaPhone = branchPhone ? branchPhone.replace(/[^\d]/g, '').replace(/^0/, '62') : '';
  const waHref = cleanWaPhone
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
        `Halo, apakah produk ${item.product_name}${showVariantSubtitle ? ` (${cleanVariant})` : ''} akan segera tersedia kembali?`,
      )}`
    : null;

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
    if (parsed > stockQty) {
      setDraftQty(String(stockQty));
      onSetCartQuantity(item, parsed);
      return;
    }
    setDraftQty(String(parsed));
    onSetCartQuantity(item, parsed);
  }

  function commitDraftQty() {
    const trimmed = draftQty.trim();
    if (trimmed === '') {
      setDraftQty(String(cartQuantity));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraftQty(String(cartQuantity));
      return;
    }
    if (parsed <= 0) {
      onSetCartQuantity(item, 0);
      return;
    }
    if (parsed > stockQty) {
      setDraftQty(String(stockQty));
      onSetCartQuantity(item, parsed);
      return;
    }
    setDraftQty(String(parsed));
    if (parsed !== cartQuantity) {
      onSetCartQuantity(item, parsed);
    }
  }

  return (
    <div
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border bg-white text-left transition-all duration-150',
        cartQuantity > 0
          ? 'border-emerald-600 shadow-sm ring-1 ring-emerald-600/20'
          : 'border-line',
        isOutOfStock
          ? 'bg-paper/55 opacity-75'
          : 'hover:-translate-y-0.5 hover:border-forest-500 hover:shadow-md',
      )}
    >
      {/* Area klik utama (gambar + nama & varian) */}
      <button
        type="button"
        disabled={isOutOfStock || reachedMaxStock}
        onClick={() => onAddToCart(item)}
        className={cn(
          'flex flex-1 flex-col text-left focus:outline-none',
          isOutOfStock || reachedMaxStock ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-paper-deep/35">
          <ProductThumbnail
            imageUrl={item.image_url}
            alt={
              showVariantSubtitle
                ? `${item.product_name} — ${cleanVariant}`
                : item.product_name
            }
            className={cn(
              'h-full w-full rounded-none border-0 transition-transform duration-200',
              isOutOfStock ? 'grayscale-[65%]' : 'group-hover:scale-[1.03]',
            )}
            iconClassName="h-9 w-9"
          />

          <span
            className={cn(
              'absolute left-2.5 top-2.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-[2px]',
              stockPillClass,
            )}
          >
            {stockPillText}
          </span>

          {cartQuantity > 0 && (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 font-mono text-xs font-bold text-white shadow-sm">
              <ShoppingCart className="h-3 w-3" aria-hidden="true" />
              {cartQuantity}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-3.5 pb-2.5">
          <div>
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
              {item.product_name}
            </h3>
            {showVariantSubtitle && (
              <p className="mt-0.5 truncate text-xs text-ink-soft">{cleanVariant}</p>
            )}
          </div>
        </div>
      </button>

      {/* Footer harga & kontrol keranjang */}
      <div className="flex items-center justify-between gap-2 border-t border-line/70 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="whitespace-nowrap font-mono text-sm font-bold leading-none text-forest-800">
            {formatMoney(item.sell_price)}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-mute">per {item.base_unit}</p>
        </div>

        {isOutOfStock ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
              >
                <MessageCircle className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                <span>Tanya WA</span>
              </a>
            )}
            <span className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
              Habis
            </span>
          </div>
        ) : cartQuantity > 0 ? (
          <div className="inline-flex shrink-0 items-center rounded-lg border border-emerald-600/35 bg-emerald-50/70">
            <button
              type="button"
              aria-label={`Kurangi ${item.product_name}`}
              onClick={() => onDecrementCart(item.variant_id)}
              className="inline-flex h-8 w-7 items-center justify-center rounded-l-lg text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={`Jumlah ${item.product_name}`}
              value={draftQty}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => handleQtyChange(e.target.value)}
              onBlur={commitDraftQty}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setDraftQty(String(cartQuantity));
                  e.currentTarget.blur();
                }
              }}
              className="h-8 w-9 border-x border-emerald-600/20 bg-white/80 text-center font-mono text-xs font-bold text-emerald-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-inset focus:ring-emerald-600"
            />
            <button
              type="button"
              aria-label={`Tambah ${item.product_name}`}
              disabled={reachedMaxStock}
              onClick={() => onAddToCart(item)}
              className="inline-flex h-8 w-7 items-center justify-center rounded-r-lg text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAddToCart(item)}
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
