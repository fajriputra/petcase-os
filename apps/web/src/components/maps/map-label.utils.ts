import { GENERIC_LOCATION_ABBREVIATION_RULES } from './map-label.constants';
import type { GeocodeSearchResult } from './map.types';

/**
 * Meringkas prefiks administratif & tipe jalan secara dinamis untuk seluruh wilayah Indonesia
 * (tanpa hardcode nama kota/provinsi) agar tampilan pill lokasi selalu rapi.
 */
export function abbreviateIndonesianLocationText(raw: string): string {
  let result = raw.trim();
  for (const rule of GENERIC_LOCATION_ABBREVIATION_RULES) {
    result = result.replace(rule.pattern, rule.replacement);
  }
  return result.replace(/\s+/g, ' ').trim();
}

/**
 * Memformat label lokasi hasil pencarian menjadi bentuk ringkas (maksimal 2 bagian)
 * agar seragam dengan label GPS dan tidak membuat pill lokasi meluber ke konten lain.
 */
export function formatCompactLocationLabel(
  item: Pick<GeocodeSearchResult, 'label' | 'sublabel' | 'district' | 'city'>,
): string {
  const primary = abbreviateIndonesianLocationText(item.label);
  const rawSecondary =
    item.city?.trim() ||
    item.district?.trim() ||
    item.sublabel
      ?.split(',')
      .map((s) => s.trim())
      .find((s) => Boolean(s) && s.toLowerCase() !== item.label.trim().toLowerCase()) ||
    '';
  const secondary = rawSecondary ? abbreviateIndonesianLocationText(rawSecondary) : '';

  if (
    secondary &&
    secondary.toLowerCase() !== primary.toLowerCase() &&
    !primary.toLowerCase().includes(secondary.toLowerCase())
  ) {
    return `${primary}, ${secondary}`;
  }

  return primary || secondary || 'Lokasi Terpilih';
}

/**
 * Memadatkan string label lokasi yang sudah ada menjadi maksimal 2 segmen koma
 * yang sudah diringkas agar konsisten di Location Pill.
 */
export function shortenLocationLabel(raw: string | null | undefined): string {
  if (!raw) return '';
  const parts = raw
    .split(',')
    .map((s) => abbreviateIndonesianLocationText(s))
    .filter(Boolean);
  if (parts.length <= 2) return parts.join(', ');
  return `${parts[0]}, ${parts[1]}`;
}
