import { describe, expect, it } from 'vitest';
import { formatEnumLabel, formatEnumStringIfCode } from '@/lib/format';

describe('formatEnumLabel & formatEnumStringIfCode', () => {
  it('memformat kode enum dengan underscore menjadi label rapi tanpa underscore', () => {
    expect(formatEnumLabel('RATING_TERBAIK')).toBe('Rating Terbaik');
    expect(formatEnumLabel('PENDING_PAYMENT')).toBe('Menunggu Pembayaran');
    expect(formatEnumLabel('THIRD_PARTY_COURIER')).toBe('Kurir Pihak Ketiga');
    expect(formatEnumLabel('CUSTOM_STATUS_BARU')).toBe('Custom Status Baru');
    expect(formatEnumLabel('CUSTOM_STATUS_BARU')).not.toContain('_');
  });

  it('hanya menyentuh kode UPPER_SNAKE_CASE di Badge dan membiarkan teks biasa utuh', () => {
    expect(formatEnumStringIfCode('RATING_TERBAIK')).toBe('Rating Terbaik');
    expect(formatEnumStringIfCode('READY_FOR_PICKUP')).toBe('Siap Diambil');
    expect(formatEnumStringIfCode('IGD Siaga')).toBe('IGD Siaga');
    expect(formatEnumStringIfCode('SKU-100')).toBe('SKU-100');
  });
});
