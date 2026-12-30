import { describe, expect, it } from 'vitest';
import {
  clampDecimalOnBlur,
  formatCodeByMode,
  formatCurrencyDisplay,
  formatIndonesiaPhoneDisplay,
  formatNpwpInput,
  formatNsfpInput,
  isValidIndonesiaPhone,
  isValidNpwp,
  isValidNsfp,
  parseCurrencyInput,
  parseDecimalInput,
  parsePercentInput,
  parsePhoneCanonical,
} from '@/lib/input-formatters';

describe('input-formatters (Fase 1 Standarisasi Format Input)', () => {
  it('formats and parses Indonesian Rupiah cleanly (display formatted, store canonical)', () => {
    expect(parseCurrencyInput('Rp 1.250.000')).toBe('1250000');
    expect(parseCurrencyInput('Rp 150.000,00')).toBe('150000');
    expect(parseCurrencyInput('00025000')).toBe('25000');
    expect(parseCurrencyInput('abc-500')).toBe('500');
    expect(parseCurrencyInput('-50000', { allowNegative: true })).toBe('-50000');
    // Simulasi ketik digit bertahap: "1.500" + "0" -> "1.5000" HARUS menjadi "15000" (bukan terpotong jadi "1"!)
    expect(parseCurrencyInput('1.5000')).toBe('15000');
    expect(formatCurrencyDisplay(parseCurrencyInput('1.5000'))).toBe('15.000');
    expect(parseCurrencyInput('15.0000')).toBe('150000');
    expect(formatCurrencyDisplay(parseCurrencyInput('15.0000'))).toBe('150.000');
    expect(parseCurrencyInput('150.0000')).toBe('1500000');
    expect(formatCurrencyDisplay(parseCurrencyInput('150.0000'))).toBe('1.500.000');
    expect(parseCurrencyInput('1.5000', { allowDecimal: true })).toBe('15000');
    // Nilai kanonis backend berdesimal ".0000" tetap tampil bersih sebagai angka bulat
    expect(formatCurrencyDisplay('1250000')).toBe('1.250.000');
    expect(formatCurrencyDisplay('150000.0000')).toBe('150.000');
    expect(formatCurrencyDisplay('-75000', { allowNegative: true })).toBe('-75.000');
    expect(formatCurrencyDisplay('125000.5', { allowDecimal: true })).toBe('125.000,5');
    expect(parseCurrencyInput('125.000,75', { allowDecimal: true })).toBe('125000.75');
  });

  it('formats NPWP 15-digit legacy and 16-digit NIK/NPWP16 (PMK 112/2022)', () => {
    expect(formatNpwpInput('024189205014000')).toBe('02.418.920.5-014.000');
    expect(isValidNpwp('02.418.920.5-014.000')).toBe(true);
    expect(formatNpwpInput('3174051204910001')).toBe('3174.0512.0491.0001');
    expect(isValidNpwp('3174.0512.0491.0001')).toBe(true);
    expect(isValidNpwp('02.418.920')).toBe(false);
  });

  it('formats DJP NSFP 16-digit tax invoice serial number', () => {
    expect(formatNsfpInput('0100012612345678')).toBe('010.001-26.12345678');
    expect(isValidNsfp('010.001-26.12345678')).toBe(true);
    expect(isValidNsfp('010.001')).toBe(false);
  });

  it('formats and normalizes Indonesian phone and WhatsApp numbers', () => {
    expect(formatIndonesiaPhoneDisplay('081284112233')).toBe('0812-8411-2233');
    expect(formatIndonesiaPhoneDisplay('+6281284112233')).toBe('+62 812-8411-2233');
    expect(formatIndonesiaPhoneDisplay('0217191234')).toBe('021-7191-234');
    expect(parsePhoneCanonical('+62 812-8411-2233')).toBe('+6281284112233');
    expect(parsePhoneCanonical('0812-8411-2233')).toBe('081284112233');
    expect(isValidIndonesiaPhone('+62 812-8411-2233')).toBe(true);
    expect(isValidIndonesiaPhone('0812')).toBe(false);
  });

  it('handles percentages and clinical decimals with comma or dot', () => {
    expect(parsePercentInput('11%')).toBe('11');
    expect(parsePercentInput('15,55')).toBe('15.55');
    expect(parsePercentInput('150')).toBe('100');
    expect(parseDecimalInput('4,85', { maxDecimals: 2 })).toBe('4.85');
    expect(parseDecimalInput('-2.5', { allowNegative: true, maxDecimals: 2 })).toBe('-2.5');
    expect(clampDecimalOnBlur('48.5', { min: 30, max: 45 })).toBe('45');
  });

  it('formats specialized domain codes while keeping promo strictly case-sensitive', () => {
    expect(formatCodeByMode('rc urinary 01', 'upper')).toEqual({
      display: 'RC-URINARY-01',
      canonical: 'RC-URINARY-01',
    });
    expect(formatCodeByMode('Panduan Kucing Sehat!', 'slug')).toEqual({
      display: 'panduan-kucing-sehat',
      canonical: 'panduan-kucing-sehat',
    });
    expect(formatCodeByMode(' Prana15 ', 'promo')).toEqual({
      display: 'Prana15',
      canonical: 'Prana15',
    });
    expect(formatCodeByMode('1273099', 'postal')).toEqual({
      display: '12730',
      canonical: '12730',
    });
    expect(formatCodeByMode('123 456', 'otp')).toEqual({
      display: '123456',
      canonical: '123456',
    });
    expect(formatCodeByMode('900118004512345', 'microchip')).toEqual({
      display: '900-118-004-512-345',
      canonical: '900118004512345',
    });
    expect(formatCodeByMode('123456789012', 'bank_account')).toEqual({
      display: '1234 5678 9012',
      canonical: '123456789012',
    });
    expect(formatCodeByMode('1-1100abc', 'coa')).toEqual({
      display: '1-1100',
      canonical: '1-1100',
    });
  });

  it('handles audit regression edge cases (NPWP 16-digit sequential typing, Rp negative, Excel decimals, 15-digit 021, alphanumeric microchip)', () => {
    // NPWP 16-digit / NIK diketik satu per satu (digit ke-15 = 20 karakter, digit ke-16 beralih ke format 4-4-4-4)
    let npwp = '';
    for (const ch of '3174051204910001') {
      npwp = formatNpwpInput(`${npwp}${ch}`);
    }
    expect(npwp).toBe('3174.0512.0491.0001');
    expect(isValidNpwp(npwp)).toBe(true);

    // NSFP dengan spasi/padding saat paste tidak terpotong
    expect(formatNsfpInput('  010.001-26.12345678  ')).toBe('010.001-26.12345678');

    // Currency: prefix Rp sebelum tanda minus & tempelan Excel decimal ".00"
    expect(parseCurrencyInput('Rp -150.000', { allowNegative: true })).toBe('-150000');
    expect(parseCurrencyInput('-Rp 150.000', { allowNegative: true })).toBe('-150000');
    expect(formatCurrencyDisplay('Rp -150.000', { allowNegative: true })).toBe('-150.000');
    expect(parseCurrencyInput('150000.00')).toBe('150000');
    expect(parseCurrencyInput('Rp 150000.00')).toBe('150000');
    expect(parseCurrencyInput('150000.50', { allowDecimal: true })).toBe('150000.50');
    // Pastikan pemisah ribuan Indonesia & Backspace tetap bekerja normal
    expect(parseCurrencyInput('150.000')).toBe('150000');
    expect(parseCurrencyInput('150.00')).toBe('15000');
    expect(parseCurrencyInput('1.50')).toBe('150');

    // Nomor telepon 021 hingga 15 digit tidak terpotong di digit ke-13
    expect(formatIndonesiaPhoneDisplay('021719123456789')).toBe('021-7191-23456789');
    expect(parsePhoneCanonical('021-7191-23456789')).toBe('021719123456789');

    // Microchip: saat beralih dari angka ("123-4") ke alfanumerik ("123-4A"), hapus tanda strip otomatis
    const stepDigits = formatCodeByMode('1234', 'microchip');
    expect(stepDigits).toEqual({ display: '123-4', canonical: '1234' });
    expect(formatCodeByMode(`${stepDigits.display}A`, 'microchip')).toEqual({
      display: '1234A',
      canonical: '1234A',
    });
    expect(formatCodeByMode('1234A', 'microchip')).toEqual({
      display: '1234A',
      canonical: '1234A',
    });
  });
});
