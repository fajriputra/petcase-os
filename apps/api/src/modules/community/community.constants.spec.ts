import {
  assertCleanCommunityText,
  extractHashtags,
  extractMentions,
  inspectWebmContainer,
  isValidCustomHandle,
  isValidMp4Container,
  normalizeHandleSlug,
  parseHttpByteRange,
  resolveValidatedVideoDurationSeconds,
  tryParseMp4DurationSeconds,
  tryParseWebmDurationSeconds,
  VALID_STICKER_ID_SET,
  validateAndInspectVideoBuffer,
} from './community.constants';

function buildIsoBox(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, 4, 'ascii');
  return Buffer.concat([header, payload]);
}

function buildFtypBox(majorBrand: string, compatibleBrands: string[] = []): Buffer {
  const payload = Buffer.alloc(8 + compatibleBrands.length * 4);
  payload.write(majorBrand, 0, 4, 'ascii');
  payload.writeUInt32BE(0x00000200, 4);
  compatibleBrands.forEach((brand, idx) => {
    payload.write(brand, 8 + idx * 4, 4, 'ascii');
  });
  return buildIsoBox('ftyp', payload);
}

function buildMvhdV0Box(timescale: number, duration: number): Buffer {
  const payload = Buffer.alloc(100);
  payload[0] = 0; // version 0
  payload.writeUInt32BE(timescale, 12);
  payload.writeUInt32BE(duration, 16);
  return buildIsoBox('mvhd', payload);
}

function buildMvhdV1Box(timescale: number, durationSecondsBig: number): Buffer {
  const payload = Buffer.alloc(112);
  payload[0] = 1; // version 1
  payload.writeUInt32BE(timescale, 20);
  const hi = Math.floor(durationSecondsBig / 2 ** 32);
  const lo = durationSecondsBig >>> 0;
  payload.writeUInt32BE(hi, 24);
  payload.writeUInt32BE(lo, 28);
  return buildIsoBox('mvhd', payload);
}

function encodeEbmlVintSize(size: number): Buffer {
  if (size < 0x7f) {
    return Buffer.from([0x80 | size]);
  }
  if (size < 0x3fff) {
    return Buffer.from([0x40 | (size >> 8), size & 0xff]);
  }
  throw new Error('Test helper size too large');
}

function buildEbmlElement(idBytes: number[], payload: Buffer): Buffer {
  return Buffer.concat([Buffer.from(idBytes), encodeEbmlVintSize(payload.length), payload]);
}

function buildWebmBuffer(docType: string, options?: { timestampScale?: number; duration?: number }): Buffer {
  const docTypeEl = buildEbmlElement([0x42, 0x82], Buffer.from(docType, 'ascii'));
  const ebmlHeader = buildEbmlElement([0x1a, 0x45, 0xdf, 0xa3], docTypeEl);

  if (!options || options.duration === undefined) {
    return ebmlHeader;
  }

  const tsBuf = Buffer.alloc(4);
  tsBuf.writeUInt32BE(options.timestampScale ?? 1_000_000, 0);
  const tsEl = buildEbmlElement([0x2a, 0xd7, 0xb1], tsBuf);

  const durBuf = Buffer.alloc(8);
  durBuf.writeDoubleBE(options.duration, 0);
  const durEl = buildEbmlElement([0x44, 0x89], durBuf);

  const infoEl = buildEbmlElement([0x15, 0x49, 0xa9, 0x66], Buffer.concat([tsEl, durEl]));
  const segmentEl = buildEbmlElement([0x18, 0x53, 0x80, 0x67], infoEl);
  return Buffer.concat([ebmlHeader, segmentEl]);
}

