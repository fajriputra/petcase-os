import type { StockAvailabilityStatus } from './stock-status-badge.types';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function parseAvailableStock(raw: number | string | null | undefined): number {
  const num = Number(raw ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

export function getStockAvailabilityStatus(
  stock: number | string | null | undefined,
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
): StockAvailabilityStatus {
  const qty = parseAvailableStock(stock);
  if (qty <= 0) return 'OUT_OF_STOCK';
  if (qty <= lowStockThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}
