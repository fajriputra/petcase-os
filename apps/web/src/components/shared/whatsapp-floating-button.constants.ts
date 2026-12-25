export const PLACEHOLDER_WA_DIGITS = new Set<string>(['6281200000000', '6281234567890']);

/**
 * Prefiks rute tempat tombol floating Chat Admin Pawsnora disembunyikan:
 * dashboard bisnis (/org), CMS/platform (/platform), seluruh autentikasi (/auth),
 * etalase toko mitra (/stores), portal pelanggan (/portal), serta halaman akun & transisi.
 */
export const FLOATING_WHATSAPP_EXCLUDED_PREFIXES: readonly string[] = [
  '/org',
  '/platform',
  '/auth',
  '/stores',
  '/portal',
  '/select-org',
  '/app',
  '/me',
  '/account-deletion',
  '/onboarding',
];
