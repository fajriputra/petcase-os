/**
 * Normalisasi nomor telepon kanonis Indonesia (+62...) yang 100% identik
 * dengan fungsi PostgreSQL `petcare_normalize_phone_id(text)` (M33).
 *
 * Contoh:
 * - `0812-8411-2233`    -> `+6281284112233`
 * - `6281284112233`     -> `+6281284112233`
 * - `+62081284112233`   -> `+6281284112233`
 * - `62081284112233`    -> `+6281284112233`
 * - `81284112233`       -> `+6281284112233`
 * - `+65 8123 4567`     -> `+6581234567`
 * - `006581234567`      -> `+6581234567`
 */
export function normalizeIndonesianPhone(raw?: string | null): string | null {
  if (raw == null) {
    return null;
  }
  const cleaned = raw.trim();
  if (cleaned === '') {
    return null;
  }

  // Jika diawali '+' pertahankan kode negara (hapus simbol/spasi non-digit)
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/[^0-9]/g, '');
    if (digits === '') {
      return null;
    }
    // Normalisasi +6208... -> +628...
    if (digits.startsWith('620') && digits.length >= 10) {
      return `+62${digits.slice(3)}`;
    }
    return `+${digits}`;
  }

  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits === '') {
    return null;
  }

  if (digits.startsWith('00') && digits.length > 4) {
    return `+${digits.slice(2)}`;
  }
  if (digits.startsWith('0') && digits.length >= 8) {
    return `+62${digits.slice(1)}`;
  }
  if (digits.startsWith('62') && digits.length >= 9) {
    if (digits.startsWith('620') && digits.length >= 10) {
      return `+62${digits.slice(3)}`;
    }
    return `+${digits}`;
  }
  if (digits.startsWith('8') && digits.length >= 9 && digits.length <= 13) {
    return `+62${digits}`;
  }

  return `+${digits}`;
}

/**
 * Memeriksa apakah dua string nomor telepon merujuk pada nomor kanonis yang sama.
 */
export function phonesMatchNormalized(a?: string | null, b?: string | null): boolean {
  const normA = normalizeIndonesianPhone(a);
  const normB = normalizeIndonesianPhone(b);
  return normA !== null && normA === normB;
}
