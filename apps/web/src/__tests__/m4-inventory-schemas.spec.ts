import { describe, expect, it } from 'vitest';
import {
  createProductSchema,
  stockAdjustmentSchema,
} from '@/components/inventory/inventory.schemas';

describe('Skema Zod Milestone M4 (Inventaris & Penyesuaian Stok)', () => {
  it('memvalidasi pembuatan produk dengan harga desimal', () => {
    expect(
      createProductSchema.safeParse({
        sku: 'RC-400',
        name: 'Royal Canin 400g',
        kind: 'RETAIL',
        base_unit: 'PCS',
        sell_price: '85000.00',
        track_batch: false,
        track_expiry: false,
      }).success,
    ).toBe(true);
  });

  it('menolak delta stok bernilai 0', () => {
    const uid = '11111111-1111-4111-8111-111111111111';
    expect(
      stockAdjustmentSchema.safeParse({
        warehouse_id: uid,
        product_variant_id: uid,
        movement_type: 'ADJUSTMENT',
        quantity_delta: '0',
        reason: 'Coba nol',
      }).success,
    ).toBe(false);
  });
});
