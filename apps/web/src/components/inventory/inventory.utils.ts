import { MANUAL_REVERSIBLE_MOVEMENT_TYPES } from './inventory.constants';
import type { StockBalanceItem, StockMovementItem } from './inventory.types';

export interface VariantStockSummary {
  /** Stok tersedia pada baris tepat (batchId terpilih atau non-batch). */
  available: number;
  /** Stok fisik (on hand) pada baris tepat. */
  onHand: number;
  /** Stok yang direservasi pada baris tepat. */
  reserved: number;
  /** Total stok tersedia lintas semua batch di gudang tersebut. */
  totalAcrossBatches: number;
  /** Daftar baris batch yang memiliki saldo pada gudang + varian ini. */
  batches: Array<{
    batchId: string;
    batchNumber: string;
    expiresAt: string | null;
    available: number;
    onHand: number;
  }>;
  baseUnit: string;
}

/**
 * Menghitung stok tersedia dari daftar `StockBalanceItem` untuk kombinasi
 * `(warehouseId, productVariantId, batchId)`.
 */
export function computeVariantStockSummary(
  balances: readonly StockBalanceItem[],
  warehouseId: string,
  productVariantId: string,
  batchId?: string | null,
): VariantStockSummary {
  if (!warehouseId || !productVariantId) {
    return {
      available: 0,
      onHand: 0,
      reserved: 0,
      totalAcrossBatches: 0,
      batches: [],
      baseUnit: '',
    };
  }

  const matched = balances.filter(
    (b) => b.warehouse_id === warehouseId && b.product_variant_id === productVariantId,
  );

  const normalizedBatch = batchId || null;
  let onHand = 0;
  let reserved = 0;
  let totalAcrossBatches = 0;
  let baseUnit = '';
  const batches: VariantStockSummary['batches'] = [];

  for (const row of matched) {
    const qtyOnHand = Number(row.quantity_on_hand) || 0;
    const qtyReserved = Number(row.quantity_reserved ?? '0') || 0;
    const qtyAvail = Math.max(0, qtyOnHand - qtyReserved);
    if (!baseUnit && row.base_unit) baseUnit = row.base_unit;
    totalAcrossBatches += qtyAvail;

    if (row.batch_id) {
      batches.push({
        batchId: row.batch_id,
        batchNumber: row.batch_number ?? row.batch_id.slice(0, 8),
        expiresAt: row.expires_at,
        available: qtyAvail,
        onHand: qtyOnHand,
      });
    }

    if ((row.batch_id ?? null) === normalizedBatch) {
      onHand += qtyOnHand;
      reserved += qtyReserved;
    }
  }

  return {
    available: Math.max(0, onHand - reserved),
    onHand,
    reserved,
    totalAcrossBatches,
    batches,
    baseUnit,
  };
}

/**
 * Menentukan apakah suatu baris mutasi stok dapat dikoreksi / dibatalkan lewat jurnal pembalik.
 */
export function isManualReversibleMovement(m: StockMovementItem): boolean {
  if (m.is_reversed) return false;
  if (m.reference_type === 'MOVEMENT_REVERSAL') return false;
  if (m.reference_type !== null && m.reference_type !== 'MANUAL_ADJUSTMENT') return false;
  return MANUAL_REVERSIBLE_MOVEMENT_TYPES.has(m.movement_type);
}
