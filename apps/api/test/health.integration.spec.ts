import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApiApp } from '../src/create-app';
import { PrismaService } from '../src/database/prisma.service';
import { RedisService } from '../src/queue/redis.service';
import { StorageService } from '../src/storage/storage.service';

describe('API Foundation Health & Error Contract (integration)', () => {
  let app: INestApplication | undefined;

  const prismaProbe = {
    checkHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const redisProbe = {
    checkBullmqHealth: jest.fn(),
    checkCacheHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const storageProbe = {
    provider: 'CLOUDFLARE_R2',
    checkHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const queueStub = {
    close: jest.fn().mockResolvedValue(undefined),
  };

  function httpServer() {
    if (!app) {
      throw new Error('Aplikasi NestJS belum diinisialisasi.');
    }
    return app.getHttpServer();
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaProbe)
      .overrideProvider(RedisService)
      .useValue(redisProbe)
      .overrideProvider(StorageService)
      .useValue(storageProbe)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.CRITICAL))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.DEFAULT))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.BULK))
      .useValue(queueStub)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApiApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /api/v1/health/live mengembalikan 200 dengan envelope snake_case & X-Correlation-Id', async () => {
    const corrId = '7a8b9c0d-1234-4abc-9def-0123456789ab';
    const res = await request(httpServer())
      .get('/api/v1/health/live')
      .set('X-Correlation-Id', corrId)
      .expect(200);

    expect(res.headers['x-correlation-id']).toBe(corrId);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('petcare-api');
    expect(res.body.meta.request_id).toBe(corrId);
  });

  it('GET /api/v1/health/ready mengembalikan 200 saat seluruh dependensi sehat', async () => {
    prismaProbe.checkHealth.mockResolvedValue({ status: 'up', latency_ms: 2 });
    redisProbe.checkBullmqHealth.mockResolvedValue({ status: 'up', latency_ms: 1 });
    redisProbe.checkCacheHealth.mockResolvedValue({ status: 'up', latency_ms: 1 });
    storageProbe.checkHealth.mockResolvedValue({
      status: 'up',
      latency_ms: 5,
      detail: 'CLOUDFLARE_R2 (petcare-os-private)',
    });

    const res = await request(httpServer()).get('/api/v1/health/ready').expect(200);

    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.storage_provider).toBe('CLOUDFLARE_R2');
    expect(res.body.data.dependencies.database.status).toBe('up');
    expect(res.body.data.dependencies.object_storage.status).toBe('up');
  });

  it('GET /api/v1/health/ready mengembalikan 503 saat salah satu dependensi down', async () => {
    prismaProbe.checkHealth.mockResolvedValue({ status: 'down', detail: 'DB tidak terjangkau' });
    redisProbe.checkBullmqHealth.mockResolvedValue({ status: 'up', latency_ms: 1 });
    redisProbe.checkCacheHealth.mockResolvedValue({ status: 'up', latency_ms: 1 });
    storageProbe.checkHealth.mockResolvedValue({ status: 'up', latency_ms: 4 });

    const res = await request(httpServer()).get('/api/v1/health/ready').expect(503);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.dependencies.database.status).toBe('down');
  });

  it('rute tidak dikenal mengembalikan 404 dengan envelope error snake_case kanonis', async () => {
    const res = await request(httpServer()).get('/api/v1/does-not-exist').expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(res.body.error.sub_code).toBeNull();
    expect(typeof res.body.error.request_id).toBe('string');
  });
});
