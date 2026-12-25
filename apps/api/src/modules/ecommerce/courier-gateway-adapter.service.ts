import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import type { CourierProvider } from './ecommerce.types';
import {
  INDONESIA_PROVINCES_AND_CITIES,
  INDONESIA_SAMPLE_DISTRICTS,
  type IndonesiaRegionAreaEntry,
} from './indonesia-regions.data';

const BITESHIP_TIMEOUT_MS = 8_000;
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

export interface BiteshipCourierCatalogEntry {
  provider: CourierProvider;
  courier_code: string;
  courier_name: string;
  service_label: string;
  eta_label: string;
  live_from_biteship: boolean;
}

const FALLBACK_THIRD_PARTY_CATALOG: readonly BiteshipCourierCatalogEntry[] = [
  {
    provider: 'GOJEK',
    courier_code: 'gojek',
    courier_name: 'GoSend',
    service_label: 'GoSend Instant / Same Day',
    eta_label: '30–90 menit',
    live_from_biteship: false,
  },
  {
    provider: 'GRAB',
    courier_code: 'grab',
    courier_name: 'GrabExpress',
    service_label: 'GrabExpress Instant',
    eta_label: '30–90 menit',
    live_from_biteship: false,
  },
  {
    provider: 'JNE',
    courier_code: 'jne',
    courier_name: 'JNE',
    service_label: 'JNE Reguler',
    eta_label: '1–3 hari kerja',
    live_from_biteship: false,
  },
  {
    provider: 'JNT',
    courier_code: 'jnt',
    courier_name: 'J&T Express',
    service_label: 'J&T Express EZ',
    eta_label: '1–3 hari kerja',
    live_from_biteship: false,
  },
  {
    provider: 'SICEPAT',
    courier_code: 'sicepat',
    courier_name: 'SiCepat',
    service_label: 'SiCepat Reguler',
    eta_label: '1–2 hari kerja',
    live_from_biteship: false,
  },
  {
    provider: 'PAXEL',
    courier_code: 'paxel',
    courier_name: 'Paxel',
    service_label: 'Paxel Same Day',
    eta_label: '6–12 jam',
    live_from_biteship: false,
  },
  {
    provider: 'ANTERAJA',
    courier_code: 'anteraja',
    courier_name: 'AnterAja',
    service_label: 'AnterAja Reguler',
    eta_label: '1–3 hari kerja',
    live_from_biteship: false,
  },
];

@Injectable()
export class CourierGatewayAdapterService {
  private readonly logger = new Logger(CourierGatewayAdapterService.name);
  private cachedCatalog: {
    expiresAt: number;
    live: boolean;
    entries: BiteshipCourierCatalogEntry[];
  } | null = null;
  private readonly areasCache = new Map<
    string,
    { expiresAt: number; items: IndonesiaRegionAreaEntry[] }
  >();

  isBiteshipConfigured(): boolean {
    return Boolean(process.env['BITESHIP_API_KEY']?.trim());
  }

  resolveBiteshipCourierCode(provider: CourierProvider): string | null {
    const clean = provider.trim().toUpperCase();
    if (!clean || clean === 'SELF_PICKUP' || clean === 'BRANCH_DRIVER') {
      return null;
    }
    return LEGACY_TO_BITESHIP_CODE[clean] ?? clean.toLowerCase();
  }

