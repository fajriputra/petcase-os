import { describe, expect, it } from 'vitest';
import {
  buildAdminWhatsappHref,
  normalizeIndonesianWhatsappNumber,
  resolveAdminWhatsappDigits,
  shouldHideFloatingWhatsapp,
} from '@/components/shared/whatsapp-floating-button.utils';

describe('whatsapp-floating-button.utils', () => {
  it('menormalisasi berbagai format nomor WA Indonesia ke 628...', () => {
    expect(normalizeIndonesianWhatsappNumber('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeIndonesianWhatsappNumber('+62 812 3456 7890')).toBe('6281234567890');
    expect(normalizeIndonesianWhatsappNumber('6281234567890')).toBe('6281234567890');
    expect(normalizeIndonesianWhatsappNumber('81234567890')).toBe('6281234567890');
    expect(normalizeIndonesianWhatsappNumber('12345')).toBeNull();
    expect(normalizeIndonesianWhatsappNumber('')).toBeNull();
  });

  it('memprioritaskan nomor dari env di atas konfigurasi CMS', () => {
    expect(resolveAdminWhatsappDigits('0811-9988-7766', '+62 812-0000-0000')).toBe('6281199887766');
    expect(resolveAdminWhatsappDigits('', '+62 813-2222-3333')).toBe('6281322223333');
  });

  it('membuat tautan wa.me dengan pesan kontekstual & menyembunyikan pada /platform dan /pos', () => {
    expect(buildAdminWhatsappHref('6281199887766', '/')).toContain(
      'https://wa.me/6281199887766?text=',
    );
    expect(buildAdminWhatsappHref('6281199887766', '/org/klinik/dashboard')).toContain(
      'dashboard%20bisnis',
    );
    expect(shouldHideFloatingWhatsapp('/platform')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/org/klinik/pos')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/discover')).toBe(false);
  });
});
