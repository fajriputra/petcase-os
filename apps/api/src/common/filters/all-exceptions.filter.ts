import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { createErrorEnvelope } from '@petcare/shared';
import {
  ERROR_CODES,
  type ErrorCode,
  type ErrorDetailItem,
  type ErrorSubCode,
} from '@petcare/types';
import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { DomainException } from '../exceptions/domain.exception';
import type { RequestWithCorrelation } from '../middleware/correlation-id.middleware';

function mapHttpStatusToErrorCode(status: number): ErrorCode {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return ERROR_CODES.VALIDATION_ERROR;
    case HttpStatus.UNAUTHORIZED:
      return ERROR_CODES.UNAUTHENTICATED;
    case HttpStatus.FORBIDDEN:
      return ERROR_CODES.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return ERROR_CODES.RESOURCE_NOT_FOUND;
    case HttpStatus.CONFLICT:
      return ERROR_CODES.CONFLICT;
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return ERROR_CODES.BUSINESS_RULE_VIOLATION;
    case HttpStatus.TOO_MANY_REQUESTS:
      return ERROR_CODES.RATE_LIMITED;
    case HttpStatus.SERVICE_UNAVAILABLE:
      return ERROR_CODES.DEPENDENCY_UNAVAILABLE;
    default:
      return ERROR_CODES.INTERNAL_ERROR;
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithCorrelation>();
    const response = ctx.getResponse<Response>();
    const requestId = request.correlationId ?? randomUUID();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL_ERROR;
    let subCode: ErrorSubCode | null = null;
    let message = 'Terjadi kesalahan internal pada server';
    let details: ErrorDetailItem[] = [];

    if (exception instanceof DomainException) {
      status = exception.getStatus();
      code = exception.code;
      subCode = exception.subCode;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = mapHttpStatusToErrorCode(status);
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        if (Array.isArray(record['message'])) {
          message = 'Validasi input permintaan gagal';
          details = record['message'].map((item) => {
            if (item && typeof item === 'object' && 'message' in item) {
              const obj = item as { field?: unknown; message?: unknown };
              return {
                ...(typeof obj.field === 'string' && obj.field ? { field: obj.field } : {}),
                code: ERROR_CODES.VALIDATION_ERROR,
                message: String(obj.message),
              };
            }
            return {
              code: ERROR_CODES.VALIDATION_ERROR,
              message: String(item),
            };
          });
        } else if (typeof record['message'] === 'string') {
          message = record['message'];
        }
      }
    } else {
      // Jangan pernah membocorkan stack trace, SQL, atau error internal ke klien (API-ERROR-CATALOG.md).
      this.logger.error(
        {
          request_id: requestId,
          method: request.method,
          path: request.url,
          err:
            exception instanceof Error
              ? { name: exception.name, message: exception.message }
              : exception,
        },
        'Unhandled server exception',
      );
    }

    const envelope = createErrorEnvelope({
      code,
      subCode,
      message,
      details,
      requestId,
    });

    response.status(status).json(envelope);
  }
}
