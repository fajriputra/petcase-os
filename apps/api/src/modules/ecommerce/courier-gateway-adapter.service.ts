import { Injectable, Logger, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service';
import type { CourierProvider } from './ecommerce.types';
import {
  INDONESIA_PROVINCES_AND_CITIES,
  INDONESIA_SAMPLE_DISTRICTS,
  type IndonesiaRegionAreaEntry,
} from './indonesia-regions.data';

const BITESHIP_TIMEOUT_MS = 15_000;
const BITESHIP_COURIERS_CACHE_TTL_MS = 15 * 60 * 1000;
const BITESHIP_AREAS_CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Alias kompatibilitas kode lama (GOSEND -> gojek, GRABEXPRESS -> grab).
 * Selain alias tersebut, seluruh kode kurir Biteship dipetakan dinamis 1:1 tanpa whitelist statis.
 */
const LEGACY_TO_BITESHIP_CODE: Readonly<Record<string, string>> = {
  GOSEND: 'gojek',
  GRABEXPRESS: 'grab',
};

export interface ParsedCourierProvider {
  baseProvider: string;
  courierCode: string | null;
  serviceCode: string | null;
}

export interface BiteshipCourierServiceEntry {
  /** Kode layanan unik untuk checkout/order, mis. `GOJEK__INSTANT`, `GRAB__INSTANT_CAR`, `SICEPAT__BEST` */
  provider: CourierProvider;
  /** Kode perusahaan kurir induk, mis. `GOJEK`, `GRAB`, `SICEPAT` */
  base_provider: string;
  courier_code: string;
  courier_name: string;
  service_code: string;
  service_name: string;
  service_label: string;
  eta_label: string;
  live_from_biteship: boolean;
}

export interface BiteshipCourierCatalogEntry {
  provider: CourierProvider;
  courier_code: string;
  courier_name: string;
  service_label: string;
  eta_label: string;
  live_from_biteship: boolean;
  services: BiteshipCourierServiceEntry[];
}

function buildFallbackCatalogEntry(
  courierCode: string,
  courierName: string,
  services: ReadonlyArray<{ serviceCode: string; serviceName: string; etaLabel: string }>,
): BiteshipCourierCatalogEntry {
  const baseProvider = courierCode.toUpperCase();
  const mappedServices: BiteshipCourierServiceEntry[] = services.map((s) => ({
    provider: `${baseProvider}__${s.serviceCode.toUpperCase()}`,
    base_provider: baseProvider,
    courier_code: courierCode,
    courier_name: courierName,
    service_code: s.serviceCode,
    service_name: s.serviceName,
    service_label: `${courierName} — ${s.serviceName}`,
    eta_label: s.etaLabel,
    live_from_biteship: false,
  }));

  const serviceSummary = services.map((s) => s.serviceName).join(', ');
  return {
    provider: baseProvider,
    courier_code: courierCode,
    courier_name: courierName,
    service_label: courierName,
    eta_label: `${services.length} layanan: ${serviceSummary}`,
    live_from_biteship: false,
    services: mappedServices,
  };
}

const FALLBACK_THIRD_PARTY_CATALOG: readonly BiteshipCourierCatalogEntry[] = [
  buildFallbackCatalogEntry('gojek', 'Gojek', [
    { serviceCode: 'instant', serviceName: 'Instant', etaLabel: '1–3 jam' },
    { serviceCode: 'same_day', serviceName: 'Same Day', etaLabel: '6–8 jam' },
  ]),
  buildFallbackCatalogEntry('grab', 'Grab', [
    { serviceCode: 'instant', serviceName: 'Instant', etaLabel: '1–3 jam' },
    { serviceCode: 'same_day', serviceName: 'Same Day', etaLabel: '6–8 jam' },
    { serviceCode: 'instant_car', serviceName: 'Instant Car', etaLabel: '1–3 jam' },
  ]),
  buildFallbackCatalogEntry('sicepat', 'SiCepat', [
    { serviceCode: 'reg', serviceName: 'Reguler', etaLabel: '2–3 hari' },
    { serviceCode: 'best', serviceName: 'Best', etaLabel: '1 hari' },
    { serviceCode: 'gokil', serviceName: 'GOKIL', etaLabel: '3–4 hari' },
    { serviceCode: 'halu', serviceName: 'HALU', etaLabel: '2–3 hari' },
  ]),
  buildFallbackCatalogEntry('jne', 'JNE', [
    { serviceCode: 'reg', serviceName: 'Reguler', etaLabel: '1–3 hari' },
    { serviceCode: 'yes', serviceName: 'YES', etaLabel: '1 hari' },
  ]),
  buildFallbackCatalogEntry('jnt', 'J&T Express', [
    { serviceCode: 'ez', serviceName: 'EZ', etaLabel: '1–3 hari' },
  ]),
  buildFallbackCatalogEntry('paxel', 'Paxel', [
    { serviceCode: 'same_day', serviceName: 'Same Day', etaLabel: '6–12 jam' },
  ]),
  buildFallbackCatalogEntry('anteraja', 'AnterAja', [
    { serviceCode: 'reg', serviceName: 'Reguler', etaLabel: '1–3 hari' },
  ]),
];

@Injectable()
export class CourierGatewayAdapterService {
  private readonly logger = new Logger(CourierGatewayAdapterService.name);
  private cachedCatalog: {
    cacheKey: string;
    expiresAt: number;
    live: boolean;
    entries: BiteshipCourierCatalogEntry[];
  } | null = null;
  private readonly areasCache = new Map<
    string,
    { expiresAt: number; items: IndonesiaRegionAreaEntry[] }
  >();

  constructor(@Optional() private readonly config?: AppConfigService) {}

  private describeFetchError(err: unknown): Record<string, unknown> {
    if (!(err instanceof Error)) {
      return { err: String(err) };
    }
    const cause = (err as Error & { cause?: unknown }).cause;
    if (cause instanceof Error) {
      const code = (cause as Error & { code?: string }).code;
      return {
        err: err.message,
        name: err.name,
        cause_name: cause.name,
        cause_code: code ?? null,
        cause_message: cause.message,
      };
    }
    return { err: err.message, name: err.name, cause: cause ? String(cause) : null };
  }

  private getApiKey(): string | undefined {
    if (this.config) {
      return this.config.get('BITESHIP_API_KEY')?.trim() || undefined;
    }
    return process.env['BITESHIP_API_KEY']?.trim() || undefined;
  }

  private getWebhookSecret(): string | undefined {
    if (this.config) {
      return this.config.get('BITESHIP_WEBHOOK_SECRET')?.trim() || undefined;
    }
    return process.env['BITESHIP_WEBHOOK_SECRET']?.trim() || undefined;
  }

  /**
   * Daftar kurir yang terpasang di akun Biteship (dari `BITESHIP_ENABLED_COURIERS`, pisahkan koma).
   * Mengembalikan `null` jika tidak dibatasi (semua kurir Biteship diizinkan).
   */
  getEnabledBiteshipCourierCodes(): Set<string> | null {
    const raw = this.config
      ? (this.config.get('BITESHIP_ENABLED_COURIERS')?.trim() ?? '')
      : (process.env['BITESHIP_ENABLED_COURIERS']?.trim() ?? '');
    if (!raw) return null;

    const codes = new Set<string>();
    for (const part of raw.split(',')) {
      const clean = part.trim().toUpperCase();
      if (!clean) continue;
      const mapped = LEGACY_TO_BITESHIP_CODE[clean] ?? clean.toLowerCase();
      if (mapped) codes.add(mapped);
    }
    return codes.size > 0 ? codes : null;
  }

  isBiteshipConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  /**
   * Memecah kode kurir/layanan seperti `GRAB__INSTANT_CAR`, `GOJEK__SAME_DAY`, `SICEPAT__BEST`,
   * maupun kode lama `GOSEND` / `GRABEXPRESS` menjadi `{ baseProvider, courierCode, serviceCode }`.
   */
  parseCourierProvider(provider: CourierProvider): ParsedCourierProvider {
    const clean = provider.trim().toUpperCase();
    if (!clean || clean === 'SELF_PICKUP' || clean === 'BRANCH_DRIVER') {
      return { baseProvider: clean, courierCode: null, serviceCode: null };
    }

    const [rawCompany, rawService] = clean.split('__');
    const companyKey = (rawCompany ?? clean).trim();
    const courierCode = LEGACY_TO_BITESHIP_CODE[companyKey] ?? companyKey.toLowerCase();
    const baseProvider = courierCode.toUpperCase();
    const serviceCode = rawService?.trim() ? rawService.trim().toLowerCase() : null;
    return { baseProvider, courierCode, serviceCode };
  }

  resolveBiteshipCourierCode(provider: CourierProvider): string | null {
    return this.parseCourierProvider(provider).courierCode;
  }

  isCourierEnabledInBiteshipAccount(provider: CourierProvider): boolean {
    const { courierCode } = this.parseCourierProvider(provider);
    if (!courierCode) return true; // Kurir lokal (SELF_PICKUP / BRANCH_DRIVER)
    const enabled = this.getEnabledBiteshipCourierCodes();
    if (!enabled) return true;
    return enabled.has(courierCode);
  }

  private filterFallbackCatalog(enabledCodes: Set<string> | null): BiteshipCourierCatalogEntry[] {
    if (!enabledCodes) return [...FALLBACK_THIRD_PARTY_CATALOG];
    return FALLBACK_THIRD_PARTY_CATALOG.filter((entry) => enabledCodes.has(entry.courier_code));
  }

  /**
   * Mengambil seluruh daftar kurir pihak ketiga & semua sub-layanannya dari Biteship (`GET /v1/couriers`),
   * disaring sesuai `BITESHIP_ENABLED_COURIERS` bila dikonfigurasi (karena endpoint `/v1/couriers`
   * Biteship adalah direktori global, bukan khusus paket/akun merchant).
   */
  async listThirdPartyCourierCatalog(): Promise<{
    biteship_live: boolean;
    couriers: BiteshipCourierCatalogEntry[];
  }> {
    const apiKey = this.getApiKey();
    const enabledCodes = this.getEnabledBiteshipCourierCodes();
    const cacheKey = `${apiKey ? 'live' : 'fallback'}:${enabledCodes ? [...enabledCodes].sort().join(',') : '*'}`;

    if (
      this.cachedCatalog &&
      this.cachedCatalog.cacheKey === cacheKey &&
      Date.now() < this.cachedCatalog.expiresAt
    ) {
      return {
        biteship_live: this.cachedCatalog.live,
        couriers: this.cachedCatalog.entries,
      };
    }

    if (!apiKey) {
      return {
        biteship_live: false,
        couriers: this.filterFallbackCatalog(enabledCodes),
      };
    }

    try {
      const resp = await fetch('https://api.biteship.com/v1/couriers', {
        method: 'GET',
        headers: {
          Authorization: apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        this.logger.warn(
          { status: resp.status, body: errBody.slice(0, 300) },
          'Biteship GET /v1/couriers tidak merespons 2xx.',
        );
        return { biteship_live: false, couriers: this.filterFallbackCatalog(enabledCodes) };
      }

      const data = (await resp.json()) as {
        success?: boolean;
        couriers?: Array<{
          courier_name?: string;
          courier_code?: string;
          courier_service_name?: string;
          courier_service_code?: string;
          shipment_duration_range?: string;
          shipment_duration_unit?: string;
        }>;
      };

      const grouped = new Map<
        string,
        {
          provider: string;
          courier_code: string;
          courier_name: string;
          servicesMap: Map<string, BiteshipCourierServiceEntry>;
        }
      >();

      for (const item of data.couriers ?? []) {
        const code = (item.courier_code ?? '').trim().toLowerCase();
        if (!code) continue;
        if (enabledCodes && !enabledCodes.has(code)) continue;

        const baseProvider = code.toUpperCase();
        const svcCode = (item.courier_service_code ?? '').trim().toLowerCase();
        if (!svcCode) continue;

        const name = item.courier_name?.trim() || baseProvider;
        const svcName = item.courier_service_name?.trim() || svcCode.toUpperCase();
        const unitRaw = (item.shipment_duration_unit ?? '').trim().toLowerCase();
        const unitLabel = unitRaw === 'hours' ? 'jam' : unitRaw === 'days' ? 'hari' : unitRaw || '';
        const eta = item.shipment_duration_range?.trim()
          ? `${item.shipment_duration_range.trim()}${unitLabel ? ` ${unitLabel}` : ''}`
          : 'Sesuai estimasi kurir';

        let bucket = grouped.get(baseProvider);
        if (!bucket) {
          bucket = {
            provider: baseProvider,
            courier_code: code,
            courier_name: name,
            servicesMap: new Map<string, BiteshipCourierServiceEntry>(),
          };
          grouped.set(baseProvider, bucket);
        }

        if (!bucket.servicesMap.has(svcCode)) {
          bucket.servicesMap.set(svcCode, {
            provider: `${baseProvider}__${svcCode.toUpperCase()}`,
            base_provider: baseProvider,
            courier_code: code,
            courier_name: name,
            service_code: svcCode,
            service_name: svcName,
            service_label: `${name} — ${svcName}`,
            eta_label: eta,
            live_from_biteship: true,
          });
        }
      }

      const liveEntries: BiteshipCourierCatalogEntry[] = Array.from(grouped.values()).map(
        (bucket) => {
          const services = Array.from(bucket.servicesMap.values());
          const summaryNames = services
            .slice(0, 4)
            .map((s) => s.service_name)
            .join(', ');
          const extraCount = services.length > 4 ? ` +${services.length - 4}` : '';
          return {
            provider: bucket.provider,
            courier_code: bucket.courier_code,
            courier_name: bucket.courier_name,
            service_label: bucket.courier_name,
            eta_label: `${services.length} layanan: ${summaryNames}${extraCount}`,
            live_from_biteship: true,
            services,
          };
        },
      );

      const entries =
        liveEntries.length > 0 ? liveEntries : this.filterFallbackCatalog(enabledCodes);
      const isLive = liveEntries.length > 0;
      this.cachedCatalog = {
        cacheKey,
        expiresAt: Date.now() + BITESHIP_COURIERS_CACHE_TTL_MS,
        live: isLive,
        entries,
      };
      return { biteship_live: isLive, couriers: entries };
    } catch (err) {
      this.logger.warn(
        this.describeFetchError(err),
        'Gagal mengambil daftar kurir dari Biteship; menggunakan katalog fallback.',
      );
      return { biteship_live: false, couriers: this.filterFallbackCatalog(enabledCodes) };
    }
  }

  /**
   * Pencarian area & kode pos Indonesia langsung melalui Biteship Maps Area API (`GET /v1/maps/areas`),
   * dengan fallback aman ke dataset wilayah Indonesia bawaan.
   */
  async searchIndonesianAreas(rawQuery: string): Promise<{
    source: 'BITESHIP' | 'MASTER_ID';
    items: IndonesiaRegionAreaEntry[];
  }> {
    const q = rawQuery.trim();
    const cacheKey = q.toLowerCase();
    const cached = this.areasCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return {
        source: cached.items[0]?.source ?? 'MASTER_ID',
        items: cached.items,
      };
    }

    const apiKey = this.getApiKey();
    if (apiKey && q.length >= 2) {
      try {
        const url = `https://api.biteship.com/v1/maps/areas?countries=ID&input=${encodeURIComponent(q)}&type=single`;
        const resp = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: apiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            areas?: Array<{
              id?: string;
              name?: string;
              administrative_division_level_1_name?: string;
              administrative_division_level_2_name?: string;
              administrative_division_level_3_name?: string;
              postal_code?: string | number;
            }>;
          };
          const items: IndonesiaRegionAreaEntry[] = (data.areas ?? [])
            .filter((a) => Boolean(a.id && a.name))
            .slice(0, 20)
            .map((a) => {
              const province = a.administrative_division_level_1_name?.trim() || '';
              const city = a.administrative_division_level_2_name?.trim() || '';
              const district = a.administrative_division_level_3_name?.trim() || '';
              const postal =
                a.postal_code !== undefined && a.postal_code !== null
                  ? String(a.postal_code).trim()
                  : null;
              return {
                area_id: a.id ?? null,
                province,
                city,
                district,
                subdistrict: null,
                postal_code: postal || null,
                label:
                  a.name?.trim() || [district, city, province, postal].filter(Boolean).join(', '),
                source: 'BITESHIP',
              };
            });
          if (items.length > 0) {
            if (this.areasCache.size >= 500) {
              const oldestKey = this.areasCache.keys().next().value;
              if (oldestKey !== undefined) {
                this.areasCache.delete(oldestKey);
              }
            }
            this.areasCache.set(cacheKey, {
              expiresAt: Date.now() + BITESHIP_AREAS_CACHE_TTL_MS,
              items,
            });
            return { source: 'BITESHIP', items };
          }
        }
      } catch (err) {
        this.logger.warn(
          this.describeFetchError(err),
          'Biteship GET /v1/maps/areas gagal; menggunakan fallback wilayah Indonesia.',
        );
      }
    }

    const qLower = q.toLowerCase();
    const fallbackItems: IndonesiaRegionAreaEntry[] = [];

    for (const d of INDONESIA_SAMPLE_DISTRICTS) {
      for (const sub of d.subdistricts) {
        const label = `${sub.name}, ${d.district}, ${d.city}, ${d.province} ${sub.postal_code}`;
        if (!qLower || label.toLowerCase().includes(qLower)) {
          fallbackItems.push({
            area_id: null,
            province: d.province,
            city: d.city,
            district: d.district,
            subdistrict: sub.name,
            postal_code: sub.postal_code,
            label,
            source: 'MASTER_ID',
          });
        }
      }
    }

    if (fallbackItems.length < 15) {
      for (const [province, cities] of Object.entries(INDONESIA_PROVINCES_AND_CITIES)) {
        for (const city of cities) {
          const label = `${city}, ${province}`;
          if (!qLower || label.toLowerCase().includes(qLower)) {
            fallbackItems.push({
              area_id: null,
              province,
              city,
              district: '',
              subdistrict: null,
              postal_code: null,
              label,
              source: 'MASTER_ID',
            });
          }
        }
      }
    }

    const sliced = fallbackItems.slice(0, 20);
    return { source: 'MASTER_ID', items: sliced };
  }

  async quoteWithBiteship(params: {
    courierProvider: CourierProvider;
    originLatitude: number | null;
    originLongitude: number | null;
    originAreaId?: string | null;
    originPostalCode?: string | null;
    destinationLatitude?: number;
    destinationLongitude?: number;
    destinationAreaId?: string | null;
    destinationPostalCode?: string | null;
    weightGrams: number;
    itemName?: string;
    itemValue?: number;
  }): Promise<{ price: number; etaLabel: string; serviceCode: string | null } | null> {
    const apiKey = this.getApiKey();
    const { courierCode, serviceCode } = this.parseCourierProvider(params.courierProvider);
    if (!apiKey || !courierCode || !this.isCourierEnabledInBiteshipAccount(params.courierProvider)) {
      return null;
    }

    const hasAreaPair = Boolean(params.originAreaId && params.destinationAreaId);
    const hasPostalPair = Boolean(params.originPostalCode && params.destinationPostalCode);
    const hasCoordsPair =
      params.originLatitude != null &&
      params.originLongitude != null &&
      params.destinationLatitude != null &&
      params.destinationLongitude != null;

    if (!hasAreaPair && !hasPostalPair && !hasCoordsPair) {
      return null;
    }

    const resolvedItemValue =
      params.itemValue !== undefined &&
      Number.isFinite(params.itemValue) &&
      params.itemValue > 0
        ? Math.max(1000, Math.round(params.itemValue))
        : 10000;

    const body: Record<string, unknown> = {
      couriers: courierCode,
      items: [
        {
          name: params.itemName?.trim().slice(0, 120) || 'Produk Pesanan',
          weight: Math.max(100, params.weightGrams),
          quantity: 1,
          value: resolvedItemValue,
        },
      ],
    };

    if (hasAreaPair) {
      body.origin_area_id = params.originAreaId;
      body.destination_area_id = params.destinationAreaId;
    } else if (hasPostalPair) {
      body.origin_postal_code = Number(params.originPostalCode);
      body.destination_postal_code = Number(params.destinationPostalCode);
    }
    if (hasCoordsPair) {
      body.origin_latitude = params.originLatitude;
      body.origin_longitude = params.originLongitude;
      body.destination_latitude = params.destinationLatitude;
      body.destination_longitude = params.destinationLongitude;
    }

    try {
      const resp = await fetch('https://api.biteship.com/v1/rates/couriers', {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        this.logger.warn(
          { status: resp.status, courier: courierCode, body: errBody.slice(0, 300) },
          'Biteship POST /v1/rates/couriers tidak merespons 2xx.',
        );
        return null;
      }

      const data = (await resp.json()) as {
        pricing?: Array<{
          courier_code?: string;
          courier_service_code?: string;
          courier_service_name?: string;
          price?: number;
          duration?: string;
        }>;
      };
      const list = data.pricing ?? [];
      if (list.length === 0) {
        return null;
      }

      // Cocokkan tepat dengan sub-layanan yang dipilih pembeli (mis. instant_car / same_day / best / gokil / halu)
      const matched = serviceCode
        ? list.find((p) => (p.courier_service_code ?? '').trim().toLowerCase() === serviceCode)
        : list[0];
      const chosen = matched ?? (serviceCode ? null : list[0]);
      if (!chosen || typeof chosen.price !== 'number') {
        return null;
      }
      return {
        price: chosen.price,
        etaLabel: chosen.duration?.trim() || 'Sesuai estimasi kurir',
        serviceCode: chosen.courier_service_code?.trim().toLowerCase() ?? serviceCode,
      };
    } catch (err) {
      this.logger.warn(
        this.describeFetchError(err),
        'Biteship rates API gagal; fallback ke kalkulasi tarif lokal cabang.',
      );
      return null;
    }
  }

  async createBiteshipShipment(params: {
    orderNumber: string;
    courierProvider: CourierProvider;
    originName: string;
    originPhone: string;
    originAddress: string;
    originAreaId?: string | null;
    originPostalCode?: string | null;
    originLatitude?: number | null;
    originLongitude?: number | null;
    destinationName: string;
    destinationPhone: string;
    destinationAddress: string;
    destinationAreaId?: string | null;
    destinationPostalCode?: string | null;
    destinationLatitude?: number | null;
    destinationLongitude?: number | null;
    pickupNotes?: string;
    fallbackOrderValue?: number;
    items?: Array<{
      name: string;
      value: number;
      weight: number;
      quantity: number;
    }>;
  }): Promise<{ trackingNumber: string; externalOrderId: string; mode: 'LIVE' } | null> {
    const apiKey = this.getApiKey();
    const { courierCode, serviceCode } = this.parseCourierProvider(params.courierProvider);
    if (!apiKey || !courierCode || !this.isCourierEnabledInBiteshipAccount(params.courierProvider)) {
      return null;
    }

    const resolvedCourierType =
      serviceCode || (courierCode === 'gojek' || courierCode === 'grab' ? 'instant' : 'reg');

    const hasOriginCoordinate =
      params.originLatitude != null &&
      params.originLongitude != null &&
      Number.isFinite(params.originLatitude) &&
      Number.isFinite(params.originLongitude);

    const hasDestinationCoordinate =
      params.destinationLatitude != null &&
      params.destinationLongitude != null &&
      Number.isFinite(params.destinationLatitude) &&
      Number.isFinite(params.destinationLongitude);

    const fallbackItemValue =
      params.fallbackOrderValue !== undefined &&
      Number.isFinite(params.fallbackOrderValue) &&
      params.fallbackOrderValue > 0
        ? Math.max(1000, Math.round(params.fallbackOrderValue))
        : 1000;

    const shipmentItems =
      params.items && params.items.length > 0
        ? params.items.map((item) => ({
            name: item.name.slice(0, 120) || `Produk ${params.orderNumber}`,
            value: Math.max(1000, Math.round(item.value)),
            weight: Math.max(100, Math.round(item.weight)),
            quantity: Math.max(1, Math.round(item.quantity)),
          }))
        : [
            {
              name: `Pesanan ${params.orderNumber}`,
              value: fallbackItemValue,
              weight: 1000,
              quantity: 1,
            },
          ];

    try {
      const resp = await fetch('https://api.biteship.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference_id: params.orderNumber,
          origin_contact_name: params.originName,
          origin_contact_phone: params.originPhone,
          origin_address: params.originAddress,
          ...(params.originAreaId ? { origin_area_id: params.originAreaId } : {}),
          ...(params.originPostalCode
            ? { origin_postal_code: Number(params.originPostalCode) }
            : {}),
          ...(hasOriginCoordinate
            ? {
                origin_coordinate: {
                  latitude: params.originLatitude,
                  longitude: params.originLongitude,
                },
              }
            : {}),
          destination_contact_name: params.destinationName,
          destination_contact_phone: params.destinationPhone,
          destination_address: params.destinationAddress,
          ...(params.destinationAreaId ? { destination_area_id: params.destinationAreaId } : {}),
          ...(params.destinationPostalCode
            ? { destination_postal_code: Number(params.destinationPostalCode) }
            : {}),
          ...(hasDestinationCoordinate
            ? {
                destination_coordinate: {
                  latitude: params.destinationLatitude,
                  longitude: params.destinationLongitude,
                },
              }
            : {}),
          courier_company: courierCode,
          courier_type: resolvedCourierType,
          delivery_type: 'now',
          order_note: params.pickupNotes || `Pesanan ${params.originName} ${params.orderNumber}`,
          items: shipmentItems,
        }),
        signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        this.logger.warn(
          { status: resp.status, courier: courierCode, body: errBody.slice(0, 300) },
          'Biteship POST /v1/orders tidak merespons 2xx.',
        );
        return null;
      }

      const data = (await resp.json()) as {
        id?: string;
        courier?: { waybill_id?: string };
      };
      if (!data.id) {
        return null;
      }
      return {
        externalOrderId: data.id,
        trackingNumber: data.courier?.waybill_id?.trim() || data.id,
        mode: 'LIVE',
      };
    } catch (err) {
      this.logger.warn(
        this.describeFetchError(err),
        'Biteship create order gagal; fallback ke nomor resi lokal.',
      );
      return null;
    }
  }

  verifyBiteshipWebhook(rawBody: string, signatureHeader?: string, queryToken?: string): boolean {
    const secret = this.getWebhookSecret();
    if (!secret) {
      const nodeEnv = this.config ? this.config.get('NODE_ENV') : process.env['NODE_ENV'];
      if (nodeEnv === 'test') {
        return true;
      }
      this.logger.error(
        { nodeEnv: nodeEnv ?? 'undefined' },
        'BITESHIP_WEBHOOK_SECRET belum dikonfigurasi; menolak webhook Biteship (fail-closed).',
      );
      return false;
    }

    const token = (queryToken ?? '').trim();
    if (
      token &&
      token.length === secret.length &&
      crypto.timingSafeEqual(Buffer.from(token, 'utf8'), Buffer.from(secret, 'utf8'))
    ) {
      return true;
    }

    const provided = (signatureHeader ?? '').trim();
    if (!provided) return false;

    const expectedHmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (
      provided.length === expectedHmac.length &&
      crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expectedHmac, 'utf8'))
    ) {
      return true;
    }
    return (
      provided.length === secret.length &&
      crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(secret, 'utf8'))
    );
  }
}
