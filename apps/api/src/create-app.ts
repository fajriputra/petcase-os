import {
  BadRequestException,
  type INestApplication,
  type ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor';
import { AppConfigService } from './config/app-config.service';

const BITESHIP_WEBHOOK_PATHS = new Set([
  '/api/v1/webhooks/shipping/biteship',
  '/api/v1/public/webhooks/shipping/biteship',
]);

function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): Array<{ field: string; message: string }> {
  const result: Array<{ field: string; message: string }> = [];
  for (const err of errors) {
    const field = parentPath ? `${parentPath}.${err.property}` : err.property;
    if (err.constraints) {
      for (const message of Object.values(err.constraints)) {
        result.push({ field, message });
      }
    }
    if (err.children && err.children.length > 0) {
      result.push(...flattenValidationErrors(err.children, field));
    }
  }
  return result;
}

/**
 * Konfigurasi global NestJS bersama untuk `main.ts` maupun uji integrasi Supertest (ADR-0009 & ADR-0013).
 */
export function configureApiApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.useLogger(app.get(Logger));
  const httpServer = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  httpServer.set?.('trust proxy', 1);
  app.use(helmet());

  // Biteship Dashboard dapat mengirim probe registrasi POST dengan Content-Type: application/json
  // dan body whitespace / "null". Ubah khusus probe kosong tersebut menjadi {} agar tidak gagal 400
  // di JSON body-parser sebelum mencapai handler (payload non-kosong tetap ditolak normal).
  app.use(
    (
      err: unknown,
      req: Request & { rawBody?: Buffer },
      _res: Response,
      next: NextFunction,
    ): void => {
      const parseErr = err as { status?: number; type?: string } | null;
      if (
        parseErr &&
        parseErr.status === 400 &&
        parseErr.type === 'entity.parse.failed' &&
        req.method === 'POST' &&
        BITESHIP_WEBHOOK_PATHS.has(req.path)
      ) {
        const trimmedRaw = (req.rawBody ? req.rawBody.toString('utf8') : '').trim();
        if (trimmedRaw === '' || trimmedRaw === 'null') {
          req.body = {};
          req.rawBody = Buffer.from('');
          next();
          return;
        }
      }
      next(err);
    },
  );
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Organization-Id',
      'X-Branch-Id',
      'Idempotency-Key',
      'X-Correlation-Id',
    ],
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const items = flattenValidationErrors(errors);
        return new BadRequestException({
          message: items.length > 0 ? items : ['Validasi input permintaan gagal'],
        });
      },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
  app.enableShutdownHooks();
}
