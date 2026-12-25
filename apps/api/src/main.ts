import 'reflect-metadata';
import crypto from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';
import { configureApiApp } from './create-app';

async function bootstrap(): Promise<void> {
  if (typeof crypto.argon2Sync !== 'function') {
    throw new Error(
      `Pawsnora API mewajibkan Node.js 24 LTS (ADR-0012) untuk dukungan Argon2id bawaan. Versi saat ini: ${process.version}. Jalankan dengan Node 24 (mis. nvm use 24.11.1).`,
    );
  }

  // rawBody: true wajib untuk verifikasi HMAC webhook pembayaran (ADR-0013)
  // Limit 10mb agar upload foto galeri cabang & bukti bayar QRIS Statis (base64 maks 5 MB) tidak kena 413
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  app.useBodyParser('json', { limit: '10mb' });
  app.useBodyParser('urlencoded', { limit: '10mb', extended: true });

  configureApiApp(app);

  const config = app.get(AppConfigService);
  const logger = app.get(Logger);
  const port = config.get('API_PORT');
  const host = config.get('API_HOST');

  await app.listen(port, host);
  logger.log(`Pawsnora API listening on http://${host}:${port}/api/v1`);
}

void bootstrap();
