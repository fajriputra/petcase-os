import type { ErrorCode, ErrorSubCode } from './errors';
import type { Uuid } from './primitives';

export interface ResponseMeta {
  request_id: Uuid;
  next_cursor?: string | null;
  has_more?: boolean;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: ResponseMeta;
}

export interface ApiListEnvelope<T> {
  data: T[];
  meta: ResponseMeta & {
    next_cursor: string | null;
    has_more: boolean;
  };
}

export interface ErrorDetailItem {
  field?: string;
  code?: string;
  message?: string;
  [key: string]: unknown;
}

export interface ApiErrorBody {
  code: ErrorCode;
  sub_code: ErrorSubCode | null;
  message: string;
  details: ErrorDetailItem[];
  request_id: Uuid;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}
