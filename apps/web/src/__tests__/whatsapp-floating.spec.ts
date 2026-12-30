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

  it('memprioritaskan nomor dari env di atas konfigurasi CMS dan menolak nomor placeholder', () => {
    expect(resolveAdminWhatsappDigits('0811-9988-7766', '+62 812-0000-0000')).toBe('6281199887766');
    expect(resolveAdminWhatsappDigits('', '+62 813-2222-3333')).toBe('6281322223333');
    expect(resolveAdminWhatsappDigits('', '+62 812-0000-0000')).toBeNull();
    expect(resolveAdminWhatsappDigits(null, '6281200000000')).toBeNull();
    expect(resolveAdminWhatsappDigits('', '0812-3456-7890')).toBeNull();
  });

  it('membuat tautan wa.me dengan pesan kontekstual & menyembunyikan pada rute non-publik', () => {
    expect(buildAdminWhatsappHref('6281199887766', '/')).toContain(
      'https://wa.me/6281199887766?text=',
    );
    expect(buildAdminWhatsappHref('6281199887766', '/emergency')).toContain('IGD');

    // Harus disembunyikan pada dashboard bisnis, CMS, auth, toko cabang, portal & alur akun
    expect(shouldHideFloatingWhatsapp('/org/klinik/dashboard')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/org/klinik/pos')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/platform')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/platform/cms')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/auth/login')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/auth/register')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/auth/forgot-password')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/auth/reset-password')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/auth/verify-email')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/stores/klinik-nusantara/MAIN')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/portal')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/onboarding')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/select-org')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/app')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/me/security')).toBe(true);
    expect(shouldHideFloatingWhatsapp('/account-deletion')).toBe(true);

    // Harus tetap tampil pada halaman publik & edukasi Pawsnora
    expect(shouldHideFloatingWhatsapp('/')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/discover')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/discover/jakarta-selatan')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/discover/products')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/emergency')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/guides')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/guides/tips-vaksin-kucing')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/help')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/about')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/privacy')).toBe(false);
    expect(shouldHideFloatingWhatsapp('/terms')).toBe(false);
  });
});
