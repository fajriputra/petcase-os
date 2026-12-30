import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  buildAuditLogsCsv,
  validateSafeCoverImageUrl,
  validateSafeDiscoverHref,
} from './platform-cms.validators';

function expect422DomainException(fn: () => unknown) {
  try {
    fn();
    throw new Error('Expected DomainException(422) to be thrown');
  } catch (err) {
    expect(err).toBeInstanceOf(DomainException);
    expect((err as DomainException).getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

describe('platform-cms.validators (Wave 6D)', () => {
  it('menerima path relatif aman dan URL HTTPS publik', () => {
    expect(validateSafeDiscoverHref('/discover?type=VETERINARY_CLINIC')).toBe(
      '/discover?type=VETERINARY_CLINIC',
    );
    expect(validateSafeCoverImageUrl('/images/guides/vaksin.webp')).toBe(
      '/images/guides/vaksin.webp',
    );
    expect(validateSafeCoverImageUrl('https://cdn.pawsnora.id/guides/vaksin.webp')).toBe(
      'https://cdn.pawsnora.id/guides/vaksin.webp',
    );
    expect(validateSafeCoverImageUrl('   ')).toBeNull();
  });

  it('menolak open redirect (//evil.com, /\\evil.com, backslash) dan SSRF IPv4/IPv6/credentials dengan 422', () => {
    const blocked = [
      '//evil.com/phish',
      '/\\evil.com/phish',
      '/discover\\evil',
      'https://evil.com\\@pawsnora.id/x.png',
      'javascript:alert(1)',
      'http://cdn.pawsnora.id/img.png',
      'https://127.0.0.2/img.png',
      'https://0.0.0.0/img.png',
      'https://100.64.0.1/img.png',
      'https://app.localhost/img.png',
      'https://[::ffff:127.0.0.1]/img.png',
      'https://[fc00::1]/img.png',
      'https://[fe80::1]/img.png',
      'https://user:pass@cdn.pawsnora.id/img.png',
    ];

    for (const candidate of blocked) {
      expect422DomainException(() => validateSafeDiscoverHref(candidate));
      expect422DomainException(() => validateSafeCoverImageUrl(candidate));
    }
  });

  it('menetralkan formula injection CSV termasuk spasi awal dan newline/tab/CR', () => {
    const csv = buildAuditLogsCsv([
      {
        id: '1',
        organization_id: null,
        organization_name: '  =HYPERLINK("https://evil.com")',
        organization_slug: null,
        branch_id: null,
        actor_user_id: null,
        actor_email: '\n+cmd|calc',
        actor_name: '\t@SUM(1,2)',
        actor_type: 'PLATFORM_ADMIN',
        action: ' -1+1',
        resource_type: 'AuditLog',
        resource_id: '\rfoo',
        outcome: 'SUCCESS',
        ip_address: '1.2.3.4',
        correlation_id: 'corr-1',
        metadata: null,
        created_at: '2026-12-29T00:00:00.000Z',
      },
    ]);

    expect(csv).toContain(`"'  =HYPERLINK(""https://evil.com"")"`);
    expect(csv).toContain(`"'\n+cmd|calc"`);
    expect(csv).toContain(`"'\t@SUM(1,2)"`);
    expect(csv).toContain(`"' -1+1"`);
    expect(csv).toContain(`"'\rfoo"`);
  });
});
