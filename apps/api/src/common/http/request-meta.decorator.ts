import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestWithAuth } from '../auth/auth.types';
import type { RequestMetaContext } from './request-meta.types';

/**
 * Ekstrak metadata permintaan HTTP secara seragam agar controller tidak perlu
 * menyentuh objek `req` secara langsung.
 */
export const RequestMeta = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestMetaContext => {
    const req = ctx.switchToHttp().getRequest<RequestWithAuth & { rawBody?: Buffer }>();
    return {
      correlationId: req.correlationId ?? '',
      ipAddress: req.ip,
      userAgent: req.header('user-agent') ?? undefined,
      origin: req.header('origin') ?? undefined,
      idempotencyKey: req.header('idempotency-key') ?? undefined,
      cookieHeader: req.header('cookie') ?? undefined,
      csrfToken: req.header('x-csrf-token') ?? undefined,
      webhookSignature: req.header('x-webhook-signature') ?? undefined,
      xenditCallbackToken: req.header('x-callback-token') ?? undefined,
      biteshipSignature: req.header('x-biteship-signature') ?? undefined,
      rawBody: req.rawBody,
    };
  },
);
