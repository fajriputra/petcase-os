import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApiApp } from '../src/create-app';
import { WEBHOOK_DEFAULT_SECRET } from '../src/modules/finance/finance.constants';
import { QueueWorkersService } from '../src/queue/workers/queue-workers.service';
import { StorageService } from '../src/storage/storage.service';

describe('Kesiapan Produksi P0–P2 — Monetisasi SaaS Webhook, Lifecycle, Google Reviews & Biteship', () => {
  let app: INestApplication | undefined;
  const runSuffix = crypto.randomBytes(4).toString('hex');
  const createdOrgIds: string[] = [];
  const createdEmails: string[] = [];

  const queueStub = {
    add: jest.fn().mockResolvedValue({ id: 'mock-job' }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  const storageStub = {
    provider: 'MINIO_LOCAL',
    bucket: 'petcare-os-private',
    buildTenantObjectKey: (orgId: string, resource: string, id: string, ext: string) =>
      `org/${orgId}/${resource.toLowerCase()}/${id}.${ext}`,
    createPresignedPutUrl: jest.fn().mockResolvedValue('http://localhost:9000/mock-put'),
    createPresignedGetUrl: jest.fn().mockResolvedValue('http://localhost:9000/mock-get'),
    headObject: jest.fn().mockResolvedValue({ contentLength: 100, contentType: 'image/png' }),
    readObjectHeadBytes: jest.fn().mockResolvedValue(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    checkHealth: jest.fn().mockResolvedValue({ status: 'up', latency_ms: 1 }),
    onModuleDestroy: jest.fn(),
  };

  function httpServer() {
    if (!app) throw new Error('NestJS app belum siap.');
    return app.getHttpServer();
  }

  function ownerDbPool() {
    return new Pool({
      connectionString:
        process.env['DIRECT_DATABASE_URL'] ??
        'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
    });
  }

  beforeAll(async () => {
    const builder = Test.createTestingModule({ imports: [AppModule] });
    for (const qName of Object.values(BULLMQ_QUEUES)) {
      builder.overrideProvider(getQueueToken(qName)).useValue(queueStub);
    }
    builder.overrideProvider(StorageService).useValue(storageStub);
    const mod = await builder.compile();
    app = mod.createNestApplication({ rawBody: true });
    configureApiApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const pool = ownerDbPool();
    try {
      for (const orgId of createdOrgIds) {
        await pool
          .query(`DELETE FROM notification_deliveries WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM payment_webhook_events WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM external_references WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM idempotency_records WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM outbox_events WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM audit_logs WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM organization_entitlements WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM subscriptions WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM membership_roles WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM membership_branches WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM role_permissions WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM roles WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM memberships WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM branches WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool.query(`DELETE FROM organizations WHERE id = $1`, [orgId]).catch(() => undefined);
      }
      for (const email of createdEmails) {
        await pool
          .query(`DELETE FROM users WHERE LOWER(email) = LOWER($1)`, [email])
          .catch(() => undefined);
      }
    } finally {
      await pool.end();
    }
  });

  it('memblokir upgrade berbayar gratis (402), mengaktifkan paket via webhook PCSUB secara idempoten, & menegakkan lifecycle + Google Reviews', async () => {
    const email = `prod-p0-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);

    const regRes = await request(httpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'PasswordKuat123!',
        full_name: 'Owner Uji Produksi',
        account_type: 'business',
        transport: 'BEARER',
      })
      .expect(201);

    const accessToken = regRes.body.data.access_token as string;
    const pool = ownerDbPool();
    try {
      await pool.query(
        `UPDATE users SET email_verified_at = NOW() WHERE LOWER(email) = LOWER($1)`,
        [email],
      );
    } finally {
      await pool.end();
    }

    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `PetCare Prod ${runSuffix}`,
        slug: `petcare-prod-${runSuffix}`,
        business_type: 'PETSHOP',
        default_branch_name: 'Cabang Pusat',
      })
      .expect(201);

    const orgId = orgRes.body.data.organization.id as string;
    const branchId = orgRes.body.data.default_branch.id as string;
    createdOrgIds.push(orgId);

    // 0. Endpoint publik GET /subscriptions/plans selaras penuh dengan DB & Homepage
    const publicPlansRes = await request(httpServer())
      .get('/api/v1/subscriptions/plans')
      .expect(200);
    const publicPlans = publicPlansRes.body.data as Array<{
      code: string;
      price_amount: string;
      annual_price_amount: string;
      max_branches: number | null;
      max_staff: number | null;
    }>;
    expect(publicPlans.map((p) => p.code)).toEqual([
      'PETSHOP_STARTER',
      'CLINIC_PRO',
      'HOSPITAL_ENTERPRISE',
    ]);
    expect(Number(publicPlans[0]?.price_amount)).toBe(299000);
    expect(Number(publicPlans[0]?.annual_price_amount)).toBe(2990000);
    expect(publicPlans[1]?.max_branches).toBe(3);
    expect(publicPlans[2]?.max_staff).toBe(200);

    // 1. Upgrade berbayar langsung via change-plan wajib ditolak 402 PAYMENT_REQUIRED_FOR_UPGRADE
    const blockedRes = await request(httpServer())
      .post('/api/v1/subscription/change-plan')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('Idempotency-Key', `block-${runSuffix}`)
      .send({ plan_code: 'CLINIC_PRO' })
      .expect(402);
    expect(blockedRes.body.error.sub_code).toBe('PAYMENT_REQUIRED_FOR_UPGRADE');

    // 2a. Ambil opsi metode pembayaran Midtrans dinamis
    const optionsInitial = await request(httpServer())
      .get('/api/v1/subscription/checkout-options')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(optionsInitial.body.data.provider).toBe('MIDTRANS');
    expect(optionsInitial.body.data.payment_methods.length).toBeGreaterThanOrEqual(11);
    expect(optionsInitial.body.data.active_pending_checkout).toBeNull();

    // 2b. Terbitkan checkout pertama (VA_BCA), lalu ganti metode ke QRIS -> checkout pertama wajib auto-EXPIRED
    const firstCheckoutRes = await request(httpServer())
      .post('/api/v1/subscription/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('Idempotency-Key', `chk-first-${runSuffix}`)
      .send({
        plan_code: 'CLINIC_PRO',
        billing_interval: 'MONTHLY',
        payment_method: 'VA_BCA',
      })
      .expect(200);
    const firstPaymentRef = firstCheckoutRes.body.data.payment_reference as string;
    expect(firstCheckoutRes.body.data.va_number).toBeTruthy();
    expect(firstCheckoutRes.body.data.instructions.length).toBeGreaterThan(0);

    const optionsWithPending = await request(httpServer())
      .get('/api/v1/subscription/checkout-options')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(optionsWithPending.body.data.active_pending_checkout?.payment_reference).toBe(
      firstPaymentRef,
    );

    // 2c. Terbitkan checkout pengganti (QRIS) -> tagihan VA_BCA lama otomatis EXPIRED
    const checkoutRes = await request(httpServer())
      .post('/api/v1/subscription/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('Idempotency-Key', `chk-${runSuffix}`)
      .send({
        plan_code: 'CLINIC_PRO',
        billing_interval: 'MONTHLY',
        payment_method: 'QRIS',
      })
      .expect(200);

    const paymentRef = checkoutRes.body.data.payment_reference as string;
    expect(paymentRef).toBeTruthy();
    expect(checkoutRes.body.data.provider).toBe('MIDTRANS');
    expect(checkoutRes.body.data.cancelled_previous_orders?.length).toBeGreaterThanOrEqual(1);

    const firstStatusAfterReplace = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(firstPaymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(firstStatusAfterReplace.body.data.settlement_status).toBe('EXPIRED');

    // Status checkout baru = PENDING
    const statusBefore = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(paymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(statusBefore.body.data.settlement_status).toBe('PENDING');

    // 3. Simulasikan webhook pelunasan Midtrans bertanda tangan HMAC valid
    const webhookBody = JSON.stringify({
      event_id: `evt-sub-${runSuffix}`,
      provider_ref: paymentRef,
      transaction_status: 'settlement',
    });
    const secret = process.env['PAYMENT_WEBHOOK_SECRET'] || WEBHOOK_DEFAULT_SECRET;
    const sig = crypto.createHmac('sha256', secret).update(webhookBody).digest('hex');

    const whRes = await request(httpServer())
      .post('/api/v1/webhooks/payments/midtrans')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', sig)
      .send(webhookBody)
      .expect(200);
    expect(whRes.body.data.status).toBe('PROCESSED');
    expect(whRes.body.data.activated).toBe(true);
    expect(whRes.body.data.plan_code).toBe('CLINIC_PRO');

    // Replay webhook sama wajib idempoten (IGNORED_DUPLICATE)
    const whReplay = await request(httpServer())
      .post('/api/v1/webhooks/payments/midtrans')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', sig)
      .send(webhookBody)
      .expect(200);
    expect(whReplay.body.data.status).toBe('IGNORED_DUPLICATE');

    // Status checkout kini PAID & paket aktif = CLINIC_PRO
    const statusAfter = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(paymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(statusAfter.body.data.settlement_status).toBe('PAID');
    expect(statusAfter.body.data.subscription_status).toBe('ACTIVE');
    expect(statusAfter.body.data.active_plan_code).toBe('CLINIC_PRO');

    // 3b. Terbitkan checkout Mandiri Bill lalu batalkan manual via endpoint /cancel
    const mandiriRes = await request(httpServer())
      .post('/api/v1/subscription/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        plan_code: 'HOSPITAL_ENTERPRISE',
        billing_interval: 'YEARLY',
        payment_method: 'VA_MANDIRI',
      })
      .expect(200);
    expect(mandiriRes.body.data.biller_code).toBeTruthy();
    expect(mandiriRes.body.data.bill_key).toBeTruthy();
    const mandiriRef = mandiriRes.body.data.payment_reference as string;

    const cancelRes = await request(httpServer())
      .post(`/api/v1/subscription/checkout/${encodeURIComponent(mandiriRef)}/cancel`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(cancelRes.body.data.cancelled).toBe(true);

    const mandiriStatus = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(mandiriRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(mandiriStatus.body.data.settlement_status).toBe('EXPIRED');

    // 4. Uji konfigurasi & sinkronisasi Google Reviews (graceful PENDING_API_KEY saat tanpa key)
    const grSave = await request(httpServer())
      .put('/api/v1/ecommerce/google-reviews/config')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({
        google_place_id: `ChIJTestPlace_${runSuffix}`,
        google_maps_url: 'https://maps.google.com/?cid=123456',
      })
      .expect(200);
    expect(grSave.body.data.configured).toBe(true);
    expect(grSave.body.data.google_place_id).toBe(`ChIJTestPlace_${runSuffix}`);

    const grSync = await request(httpServer())
      .post('/api/v1/ecommerce/google-reviews/sync')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({})
      .expect(201);
    expect(grSync.body.data.google_place_id).toBe(`ChIJTestPlace_${runSuffix}`);

    // 5. Uji siklus hidup langganan otomatis (ACTIVE lewat periode -> PAST_DUE -> SUSPENDED)
    const workers = app!.get(QueueWorkersService);
    const pool2 = ownerDbPool();
    try {
      await pool2.query(
        `UPDATE subscriptions SET current_period_end = NOW() - INTERVAL '1 day' WHERE organization_id = $1`,
        [orgId],
      );
      const step1 = await workers.processSubscriptionLifecycle(orgId);
      expect(step1.marked_past_due).toBeGreaterThanOrEqual(1);

      await pool2.query(
        `UPDATE subscriptions SET grace_ends_at = NOW() - INTERVAL '1 hour' WHERE organization_id = $1`,
        [orgId],
      );
      const step2 = await workers.processSubscriptionLifecycle(orgId);
      expect(step2.suspended).toBeGreaterThanOrEqual(1);
    } finally {
      await pool2.end();
    }
  });
});
