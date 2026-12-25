import { describe, expect, it } from 'vitest';
import {
  getStockAvailabilityStatus,
  parseAvailableStock,
} from '@/components/shared/stock-status-badge.utils';

describe('stock-status-badge.utils (UX Stok Habis & Stok Menipis)', () => {
  it('menormalkan nilai stok negatif, NaN, null, atau string desimal ke bilangan bulat aman', () => {
    expect(parseAvailableStock(null)).toBe(0);
    expect(parseAvailableStock(undefined)).toBe(0);
    expect(parseAvailableStock('-3')).toBe(0);
    expect(parseAvailableStock('abc')).toBe(0);
    expect(parseAvailableStock('0')).toBe(0);
    expect(parseAvailableStock('4.8')).toBe(4);
    expect(parseAvailableStock(12)).toBe(12);
  });

  it('mengklasifikasikan status stok OUT_OF_STOCK, LOW_STOCK, dan IN_STOCK secara akurat', () => {
    expect(getStockAvailabilityStatus(0)).toBe('OUT_OF_STOCK');
    expect(getStockAvailabilityStatus('0')).toBe('OUT_OF_STOCK');
    expect(getStockAvailabilityStatus(-1)).toBe('OUT_OF_STOCK');

    expect(getStockAvailabilityStatus(1)).toBe('LOW_STOCK');
    expect(getStockAvailabilityStatus(5)).toBe('LOW_STOCK');
    expect(getStockAvailabilityStatus('3.5')).toBe('LOW_STOCK');

    expect(getStockAvailabilityStatus(6)).toBe('IN_STOCK');
    expect(getStockAvailabilityStatus('25')).toBe('IN_STOCK');
    expect(getStockAvailabilityStatus(3, 2)).toBe('IN_STOCK');
  });
});
