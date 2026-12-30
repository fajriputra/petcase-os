/** Batas dan daftar aman MIME untuk FileAsset (ADR-0007). */

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const UPLOAD_URL_TTL_SECONDS = 300; // 5 menit
export const DOWNLOAD_URL_TTL_SECONDS = 180; // 3 menit (dalam rentang 60-300 detik)

export const ALLOWED_FILE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
] as const;

export const ALLOWED_MIME_SET = new Set<string>(ALLOWED_FILE_MIME_TYPES);

export const FILE_OWNER_RESOURCE_TYPES = [
  'ORGANIZATION',
  'BRANCH',
  'PET',
  'ENCOUNTER',
  'MEDICAL_AMENDMENT',
  'CONSENT',
  'GROOMING',
  'BOARDING',
  'BOARDING_STAY',
  'INVOICE',
  'PAYMENT',
  'SURGERY',
] as const;

export const CLINICAL_OWNER_RESOURCE_TYPES = new Set<string>([
  'ENCOUNTER',
  'MEDICAL_AMENDMENT',
  'CONSENT',
  'SURGERY',
]);

export const FINANCE_OWNER_RESOURCE_TYPES = new Set<string>(['INVOICE', 'PAYMENT']);

export const PET_OWNER_RESOURCE_TYPES = new Set<string>(['PET']);

export const GROOMING_OWNER_RESOURCE_TYPES = new Set<string>(['GROOMING']);

export const BOARDING_OWNER_RESOURCE_TYPES = new Set<string>(['BOARDING', 'BOARDING_STAY']);

export const ORG_MEMBER_READABLE_OWNER_RESOURCE_TYPES = new Set<string>([
  'ORGANIZATION',
  'BRANCH',
]);

export const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Validasi magic-bytes berkas terhadap MIME yang dideklarasikan (mencegah spoofing HTML/SVG/eksekusi).
 */
export function detectMimeFromMagicBytes(head: Buffer): string | null {
  if (head.length < 4) {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    head.length >= 12 &&
    head.subarray(0, 4).toString('ascii') === 'RIFF' &&
    head.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (head.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}
