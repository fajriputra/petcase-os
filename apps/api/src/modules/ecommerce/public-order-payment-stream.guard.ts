import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { RealtimeService } from '../realtime/realtime.service';
import { EcommerceService } from './ecommerce.service';

export interface RequestWithOrderPaymentSnapshot extends Request {
  publicOrderPaymentSnapshot?: {
    order_number: string;
    order_status: string;
  };
}

/**
 * Guard untuk endpoint `@Sse('storefront/orders/:orderNumber/payment-stream')`.
 *
 * NestJS mengeksekusi Guard SEBELUM interceptor dan SEBELUM `RouterResponseController.sse()`
 * mengunci header HTTP 200 `text/event-stream`. Dengan memverifikasi eksistensi pesanan (404)
 * serta batas koneksi SSE per-IP/global (429) di sini, respons error selalu dikirim dengan
 * status HTTP kanonis (404/429) dan tidak pernah membocorkan stream 200 palsu.
 */
@Injectable()
export class PublicOrderPaymentStreamGuard implements CanActivate {
  constructor(
    private readonly ecommerce: EcommerceService,
    private readonly realtime: RealtimeService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithOrderPaymentSnapshot>();
    const rawOrderNumber = req.params?.['orderNumber'];
    const orderNumber = Array.isArray(rawOrderNumber)
      ? (rawOrderNumber[0] ?? '')
      : String(rawOrderNumber ?? '');

    const snap = await this.ecommerce.getPublicOrderPaymentStatus(orderNumber);
    if (snap.order_status === 'PENDING_PAYMENT') {
      const ipAddress = req.ip || req.socket?.remoteAddress || 'unknown';
      this.realtime.assertPublicSseCapacity(ipAddress);
    }
    req.publicOrderPaymentSnapshot = {
      order_number: snap.order_number,
      order_status: snap.order_status,
    };
    return true;
  }
}
