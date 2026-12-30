import { describe, expect, it } from 'vitest';
import {
  createProductSchema,
  stockAdjustmentSchema,
} from '@/components/inventory/inventory.schemas';

describe('Skema Zod Milestone M4 (Inventaris & Penyesuaian Stok)', () => {
  it('memvalidasi pembuatan produk dengan harga desimal termasuk jenis SERVICE dan master katalog', () => {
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
    expect(
      createProductSchema.safeParse({
        sku: '',
        name: 'Jasa Grooming Kucing',
        kind: 'SERVICE',
        category_id: '11111111-1111-4111-8111-111111111111',
        unit_of_measure_id: '22222222-2222-4222-8222-222222222222',
        tax_rate_id: '33333333-3333-4333-8333-333333333333',
        base_unit: 'SESI',
        sell_price: '125000',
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
