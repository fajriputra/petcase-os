import type { PublicDirectoryBranch } from './public.types';

export function buildGoogleMapsRouteUrl(profile: PublicDirectoryBranch): string | null {
  if (profile.latitude && profile.longitude) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      `${profile.latitude},${profile.longitude}`,
    )}`;
  }
  const addressQuery = [profile.branch_name, profile.address, profile.city, profile.province]
    .filter(Boolean)
    .join(', ');
  if (!addressQuery) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`;
}

export function normalizeSocialUrl(handle: string | null | undefined, base: string): string | null {
  if (!handle || !handle.trim()) return null;
  const trimmed = handle.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${base}${trimmed.replace(/^@/, '')}`;
}
