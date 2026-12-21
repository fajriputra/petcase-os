import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_SUB_CODES } from '@petcare/types';
import {
  BULLMQ_QUEUES,
  IdempotencyKeySchema,
  MoneyDecimalSchema,
  QuantityDecimalSchema,
  createErrorEnvelope,
  parseApiEnv,
  parseWebEnv,
} from '../index';

describe('@petcare/shared foundation utilities', () => {
  it('memvalidasi API environment variables secara ketat dengan default Cloudflare R2', () => {
    const env = parseApiEnv({
      DATABASE_URL: 'postgresql://petcare_app:pass@localhost:5432/petcare_os',
      REDIS_BULLMQ_URL: 'redis://localhost:6379/0',
      REDIS_CACHE_URL: 'redis://localhost:6380/0',
      STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      STORAGE_ACCESS_KEY_ID: 'key-id',
      STORAGE_SECRET_ACCESS_KEY: 'secret-key',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      CREDENTIAL_ENCRYPTION_KEY_BASE64: 'A'.repeat(44),
    });

    expect(env.STORAGE_PROVIDER).toBe('CLOUDFLARE_R2');
    expect(env.API_PORT).toBe(3001);
    expect(env.STORAGE_FORCE_PATH_STYLE).toBe(false);
  });

  it('menolak API environment yang tidak valid atau tidak lengkap', () => {
    expect(() =>
      parseApiEnv({
        DATABASE_URL: 'bukan-url',
        JWT_ACCESS_SECRET: 'terlalu-pendek',
      }),
    ).toThrow(/Validasi environment API gagal/);
  });

  it('memvalidasi Web environment variables', () => {
    const webEnv = parseWebEnv({
      NEXT_PUBLIC_API_BASE_URL: 'http://localhost:3001/api/v1',
    });
    expect(webEnv.NEXT_PUBLIC_APP_NAME).toBe('PetCare OS');
    expect(webEnv.NEXT_PUBLIC_APP_ENV).toBe('development');
  });

  it('memvalidasi string desimal uang & kuantitas sesuai ADR-0009 (tanpa float)', () => {
    expect(MoneyDecimalSchema.safeParse('150000.0000').success).toBe(true);
    expect(MoneyDecimalSchema.safeParse('-5000.25').success).toBe(true);
    expect(MoneyDecimalSchema.safeParse('150000.12345').success).toBe(false);
    expect(MoneyDecimalSchema.safeParse(150000).success).toBe(false);

    expect(QuantityDecimalSchema.safeParse('5.125000').success).toBe(true);
    expect(QuantityDecimalSchema.safeParse('5.1234567').success).toBe(false);

    expect(IdempotencyKeySchema.safeParse('idem-key-12345678').success).toBe(true);
    expect(IdempotencyKeySchema.safeParse('short').success).toBe(false);
  });

  it('membangun envelope error snake_case kanonis sesuai API-ERROR-CATALOG.md', () => {
    const envelope = createErrorEnvelope({
      code: ERROR_CODES.BUSINESS_RULE_VIOLATION,
      subCode: ERROR_SUB_CODES.INSUFFICIENT_STOCK,
      message: 'Stok tidak mencukupi',
      details: [{ field: 'items[0].quantity', available: '2.000000', requested: '5.000000' }],
      requestId: '7a8b9c0d-1234-4abc-9def-0123456789ab',
    });

    expect(envelope).toEqual({
      error: {
        code: 'BUSINESS_RULE_VIOLATION',
        sub_code: 'INSUFFICIENT_STOCK',
        message: 'Stok tidak mencukupi',
        details: [{ field: 'items[0].quantity', available: '2.000000', requested: '5.000000' }],
        request_id: '7a8b9c0d-1234-4abc-9def-0123456789ab',
      },
    });
  });

  it('mengekspor tepat 50 sub_code error kanonis dan 3 jalur antrean BullMQ', () => {
    expect(Object.keys(ERROR_SUB_CODES)).toHaveLength(50);
    expect(Object.values(BULLMQ_QUEUES)).toEqual([
      'petcare.critical',
      'petcare.default',
      'petcare.bulk',
    ]);
  });
});
