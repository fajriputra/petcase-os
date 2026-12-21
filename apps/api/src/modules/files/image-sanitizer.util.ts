/**
 * Pembersih metadata EXIF / APP1 / APP13 / COM untuk berkas JPEG & tEXt/eXIf pada PNG
 * tanpa ketergantungan native binary agar portabel di Linux/Docker/Windows (ADR-0007).
 */
export function stripImageMetadata(
  buffer: Buffer,
  mimeType: string,
): {
  buffer: Buffer;
  stripped: boolean;
} {
  if (mimeType === 'image/jpeg') {
    return stripJpegExif(buffer);
  }
  if (mimeType === 'image/png') {
    return stripPngMetadataChunks(buffer);
  }
  return { buffer, stripped: false };
}

function stripJpegExif(buf: Buffer): { buffer: Buffer; stripped: boolean } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { buffer: buf, stripped: false };
  }

  const out: Buffer[] = [buf.subarray(0, 2)];
  let offset = 2;
  let stripped = false;

  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) {
      out.push(buf.subarray(offset));
      break;
    }

    let markerOffset = offset + 1;
    while (markerOffset < buf.length && buf[markerOffset] === 0xff) {
      markerOffset += 1;
    }
    if (markerOffset >= buf.length) break;

    const marker = buf[markerOffset]!;
    // Start of Scan (0xDA) atau End of Image (0xD9): salin seluruh sisa payload
    if (marker === 0xda || marker === 0xd9) {
      out.push(buf.subarray(offset));
      break;
    }

    // Standalone markers tanpa length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(buf.subarray(offset, markerOffset + 1));
      offset = markerOffset + 1;
      continue;
    }

    if (markerOffset + 2 >= buf.length) {
      out.push(buf.subarray(offset));
      break;
    }

    const segmentLength = buf.readUInt16BE(markerOffset + 1);
    const segmentEnd = markerOffset + 1 + segmentLength;
    if (segmentLength < 2 || segmentEnd > buf.length) {
      out.push(buf.subarray(offset));
      break;
    }

    // Hapus APP1 (EXIF/XMP = 0xE1), APP13 (IPTC = 0xED), dan COM (Comment = 0xFE)
    const shouldDrop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (shouldDrop) {
      stripped = true;
    } else {
      out.push(buf.subarray(offset, segmentEnd));
    }
    offset = segmentEnd;
  }

  return { buffer: stripped ? Buffer.concat(out) : buf, stripped };
}

function stripPngMetadataChunks(buf: Buffer): { buffer: Buffer; stripped: boolean } {
  if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    return { buffer: buf, stripped: false };
  }

  const dropTypes = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
  const out: Buffer[] = [buf.subarray(0, 8)];
  let offset = 8;
  let stripped = false;

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > buf.length) {
      out.push(buf.subarray(offset));
      break;
    }
    if (dropTypes.has(type)) {
      stripped = true;
    } else {
      out.push(buf.subarray(offset, chunkEnd));
    }
    offset = chunkEnd;
  }

  return { buffer: stripped ? Buffer.concat(out) : buf, stripped };
}
