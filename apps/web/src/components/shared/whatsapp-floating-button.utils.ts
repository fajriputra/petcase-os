import {
  FLOATING_WHATSAPP_EXCLUDED_PREFIXES,
  PLACEHOLDER_WA_DIGITS,
} from './whatsapp-floating-button.constants';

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
  if (fromEnv && !PLACEHOLDER_WA_DIGITS.has(fromEnv)) return fromEnv;
  const fromConfig = normalizeIndonesianWhatsappNumber(siteConfigNumber);
  if (fromConfig && !PLACEHOLDER_WA_DIGITS.has(fromConfig)) {
    return fromConfig;
  }
  return null;
}

export function buildAdminWhatsappHref(phoneDigits: string, pathname?: string | null): string {
  const isEmergency = Boolean(pathname && pathname.startsWith('/emergency'));
  const message = isEmergency
    ? 'Halo Admin Pawsnora, saya membutuhkan informasi mengenai layanan atau mitra IGD 24 jam di Pawsnora.'
    : 'Halo Admin Pawsnora, saya ingin bertanya mengenai layanan Pawsnora.';
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}

export function shouldHideFloatingWhatsapp(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname.toLowerCase();
  return FLOATING_WHATSAPP_EXCLUDED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}
