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
          .query(`DELETE FROM boarding_room_tiers WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM branch_public_profiles WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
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
          .query(`DELETE FROM branch_operating_hours WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM branches WHERE organization_id = $1`, [orgId])
          .catch(() => undefined);
        await pool
          .query(`DELETE FROM organization_localizations WHERE organization_id = $1`, [orgId])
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
    expect(orgRes.body.data.subscription.status).toBe('TRIALING');
    expect(orgRes.body.data.subscription.trial_granted).toBe(true);

    // 0a. Kebijakan 1 Akun Pemilik = 1 Bisnis: pembuatan bisnis kedua wajib ditolak 403 & /me menandai can_create_organization = false
    const meAfterOrgRes = await request(httpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meAfterOrgRes.body.data.can_create_organization).toBe(false);

    const secondOrgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `PetCare Kedua ${runSuffix}`,
        slug: `petcare-kedua-${runSuffix}`,
        business_type: 'VETERINARY_CLINIC',
        plan_code: 'CLINIC_PRO',
        default_branch_name: 'Cabang Kedua',
      })
      .expect(403);
    expect(secondOrgRes.body.error.sub_code).toBe('ORGANIZATION_CREATION_NOT_ALLOWED');

    // /me/organizations menyertakan ringkasan subscription untuk banner dashboard
    const myOrgsRes = await request(httpServer())
      .get('/api/v1/me/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const firstOrgSummary = (
      myOrgsRes.body.data as Array<{
        organization_id: string;
        subscription?: { status: string; plan_code: string } | null;
      }>
    ).find((o) => o.organization_id === orgId);
    expect(firstOrgSummary?.subscription?.status).toBe('TRIALING');
    expect(firstOrgSummary?.subscription?.plan_code).toBe('PETSHOP_STARTER');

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

    // 2a. Ambil opsi metode pembayaran CoolPay dinamis
    const optionsInitial = await request(httpServer())
      .get('/api/v1/subscription/checkout-options')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(optionsInitial.body.data.provider).toBe('COOLPAY');
    expect(optionsInitial.body.data.payment_methods.length).toBeGreaterThanOrEqual(13);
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
    expect(checkoutRes.body.data.provider).toBe('COOLPAY');
    expect(checkoutRes.body.data.cancelled_previous_orders?.length).toBeGreaterThanOrEqual(1);

    const firstStatusAfterReplace = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(firstPaymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(firstStatusAfterReplace.body.data.settlement_status).toBe('CANCELLED');

    // Status checkout baru = PENDING
    const statusBefore = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(paymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(statusBefore.body.data.settlement_status).toBe('PENDING');

    // 3. Simulasikan urutan callback CoolPay nyata: `PENDING` lalu `payment.succeeded` (`PAID`) dengan `reference` SAMA
    const secret =
      process.env['COOLPAY_WEBHOOK_SECRET'] ||
      process.env['PAYMENT_WEBHOOK_SECRET'] ||
      WEBHOOK_DEFAULT_SECRET;

    const pendingWebhookBody = JSON.stringify({
      event: 'payment.pending',
      reference: paymentRef,
      merchant_ref: paymentRef,
      status: 'PENDING',
    });
    const pendingSig = crypto.createHmac('sha256', secret).update(pendingWebhookBody).digest('hex');
    const whPendingRes = await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${pendingSig}`)
      .send(pendingWebhookBody)
      .expect(200);
    expect(whPendingRes.body.data.status).toBe('PROCESSED');
    expect(whPendingRes.body.data.activated).toBe(false);

    const webhookBody = JSON.stringify({
      event: 'payment.succeeded',
      reference: paymentRef,
      merchant_ref: paymentRef,
      status: 'PAID',
    });
    const sig = crypto.createHmac('sha256', secret).update(webhookBody).digest('hex');

    const whRes = await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${sig}`)
      .send(webhookBody)
      .expect(200);
    expect(whRes.body.data.status).toBe('PROCESSED');
    expect(whRes.body.data.activated).toBe(true);
    expect(whRes.body.data.plan_code).toBe('CLINIC_PRO');

    // Replay webhook settlement sama wajib idempoten (IGNORED_DUPLICATE)
    const whReplay = await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${sig}`)
      .send(webhookBody)
      .expect(200);
    expect(whReplay.body.data.status).toBe('IGNORED_DUPLICATE');

    // Status checkout kini SETTLEMENT & paket aktif = CLINIC_PRO
    const statusAfter = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(paymentRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(statusAfter.body.data.settlement_status).toBe('SETTLEMENT');
    expect(statusAfter.body.data.subscription_status).toBe('ACTIVE');
    expect(statusAfter.body.data.active_plan_code).toBe('CLINIC_PRO');

    // 3b. Terbitkan checkout VA Mandiri upgrade tengah periode (ACTIVE CLINIC_PRO -> HOSPITAL_ENTERPRISE)
    //     wajib otomatis mendapat potongan Kredit Prorata dari sisa periode berjalan!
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
    expect(mandiriRes.body.data.va_number).toBeTruthy();
    expect(Number(mandiriRes.body.data.proration_credit)).toBeGreaterThan(0);
    expect(Number(mandiriRes.body.data.amount)).toBeLessThan(
      Number(mandiriRes.body.data.base_amount),
    );
    const mandiriRef = mandiriRes.body.data.payment_reference as string;

    const expireRes = await request(httpServer())
      .post(`/api/v1/subscription/checkout/${encodeURIComponent(mandiriRef)}/cancel`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({ reason: 'TTL_EXPIRED' })
      .expect(200);
    expect(expireRes.body.data.cancelled).toBe(true);
    expect(expireRes.body.data.status).toBe('EXPIRED');

    const mandiriStatus = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(mandiriRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(mandiriStatus.body.data.settlement_status).toBe('EXPIRED');

    // 3c. Uji callback CoolPay payment.failed (DENY)
    const denyCheckoutRes = await request(httpServer())
      .post('/api/v1/subscription/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        plan_code: 'HOSPITAL_ENTERPRISE',
        billing_interval: 'MONTHLY',
        payment_method: 'VA_BNI',
      })
      .expect(200);
    const denyRef = denyCheckoutRes.body.data.payment_reference as string;
    const denyWebhookBody = JSON.stringify({
      event_id: `evt-deny-${runSuffix}`,
      event: 'payment.failed',
      reference: denyRef,
      status: 'FAILED',
    });
    const denySig = crypto.createHmac('sha256', secret).update(denyWebhookBody).digest('hex');
    await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${denySig}`)
      .send(denyWebhookBody)
      .expect(200);
    const denyStatus = await request(httpServer())
      .get(`/api/v1/subscription/checkout/${encodeURIComponent(denyRef)}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(denyStatus.body.data.settlement_status).toBe('DENY');

    // 3d. Uji Scheduled Downgrade (END_OF_PERIOD) + pembatalan jadwal
    const downgradeRes = await request(httpServer())
      .post('/api/v1/subscription/change-plan')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('Idempotency-Key', `downgrade-sched-${runSuffix}`)
      .send({ plan_code: 'PETSHOP_STARTER', mode: 'END_OF_PERIOD' })
      .expect(200);
    expect(downgradeRes.body.data.scheduled).toBe(true);
    expect(downgradeRes.body.data.plan_code).toBe('PETSHOP_STARTER');

    const currentAfterSchedule = await request(httpServer())
      .get('/api/v1/subscription/current')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(currentAfterSchedule.body.data.plan.code).toBe('CLINIC_PRO');
    expect(currentAfterSchedule.body.data.scheduled_plan_change?.plan_code).toBe('PETSHOP_STARTER');

    await request(httpServer())
      .delete('/api/v1/subscription/scheduled-change')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);

    const currentAfterCancelSchedule = await request(httpServer())
      .get('/api/v1/subscription/current')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(currentAfterCancelSchedule.body.data.scheduled_plan_change).toBeNull();

    // 3e. Uji Cabang Utama + Downgrade IMMEDIATE (multi-cabang -> Starter kuota 1):
    //     Cabang Utama tetap aktif, cabang non-utama otomatis dinonaktifkan, modul klinis otomatis terkunci!
    const br2Res = await request(httpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({ code: 'UTAMA2', name: 'Cabang Utama Baru', is_primary: true })
      .expect(201);
    const primaryBranchId = br2Res.body.data.id as string;
    expect(br2Res.body.data.is_primary).toBe(true);

    const br3Res = await request(httpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({ code: 'CAB3', name: 'Cabang Ketiga' })
      .expect(201);
    const branch3Id = br3Res.body.data.id as string;
    expect(br3Res.body.data.is_primary).toBe(false);

    const immediateDowngrade = await request(httpServer())
      .post('/api/v1/subscription/change-plan')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('Idempotency-Key', `downgrade-imm-${runSuffix}`)
      .send({ plan_code: 'PETSHOP_STARTER', mode: 'IMMEDIATE' })
      .expect(200);
    expect(immediateDowngrade.body.data.scheduled).toBe(false);
    expect(immediateDowngrade.body.data.plan_code).toBe('PETSHOP_STARTER');
    expect(immediateDowngrade.body.data.deactivated_branches.length).toBe(2);

    const branchesAfterDowngrade = await request(httpServer())
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    const branchRows = branchesAfterDowngrade.body.data as Array<{
      id: string;
      is_active: boolean;
      is_primary: boolean;
    }>;
    const activeAfter = branchRows.filter((b) => b.is_active);
    expect(activeAfter).toHaveLength(1);
    expect(activeAfter[0]?.id).toBe(primaryBranchId);
    expect(activeAfter[0]?.is_primary).toBe(true);

    // Modul klinis otomatis mati pada Starter
    const entAfterDowngrade = await request(httpServer())
      .get('/api/v1/subscription/entitlements')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    const clinicalEnt = (
      entAfterDowngrade.body.data as Array<{ feature_code: string; is_enabled: boolean }>
    ).find((e) => e.feature_code === 'module.clinical');
    expect(clinicalEnt?.is_enabled).toBe(false);

    // Endpoint mutasi Laboratorium (module.clinical) & RS Lanjutan (module.hospital) wajib 403 ENTITLEMENT_REQUIRED pada Starter
    const labBlocked = await request(httpServer())
      .post('/api/v1/laboratory/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', primaryBranchId)
      .send({})
      .expect(403);
    expect(labBlocked.body.error.sub_code).toBe('ENTITLEMENT_REQUIRED');

    const hospAdvBlocked = await request(httpServer())
      .post('/api/v1/hospital-advanced/blood-bank')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', primaryBranchId)
      .send({})
      .expect(403);
    expect(hospAdvBlocked.body.error.sub_code).toBe('ENTITLEMENT_REQUIRED');

    // Mengaktifkan kembali cabang non-utama melebihi kuota Starter (1) wajib ditolak 403 ENTITLEMENT_REQUIRED
    const blockedReactivate = await request(httpServer())
      .patch(`/api/v1/branches/${branch3Id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branch3Id)
      .send({ is_active: true })
      .expect(403);
    expect(blockedReactivate.body.error.sub_code).toBe('ENTITLEMENT_REQUIRED');

    // Mengaktifkan kembali cabang awal sambil menjadikannya utama saat kuota 1 penuh wajib ditolak 403
    const blockedPromote = await request(httpServer())
      .patch(`/api/v1/branches/${branchId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({ is_primary: true })
      .expect(403);
    expect(blockedPromote.body.error.sub_code).toBe('ENTITLEMENT_REQUIRED');

    // Upgrade kembali ke CLINIC_PRO via checkout + webhook -> modul klinis & kuota cabang terbuka otomatis!
    const reUpgradeCheckout = await request(httpServer())
      .post('/api/v1/subscription/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        plan_code: 'CLINIC_PRO',
        billing_interval: 'MONTHLY',
        payment_method: 'QRIS',
      })
      .expect(200);
    const reUpgradeRef = reUpgradeCheckout.body.data.payment_reference as string;
    const reUpgradeWh = JSON.stringify({
      event: 'payment.succeeded',
      reference: reUpgradeRef,
      merchant_ref: reUpgradeRef,
      status: 'PAID',
    });
    const reUpgradeSig = crypto.createHmac('sha256', secret).update(reUpgradeWh).digest('hex');
    await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${reUpgradeSig}`)
      .send(reUpgradeWh)
      .expect(200);

    // Setelah upgrade kembali ke CLINIC_PRO, cabang lama kini dapat diaktifkan kembali!
    await request(httpServer())
      .patch(`/api/v1/branches/${branchId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({ is_active: true, is_primary: true })
      .expect(200);

    // 3f. Uji endpoint riwayat invoice & kuitansi langganan SaaS (`GET /subscription/invoices`)
    const invoicesRes = await request(httpServer())
      .get('/api/v1/subscription/invoices')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    const invoiceItems = invoicesRes.body.data as Array<{
      invoice_number: string;
      status: string;
      proration_credit: string;
      amount: string;
    }>;
    expect(invoiceItems.length).toBeGreaterThanOrEqual(4);
    expect(invoiceItems.some((i) => i.status === 'SETTLEMENT')).toBe(true);
    expect(invoiceItems.some((i) => Number(i.proration_credit) > 0)).toBe(true);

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

    // 4b. Uji fitur dinamis M11: CMS publik, Wilayah Indonesia & Kota Aktif, Master Spesies,
    //     POS Dinamis, Katalog Event Webhook, Tipe Kamar Pet Hotel Kustom, Kategori COA Beban,
    //     serta proteksi Mitra Unggulan (tenant tidak bisa mengaktifkan is_featured sendiri)
    const cmsArticlesRes = await request(httpServer())
      .get('/api/v1/public/cms/articles')
      .expect(200);
    expect(Array.isArray(cmsArticlesRes.body.data)).toBe(true);
    expect(cmsArticlesRes.body.data.length).toBeGreaterThanOrEqual(6);

    const siteCfgRes = await request(httpServer())
      .get('/api/v1/public/cms/site-config')
      .expect(200);
    expect(siteCfgRes.body.data.site_profile.brand_name).toBeTruthy();
    expect(siteCfgRes.body.data.coolpay_enabled_methods.length).toBeGreaterThanOrEqual(1);
    expect(siteCfgRes.body.data.plans.length).toBeGreaterThanOrEqual(3);

    const indoProvRes = await request(httpServer())
      .get('/api/v1/public/regions/indonesia?level=provinces')
      .expect(200);
    expect(indoProvRes.body.data.items).toContain('DKI Jakarta');

    const pubSpeciesRes = await request(httpServer()).get('/api/v1/public/species').expect(200);
    expect(pubSpeciesRes.body.data.some((s: { code: string }) => s.code === 'CAT')).toBe(true);

    // Tenant mencoba mengaktifkan is_featured sendiri -> harus tetap false (eksklusif Pemilik SaaS)
    const storeProfileRes = await request(httpServer())
      .put('/api/v1/ecommerce/store-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({
        is_listed: true,
        accepts_online_booking: true,
        accepts_ecommerce: true,
        supported_couriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'PAXEL'],
        is_featured: true,
        featured_tagline: 'Coba Aktifkan Gratis',
      })
      .expect(200);
    expect(storeProfileRes.body.data.is_featured).toBe(false);
    expect(storeProfileRes.body.data.supported_couriers).toContain('PAXEL');

    // POS checkout options dinamis: cabang belum pasang CoolPay & belum unggah QRIS statis -> tidak ada QRIS
    const posOptRes = await request(httpServer())
      .get('/api/v1/sales/checkout-options')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .expect(200);
    expect(posOptRes.body.data.has_dynamic_qris).toBe(false);
    expect(posOptRes.body.data.has_static_qris).toBe(false);
    expect(
      posOptRes.body.data.payment_methods.some(
        (m: { payment_method: string }) => m.payment_method === 'QRIS',
      ),
    ).toBe(false);

    // Katalog event webhook dari backend
    const whCatalogRes = await request(httpServer())
      .get('/api/v1/webhook-endpoints/event-catalog')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .expect(200);
    expect(whCatalogRes.body.data.some((e: { code: string }) => e.code === 'invoice.issued')).toBe(
      true,
    );

    // Tipe kamar Pet Hotel kustom
    const createTierRes = await request(httpServer())
      .post('/api/v1/boarding/room-tiers')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .send({ name: 'Kitten Nursery', default_daily_rate: '225000' })
      .expect(201);
    expect(createTierRes.body.data.code).toBe('KITTEN_NURSERY');

    const listTiersRes = await request(httpServer())
      .get('/api/v1/boarding/room-tiers')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .expect(200);
    expect(listTiersRes.body.data.some((t: { code: string }) => t.code === 'KITTEN_NURSERY')).toBe(
      true,
    );

    // Kategori biaya operasional COA beban
    const expCatRes = await request(httpServer())
      .get('/api/v1/expenses/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Organization-Id', orgId)
      .set('X-Branch-Id', branchId)
      .expect(200);
    expect(expCatRes.body.data.items.length).toBeGreaterThanOrEqual(4);

    // 5. Uji pengingat otomatis H-3 & H-1 (idempoten) serta siklus hidup langganan (ACTIVE -> PAST_DUE -> SUSPENDED)
    const workers = app!.get(QueueWorkersService);
    const pool2 = ownerDbPool();
    try {
      // H-3 reminder (2 hari sebelum habis) -> terkirim 1x lalu idempoten 0x saat diulang
      await pool2.query(
        `UPDATE subscriptions SET current_period_end = NOW() + INTERVAL '2 days' WHERE organization_id = $1`,
        [orgId],
      );
      const remH3First = await workers.processSubscriptionLifecycle(orgId);
      expect(remH3First.reminders_sent).toBe(1);
      const remH3Repeat = await workers.processSubscriptionLifecycle(orgId);
      expect(remH3Repeat.reminders_sent).toBe(0);

      // H-1 reminder (12 jam sebelum habis) -> terkirim 1x untuk milestone H-1
      await pool2.query(
        `UPDATE subscriptions SET current_period_end = NOW() + INTERVAL '12 hours' WHERE organization_id = $1`,
        [orgId],
      );
      const remH1 = await workers.processSubscriptionLifecycle(orgId);
      expect(remH1.reminders_sent).toBe(1);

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
