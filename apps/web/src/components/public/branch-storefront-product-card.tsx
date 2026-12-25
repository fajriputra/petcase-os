'use client';

import { MessageCircle } from 'lucide-react';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { StockStatusBadge } from '@/components/shared/stock-status-badge';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { StorefrontProductCardProps } from './branch-storefront-product-card.types';

/**
 * Kartu produk pada etalase toko per cabang dengan penanganan stok habis, stok menipis,
 * pembatasan jumlah sesuai stok tersedia, serta tautan tanya cabang bila stok kosong.
 */
export function StorefrontProductCard({
  item,
  cartQuantity,
  branchPhone,
  onAddToCart,
}: StorefrontProductCardProps) {
  const stockQty = parseAvailableStock(item.available_stock);
  const isOutOfStock = stockQty <= 0;
  const reachedMaxStock = !isOutOfStock && cartQuantity >= stockQty;

  const cleanWaPhone = branchPhone ? branchPhone.replace(/[^\d]/g, '').replace(/^0/, '62') : '';
  const waHref = cleanWaPhone
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
        `Halo, apakah produk ${item.product_name} (${item.variant_name}) akan segera tersedia kembali?`,
      )}`
    : null;

  return (
    <div
      className={cn(
        'flex flex-col justify-between overflow-hidden rounded-xl border border-line bg-paper/30',
        isOutOfStock
          ? 'opacity-85 transition-opacity'
          : 'card-interactive hover:border-forest-600/50',
      )}
    >
      <div className="relative">
        <ProductThumbnail
          imageUrl={item.image_url}
          alt={`${item.product_name} — ${item.variant_name}`}
          className={cn(
            'aspect-[16/10] w-full rounded-none border-0 border-b border-line',
            isOutOfStock ? 'opacity-55 grayscale-[40%]' : '',
          )}
          iconClassName="h-7 w-7"
        />
        {isOutOfStock && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-danger-600/95 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
            Stok Habis
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="font-mono text-[11px] text-ink-mute">{item.sku}</p>
          <h3 className="mt-1 font-medium text-ink">{item.product_name}</h3>
          <p className="text-xs text-ink-soft">{item.variant_name}</p>
          <p className="mt-2 font-mono text-sm font-semibold text-forest-800">
            {formatMoney(item.sell_price)}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <StockStatusBadge stock={stockQty} unit={item.base_unit} />
          {isOutOfStock ? (
            <div className="flex items-center gap-1.5">
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink hover:bg-paper-deep"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Tanya WA</span>
                </a>
              )}
              <Button size="sm" variant="secondary" disabled>
                Habis
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={reachedMaxStock}
              onClick={() => onAddToCart(item)}
            >
              {reachedMaxStock
                ? 'Maks. stok'
                : cartQuantity > 0
                  ? `Tambah (${cartQuantity})`
                  : 'Tambah'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
