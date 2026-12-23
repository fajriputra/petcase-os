import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import type { CourierProvider } from './ecommerce.types';

const BITESHIP_TIMEOUT_MS = 8_000;

const BITESHIP_COURIER_CODE: Partial<Record<CourierProvider, string>> = {
  GOSEND: 'gojek',
  GRABEXPRESS: 'grab',
  JNE: 'jne',
  JNT: 'jnt',
  SICEPAT: 'sicepat',
};

@Injectable()
export class CourierGatewayAdapterService {
  private readonly logger = new Logger(CourierGatewayAdapterService.name);

  isBiteshipConfigured(): boolean {
    return Boolean(process.env['BITESHIP_API_KEY']?.trim());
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
