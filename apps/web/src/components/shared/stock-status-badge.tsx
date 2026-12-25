'use client';

import { Badge } from '@/components/ui/badge';
import type { StockStatusBadgeProps } from './stock-status-badge.types';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  getStockAvailabilityStatus,
  parseAvailableStock,
} from './stock-status-badge.utils';

/**
 * Badge indikator ketersediaan stok standar Pawsnora:
 * - 0 -> "Stok Habis" (merah/clay)
 * - 1..lowStockThreshold -> "Sisa X unit" (kuning/warn)
 * - > lowStockThreshold -> "Stok X unit" (netral/forest)
 */
export function StockStatusBadge({
  stock,
  unit = '',
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  compact = false,
}: StockStatusBadgeProps) {
  const qty = parseAvailableStock(stock);
  const status = getStockAvailabilityStatus(qty, lowStockThreshold);
  const unitSuffix = unit ? ` ${unit}` : '';

  if (status === 'OUT_OF_STOCK') {
    return <Badge tone="danger">{compact ? 'Habis' : 'Stok Habis'}</Badge>;
  }

  if (status === 'LOW_STOCK') {
    return (
      <Badge tone="warn">
        Sisa {qty}
        {unitSuffix}
      </Badge>
    );
  }

  return (
    <span className="font-mono text-xs text-ink-mute">
      Stok {qty}
      {unitSuffix}
    </span>
  );
}
