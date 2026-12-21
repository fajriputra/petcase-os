import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode, ErrorDetailItem, ErrorSubCode } from '@petcare/types';

export interface DomainExceptionOptions {
  status: HttpStatus;
  code: ErrorCode;
  subCode?: ErrorSubCode | null;
  message: string;
  details?: ErrorDetailItem[];
}

export class DomainException extends HttpException {
  readonly code: ErrorCode;
  readonly subCode: ErrorSubCode | null;
  readonly details: ErrorDetailItem[];

  constructor(options: DomainExceptionOptions) {
    super(options.message, options.status);
    this.code = options.code;
    this.subCode = options.subCode ?? null;
    this.details = options.details ?? [];
  }
}
