import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import type { CourierProvider } from './ecommerce.types';

const BITESHIP_TIMEOUT_MS = 8_000;
const BITESHIP_COURIERS_CACHE_TTL_MS = 15 * 60 * 1000;

const BITESHIP_COURIER_CODE: Partial<Record<CourierProvider, string>> = {
  GOSEND: 'gojek',
  GRABEXPRESS: 'grab',
  JNE: 'jne',
  JNT: 'jnt',
  SICEPAT: 'sicepat',
};

const CODE_TO_PROVIDER: Readonly<Record<string, CourierProvider>> = {
  gojek: 'GOSEND',
  grab: 'GRABEXPRESS',
  jne: 'JNE',
  jnt: 'JNT',
  sicepat: 'SICEPAT',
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
    provider: 'GOSEND',
    courier_code: 'gojek',
    courier_name: 'GoSend',
    service_label: 'GoSend Instant / Same Day',
    eta_label: '30–90 menit',
    live_from_biteship: false,
  },
  {
    provider: 'GRABEXPRESS',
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
];

@Injectable()
export class CourierGatewayAdapterService {
  private readonly logger = new Logger(CourierGatewayAdapterService.name);
  private cachedCatalog: {
    expiresAt: number;
    live: boolean;
    entries: BiteshipCourierCatalogEntry[];
  } | null = null;

  isBiteshipConfigured(): boolean {
    return Boolean(process.env['BITESHIP_API_KEY']?.trim());
  }

  /**
   * Mengambil daftar kurir pihak ketiga yang aktif langsung dari Biteship (`GET /v1/couriers`)
   * dengan cache 15 menit. Bila `BITESHIP_API_KEY` belum dipasang atau gagal dihubungi,
   * kembali aman ke katalog standar dengan flag `live: false`.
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

      const grouped = new Map<CourierProvider, BiteshipCourierCatalogEntry>();
      for (const item of data.couriers ?? []) {
        const code = (item.courier_code ?? '').trim().toLowerCase();
        const provider = CODE_TO_PROVIDER[code];
        if (!provider) continue;

        const svcCode = (item.courier_service_code ?? '').trim().toLowerCase();
        const isPreferredTier =
          svcCode === 'instant' || svcCode === 'reg' || svcCode === 'ez' || !grouped.has(provider);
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

  async quoteWithBiteship(params: {
    courierProvider: CourierProvider;
    originLatitude: number | null;
    originLongitude: number | null;
    destinationLatitude?: number;
    destinationLongitude?: number;
    weightGrams: number;
  }): Promise<{ price: number; etaLabel: string } | null> {
    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
    const courierCode = BITESHIP_COURIER_CODE[params.courierProvider];
    if (
      !apiKey ||
      !courierCode ||
      params.originLatitude == null ||
      params.originLongitude == null ||
      params.destinationLatitude == null ||
      params.destinationLongitude == null
    ) {
      return null;
    }

    try {
      const resp = await fetch('https://api.biteship.com/v1/rates/couriers', {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          origin_latitude: params.originLatitude,
          origin_longitude: params.originLongitude,
          destination_latitude: params.destinationLatitude,
          destination_longitude: params.destinationLongitude,
          couriers: courierCode,
          items: [
            {
              name: 'Produk Pawsnora',
              weight: Math.max(100, params.weightGrams),
              quantity: 1,
              value: 50000,
            },
          ],
        }),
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
    destinationName: string;
    destinationPhone: string;
    destinationAddress: string;
    pickupNotes?: string;
  }): Promise<{ trackingNumber: string; externalOrderId: string; mode: 'LIVE' } | null> {
    const apiKey = process.env['BITESHIP_API_KEY']?.trim();
    const courierCode = BITESHIP_COURIER_CODE[params.courierProvider];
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
          destination_contact_name: params.destinationName,
          destination_contact_phone: params.destinationPhone,
          destination_address: params.destinationAddress,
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
      // Biteship tidak mengirimkan header signature secara bawaan kecuali secret dikonfigurasi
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
