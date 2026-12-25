const PLACEHOLDER_WA_DIGITS = new Set(['6281200000000', '6281234567890']);

export function normalizeIndonesianWhatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;
  if (normalized.length < 10 || normalized.length > 15) {
    return null;
  }
  return normalized;
}

export function resolveAdminWhatsappDigits(
  envNumber: string | null | undefined,
  siteConfigNumber: string | null | undefined,
): string | null {
  const fromEnv = normalizeIndonesianWhatsappNumber(envNumber);
  if (fromEnv) return fromEnv;
  const fromConfig = normalizeIndonesianWhatsappNumber(siteConfigNumber);
  if (fromConfig && !PLACEHOLDER_WA_DIGITS.has(fromConfig)) {
    return fromConfig;
  }
  return fromConfig;
}

export function buildAdminWhatsappHref(phoneDigits: string, pathname?: string | null): string {
  const isWorkspace = Boolean(pathname && pathname.startsWith('/org/'));
  const message = isWorkspace
    ? 'Halo Admin Pawsnora, saya pengguna dashboard bisnis Pawsnora dan membutuhkan bantuan.'
    : 'Halo Admin Pawsnora, saya ingin bertanya mengenai layanan Pawsnora.';
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}

export function shouldHideFloatingWhatsapp(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith('/platform') || pathname.includes('/pos');
}
