import { Injectable, Logger } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { AppConfigService } from '../../config/app-config.service';
import type {
  GeocodeSearchItemView,
  MapTilerGeocodingResponse,
  NominatimAddressPayload,
  NominatimResponseItem,
  PhotonFeatureCollection,
  ReverseGeocodeView,
} from './geocoding.types';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const PHOTON_BASE_URL = 'https://photon.komoot.io/api';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const MAPTILER_GEOCODING_BASE_URL = 'https://api.maptiler.com/geocoding';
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

  constructor(
    private readonly cache: AuthCacheService,
    private readonly config: AppConfigService,
  ) {}

  async reverseGeocode(latRaw: number, lngRaw: number): Promise<ReverseGeocodeView> {
    const lat = Math.max(-90, Math.min(90, latRaw));
    const lng = Math.max(-180, Math.min(180, lngRaw));
    // Grid cache ~110m (3 desimal) agar pengguna di area sama tidak spam API eksternal
    const cacheKey = `public:geo:rev:v2:${lat.toFixed(3)}:${lng.toFixed(3)}`;

    const cached = await this.cache.getJson<ReverseGeocodeView>(cacheKey);
    if (cached && cached.label && !cached.label.startsWith('Koordinat ')) {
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

    const maptilerKey = this.config.get('MAPTILER_API_KEY')?.trim();
    if (maptilerKey) {
      const mtRes = await this.reverseViaMapTiler(lat, lng, maptilerKey);
      if (mtRes) {
        await this.cache.setJson(cacheKey, mtRes, REVERSE_TTL_SECONDS);
        return mtRes;
      }
    }

    const photonRes = await this.reverseViaPhoton(lat, lng);
    if (photonRes) {
      await this.cache.setJson(cacheKey, photonRes, REVERSE_TTL_SECONDS);
      return photonRes;
    }

    const nomRes = await this.reverseViaNominatim(lat, lng);
    if (nomRes) {
      await this.cache.setJson(cacheKey, nomRes, REVERSE_TTL_SECONDS);
      return nomRes;
    }

    return fallback;
  }

  private async reverseViaMapTiler(
    lat: number,
    lng: number,
    apiKey: string,
  ): Promise<ReverseGeocodeView | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({
        key: apiKey,
        language: 'id',
        limit: '1',
      });
      const webBase = this.config.get('WEB_BASE_URL').replace(/\/+$/, '');
      const res = await fetch(
        `${MAPTILER_GEOCODING_BASE_URL}/${lng.toFixed(6)},${lat.toFixed(6)}.json?${qs.toString()}`,
        {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            Referer: `${webBase}/`,
            Origin: webBase,
          },
        },
      );
      if (!res.ok) return null;
      const json = (await res.json()) as MapTilerGeocodingResponse;
      const feat = json.features?.[0];
      if (!feat) return null;

      const ctx = feat.context ?? [];
      const findCtx = (prefix: string): string | null => {
        const hit = ctx.find((c) => c.id?.startsWith(prefix));
        return hit?.text_id?.trim() || hit?.text?.trim() || null;
      };
      const district = findCtx('municipality.') ?? findCtx('subregion.') ?? findCtx('place.');
      const city = findCtx('county.') ?? findCtx('place.') ?? findCtx('region.');
      const province = findCtx('region.');
      const postalCode = findCtx('postal_code.');
      const primary = feat.text_id?.trim() || feat.text?.trim() || '';
      const labelParts = [primary || district, city].filter(
        (v, i, arr): v is string => Boolean(v) && arr.findIndex((x) => x?.toLowerCase() === v?.toLowerCase()) === i,
      );
      const fullAddress = feat.place_name_id?.trim() || feat.place_name?.trim() || null;
      return {
        lat,
        lng,
        label: labelParts.join(', ') || fullAddress?.split(',').slice(0, 2).join(', ') || 'Lokasi Terdeteksi',
        district,
        city,
        province,
        postal_code: postalCode,
        full_address: fullAddress,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async reverseViaPhoton(lat: number, lng: number): Promise<ReverseGeocodeView | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({
        lat: lat.toFixed(6),
        lon: lng.toFixed(6),
      });
      const res = await fetch(`${PHOTON_REVERSE_URL}?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as PhotonFeatureCollection;
      const props = json.features?.[0]?.properties;
      if (!props) return null;

      const district = props.district?.trim() || props.locality?.trim() || null;
      const city = props.city?.trim() || props.county?.trim() || null;
      const province = props.state?.trim() || null;
      const street = props.street?.trim() || props.name?.trim() || null;
      const parts = [district || street, city].filter(
        (v, i, arr): v is string => Boolean(v) && arr.findIndex((x) => x?.toLowerCase() === v?.toLowerCase()) === i,
      );
      const label = parts.join(', ') || province || null;
      if (!label) return null;

      return {
        lat,
        lng,
        label,
        district,
        city,
        province,
        postal_code: props.postcode?.trim() || null,
        full_address: [street, district, city, province].filter(Boolean).join(', ') || label,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async reverseViaNominatim(lat: number, lng: number): Promise<ReverseGeocodeView | null> {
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
      if (!res.ok) return null;
      const json = (await res.json()) as NominatimResponseItem;
      const addr = json.address;
      return {
        lat,
        lng,
        label: buildReadableAreaLabel(addr, json.display_name),
        district: pickDistrict(addr),
        city: pickCity(addr),
        province: addr?.state ?? null,
        postal_code: addr?.postcode ?? null,
        full_address: json.display_name ?? null,
      };
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Reverse geocoding Nominatim sementara tidak tersedia.',
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async searchLocations(
    rawQuery: string,
    limit = 10,
    proximity?: { lat: number; lng: number },
    paginationQuery?: { page?: string; page_size?: string },
  ): Promise<GeocodeSearchItemView[] | EnvelopedPayload<GeocodeSearchItemView[]>> {
    const normalized = rawQuery.trim().replace(/\s+/g, ' ');
    const pagination = parsePaginationQuery(paginationQuery?.page, paginationQuery?.page_size, {
      defaultPageSize: 10,
      maxPageSize: 20,
    });

    if (normalized.length < 2) {
      return pagination.requested
        ? envelopedPaginated([], pagination.page, pagination.pageSize, 0)
        : [];
    }

    const poolMax = pagination.requested ? 30 : Math.max(1, Math.min(limit, 30));
    const proxKey = proximity
      ? `${proximity.lat.toFixed(2)}:${proximity.lng.toFixed(2)}`
      : 'id';
    const cacheKey = `public:geo:search:v4:${normalized.toLowerCase()}:${poolMax}:${proxKey}`;

    const cached = await this.cache.getJson<GeocodeSearchItemView[]>(cacheKey);
    if (cached && cached.length > 0) {
      if (pagination.requested) {
        const { slice } = paginateArray(cached, pagination.page, pagination.pageSize);
        return envelopedPaginated(slice, pagination.page, pagination.pageSize, cached.length);
      }
      return cached.slice(0, poolMax);
    }

    const merged: GeocodeSearchItemView[] = [];
    const seen = new Set<string>();
    const appendUnique = (batch: GeocodeSearchItemView[]) => {
      for (const item of batch) {
        const key = `${item.label.trim().toLowerCase()}|${item.sublabel.trim().toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
        if (merged.length >= poolMax) break;
      }
    };

    const maptilerKey = this.config.get('MAPTILER_API_KEY')?.trim();
    if (maptilerKey) {
      appendUnique(
        await this.searchViaMapTiler(normalized, Math.min(poolMax, 10), maptilerKey, proximity),
      );
    }

    if (merged.length < poolMax) {
      appendUnique(await this.searchViaPhoton(normalized, Math.min(poolMax, 25), proximity));
    }

    if (merged.length === 0) {
      const cleaned = normalized
        .replace(/\b(?:kec\.?|kecamatan|kel\.?|kelurahan|kab\.?|kabupaten)\s+/gi, '')
        .replace(/^jl\.?\s+/i, 'Jalan ')
        .replace(/\b\d{5}\b/g, '')
        .replace(/\s*,\s*,+/g, ',')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 2 && cleaned.toLowerCase() !== normalized.toLowerCase()) {
        if (maptilerKey) {
          appendUnique(
            await this.searchViaMapTiler(cleaned, Math.min(poolMax, 10), maptilerKey, proximity),
          );
        }
        if (merged.length < poolMax) {
          appendUnique(await this.searchViaPhoton(cleaned, Math.min(poolMax, 25), proximity));
        }
      }
    }

    if (merged.length < Math.min(poolMax, 10)) {
      appendUnique(await this.searchViaNominatim(normalized, Math.min(poolMax, 15)));
    }

    if (merged.length > 0) {
      await this.cache.setJson(cacheKey, merged, SEARCH_TTL_SECONDS);
    }

    if (pagination.requested) {
      const { slice } = paginateArray(merged, pagination.page, pagination.pageSize);
      return envelopedPaginated(slice, pagination.page, pagination.pageSize, merged.length);
    }
    return merged;
  }

  private async searchViaMapTiler(
    query: string,
    limit: number,
    apiKey: string,
    proximity?: { lat: number; lng: number },
  ): Promise<GeocodeSearchItemView[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({
        key: apiKey,
        country: 'id',
        language: 'id',
        autocomplete: 'true',
        fuzzyMatch: 'true',
        limit: String(limit),
      });
      if (proximity) {
        qs.set('proximity', `${proximity.lng.toFixed(5)},${proximity.lat.toFixed(5)}`);
      }
      const webBase = this.config.get('WEB_BASE_URL').replace(/\/+$/, '');
      const res = await fetch(
        `${MAPTILER_GEOCODING_BASE_URL}/${encodeURIComponent(query)}.json?${qs.toString()}`,
        {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            Referer: `${webBase}/`,
            Origin: webBase,
          },
        },
      );
      if (!res.ok) return [];
      const json = (await res.json()) as MapTilerGeocodingResponse;
      const features = json.features ?? [];
      const items: GeocodeSearchItemView[] = [];

      for (const feat of features) {
        const coords = feat.center;
        if (!coords || coords.length < 2) continue;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const ctx = feat.context ?? [];
        const findCtx = (prefix: string): string | null => {
          const hit = ctx.find((c) => c.id?.startsWith(prefix));
          return hit?.text_id?.trim() || hit?.text?.trim() || null;
        };

        const district = findCtx('municipality.') ?? findCtx('subregion.') ?? findCtx('place.');
        const city = findCtx('county.') ?? findCtx('place.') ?? findCtx('region.');
        const province = findCtx('region.');
        const postalCode = findCtx('postal_code.');
        const primary =
          feat.text_id?.trim() ||
          feat.text?.trim() ||
          feat.place_name_id?.split(',')[0]?.trim() ||
          'Lokasi';
        const fullPlace = feat.place_name_id?.trim() || feat.place_name?.trim() || '';
        const sublabel = fullPlace
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s && s.toLowerCase() !== primary.toLowerCase() && s.toLowerCase() !== 'indonesia')
          .join(', ');

        items.push({
          label: primary,
          sublabel: sublabel || [district, city, province].filter(Boolean).join(', ') || 'Indonesia',
          lat,
          lng,
          district,
          city,
          province,
          postal_code: postalCode,
        });
      }
      return items;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'MapTiler geocoding sementara tidak tersedia; beralih ke fallback.',
      );
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async searchViaPhoton(
    query: string,
    limit: number,
    proximity?: { lat: number; lng: number },
  ): Promise<GeocodeSearchItemView[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({
        q: query,
        limit: String(Math.min(limit * 2, 40)),
        lat: String(proximity?.lat ?? -6.2088),
        lon: String(proximity?.lng ?? 106.8456),
      });
      const res = await fetch(`${PHOTON_BASE_URL}?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as PhotonFeatureCollection;
      const features = json.features ?? [];
      const items: GeocodeSearchItemView[] = [];
      const seen = new Set<string>();

      for (const feat of features) {
        const props = feat.properties;
        const coords = feat.geometry?.coordinates;
        if (!props || !coords || coords.length < 2) continue;
        if (props.countrycode && props.countrycode.toUpperCase() !== 'ID') continue;

        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const primary =
          props.name?.trim() ||
          [props.street, props.housenumber].filter(Boolean).join(' ').trim() ||
          props.district?.trim() ||
          props.city?.trim() ||
          'Lokasi';
        const district = props.district?.trim() || props.locality?.trim() || null;
        const city = props.city?.trim() || props.county?.trim() || null;
        const province = props.state?.trim() || null;
        const sublabelParts = [props.street?.trim(), district, city, province].filter(
          (v): v is string =>
            typeof v === 'string' && v.length > 0 && v.toLowerCase() !== primary.toLowerCase(),
        );
        const sublabel = Array.from(new Set(sublabelParts)).join(', ') || 'Indonesia';
        const dedupeKey = `${primary.toLowerCase()}|${sublabel.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        items.push({
          label: primary,
          sublabel,
          lat,
          lng,
          district,
          city,
          province,
          postal_code: props.postcode?.trim() || null,
        });
        if (items.length >= limit) break;
      }
      return items;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Photon geocoding sementara tidak tersedia; beralih ke Nominatim.',
      );
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async searchViaNominatim(query: string, limit: number): Promise<GeocodeSearchItemView[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const qs = new URLSearchParams({
        format: 'jsonv2',
        q: query,
        countrycodes: 'id',
        addressdetails: '1',
        'accept-language': 'id',
        limit: String(limit),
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
