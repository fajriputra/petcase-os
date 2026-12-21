import { Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { AppConfigService } from '../../config/app-config.service';
import type { RequestWithCorrelation } from '../middleware/correlation-id.middleware';

/**
 * Structured JSON logging (Pino) dengan redaksi wajib untuk kredensial, token, PII, dan teks SOAP klinis.
 */
@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL'),
          genReqId: (req) => (req as RequestWithCorrelation).correlationId ?? 'unknown',
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.headers["x-csrf-token"]',
              '*.password',
              '*.secret',
              '*.token',
              '*.access_token',
              '*.refresh_token',
              '*.subjective',
              '*.objective',
              '*.assessment',
              '*.plan',
              '*.encrypted_config',
            ],
            censor: '[REDACTED]',
          },
          customProps: (req) => ({
            correlation_id: (req as RequestWithCorrelation).correlationId,
          }),
        },
      }),
    }),
  ],
  exports: [PinoLoggerModule],
})
export class StructuredLoggerModule {}
