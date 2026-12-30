'use client';

import { ArrowRight, MapPin, QrCode, Truck } from 'lucide-react';
import Link from 'next/link';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { StockStatusBadge } from '@/components/shared/stock-status-badge';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatEnumLabel, formatIdr } from '@/lib/format';
import { formatApproxDistanceKm } from './branch-interactive-map.utils';
import type { GlobalProductCardProps } from './global-product-card.types';

/**
 * Kartu produk lintas cabang pada halaman /discover/products dengan status stok jelas.
 */
export function GlobalProductCard({ item }: GlobalProductCardProps) {
  const stockQty = parseAvailableStock(item.available_stock);
  const isOutOfStock = stockQty <= 0;
  const cleanVariant = item.variant_name?.trim() ?? '';
  const showVariantSubtitle =
    Boolean(cleanVariant) &&
    cleanVariant.toLowerCase() !== item.product_name.trim().toLowerCase() &&
    !['standar', 'standard', 'default'].includes(cleanVariant.toLowerCase());
  const showQrisBadge = item.has_qris !== false;
  const isPickupOnly =
    Array.isArray(item.supported_couriers) &&
    (item.supported_couriers.length === 0 ||
      item.supported_couriers.every((courier) => {
        const code = courier.trim().toUpperCase();
        return code === 'SELF_PICKUP' || code === 'PICKUP';
      }));
  const showCourierBadge = !isPickupOnly;

  return (
    <div
      className={cn(
        'flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-white shadow-sm',
        isOutOfStock ? 'opacity-85' : 'card-interactive hover:border-forest-600/50',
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
          <span className="absolute left-3 top-3 rounded-full bg-danger-600/95 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
            Stok Habis
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="forest">{formatEnumLabel(item.kind)}</Badge>
            <StockStatusBadge stock={stockQty} unit={item.base_unit} />
          </div>
          <h2 className="mt-3 text-base font-semibold text-ink">{item.product_name}</h2>
          {showVariantSubtitle && (
            <p className="mt-0.5 text-xs text-ink-soft">{cleanVariant}</p>
          )}
          <p className="mt-3 font-mono text-lg font-bold tabular-nums text-forest-800">
            {formatIdr(item.sell_price)}
          </p>

          <div className="mt-3 space-y-1 border-t border-line/70 pt-3 text-xs text-ink-soft">
            <p className="font-medium text-ink">
              {item.org_name} — {item.branch_name}
            </p>
            <p className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
              <span>
                {item.city ?? 'Indonesia'}
                {item.distance_km !== null
                  ? ` · ${formatApproxDistanceKm(item.distance_km)}`
                  : ''}
              </span>
            </p>
            {(showQrisBadge || showCourierBadge) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {showQrisBadge && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink">
                    <QrCode className="h-3 w-3 text-forest-700" aria-hidden="true" />
                    QRIS
                  </span>
                )}
                {showCourierBadge && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink">
                    <Truck className="h-3 w-3 text-forest-700" aria-hidden="true" />
                    Kurir mulai {formatIdr(item.base_shipping_fee)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {isOutOfStock ? (
          <Link
            href={`/stores/${item.org_slug}/${item.branch_code}?tab=shop`}
            className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-paper px-3.5 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep"
          >
            <span>Stok Habis · Lihat Cabang</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href={`/stores/${item.org_slug}/${item.branch_code}?tab=shop`}
            className="touch-press mt-4 inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-forest-800"
          >
            <span>Beli di Cabang Ini</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}
