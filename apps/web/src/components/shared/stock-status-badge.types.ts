export type StockAvailabilityStatus = 'OUT_OF_STOCK' | 'LOW_STOCK' | 'IN_STOCK';

export interface StockStatusBadgeProps {
  stock: number | string | null | undefined;
  unit?: string;
  lowStockThreshold?: number;
  compact?: boolean;
}
