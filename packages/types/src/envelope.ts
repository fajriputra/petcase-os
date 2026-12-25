import type { ErrorCode, ErrorSubCode } from './errors';
import type { Uuid } from './primitives';

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface ResponseMeta extends Partial<PaginationMeta> {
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
