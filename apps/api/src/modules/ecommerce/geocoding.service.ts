import { Injectable, Logger } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type {
  GeocodeSearchItemView,
  NominatimAddressPayload,
  NominatimResponseItem,
  ReverseGeocodeView,
} from './geocoding.types';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const NOMINATIM_USER_AGENT = 'Pawsnora/1.0 (https://pawsnora.com; support@pawsnora.com)';
const REVERSE_TTL_SECONDS = 12 * 3600;
const SEARCH_TTL_SECONDS = 6 * 3600;
const FETCH_TIMEOUT_MS = 5000;

function pickDistrict(addr?: NominatimAddressPayload): string | null {
  return (
    addr?.suburb ??
    addr?.city_district ??
    addr?.village ??
    addr?.neighbourhood ??
    addr?.quarter ??
    null
  );
}

function pickCity(addr?: NominatimAddressPayload): string | null {
  return (
    addr?.city ?? addr?.town ?? addr?.municipality ?? addr?.county ?? addr?.state_district ?? null
  );
}

function buildReadableAreaLabel(
  addr?: NominatimAddressPayload,
  fallbackDisplayName?: string,
): string {
  const district = pickDistrict(addr);
  const city = pickCity(addr);
  const province = addr?.state ?? null;

  const parts: string[] = [];
  if (district) parts.push(district);
  if (city && city.toLowerCase() !== district?.toLowerCase()) parts.push(city);
  if (parts.length === 0 && province) parts.push(province);
  if (parts.length > 0) return parts.join(', ');

  if (fallbackDisplayName) {
    const tokens = fallbackDisplayName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length > 0) return tokens.slice(0, 2).join(', ');
  }
  return 'Lokasi Terdeteksi';
}

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);

  constructor(private readonly cache: AuthCacheService) {}

  async reverseGeocode(latRaw: number, lngRaw: number): Promise<ReverseGeocodeView> {
    const lat = Math.max(-90, Math.min(90, latRaw));
    const lng = Math.max(-180, Math.min(180, lngRaw));
    // Grid cache ~110m (3 desimal) agar pengguna di area sama tidak spam API eksternal
    const cacheKey = `public:geo:rev:${lat.toFixed(3)}:${lng.toFixed(3)}`;

    const cached = await this.cache.getJson<ReverseGeocodeView>(cacheKey);
    if (cached) {
      return { ...cached, lat, lng };
    }

    const fallback: ReverseGeocodeView = {
      lat,
      lng,
      label: `Koordinat ${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      district: null,
      city: null,
      province: null,
      postal_code: null,
      full_address: null,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const qs = new URLSearchParams({
        format: 'jsonv2',
        lat: lat.toFixed(6),
        lon: lng.toFixed(6),
        zoom: '16',
        addressdetails: '1',
        'accept-language': 'id',
      });
      const res = await fetch(`${NOMINATIM_BASE_URL}/reverse?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        return fallback;
      }
      const json = (await res.json()) as NominatimResponseItem;
      const addr = json.address;
      const result: ReverseGeocodeView = {
        lat,
        lng,
        label: buildReadableAreaLabel(addr, json.display_name),
        district: pickDistrict(addr),
        city: pickCity(addr),
        province: addr?.state ?? null,
        postal_code: addr?.postcode ?? null,
        full_address: json.display_name ?? null,
      };
      await this.cache.setJson(cacheKey, result, REVERSE_TTL_SECONDS);
      return result;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Reverse geocoding sementara tidak tersedia; memakai fallback koordinat.',
      );
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }

  async searchLocations(rawQuery: string, limit = 6): Promise<GeocodeSearchItemView[]> {
    const normalized = rawQuery.trim().replace(/\s+/g, ' ');
    if (normalized.length < 2) return [];
    const safeLimit = Math.max(1, Math.min(limit, 10));
    const cacheKey = `public:geo:search:${normalized.toLowerCase()}:${safeLimit}`;

    const cached = await this.cache.getJson<GeocodeSearchItemView[]>(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const qs = new URLSearchParams({
        format: 'jsonv2',
        q: normalized,
        countrycodes: 'id',
        addressdetails: '1',
        'accept-language': 'id',
        limit: String(safeLimit),
      });
      const res = await fetch(`${NOMINATIM_BASE_URL}/search?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as NominatimResponseItem[];
      if (!Array.isArray(rows)) return [];

      const items: GeocodeSearchItemView[] = [];
      for (const row of rows) {
        const lat = Number(row.lat);
        const lng = Number(row.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const addr = row.address;
        const district = pickDistrict(addr);
        const city = pickCity(addr);
        const province = addr?.state ?? null;
        const primary =
          row.name?.trim() || addr?.road?.trim() || buildReadableAreaLabel(addr, row.display_name);
        const sublabelParts = [district, city, province].filter(
          (v): v is string =>
            typeof v === 'string' && v.length > 0 && v.toLowerCase() !== primary.toLowerCase(),
        );
        items.push({
          label: primary,
          sublabel: sublabelParts.join(', ') || row.display_name || 'Indonesia',
          lat,
          lng,
          district,
          city,
          province,
          postal_code: addr?.postcode ?? null,
        });
      }

      await this.cache.setJson(cacheKey, items, SEARCH_TTL_SECONDS);
      return items;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Pencarian geocoding sementara tidak tersedia.',
      );
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
