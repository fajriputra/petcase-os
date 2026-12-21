import type { ApiSuccessEnvelope } from '@petcare/types';
import type { RequestWithAuth } from '../auth/auth.types';

export function okEnvelope<T>(data: T, req?: RequestWithAuth): ApiSuccessEnvelope<T> {
  return {
    data,
    meta: {
      request_id: req?.correlationId ?? 'unknown',
    },
  };
}
