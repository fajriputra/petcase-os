import type {
  ApiErrorEnvelope,
  ErrorCode,
  ErrorDetailItem,
  ErrorSubCode,
  Uuid,
} from '@petcare/types';

export interface CreateErrorEnvelopeInput {
  code: ErrorCode;
  subCode?: ErrorSubCode | null;
  message: string;
  details?: ErrorDetailItem[];
  requestId: Uuid;
}

export function createErrorEnvelope(input: CreateErrorEnvelopeInput): ApiErrorEnvelope {
  return {
    error: {
      code: input.code,
      sub_code: input.subCode ?? null,
      message: input.message,
      details: input.details ?? [],
      request_id: input.requestId,
    },
  };
}
