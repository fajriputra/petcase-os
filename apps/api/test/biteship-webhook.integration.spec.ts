import { getQueueToken } from '@nestjs/bullmq';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AppConfigService } from '../src/config/app-config.service';
import { configureApiApp } from '../src/create-app';
import { PrismaService } from '../src/database/prisma.service';
import { RedisService } from '../src/queue/redis.service';
import { StorageService } from '../src/storage/storage.service';

describe('Biteship Webhook HTTP Contract (integration)', () => {
  let app: NestExpressApplication | undefined;
  const originalNodeEnv = process.env['NODE_ENV'];
  const originalBiteshipSecret = process.env['BITESHIP_WEBHOOK_SECRET'];

  const prismaStub = {
    queryGlobal: jest.fn().mockResolvedValue({ rows: [] }),
    checkHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const redisStub = {
    checkBullmqHealth: jest.fn(),
    checkCacheHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const storageStub = {
    provider: 'S3',
    checkHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const queueStub = {
    close: jest.fn().mockResolvedValue(undefined),
  };

  function httpServer() {
    if (!app) throw new Error('Aplikasi NestJS belum diinisialisasi.');
    return app.getHttpServer();
  }

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'production';
    process.env['BITESHIP_WEBHOOK_SECRET'] = 'biteship-prod-secret-token-2026';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .overrideProvider(RedisService)
      .useValue(redisStub)
      .overrideProvider(StorageService)
      .useValue(storageStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.CRITICAL))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.DEFAULT))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.BULK))
      .useValue(queueStub)
      .compile();

    // Ensure production config values are active for strict HIGH-10 verification
    const configSvc = moduleRef.get(AppConfigService);
    jest.spyOn(configSvc, 'get').mockImplementation(((key: string) => {
      if (key === 'NODE_ENV') return 'production';
      if (key === 'BITESHIP_WEBHOOK_SECRET') return 'biteship-prod-secret-token-2026';
      return (AppConfigService.prototype.get as (k: string) => unknown).call(configSvc, key);
    }) as AppConfigService['get']);

    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
    app.useBodyParser('json', { limit: '10mb' });
    app.useBodyParser('urlencoded', { limit: '10mb', extended: true });
    configureApiApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (originalNodeEnv === undefined) delete process.env['NODE_ENV'];
    else process.env['NODE_ENV'] = originalNodeEnv;
    if (originalBiteshipSecret === undefined) delete process.env['BITESHIP_WEBHOOK_SECRET'];
    else process.env['BITESHIP_WEBHOOK_SECRET'] = originalBiteshipSecret;
  });

  beforeEach(() => {
    prismaStub.queryGlobal.mockClear();
    prismaStub.queryGlobal.mockResolvedValue({ rows: [] });
  });

  it('POST /api/v1/webhooks/shipping/biteship dengan body 0-byte (application/json) membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send('')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('POST /api/v1/webhooks/shipping/biteship dengan body "{}" (application/json) membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send('{}')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('POST /api/v1/webhooks/shipping/biteship dengan body spasi kosong (application/json) membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send('   ')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('POST /api/v1/webhooks/shipping/biteship dengan body "null" (application/json) membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send('null')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('POST /api/v1/webhooks/shipping/biteship tanpa Content-Type dan tanpa body membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('POST /api/v1/public/webhooks/shipping/biteship (alias lama) dengan body kosong membalas 200 WEBHOOK_VERIFIED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/public/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send('')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'WEBHOOK_VERIFIED' });
  });

  it('HIGH-10: payload event Biteship non-kosong TANPA ?token= atau signature tetap ditolak 401 UNAUTHENTICATED', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship')
      .set('Content-Type', 'application/json')
      .send({
        event: 'order.status',
        order_id: 'bs-order-unauth',
        courier_waybill_id: 'AWB-999',
        status: 'delivered',
      })
      .expect(401);

    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(prismaStub.queryGlobal).not.toHaveBeenCalled();
  });

  it('payload event Biteship non-kosong DENGAN ?token=<BITESHIP_WEBHOOK_SECRET> valid diterima 200 OK', async () => {
    const res = await request(httpServer())
      .post('/api/v1/webhooks/shipping/biteship?token=biteship-prod-secret-token-2026')
      .set('Content-Type', 'application/json')
      .send({
        event: 'order.status',
        order_id: 'bs-order-valid',
        courier_waybill_id: 'AWB-12345',
        status: 'delivered',
      })
      .expect(200);

    expect(res.body.data).toEqual({ status: 'ORDER_NOT_FOUND' });
    expect(prismaStub.queryGlobal).toHaveBeenCalledTimes(1);
  });
});
