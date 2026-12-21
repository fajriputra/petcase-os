import 'reflect-metadata';
import crypto from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';
import { configureApiApp } from './create-app';

async function bootstrap(): Promise<void> {
  if (typeof crypto.argon2Sync !== 'function') {
    throw new Error(
      `PetCare OS API mewajibkan Node.js 24 LTS (ADR-0012) untuk dukungan Argon2id bawaan. Versi saat ini: ${process.version}. Jalankan dengan Node 24 (mis. nvm use 24.11.1).`,
    );
  }

  // rawBody: true wajib untuk verifikasi HMAC webhook pembayaran (ADR-0013)
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  configureApiApp(app);

  const config = app.get(AppConfigService);
  const logger = app.get(Logger);
  const port = config.get('API_PORT');
  const host = config.get('API_HOST');

  await app.listen(port, host);
  logger.log(`PetCare OS API listening on http://${host}:${port}/api/v1`);
}

void bootstrap();
