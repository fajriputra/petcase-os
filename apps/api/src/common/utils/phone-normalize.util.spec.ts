import { normalizeIndonesianPhone, phonesMatchNormalized } from './phone-normalize.util';

describe('normalizeIndonesianPhone', () => {
  it('returns null for null, undefined, blank, or non-digit inputs', () => {
    expect(normalizeIndonesianPhone(null)).toBeNull();
    expect(normalizeIndonesianPhone(undefined)).toBeNull();
    expect(normalizeIndonesianPhone('')).toBeNull();
    expect(normalizeIndonesianPhone('   ')).toBeNull();
    expect(normalizeIndonesianPhone('---')).toBeNull();
    expect(normalizeIndonesianPhone('+')).toBeNull();
    expect(normalizeIndonesianPhone('+   - ()')).toBeNull();
  });

  it('normalizes local 08xx formats with dashes, spaces, and parentheses to +628xx', () => {
    expect(normalizeIndonesianPhone('0812-8411-2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('0812 8411 2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('(0812) 8411.2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('  081284112233  ')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('021-5551234')).toBe('+62215551234');
  });

  it('normalizes 62xxx, +62xxx, 6208xxx, and +6208xxx formats identically', () => {
    expect(normalizeIndonesianPhone('6281284112233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('62 812-8411-2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('+6281284112233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('+62 812-8411-2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('+62081284112233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('+62 (0)812-8411-2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('62081284112233')).toBe('+6281284112233');
  });

  it('normalizes bare 8xx Indonesian mobile numbers (9-13 digits) to +628xx', () => {
    expect(normalizeIndonesianPhone('81284112233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('812-8411-2233')).toBe('+6281284112233');
    expect(normalizeIndonesianPhone('812345678')).toBe('+62812345678');
    expect(normalizeIndonesianPhone('8123456789012')).toBe('+628123456789012');
    // Too short (<9 digits) falls through to +digits just like SQL petcare_normalize_phone_id
    expect(normalizeIndonesianPhone('81234567')).toBe('+81234567');
  });

  it('preserves international country codes with + or 00 prefix', () => {
    expect(normalizeIndonesianPhone('+65 8123 4567')).toBe('+6581234567');
    expect(normalizeIndonesianPhone('+60 12-345 6789')).toBe('+60123456789');
    expect(normalizeIndonesianPhone('006581234567')).toBe('+6581234567');
    expect(normalizeIndonesianPhone('006281284112233')).toBe('+6281284112233');
  });

  it('is idempotent when applied multiple times', () => {
    const samples = [
      '0812-8411-2233',
      '+62081284112233',
      '6281284112233',
      '81284112233',
      '+65 8123 4567',
    ];
    for (const raw of samples) {
      const once = normalizeIndonesianPhone(raw);
      const twice = normalizeIndonesianPhone(once);
      expect(twice).toBe(once);
    }
  });

  it('matches equivalent phone formats via phonesMatchNormalized', () => {
    expect(phonesMatchNormalized('0812-8411-2233', '+6281284112233')).toBe(true);
    expect(phonesMatchNormalized('81284112233', '+62 (0)812-8411-2233')).toBe(true);
    expect(phonesMatchNormalized('0812-8411-2233', '0812-8411-2234')).toBe(false);
    expect(phonesMatchNormalized(null, '0812-8411-2233')).toBe(false);
    expect(phonesMatchNormalized(null, null)).toBe(false);
  });
});
