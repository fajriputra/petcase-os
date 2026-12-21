import { detectMimeFromMagicBytes } from './files.constants';

describe('detectMimeFromMagicBytes (unit)', () => {
  it('mengenali PNG, JPEG, WEBP, dan PDF secara akurat', () => {
    expect(
      detectMimeFromMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    ).toBe('image/png');
    expect(detectMimeFromMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe(
      'image/jpeg',
    );
    expect(detectMimeFromMagicBytes(Buffer.from('RIFF1234WEBP....'))).toBe('image/webp');
    expect(detectMimeFromMagicBytes(Buffer.from('%PDF-1.7\n...'))).toBe('application/pdf');
  });

  it('menolak HTML, SVG, dan skrip berbahaya', () => {
    expect(detectMimeFromMagicBytes(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))).toBe(
      null,
    );
    expect(detectMimeFromMagicBytes(Buffer.from('<!doctype html><script>'))).toBe(null);
    expect(detectMimeFromMagicBytes(Buffer.from('MZ\x90\x00'))).toBe(null);
  });
});
