import { describe, expect, it } from 'vitest';
import {
  createExpenseSchema,
  createVoucherSchema,
  openCashSessionSchema,
} from '@/components/finance/finance.schemas';

describe('Skema Zod Milestone M5 (POS, Keuangan & Promo)', () => {
  it('memvalidasi modal awal sesi kas, biaya & voucher', () => {
    expect(openCashSessionSchema.safeParse({ opening_balance: '500000' }).success).toBe(true);
    expect(openCashSessionSchema.safeParse({ opening_balance: '-10' }).success).toBe(false);
    expect(
      createExpenseSchema.safeParse({
        category: 'Listrik',
        description: 'PLN Bulanan',
        amount: '450000',
      }).success,
    ).toBe(true);
    expect(
      createVoucherSchema.safeParse({
        code: 'HEMAT10',
        name: 'Diskon 10%',
        discount_type: 'PERCENTAGE',
        discount_value: '10',
        starts_at: '2026-01-01',
        ends_at: '2027-01-01',
      }).success,
    ).toBe(true);
  });
});
