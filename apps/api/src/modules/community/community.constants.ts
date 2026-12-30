import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

export const COMMUNITY_CATEGORIES = [
  'MOMEN_LUCU',
  'TANYA_DOKTER',
  'TIPS_REVIEW',
  'HEWAN_HILANG',
  'ADOPSI',
  'INFO_MITRA',
] as const;
export type CommunityCategory = (typeof COMMUNITY_CATEGORIES)[number];

export const COMMUNITY_REACTIONS = ['PAW', 'LOVE', 'LAUGH', 'HELPFUL', 'PRAY'] as const;
export type CommunityReactionType = (typeof COMMUNITY_REACTIONS)[number];

export interface CommunityStickerDef {
  readonly id: string;
  readonly pack: 'cat_cute' | 'dog_happy' | 'clinic_care' | 'rabbit_exotic';
  readonly packLabel: string;
  readonly label: string;
  readonly emoji: string;
}

export const COMMUNITY_STICKERS: readonly CommunityStickerDef[] = [
  // Pack 1: Kucing Gemas
  { id: 'cat_meow_hi', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Halo Meong!', emoji: '😺' },
  { id: 'cat_purr_love', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Gemas Banget', emoji: '😻' },
  { id: 'cat_sleepy', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Mager Bobo', emoji: '😴' },
  { id: 'cat_hungry', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Minta Whiskas', emoji: '🐟' },
  { id: 'cat_shocked', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Kaget Kucing', emoji: '🙀' },
  { id: 'cat_paw_five', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Tos Paw!', emoji: '🐾' },
  // Pack 2: Anjing Ceria
  { id: 'dog_good_boy', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Good Boy!', emoji: '🐶' },
  { id: 'dog_zoomies', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Lari Zoomies', emoji: '🐕' },
  { id: 'dog_treat', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Minta Snack', emoji: '🦴' },
  { id: 'dog_walkies', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Ayo Jalan!', emoji: '🦮' },
  { id: 'dog_cool', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Keren Parah', emoji: '😎' },
  { id: 'dog_hug', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Peluk Erat', emoji: '🤗' },
  // Pack 3: Klinik & Semangat
  { id: 'vet_get_well', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Lekas Sembuh', emoji: '🩺' },
  { id: 'vet_vaccine_ok', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Sudah Vaksin!', emoji: '💉' },
  { id: 'vet_brave', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Anabul Pemberani', emoji: '🏅' },
  { id: 'vet_pray', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Doa Terbaik', emoji: '🙏' },
  { id: 'vet_groomed', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Wangi & Rapi', emoji: '✨' },
  { id: 'vet_thanks', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Makasih Dok!', emoji: '💚' },
  // Pack 4: Kelinci & Eksotis
  { id: 'exo_bunny_hop', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Lompat Riang', emoji: '🐰' },
  { id: 'exo_hamster', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Pipi Gembul', emoji: '🐹' },
  { id: 'exo_parrot', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Kicau Ceria', emoji: '🦜' },
  { id: 'exo_turtle', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Santai Dulu', emoji: '🐢' },
  { id: 'exo_carrot', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Wortel Enak', emoji: '🥕' },
  { id: 'exo_sparkle', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Lucu Maksimal', emoji: '🌟' },
];

export const VALID_STICKER_ID_SET = new Set<string>(COMMUNITY_STICKERS.map((s) => s.id));

export const RESERVED_HANDLES = new Set<string>([
  'admin',
  'administrator',
  'pawsnora',
  'official',
  'support',
  'system',
  'help',
  'discover',
  'guides',
  'community',
  'portal',
  'api',
  'auth',
  'stores',
  'emergency',
  'platform',
  'me',
  'u',
  'post',
]);

const PROFANITY_PATTERNS: readonly RegExp[] = [
  /\b(judi\s*online|slot\s*gacor|judol|togel\s*online|situs\s*slot|maxwin\s*slot)\b/i,
  /\b(bangsat|bajingan|anjing\s*lu|kontol|memek|ngentot|pepek|jancok|asu\s*lu)\b/i,
];

export function assertCleanCommunityText(raw: string, fieldLabel = 'Konten'): void {
  const normalized = raw.trim();
  if (!normalized) return;
  for (const pat of PROFANITY_PATTERNS) {
    if (pat.test(normalized)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: `${fieldLabel} mengandung kata yang tidak pantas atau promosi terlarang. Harap gunakan bahasa yang sopan.`,
      });
    }
  }
}

export function extractHashtags(text: string): string[] {
  const found = new Set<string>();
  const re = /(?:^|\s)#([a-zA-Z0-9_]{2,40})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const tag = match[1]?.toLowerCase();
    if (tag) found.add(tag);
    if (found.size >= 15) break;
  }
  return [...found];
}

export function extractMentions(text: string): string[] {
  const found = new Set<string>();
  const re = /(?:^|\s)@([a-zA-Z0-9_]{3,24})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const handle = match[1]?.toLowerCase();
    if (handle) found.add(handle);
    if (found.size >= 10) break;
  }
  return [...found];
}

export function normalizeHandleSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .slice(0, 18);
  return cleaned.length >= 3 ? cleaned : `paw_${cleaned || 'user'}`;
}

export function isValidCustomHandle(handle: string): boolean {
  const lower = handle.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(lower)) return false;
  if (RESERVED_HANDLES.has(lower)) return false;
  return true;
}

const ALLOWED_MP4_BRANDS = new Set<string>([
  'isom',
  'iso2',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'dash',
  'msnv',
]);

const DISALLOWED_ISO_BRANDS = new Set<string>([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'mif1',
  'msf1',
  'avif',
  'avis',
  'qt  ',
]);

export type ParsedHttpByteRange =
  | { kind: 'none' }
  | { kind: 'unsatisfiable' }
  | { kind: 'range'; start: number; end: number; length: number };

/**
 * Parsing header HTTP `Range` ketat sesuai RFC 9110 Bagian 14.1.2.
 * Mendukung `bytes=start-end`, `bytes=start-`, dan suffix `bytes=-N` (Safari/iOS AVPlayer).
 * Menolak multi-range, format rusak, `N <= 0`, `start >= totalSize`, dan `start > end` dengan `unsatisfiable` (416).
 */
export function parseHttpByteRange(
  rangeHeader: string | undefined,
  totalSize: number,
): ParsedHttpByteRange {
  if (!rangeHeader || !rangeHeader.trim()) {
    return { kind: 'none' };
  }
  if (!Number.isSafeInteger(totalSize) || totalSize <= 0) {
    return { kind: 'unsatisfiable' };
  }

  const trimmed = rangeHeader.trim();
  const unitMatch = /^bytes=(.+)$/i.exec(trimmed);
  if (!unitMatch) {
    return { kind: 'unsatisfiable' };
  }

  const spec = unitMatch[1]!.trim();
  if (!spec || spec.includes(',')) {
    return { kind: 'unsatisfiable' };
  }

  const parts = /^(\d*)-(\d*)$/.exec(spec);
  if (!parts) {
    return { kind: 'unsatisfiable' };
  }

  const startRaw = parts[1]!;
  const endRaw = parts[2]!;
  if (!startRaw && !endRaw) {
    return { kind: 'unsatisfiable' };
  }

  // Suffix range: bytes=-N (ambil N byte terakhir)
  if (!startRaw && endRaw) {
    const suffixLength = Number.parseInt(endRaw, 10);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { kind: 'unsatisfiable' };
    }
    const clamped = Math.min(suffixLength, totalSize);
    const start = totalSize - clamped;
    const end = totalSize - 1;
    return { kind: 'range', start, end, length: end - start + 1 };
  }

  const start = Number.parseInt(startRaw, 10);
  if (!Number.isSafeInteger(start) || start < 0 || start >= totalSize) {
    return { kind: 'unsatisfiable' };
  }

  // Open-ended range: bytes=start-
  if (!endRaw) {
    const end = totalSize - 1;
    return { kind: 'range', start, end, length: end - start + 1 };
  }

  // Closed range: bytes=start-end
  const rawEnd = Number.parseInt(endRaw, 10);
  if (!Number.isSafeInteger(rawEnd) || rawEnd < start) {
    return { kind: 'unsatisfiable' };
  }

  const end = Math.min(rawEnd, totalSize - 1);
  return { kind: 'range', start, end, length: end - start + 1 };
}

function readIsoBoxHeader(
  buf: Buffer,
  offset: number,
  containerEnd: number,
): { boxType: string; boxSize: number; headerSize: number } | null {
  if (offset + 8 > containerEnd) return null;
  const size32 = buf.readUInt32BE(offset);
  const boxType = buf.subarray(offset + 4, offset + 8).toString('ascii');
  let headerSize = 8;
  let boxSize = size32;

  if (size32 === 1) {
    if (offset + 16 > containerEnd) return null;
    const hi = buf.readUInt32BE(offset + 8);
    const lo = buf.readUInt32BE(offset + 12);
    boxSize = hi * 2 ** 32 + lo;
    headerSize = 16;
  } else if (size32 === 0) {
    boxSize = containerEnd - offset;
  }

  if (!Number.isSafeInteger(boxSize) || boxSize < headerSize || offset + boxSize > containerEnd) {
    return null;
  }
  return { boxType, boxSize, headerSize };
}

/**
 * Validasi ketat header ISO BMFF `ftyp` MP4 beserta whitelist brand (`isom`, `iso2`, `mp41`, `mp42`, `avc1`, `M4V `, `dash`, `msnv`).
 * Menolak HEIC/AVIF/QuickTime (`heic`, `mif1`, `avif`, `qt  `).
 */
export function isValidMp4Container(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  const firstBox = readIsoBoxHeader(buf, 0, buf.length);
  if (!firstBox || firstBox.boxType !== 'ftyp') return false;
  if (firstBox.boxSize < firstBox.headerSize + 4) return false;

  const majorBrand = buf
    .subarray(firstBox.headerSize, firstBox.headerSize + 4)
    .toString('ascii');
  if (DISALLOWED_ISO_BRANDS.has(majorBrand)) {
    return false;
  }

  let hasAllowedBrand = ALLOWED_MP4_BRANDS.has(majorBrand);
  for (let pos = firstBox.headerSize + 8; pos + 4 <= firstBox.boxSize; pos += 4) {
    const compat = buf.subarray(pos, pos + 4).toString('ascii');
    if (DISALLOWED_ISO_BRANDS.has(compat)) {
      return false;
    }
    if (ALLOWED_MP4_BRANDS.has(compat)) {
      hasAllowedBrand = true;
    }
  }

  return hasAllowedBrand;
}

/**
 * Ekstrak durasi (detik) dari MP4 `moov` -> `mvhd` melalui traversal top-level ISO BMFF box yang sah
 * (tidak rentan terhadap atom palsu `mvhd` di dalam box `free`/`mdat`).
 * Mengembalikan null bila bukan MP4 valid atau durasi tidak tersedia (mis. fragmented MP4).
 */
export function tryParseMp4DurationSeconds(buf: Buffer): number | null {
  try {
    if (!isValidMp4Container(buf)) return null;

    let offset = 0;
    let steps = 0;
    while (offset + 8 <= buf.length && steps < 10_000) {
      steps++;
      const box = readIsoBoxHeader(buf, offset, buf.length);
      if (!box) break;

      if (box.boxType === 'moov') {
        const moovEnd = offset + box.boxSize;
        let childOffset = offset + box.headerSize;
        let childSteps = 0;
        while (childOffset + 8 <= moovEnd && childSteps < 1_000) {
          childSteps++;
          const child = readIsoBoxHeader(buf, childOffset, moovEnd);
          if (!child) break;

          if (child.boxType === 'mvhd') {
            const payloadStart = childOffset + child.headerSize;
            const payloadEnd = childOffset + child.boxSize;
            if (payloadStart >= payloadEnd) return null;
            const version = buf[payloadStart];
            if (version === 0 && payloadStart + 20 <= payloadEnd) {
              const timescale = buf.readUInt32BE(payloadStart + 12);
              const duration = buf.readUInt32BE(payloadStart + 16);
              if (timescale > 0 && duration > 0) return duration / timescale;
              return null;
            }
            if (version === 1 && payloadStart + 32 <= payloadEnd) {
              const timescale = buf.readUInt32BE(payloadStart + 20);
              const durationHigh = buf.readUInt32BE(payloadStart + 24);
              const durationLow = buf.readUInt32BE(payloadStart + 28);
              const duration = durationHigh * 2 ** 32 + durationLow;
              if (timescale > 0 && duration > 0) return duration / timescale;
              return null;
            }
            return null;
          }

          childOffset += child.boxSize;
        }
        return null;
      }

      offset += box.boxSize;
    }
    return null;
  } catch {
    return null;
  }
}

function readEbmlId(buf: Buffer, offset: number): { id: number; length: number } | null {
  if (offset >= buf.length) return null;
  const b0 = buf[offset]!;
  if (b0 === 0) return null;
  let length = 0;
  for (let i = 0; i < 4; i++) {
    if ((b0 & (0x80 >> i)) !== 0) {
      length = i + 1;
      break;
    }
  }
  if (length === 0 || offset + length > buf.length) return null;
  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + buf[offset + i]!;
  }
  return { id, length };
}

function readEbmlSize(buf: Buffer, offset: number): { size: number | null; length: number } | null {
  if (offset >= buf.length) return null;
  const b0 = buf[offset]!;
  if (b0 === 0) return null;
  let length = 0;
  for (let i = 0; i < 8; i++) {
    if ((b0 & (0x80 >> i)) !== 0) {
      length = i + 1;
      break;
    }
  }
  if (length === 0 || offset + length > buf.length) return null;
  const mask = (0x80 >> (length - 1)) - 1;
  let val = b0 & mask;
  let allOnes = val === mask;
  for (let i = 1; i < length; i++) {
    const bi = buf[offset + i]!;
    if (bi !== 0xff) allOnes = false;
    val = val * 256 + bi;
  }
  if (allOnes) return { size: null, length };
  if (!Number.isSafeInteger(val)) return null;
  return { size: val, length };
}

function readUnsignedIntBE(buf: Buffer, offset: number, length: number): number | null {
  if (length <= 0 || length > 8 || offset + length > buf.length) return null;
  let value = 0;
  for (let i = 0; i < length; i++) {
    value = value * 256 + buf[offset + i]!;
  }
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Validasi kontainer EBML WebM (`DocType === 'webm'`, menolak MKV/`matroska`)
 * serta ekstraksi durasi dari `Segment -> Info -> (TimestampScale, Duration)` bila tersedia.
 */
export function inspectWebmContainer(
  buf: Buffer,
): { valid: true; durationSeconds: number | null } | null {
  try {
    if (
      buf.length < 12 ||
      buf[0] !== 0x1a ||
      buf[1] !== 0x45 ||
      buf[2] !== 0xdf ||
      buf[3] !== 0xa3
    ) {
      return null;
    }

    const headerSizeInfo = readEbmlSize(buf, 4);
    if (!headerSizeInfo || headerSizeInfo.size === null || headerSizeInfo.size <= 0) {
      return null;
    }
    const headerStart = 4 + headerSizeInfo.length;
    const headerEnd = headerStart + headerSizeInfo.size;
    if (headerEnd > buf.length) {
      return null;
    }

    let docType: string | null = null;
    let pos = headerStart;
    let steps = 0;
    while (pos < headerEnd && steps < 256) {
      steps++;
      const elId = readEbmlId(buf, pos);
      if (!elId) return null;
      const elSize = readEbmlSize(buf, pos + elId.length);
      if (!elSize || elSize.size === null) return null;
      const dataStart = pos + elId.length + elSize.length;
      const dataEnd = dataStart + elSize.size;
      if (dataEnd > headerEnd) return null;

      if (elId.id === 0x4282) {
        docType = buf
          .subarray(dataStart, dataEnd)
          .toString('ascii')
          .replace(/\0+$/g, '')
          .trim()
          .toLowerCase();
      }
      pos = dataEnd;
    }

    if (docType !== 'webm') {
      return null;
    }

    // Parse durasi opsional dari Segment -> Info -> TimestampScale & Duration
    let durationSeconds: number | null = null;
    const segPos = headerEnd;
    if (segPos + 5 <= buf.length) {
      const segId = readEbmlId(buf, segPos);
      if (segId && segId.id === 0x18538067) {
        const segSize = readEbmlSize(buf, segPos + segId.length);
        if (segSize) {
          const segDataStart = segPos + segId.length + segSize.length;
          const segHardEnd =
            segSize.size !== null ? Math.min(buf.length, segDataStart + segSize.size) : buf.length;
          const scanLimit = Math.min(segHardEnd, segDataStart + 512 * 1024);

          let cur = segDataStart;
          let segSteps = 0;
          while (cur < scanLimit && segSteps < 256) {
            segSteps++;
            const childId = readEbmlId(buf, cur);
            if (!childId) break;
            const childSize = readEbmlSize(buf, cur + childId.length);
            if (!childSize) break;
            const childDataStart = cur + childId.length + childSize.length;

            if (
              childId.id === 0x1549a966 &&
              childSize.size !== null &&
              childDataStart + childSize.size <= segHardEnd
            ) {
              const infoEnd = childDataStart + childSize.size;
              let infoCur = childDataStart;
              let timestampScale = 1_000_000;
              let rawDuration: number | null = null;
              let infoSteps = 0;
              while (infoCur < infoEnd && infoSteps < 256) {
                infoSteps++;
                const fieldId = readEbmlId(buf, infoCur);
                if (!fieldId) break;
                const fieldSize = readEbmlSize(buf, infoCur + fieldId.length);
                if (!fieldSize || fieldSize.size === null) break;
                const fStart = infoCur + fieldId.length + fieldSize.length;
                const fEnd = fStart + fieldSize.size;
                if (fEnd > infoEnd) break;

                if (fieldId.id === 0x2ad7b1) {
                  const scale = readUnsignedIntBE(buf, fStart, fieldSize.size);
                  if (scale && scale > 0) timestampScale = scale;
                } else if (fieldId.id === 0x4489) {
                  if (fieldSize.size === 4) {
                    rawDuration = buf.readFloatBE(fStart);
                  } else if (fieldSize.size === 8) {
                    rawDuration = buf.readDoubleBE(fStart);
                  }
                }
                infoCur = fEnd;
              }

              if (
                rawDuration !== null &&
                Number.isFinite(rawDuration) &&
                rawDuration > 0 &&
                timestampScale > 0
              ) {
                durationSeconds = (rawDuration * timestampScale) / 1_000_000_000;
              }
              break;
            }

            if (childSize.size === null) break;
            cur = childDataStart + childSize.size;
          }
        }
      }
    }

    return { valid: true, durationSeconds };
  } catch {
    return null;
  }
}

export function tryParseWebmDurationSeconds(buf: Buffer): number | null {
  return inspectWebmContainer(buf)?.durationSeconds ?? null;
}

export function validateAndInspectVideoBuffer(buf: Buffer): {
  format: 'mp4' | 'webm';
  mimeType: 'video/mp4' | 'video/webm';
  durationSeconds: number | null;
} | null {
  if (isValidMp4Container(buf)) {
    return {
      format: 'mp4',
      mimeType: 'video/mp4',
      durationSeconds: tryParseMp4DurationSeconds(buf),
    };
  }
  const webm = inspectWebmContainer(buf);
  if (webm?.valid) {
    return {
      format: 'webm',
      mimeType: 'video/webm',
      durationSeconds: webm.durationSeconds,
    };
  }
  return null;
}

/**
 * Menegakkan batas durasi video pendek (> 0 dan <= 30 detik).
 * Bila durasi kontainer server-side berhasil diurai, nilai tersebut diprioritaskan untuk mencegah spoofing klien.
 */
export function resolveValidatedVideoDurationSeconds(
  serverDuration: number | null,
  declaredDurationSeconds?: number,
): number {
  if (declaredDurationSeconds !== undefined) {
    if (
      !Number.isFinite(declaredDurationSeconds) ||
      declaredDurationSeconds <= 0 ||
      declaredDurationSeconds > 30
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Durasi video pendek tidak valid. Durasi harus lebih dari 0 dan maksimal 30 detik.',
      });
    }
  }

  if (serverDuration !== null) {
    if (!Number.isFinite(serverDuration) || serverDuration <= 0 || serverDuration > 30.5) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Durasi video pendek maksimal 30 detik. Potong video terlebih dahulu.',
      });
    }
    return Math.max(0.1, Number(Math.min(30, serverDuration).toFixed(2)));
  }

  if (
    declaredDurationSeconds === undefined ||
    !Number.isFinite(declaredDurationSeconds) ||
    declaredDurationSeconds <= 0 ||
    declaredDurationSeconds > 30
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message:
        'Durasi video tidak dapat dideteksi dari berkas. Sertakan duration_seconds yang valid (> 0 hingga 30 detik).',
    });
  }

  return Math.max(0.1, Number(Math.min(30, declaredDurationSeconds).toFixed(2)));
}
