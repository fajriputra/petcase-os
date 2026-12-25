import type { LocationAbbreviationRule } from './map.types';

/**
 * Aturan peringkasan generik prefiks administratif & tipe jalan di seluruh Indonesia
 * (tanpa hardcode nama kota atau provinsi tertentu).
 */
export const GENERIC_LOCATION_ABBREVIATION_RULES: readonly LocationAbbreviationRule[] = [
  { pattern: /\b(?:Daerah Khusus Ibukota|Daerah Istimewa|Kota Administrasi|Provinsi)\s+/gi, replacement: '' },
  { pattern: /\b(?:DKI|DI)\s+/gi, replacement: '' },
  { pattern: /\bKabupaten\s+/gi, replacement: 'Kab. ' },
  { pattern: /\bKecamatan\s+/gi, replacement: 'Kec. ' },
  { pattern: /\bKelurahan\s+/gi, replacement: 'Kel. ' },
  { pattern: /\bPerumahan\s+/gi, replacement: 'Perum. ' },
  { pattern: /\bKompleks?\s+/gi, replacement: 'Komp. ' },
  { pattern: /\bJalan\s+/gi, replacement: 'Jl. ' },
  { pattern: /\bJenderal\s+/gi, replacement: 'Jend. ' },
  { pattern: /\bProfesor\s+/gi, replacement: 'Prof. ' },
];
