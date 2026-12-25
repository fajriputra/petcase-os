'use client';

import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { StockStatusBadge } from '@/components/shared/stock-status-badge';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { PosProductTileProps } from './pos-product-tile.types';

/**
 * Kartu produk pada Kasir POS yang menampilkan saldo stok gudang aktif
 * dan mencegah kasir menambahkan produk habis stok ke keranjang.
 */
export function PosProductTile({ variant, inCartQty, onAdd }: PosProductTileProps) {
  const hasStockInfo = variant.availableStock !== null;
  const isOutOfStock = hasStockInfo && variant.availableStock! <= 0;
  const reachedMax = hasStockInfo && !isOutOfStock && inCartQty >= variant.availableStock!;
  const isDisabled = isOutOfStock || reachedMax;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => onAdd(variant)}
      className={cn(
        'flex items-center gap-3 rounded-lg border border-line bg-white p-2.5 text-left transition-colors',
        isDisabled
          ? 'cursor-not-allowed bg-paper/50 opacity-65'
          : 'hover:border-forest-500 hover:bg-forest-50/40',
      )}
    >
      <ProductThumbnail
        imageUrl={variant.imageUrl}
        alt={variant.name}
        className={cn('h-14 w-14 shrink-0', isOutOfStock ? 'grayscale-[50%]' : '')}
        iconClassName="h-4 w-4"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-mono text-[11px] text-ink-mute">{variant.sku}</span>
          {hasStockInfo && (
            <StockStatusBadge stock={variant.availableStock} unit={variant.baseUnit} compact />
          )}
        </div>
        <span className="mt-0.5 line-clamp-2 block text-sm font-medium leading-snug text-ink">
          {variant.name}
        </span>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-forest-800">
            {formatMoney(variant.price)}
          </span>
          {isOutOfStock ? (
            <span className="text-[11px] font-medium text-danger-600">Stok gudang habis</span>
          ) : inCartQty > 0 ? (
            <span className="rounded-full bg-forest-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
              {inCartQty} di keranjang
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}
