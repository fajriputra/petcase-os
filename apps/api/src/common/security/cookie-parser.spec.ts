import { parseCookieHeader } from './crypto.util';

describe('parseCookieHeader', () => {
  it('mem-parsing header cookie standar dengan benar', () => {
    const parsed = parseCookieHeader('pawsnora_access=tok123; pawsnora_csrf=abc%20def');
    expect(parsed['pawsnora_access']).toBe('tok123');
    expect(parsed['pawsnora_csrf']).toBe('abc def');
  });

  it('tidak crash (URIError) saat menerima cookie dengan percent-encoding rusak', () => {
    const parsed = parseCookieHeader('bad_cookie=%E0%A4%A; good_cookie=ok_val');
    expect(parsed['bad_cookie']).toBe('%E0%A4%A');
    expect(parsed['good_cookie']).toBe('ok_val');
  });

  it('mengembalikan objek kosong jika header tidak ada', () => {
    expect(parseCookieHeader(undefined)).toEqual({});
    expect(parseCookieHeader('')).toEqual({});
  });
});
