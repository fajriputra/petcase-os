import type {
  CodeInputMode,
  CurrencyFormatOptions,
  DecimalFormatOptions,
  PercentFormatOptions,
} from './input-formatters.types';

/**
 * Standar pemformatan & normalisasi input Pawsnora.
 * Prinsip: Display Formatted, Store Raw Canonical — nyaman dibaca manusia saat mengetik,
 * namun tetap presisi & konsisten saat dikirim ke API maupun disimpan ke basis data.
 */

function stripLeadingZeros(intPart: string): string {
  if (intPart.length <= 1) return intPart;
  const trimmed = intPart.replace(/^0+/, '');
  return trimmed.length > 0 ? trimmed : '0';
}

function addThousandDots(intDigits: string): string {
  if (!intDigits) return '';
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Mengurai string ketikan pengguna pada input uang (mis. "1.5000" saat mengetik angka ke-5,
 * atau tempelan "Rp 150.000,00") menjadi string numerik kanonis ("15000" / "150000").
 * PENTING: Pada ketikan pengguna Indonesia, titik (".") SELALU dianggap pemisah ribuan,
 * sedangkan koma (",") adalah pemisah desimal.
 */
export function parseCurrencyInput(raw: string, opts: CurrencyFormatOptions = {}): string {
  const { allowNegative = false, allowDecimal = false, maxDecimals = 2, maxIntegerDigits = 15 } = opts;
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const withoutPrefix = trimmed.replace(/^(?:rp\.?\s*)/i, '');
  const isNeg = allowNegative && (trimmed.startsWith('-') || withoutPrefix.startsWith('-'));
  let cleaned = withoutPrefix
    .replace(/^[-+\s]*/, '')
    .replace(/rp\.?\s*/gi, '')
    .replace(/^[-+\s]*/, '');

  if (!allowDecimal) {
    // Jika hasil tempel mengandung desimal koma di akhir (mis. "Rp 150.000,00")
    cleaned = cleaned.replace(/,\d{1,4}$/, '');
    // Jika hasil tempel bergaya Excel/API bertitik desimal tunggal (mis. "150000.00" atau "2500.50")
    // dengan >= 4 digit sebelum titik dan 1-2 digit desimal, buang bagian desimal agar tidak
    // membesar 100x, sambil menjaga pemisah ribuan Indonesia ("150.000") & Backspace ("150.00").
    if (/^\d{4,}\.\d{1,2}$/.test(cleaned)) {
      cleaned = cleaned.split('.')[0] ?? cleaned;
    }
    const digits = cleaned.replace(/\D/g, '').slice(0, maxIntegerDigits);
    if (!digits) return isNeg ? '-' : '';
    const norm = stripLeadingZeros(digits);
    return isNeg ? `-${norm}` : norm;
  }

  // Mode desimal diizinkan: hanya koma (",") yang memisahkan desimal saat user mengetik;
  // titik (".") selalu dianggap pemisah ribuan agar ketikan "1.5000" tidak terpotong,
  // kecuali tempelan bertitik gaya Excel (>= 4 digit sebelum titik tunggal, 1-2 digit di belakang).
  const commaIdx = cleaned.indexOf(',');
  const isExcelDotDecimal = commaIdx < 0 && /^\d{4,}\.\d{1,2}$/.test(cleaned);
  const dotIdx = isExcelDotDecimal ? cleaned.indexOf('.') : -1;
  const sepIdx = commaIdx >= 0 ? commaIdx : dotIdx;
  const hasDecimalSep = sepIdx >= 0;
  const intRaw = hasDecimalSep ? cleaned.slice(0, sepIdx) : cleaned;
  const decRaw = hasDecimalSep ? cleaned.slice(sepIdx + 1) : '';

  const intDigits = intRaw.replace(/\D/g, '').slice(0, maxIntegerDigits);
  const decDigits = decRaw.replace(/\D/g, '').slice(0, maxDecimals);

  if (!intDigits && !decDigits) {
    return isNeg ? '-' : '';
  }

  const normInt = intDigits ? stripLeadingZeros(intDigits) : '0';
  const sign = isNeg ? '-' : '';
  if (hasDecimalSep) {
    return decDigits ? `${sign}${normInt}.${decDigits}` : `${sign}${normInt}.`;
  }
  return `${sign}${normInt}`;
}

/**
 * Normalisasi nilai uang kanonis dari state/API (mis. "150000.0000", "150000.5", 250000)
 * menjadi tampilan Indonesia ("150.000", "150.000,5", "250.000").
 */
export function formatCurrencyDisplay(
  value: string | number | null | undefined,
  opts: CurrencyFormatOptions = {},
): string {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  if (!str) return '';
  if (str === '-' && opts.allowNegative) return '-';

  const { allowNegative = false, allowDecimal = false, maxDecimals = 2, maxIntegerDigits = 15 } = opts;
  const hasCurrencyPrefix = /^[-+\s]*rp\.?\s*/i.test(str);
  const withoutPrefix = str.replace(/^(?:rp\.?\s*)/i, '');
  const isNeg = allowNegative && (str.startsWith('-') || withoutPrefix.startsWith('-'));
  const unsignedRaw = withoutPrefix
    .replace(/^[-+\s]*/, '')
    .replace(/rp\.?\s*/gi, '')
    .replace(/^[-+\s]*/, '');

  // Nilai kanonis state/API menggunakan titik desimal tunggal (mis. "150000.0000" atau "150000.5")
  // tanpa prefix "Rp"; string berprefix "Rp" diurai melalui parseCurrencyInput agar "Rp 150.000"
  // tetap dianggap pemisah ribuan Indonesia.
  let intPart = '';
  let decPart: string | undefined;

  if (!hasCurrencyPrefix && /^\d+\.\d*$/.test(unsignedRaw)) {
    const [i = '', d = ''] = unsignedRaw.split('.');
    intPart = i.slice(0, maxIntegerDigits);
    if (allowDecimal) {
      decPart = d.slice(0, maxDecimals);
    }
  } else {
    const parsed = parseCurrencyInput(str, opts);
    if (!parsed || parsed === '-') return parsed;
    const u = parsed.startsWith('-') ? parsed.slice(1) : parsed;
    const [i = '', d] = u.split('.');
    intPart = i;
    if (allowDecimal && d !== undefined) {
      decPart = d;
    }
  }

  if (!intPart && decPart === undefined) return isNeg ? '-' : '';
  const normInt = intPart ? stripLeadingZeros(intPart) : '0';
  const grouped = addThousandDots(normInt);
  const sign = isNeg ? '-' : '';

  if (allowDecimal && decPart !== undefined) {
    return `${sign}${grouped},${decPart}`;
  }
  return `${sign}${grouped}`;
}

/**
 * Format NPWP Indonesia otomatis:
 * - Hingga 15 digit (NPWP lama): XX.XXX.XXX.X-XXX.XXX
 * - 16 digit (NPWP baru / NIK sesuai PMK 112/2022): XXXX.XXXX.XXXX.XXXX
 */
export function formatNpwpInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  if (!digits) return '';
  if (digits.length === 16) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 8)}.${digits.slice(8, 12)}.${digits.slice(12, 16)}`;
  }
  const p1 = digits.slice(0, 2);
  const p2 = digits.slice(2, 5);
  const p3 = digits.slice(5, 8);
  const p4 = digits.slice(8, 9);
  const p5 = digits.slice(9, 12);
  const p6 = digits.slice(12, 15);
  let out = p1;
  if (p2) out += `.${p2}`;
  if (p3) out += `.${p3}`;
  if (p4) out += `.${p4}`;
  if (p5) out += `-${p5}`;
  if (p6) out += `.${p6}`;
  return out;
}

export function isValidNpwp(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length === 15 || digits.length === 16;
}

/**
 * Format Nomor Seri Faktur Pajak DJP (NSFP 16 digit): XXX.XXX-XX.XXXXXXXX
 * Contoh: 010.001-26.12345678
 */
export function formatNsfpInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  if (!digits) return '';
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 8);
  const p4 = digits.slice(8, 16);
  let out = p1;
  if (p2) out += `.${p2}`;
  if (p3) out += `-${p3}`;
  if (p4) out += `.${p4}`;
  return out;
}

export function isValidNsfp(value: string): boolean {
  return value.replace(/\D/g, '').length === 16;
}

/**
 * Mengurai input nomor telepon/WhatsApp Indonesia ke bentuk kanonis bersih
 * (mempertahankan "+" bila diawali "+62", menghapus spasi/strip/tanda kurung).
 */
export function parsePhoneCanonical(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '').slice(0, 15);
  if (!digits) return hasPlus ? '+' : '';
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Memformat tampilan nomor telepon/WhatsApp Indonesia agar mudah dibaca:
 * - "+6281284112233" -> "+62 812-8411-2233"
 * - "6281284112233"  -> "+62 812-8411-2233"
 * - "081284112233"   -> "0812-8411-2233"
 * - "0217191234"     -> "021-719-1234"
 */
export function formatIndonesiaPhoneDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed === '+') return '+';

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '').slice(0, 15);
  if (!digits) return hasPlus ? '+' : '';

  // Internasional Indonesia (+62 atau 628...)
  if ((hasPlus && digits.startsWith('62')) || (!hasPlus && digits.startsWith('628'))) {
    const rest = digits.slice(2);
    if (!rest) return '+62';
    const g1 = rest.slice(0, 3);
    const g2 = rest.slice(3, 7);
    const g3 = rest.slice(7, 13);
    let out = `+62 ${g1}`;
    if (g2) out += `-${g2}`;
    if (g3) out += `-${g3}`;
    return out;
  }

  // Telepon rumah Jakarta/Surabaya/Bandung (021, 022, 024, 031)
  if (/^0(?:21|22|24|31)/.test(digits)) {
    const area = digits.slice(0, 3);
    const mid = digits.slice(3, 7);
    const tail = digits.slice(7, 15);
    let out = area;
    if (mid) out += `-${mid}`;
    if (tail) out += `-${tail}`;
    return out;
  }

  // Nomor seluler lokal (08xx-xxxx-xxxx)
  if (digits.startsWith('08')) {
    const g1 = digits.slice(0, 4);
    const g2 = digits.slice(4, 8);
    const g3 = digits.slice(8, 15);
    let out = g1;
    if (g2) out += `-${g2}`;
    if (g3) out += `-${g3}`;
    return out;
  }

  // Nomor lain / internasional non-ID
  const prefix = hasPlus ? '+' : '';
  return `${prefix}${digits.replace(/(\d{4})(?=\d)/g, '$1-')}`;
}

export function isValidIndonesiaPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

/**
 * Normalisasi input desimal klinis / kuantitas (menerima koma "," maupun titik "." -> kanonis ".").
 */
export function parseDecimalInput(raw: string, opts: DecimalFormatOptions = {}): string {
  const { allowNegative = false, maxDecimals = 2 } = opts;
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const isNeg = allowNegative && trimmed.startsWith('-');
  const unsigned = trimmed.replace(/^[-+\s]*/, '').replace(/,/g, '.');

  let out = '';
  let dotSeen = false;
  let decCount = 0;

  for (const ch of unsigned) {
    if (ch >= '0' && ch <= '9') {
      if (dotSeen) {
        if (decCount >= maxDecimals) continue;
        decCount += 1;
      }
      out += ch;
    } else if (ch === '.' && !dotSeen && maxDecimals > 0) {
      dotSeen = true;
      out += out.length === 0 ? '0.' : '.';
    }
  }

  if (!out) return isNeg ? '-' : '';
  // Rapikan leading zero pada bagian bulat (mis. "005.2" -> "5.2", "0.5" tetap "0.5")
  const [intPart = '', decPart] = out.split('.');
  const cleanInt = stripLeadingZeros(intPart);
  const rebuilt = decPart !== undefined ? `${cleanInt}.${decPart}` : cleanInt;
  return isNeg ? `-${rebuilt}` : rebuilt;
}

export function clampDecimalOnBlur(value: string, opts: DecimalFormatOptions = {}): string {
  if (!value || value === '-' || value === '.') return '';
  const cleaned = value.endsWith('.') ? value.slice(0, -1) : value;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return '';
  let clamped = num;
  if (typeof opts.min === 'number' && clamped < opts.min) clamped = opts.min;
  if (typeof opts.max === 'number' && clamped > opts.max) clamped = opts.max;
  if (clamped !== num) {
    return String(clamped);
  }
  return cleaned;
}

/**
 * Input persentase 0..100 dengan maks 2 desimal.
 */
export function parsePercentInput(raw: string, opts: PercentFormatOptions = {}): string {
  const { maxDecimals = 2, max = 100 } = opts;
  const parsed = parseDecimalInput(raw.replace(/%/g, ''), {
    allowNegative: false,
    maxDecimals,
  });
  if (!parsed) return '';
  const num = Number(parsed.endsWith('.') ? parsed.slice(0, -1) : parsed);
  if (Number.isFinite(num) && num > max) {
    return String(max);
  }
  return parsed;
}

/**
 * Format kode khusus sesuai aturan domain Pawsnora:
 * - upper: SKU, Kode Cabang, Gudang, Rak, Formula (auto-uppercase [A-Z0-9-_.])
 * - coa: Kode Bagan Akun Akuntansi ([0-9.-])
 * - slug: Slug URL (auto-lowercase [a-z0-9-])
 * - promo: Voucher Promo (hapus spasi, STRICT menjaga huruf besar/kecil!)
 * - postal: Kode Pos Indonesia tepat 5 digit
 * - microchip: ISO 11784/11785 15 digit terkelompok atau alfanumerik paspor
 * - bank_account: Nomor rekening 8-20 digit (tampilan dikelompokkan 4 digit)
 * - otp: Kode OTP/MFA 6 digit angka
 */
export function formatCodeByMode(raw: string, mode: CodeInputMode): { display: string; canonical: string } {
  switch (mode) {
    case 'upper': {
      const clean = raw
        .toUpperCase()
        .replace(/\s+/g, '-')
        .replace(/[^A-Z0-9._-]/g, '');
      return { display: clean, canonical: clean };
    }
    case 'coa': {
      const clean = raw.replace(/[^0-9.-]/g, '').slice(0, 24);
      return { display: clean, canonical: clean };
    }
    case 'slug': {
      const clean = raw
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-{2,}/g, '-');
      return { display: clean, canonical: clean };
    }
    case 'promo': {
      // Pertahankan besar/kecil huruf persis (strict case-sensitive), hanya hapus spasi
      const clean = raw.replace(/\s+/g, '').replace(/[^A-Za-z0-9_-]/g, '');
      return { display: clean, canonical: clean };
    }
    case 'postal': {
      const clean = raw.replace(/\D/g, '').slice(0, 5);
      return { display: clean, canonical: clean };
    }
    case 'otp': {
      const clean = raw.replace(/\D/g, '').slice(0, 6);
      return { display: clean, canonical: clean };
    }
    case 'bank_account': {
      const digits = raw.replace(/\D/g, '').slice(0, 20);
      const display = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
      return { display, canonical: digits };
    }
    case 'microchip': {
      const trimmed = raw.trim().toUpperCase();
      // Jika murni angka/strip (standar ISO 15 digit) -> kelompokkan 3-3-3-3-3
      if (/^[\d-\s]*$/.test(trimmed)) {
        const digits = trimmed.replace(/\D/g, '').slice(0, 15);
        const display = digits.replace(/(\d{3})(?=\d)/g, '$1-');
        return { display, canonical: digits };
      }
      // Beralih ke alfanumerik: bersihkan strip otomatis agar "123-4A" menjadi "1234A"
      const clean = trimmed.replace(/[^A-Z0-9]/g, '').slice(0, 32);
      return { display: clean, canonical: clean };
    }
  }
}
