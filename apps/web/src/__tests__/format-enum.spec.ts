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

  it('memformat kode provider dan metode pembayaran CoolPay secara ramah Bahasa Indonesia', () => {
    expect(formatEnumLabel('COOLPAY')).toBe('CoolPay');
    expect(formatEnumLabel('VA_BSS')).toBe('VA Bank Sahabat Sampoerna');
    expect(formatEnumLabel('VA_SINARMAS')).toBe('VA Bank Sinarmas');
    expect(formatEnumLabel('RETAIL_ALFAMART')).toBe('Alfamart');
    expect(formatEnumLabel('RETAIL_ALFAMIDI')).toBe('Alfamidi');
    expect(formatEnumLabel('RETAIL_POS_INDONESIA')).toBe('Pos Indonesia');
    expect(formatEnumLabel('RETAIL_PEGADAIAN')).toBe('Pegadaian');
    expect(formatEnumLabel('RETAIL_DANDAN')).toBe('Dan+Dan');
  });
});
