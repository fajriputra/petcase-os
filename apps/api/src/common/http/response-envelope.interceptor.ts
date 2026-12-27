import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import { randomUUID } from 'node:crypto';
import { map, type Observable } from 'rxjs';
import type { RequestWithCorrelation } from '../middleware/correlation-id.middleware';

export interface EnvelopedPayload<T = unknown> {
  data: T;
  meta: Record<string, unknown>;
}

function isEnvelopedPayload(value: unknown): value is EnvelopedPayload {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return (
    'data' in rec &&
    'meta' in rec &&
    typeof rec['meta'] === 'object' &&
    rec['meta'] !== null &&
    !Array.isArray(rec['meta'])
  );
}

/**
 * Interceptor global pembungkus respons sukses kanonis `{ data, meta: { request_id } }` (ADR-0009).
 * Dengan interceptor ini, setiap controller cukup langsung memanggil service tanpa logika tambahan.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Jangan bungkus endpoint @Sse() agar NestJS SseStream tetap membaca field `type` & `data` asli.
    if (Reflect.getMetadata(SSE_METADATA, context.getHandler())) {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest<RequestWithCorrelation>();
    const requestId = req.correlationId ?? randomUUID();

    return next.handle().pipe(
      map((payload: unknown) => {
        if (isEnvelopedPayload(payload)) {
          return {
            data: payload.data,
            meta: {
              request_id: requestId,
              ...payload.meta,
            },
          };
        }
        return {
          data: payload,
          meta: { request_id: requestId },
        };
      }),
    );
  }
}
