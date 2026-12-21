import {
  decryptAesGcm,
  encryptAesGcm,
  generateTotpCode,
  generateTotpSecret,
  hashPasswordArgon2id,
  parseCookieHeader,
  signAccessJwt,
  verifyAccessJwt,
  verifyPasswordArgon2id,
  verifyTotpCode,
} from './crypto.util';

describe('crypto.util (Argon2id, HS256 JWT, AES-256-GCM, TOTP)', () => {
  it('menghasilkan dan memverifikasi hash Argon2id dengan aman', () => {
    const hash = hashPasswordArgon2id('RahasiaKlinik!2026');
    expect(hash.startsWith('$argon2id$v=19$')).toBe(true);
    expect(verifyPasswordArgon2id('RahasiaKlinik!2026', hash)).toBe(true);
    expect(verifyPasswordArgon2id('SalahPassword', hash)).toBe(false);
  });

  it('menandatangani dan memverifikasi JWT akses HS256 serta menolak token kedaluwarsa/diubah', () => {
    const secret = 's'.repeat(32);
    const token = signAccessJwt(
      { sub: 'user-1', sid: 'sess-1', ptype: 'TENANT_STAFF', mfa: true },
      secret,
      60,
    );
    const verified = verifyAccessJwt(token, secret);
    expect(verified?.sub).toBe('user-1');
    expect(verified?.sid).toBe('sess-1');
    expect(verified?.mfa).toBe(true);
    expect(verifyAccessJwt(`${token}tampered`, secret)).toBeNull();
    expect(verifyAccessJwt(token, 'x'.repeat(32))).toBeNull();
  });

  it('mengenkripsi dan mendekripsi secret MFA dengan AES-256-GCM', () => {
    const masterKey = Buffer.alloc(32, 7).toString('base64');
    const encrypted = encryptAesGcm('JBSWY3DPEHPK3PXP', masterKey);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(decryptAesGcm(encrypted, masterKey)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('memverifikasi kode TOTP 6 digit pada jendela waktu aktif', () => {
    const secret = generateTotpSecret();
    const now = 1_797_662_000_000;
    const code = generateTotpCode(secret, now);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });

  it('mem-parsing header Cookie RFC-6265', () => {
    const cookies = parseCookieHeader('pc_access=abc123; pc_csrf=xyz%20456');
    expect(cookies['pc_access']).toBe('abc123');
    expect(cookies['pc_csrf']).toBe('xyz 456');
  });
});