describe('community.constants', () => {
  it('extracts lowercase unique hashtags and mentions properly', () => {
    const text =
      'Halo @Drh_Nadia dan @ayu_paw! Milo habis vaksin #VaksinKucing #KucingPersia #vaksinkucing bareng @drh_nadia.';
    expect(extractHashtags(text)).toEqual(['vaksinkucing', 'kucingpersia']);
    expect(extractMentions(text)).toEqual(['drh_nadia', 'ayu_paw']);
  });

  it('validates handles and rejects reserved system handles', () => {
    expect(isValidCustomHandle('ayu_pramesti')).toBe(true);
    expect(isValidCustomHandle('drh_nadia01')).toBe(true);
    expect(isValidCustomHandle('admin')).toBe(false);
    expect(isValidCustomHandle('pawsnora')).toBe(false);
    expect(isValidCustomHandle('ab')).toBe(false);
    expect(isValidCustomHandle('bad-handle!')).toBe(false);
    expect(normalizeHandleSlug('drh. Nadia Larasati')).toBe('drh_nadia_larasati');
  });

  it('blocks gambling spam and profanity while allowing normal Indonesian pet discussions', () => {
    expect(() =>
      assertCleanCommunityText('Anjing golden retriever saya baru selesai grooming di Kemang!'),
    ).not.toThrow();
    expect(() => assertCleanCommunityText('Promo situs slot gacor maxwin hari ini')).toThrow();
  });

  it('exposes 24 curated stickers across 4 animal packs', () => {
    expect(VALID_STICKER_ID_SET.size).toBe(24);
    expect(VALID_STICKER_ID_SET.has('cat_meow_hi')).toBe(true);
    expect(VALID_STICKER_ID_SET.has('vet_get_well')).toBe(true);
    expect(VALID_STICKER_ID_SET.has('invalid_sticker')).toBe(false);
  });

  describe('strict MP4 ftyp + ISO BMFF box walker', () => {
    it('accepts whitelisted MP4 brands and parses mvhd v0 & v1 duration via moov box walk', () => {
      const mp4V0 = Buffer.concat([
        buildFtypBox('isom', ['iso2', 'avc1', 'mp41']),
        buildIsoBox('moov', buildMvhdV0Box(1000, 18_500)),
      ]);
      expect(isValidMp4Container(mp4V0)).toBe(true);
      expect(tryParseMp4DurationSeconds(mp4V0)).toBeCloseTo(18.5, 4);
      expect(validateAndInspectVideoBuffer(mp4V0)).toEqual({
        format: 'mp4',
        mimeType: 'video/mp4',
        durationSeconds: 18.5,
      });

      const mp4V1 = Buffer.concat([
        buildFtypBox('mp42', ['isom']),
        buildIsoBox('moov', buildMvhdV1Box(1000, 27_250)),
      ]);
      expect(isValidMp4Container(mp4V1)).toBe(true);
      expect(tryParseMp4DurationSeconds(mp4V1)).toBeCloseTo(27.25, 4);
    });

    it('ignores spoofed mvhd bytes inside a free/mdat box and reads the real moov->mvhd duration', () => {
      const fakeMvhdInsideFree = buildIsoBox('free', buildMvhdV0Box(1000, 5_000));
      const realMoov = buildIsoBox('moov', buildMvhdV0Box(1000, 45_000));
      const mp4WithSpoofedFree = Buffer.concat([
        buildFtypBox('isom', ['mp42']),
        fakeMvhdInsideFree,
        realMoov,
      ]);

      expect(tryParseMp4DurationSeconds(mp4WithSpoofedFree)).toBeCloseTo(45, 4);
      expect(() =>
        resolveValidatedVideoDurationSeconds(tryParseMp4DurationSeconds(mp4WithSpoofedFree), 5),
      ).toThrow();
    });

    it('rejects HEIC, MIF1, AVIF, QuickTime (qt  ), and unknown ftyp brands', () => {
      for (const badBrand of ['heic', 'mif1', 'avif', 'qt  ', 'xxxx']) {
        const badBuf = Buffer.concat([
          buildFtypBox(badBrand),
          buildIsoBox('moov', buildMvhdV0Box(1000, 10_000)),
        ]);
        expect(isValidMp4Container(badBuf)).toBe(false);
        expect(tryParseMp4DurationSeconds(badBuf)).toBeNull();
        expect(validateAndInspectVideoBuffer(badBuf)).toBeNull();
      }

      // Polyglot with allowed major brand but disallowed compatible brand is rejected
      const polyglot = buildFtypBox('isom', ['avif']);
      expect(isValidMp4Container(polyglot)).toBe(false);
    });
  });

  describe('strict WebM EBML DocType & duration validation', () => {
    it('accepts WebM with DocType=webm and parses Segment->Info duration', () => {
      const webm = buildWebmBuffer('webm', { timestampScale: 1_000_000, duration: 12_500 });
      expect(inspectWebmContainer(webm)).toEqual({ valid: true, durationSeconds: 12.5 });
      expect(tryParseWebmDurationSeconds(webm)).toBeCloseTo(12.5, 4);
      expect(validateAndInspectVideoBuffer(webm)).toEqual({
        format: 'webm',
        mimeType: 'video/webm',
        durationSeconds: 12.5,
      });
    });

    it('accepts WebM without Segment/Info metadata with null duration', () => {
      const minimalWebm = buildWebmBuffer('webm');
      expect(inspectWebmContainer(minimalWebm)).toEqual({ valid: true, durationSeconds: null });
      expect(validateAndInspectVideoBuffer(minimalWebm)).toEqual({
        format: 'webm',
        mimeType: 'video/webm',
        durationSeconds: null,
      });
    });

    it('rejects MKV (DocType=matroska) and raw EBML magic bytes without valid webm DocType', () => {
      const mkv = buildWebmBuffer('matroska', { duration: 10_000 });
      expect(inspectWebmContainer(mkv)).toBeNull();
      expect(validateAndInspectVideoBuffer(mkv)).toBeNull();

      const rawEbmlMagic = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
      expect(inspectWebmContainer(rawEbmlMagic)).toBeNull();
      expect(validateAndInspectVideoBuffer(rawEbmlMagic)).toBeNull();
    });
  });

  describe('video duration enforcement', () => {
    it('rejects negative, zero, NaN, missing (when container has none), and >30s durations', () => {
      expect(() => resolveValidatedVideoDurationSeconds(null, -5)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(null, 0)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(null, Number.NaN)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(null, 31)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(null, undefined)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(35, 10)).toThrow();
      expect(() => resolveValidatedVideoDurationSeconds(0, 10)).toThrow();
    });

    it('accepts valid server or declared durations up to 30 seconds', () => {
      expect(resolveValidatedVideoDurationSeconds(15.25, 10)).toBe(15.25);
      expect(resolveValidatedVideoDurationSeconds(30.4, undefined)).toBe(30);
      expect(resolveValidatedVideoDurationSeconds(null, 12.5)).toBe(12.5);
    });
  });

  describe('RFC 9110 HTTP Range parsing', () => {
    it('handles bytes=0-99, bytes=100-, and suffix bytes=-500 accurately', () => {
      expect(parseHttpByteRange(undefined, 1000)).toEqual({ kind: 'none' });
      expect(parseHttpByteRange('bytes=0-99', 1000)).toEqual({
        kind: 'range',
        start: 0,
        end: 99,
        length: 100,
      });
      expect(parseHttpByteRange('bytes=100-', 1000)).toEqual({
        kind: 'range',
        start: 100,
        end: 999,
        length: 900,
      });
      expect(parseHttpByteRange('bytes=-500', 1000)).toEqual({
        kind: 'range',
        start: 500,
        end: 999,
        length: 500,
      });
      expect(parseHttpByteRange('bytes=-5000', 1000)).toEqual({
        kind: 'range',
        start: 0,
        end: 999,
        length: 1000,
      });
      expect(parseHttpByteRange('bytes=0-999999', 1000)).toEqual({
        kind: 'range',
        start: 0,
        end: 999,
        length: 1000,
      });
    });

    it('rejects out-of-range, inverted, zero-suffix, multi-range, and malformed ranges (416)', () => {
      expect(parseHttpByteRange('bytes=999999-', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=1000-', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=500-100', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=-0', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=-', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=0-10, 20-30', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=abc-def', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('items=0-10', 1000)).toEqual({ kind: 'unsatisfiable' });
      expect(parseHttpByteRange('bytes=0-10', 0)).toEqual({ kind: 'unsatisfiable' });
    });
  });
});
