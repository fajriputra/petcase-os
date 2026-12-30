import type { PoolClient } from 'pg';

const COMMON_STOPWORDS = new Set([
  'BANGSAL',
  'RUANG',
  'RUANGAN',
  'KAMAR',
  'CABANG',
  'ZONA',
  'UNIT',
  'GUDANG',
  'RAK',
  'LEMARI',
  'BIN',
  'PT',
  'CV',
  'UD',
  'TBK',
  'PD',
  'FA',
  'RACIKAN',
  'OBAT',
  'FORMULA',
  'PAKET',
  'TEMPAT',
  'TIDUR',
  'BED',
  'ALAT',
  'MEDIS',
  'KLINIK',
  'TOKO',
  'RS',
  'HEWAN',
  'PET',
  'DAN',
  'DI',
  'KE',
  'DARI',
  'UNTUK',
]);

/**
 * Menghasilkan singkatan kode super ringkas (default 3 huruf kapital alfanumerik, mis. NMA / ISO / KUC)
 * dari nama atau teks bebas agar kode auto-generate tetap pendek & rapi (mis. STD-NMA-001).
 */
export function abbreviateCodeSegment(
  input: string,
  maxLength = 3,
  fallback = 'ITM',
  stripStopwords = true,
): string {
  const cleaned = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();

  if (!cleaned) return fallback.slice(0, maxLength);

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const meaningful = stripStopwords ? tokens.filter((t) => !COMMON_STOPWORDS.has(t)) : tokens;
  const sourceTokens = meaningful.length > 0 ? meaningful : tokens;

  let abbr = '';
  if (sourceTokens.length >= maxLength) {
    abbr = sourceTokens
      .slice(0, maxLength)
      .map((t) => t[0] ?? '')
      .join('');
  } else if (sourceTokens.length === 2 && maxLength === 3) {
    const [first, second] = sourceTokens as [string, string];
    abbr = second.length === 1 ? `${first.slice(0, 2)}${second}` : `${first[0]}${second.slice(0, 2)}`;
  } else if (sourceTokens.length === 1) {
    abbr = sourceTokens[0]!.slice(0, maxLength);
  } else {
    const joined = sourceTokens.join('');
    abbr = joined.slice(0, maxLength);
  }

  const finalAbbr = abbr.replace(/[^A-Z0-9]/g, '').slice(0, maxLength);
  return finalAbbr || fallback.slice(0, maxLength);
}

/**
 * Mengubah teks bebas menjadi segmen kode singkat huruf kapital alfanumerik (A-Z, 0-9).
 * Menghapus kata sambung/prefiks umum jika masih tersisa kata bermakna.
 */
export function slugifyCodeSegment(
  input: string,
  maxLength = 8,
  fallback = 'ITEM',
  stripStopwords = true,
): string {
  const cleaned = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();

  if (!cleaned) return fallback.slice(0, maxLength);

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const meaningful = stripStopwords ? tokens.filter((t) => !COMMON_STOPWORDS.has(t)) : tokens;
  const sourceTokens = meaningful.length > 0 ? meaningful : tokens;

  let combined = '';
  if (sourceTokens.length === 1) {
    combined = sourceTokens[0]!;
  } else if (sourceTokens.join('').length <= maxLength) {
    combined = sourceTokens.join('');
  } else {
    // Gabungkan 3-4 karakter awal dari tiap kata agar tetap mudah dibaca manusia
    const perToken = Math.max(2, Math.floor(maxLength / Math.min(sourceTokens.length, 3)));
    combined = sourceTokens
      .slice(0, 3)
      .map((t) => t.slice(0, perToken))
      .join('');
  }

  const finalSegment = combined.replace(/[^A-Z0-9]/g, '').slice(0, maxLength);
  return finalSegment || fallback.slice(0, maxLength);
}

/**
 * Menormalkan kode yang diinput manual (trim + uppercase + karakter aman).
 */
export function normalizeManualCode(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Menghasilkan kode unik berbasis pola `base` + nomor urut (`01`, `02`, ...) dengan
 * verifikasi langsung terhadap query eksistensi dalam transaksi database aktif.
 */
export async function generateUniqueCodeInTx(
  client: PoolClient,
  opts: {
    prefix?: string;
    segment: string;
    padLength?: number;
    alwaysIncludeSequence?: boolean;
    maxCodeLength?: number;
    existsCheck: (candidate: string, tx: PoolClient) => Promise<boolean>;
  },
): Promise<string> {
  const padLen = opts.padLength ?? 3;
  const maxLen = opts.maxCodeLength ?? 40;
  const prefixPart = opts.prefix ? `${opts.prefix.replace(/-+$/, '')}-` : '';
  const cleanSegment = opts.segment.replace(/^-+|-+$/g, '') || 'ITM';

  const makeCandidate = (seq: number | null): string => {
    const suffix = seq === null ? '' : `-${String(seq).padStart(padLen, '0')}`;
    const allowedSegLen = Math.max(2, maxLen - prefixPart.length - suffix.length);
    const trimmedSeg = cleanSegment.slice(0, allowedSegLen).replace(/-+$/, '') || 'IT';
    return `${prefixPart}${trimmedSeg}${suffix}`;
  };

  if (!opts.alwaysIncludeSequence) {
    const direct = makeCandidate(null);
    if (!(await opts.existsCheck(direct, client))) {
      return direct;
    }
  }

  for (let seq = 1; seq <= 999; seq += 1) {
    const candidate = makeCandidate(seq);
    if (!(await opts.existsCheck(candidate, client))) {
      return candidate;
    }
  }

  const randomTail = Math.floor(1000 + Math.random() * 9000);
  const allowedSegLen = Math.max(2, maxLen - prefixPart.length - 5);
  return `${prefixPart}${cleanSegment.slice(0, allowedSegLen)}-${randomTail}`;
}

/**
 * Memformat kode batch racikan agar tidak pernah menghasilkan awalan `CMP-CMP-` atau `--` ganda.
 * Contoh: formulaCode="CMP-FLU-CAT", ymd="20261228", hex="33B9D5" -> "CMP-FLUCAT-20261228-33B9D5".
 */
export function formatCompoundingBatchCode(
  formulaCode: string,
  ymd: string,
  hexSuffix: string,
): string {
  const stripped = formulaCode
    .trim()
    .toUpperCase()
    .replace(/^(CMP[-_\s]*)+/, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  const token = stripped || 'RACIK';
  const cleanHex = hexSuffix.trim().toUpperCase();
  return `CMP-${token}-${ymd}-${cleanHex}`;
}

export const WAREHOUSE_TYPE_CODE_PREFIX: Readonly<Record<string, string>> = {
  GENERAL: 'RTL',
  PHARMACY: 'FRM',
  WARD_STOCK: 'BGS',
  CENTRAL: 'PST',
};

export const PRODUCT_KIND_SKU_PREFIX: Readonly<Record<string, string>> = {
  RETAIL: 'RTL',
  DRUG: 'OBT',
  MEDICATION: 'OBT',
  CONSUMABLE: 'BHP',
  VACCINE: 'VKS',
  SERVICE: 'SVC',
};

export const BOARDING_TIER_CODE_PREFIX: Readonly<Record<string, string>> = {
  STANDARD: 'STD',
  VIP: 'VIP',
  CAT_CONDO: 'CAT',
  LARGE_DOG: 'DOG',
};