  /**
   * Mengambil seluruh daftar kurir pihak ketiga yang aktif langsung dari Biteship (`GET /v1/couriers`)
   * tanpa filter whitelist statis. Cache 15 menit; fallback aman bila API key kosong/offline.
   */
  async listThirdPartyCourierCatalog(): Promise<{
    biteship_live: boolean;
    couriers: BiteshipCourierCatalogEntry[];
  }> {
    if (this.cachedCatalog && Date.now() < this.cachedCatalog.expiresAt) {
      return {
        biteship_live: this.cachedCatalog.live,
        couriers: this.cachedCatalog.entries,
      };
    }

    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
    if (!apiKey) {
      return {
        biteship_live: false,
        couriers: [...FALLBACK_THIRD_PARTY_CATALOG],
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
        this.logger.warn({ status: resp.status }, 'Biteship GET /v1/couriers tidak merespons 2xx.');
        return { biteship_live: false, couriers: [...FALLBACK_THIRD_PARTY_CATALOG] };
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

      const grouped = new Map<string, BiteshipCourierCatalogEntry>();
      for (const item of data.couriers ?? []) {
        const code = (item.courier_code ?? '').trim().toLowerCase();
        if (!code) continue;
        const provider = code.toUpperCase();

        const svcCode = (item.courier_service_code ?? '').trim().toLowerCase();
        const isPreferredTier =
          svcCode === 'instant' ||
          svcCode === 'same_day' ||
          svcCode === 'reg' ||
          svcCode === 'ez' ||
          !grouped.has(provider);
        if (!isPreferredTier) continue;

        const name = item.courier_name?.trim() || provider;
        const svcName = item.courier_service_name?.trim() || '';
        const unitRaw = (item.shipment_duration_unit ?? '').trim().toLowerCase();
        const unitLabel = unitRaw === 'hours' ? 'jam' : unitRaw === 'days' ? 'hari' : unitRaw || '';
        const eta = item.shipment_duration_range?.trim()
          ? `${item.shipment_duration_range.trim()}${unitLabel ? ` ${unitLabel}` : ''}`
          : 'Sesuai estimasi Biteship';

        grouped.set(provider, {
          provider,
          courier_code: code,
          courier_name: name,
          service_label: svcName ? `${name} — ${svcName}` : name,
          eta_label: eta,
          live_from_biteship: true,
        });
      }

      const entries =
        grouped.size > 0 ? Array.from(grouped.values()) : [...FALLBACK_THIRD_PARTY_CATALOG];
      this.cachedCatalog = {
        expiresAt: Date.now() + BITESHIP_COURIERS_CACHE_TTL_MS,
        live: grouped.size > 0,
        entries,
      };
      return { biteship_live: grouped.size > 0, couriers: entries };
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal mengambil daftar kurir dari Biteship; menggunakan katalog fallback.',
      );
      return { biteship_live: false, couriers: [...FALLBACK_THIRD_PARTY_CATALOG] };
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

    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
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
          { err: err instanceof Error ? err.message : String(err) },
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
  }): Promise<{ price: number; etaLabel: string } | null> {
    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
    const courierCode = this.resolveBiteshipCourierCode(params.courierProvider);
    if (!apiKey || !courierCode) {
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

    const body: Record<string, unknown> = {
      couriers: courierCode,
      items: [
        {
          name: 'Produk Pawsnora',
          weight: Math.max(100, params.weightGrams),
          quantity: 1,
          value: 50000,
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
        return null;
      }

      const data = (await resp.json()) as {
        pricing?: Array<{ price?: number; duration?: string }>;
      };
      const first = data.pricing?.[0];
      if (!first || typeof first.price !== 'number') {
        return null;
      }
      return {
        price: first.price,
        etaLabel: first.duration?.trim() || 'Sesuai estimasi kurir',
      };
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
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
    destinationName: string;
    destinationPhone: string;
    destinationAddress: string;
    destinationAreaId?: string | null;
    destinationPostalCode?: string | null;
    pickupNotes?: string;
  }): Promise<{ trackingNumber: string; externalOrderId: string; mode: 'LIVE' } | null> {
    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
    const courierCode = this.resolveBiteshipCourierCode(params.courierProvider);
    if (!apiKey || !courierCode) {
      return null;
    }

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
          destination_contact_name: params.destinationName,
          destination_contact_phone: params.destinationPhone,
          destination_address: params.destinationAddress,
          ...(params.destinationAreaId ? { destination_area_id: params.destinationAreaId } : {}),
          ...(params.destinationPostalCode
            ? { destination_postal_code: Number(params.destinationPostalCode) }
            : {}),
          courier_company: courierCode,
          courier_type: courierCode === 'gojek' || courierCode === 'grab' ? 'instant' : 'reg',
          delivery_type: 'now',
          order_note: params.pickupNotes || `Pesanan Pawsnora ${params.orderNumber}`,
          items: [
            {
              name: `Pesanan ${params.orderNumber}`,
              value: 50000,
              weight: 1000,
              quantity: 1,
            },
          ],
        }),
        signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
      });

      if (!resp.ok) {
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
        { err: err instanceof Error ? err.message : String(err) },
        'Biteship create order gagal; fallback ke nomor resi lokal.',
      );
      return null;
    }
  }

  verifyBiteshipWebhook(rawBody: string, signatureHeader?: string, queryToken?: string): boolean {
    const secret = process.env['BITESHIP_WEBHOOK_SECRET']?.trim();
    if (!secret) {
      if (process.env['NODE_ENV'] === 'production') {
        this.logger.error(
          'BITESHIP_WEBHOOK_SECRET belum dikonfigurasi pada produksi; menolak webhook Biteship (fail-closed).',
        );
        return false;
      }
      return true;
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
