import { DomainException } from '../../common/exceptions/domain.exception';
import { assertSafeWebhookUrl } from './ssrf-guard.util';

describe('ssrf-guard.util', () => {
  it('menerima URL HTTPS publik yang valid', () => {
    expect(assertSafeWebhookUrl('https://hooks.pawsnora.com/v1/events')).toBe(
      'https://hooks.pawsnora.com/v1/events',
    );
  });

  it('menolak skema non-HTTPS di luar localhost/dev', () => {
    expect(() => assertSafeWebhookUrl('http://example.com/hook')).toThrow(DomainException);
    expect(() => assertSafeWebhookUrl('file:///etc/passwd')).toThrow(DomainException);
  });

  it('menolak IP privat, loopback, dan AWS IMDS metadata endpoint', () => {
    const blocked = [
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.1/internal',
      'https://172.16.0.5/internal',
      'https://192.168.1.1/admin',
      'https://[::1]/hook',
      'https://localhost/hook',
      'https://api.internal/hook',
      'https://user:pass@hooks.pawsnora.com/hook',
    ];
    for (const url of blocked) {
      expect(() => assertSafeWebhookUrl(url)).toThrow(DomainException);
    }
  });
});
