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
import { StorageService } from '../src/storage/storage.service';
import { registerVerifiedBearerUser } from './helpers/auth-test.helper';

describe('Milestone M5 — POS, Sesi Kas, Keuangan, Anti-Double-Billing, QRIS Webhook, Promo & Loyalitas (ADR-0006)', () => {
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

  async function bootstrapOrg(tag: string) {
    const email = `m5-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);
    const pool = ownerDbPool();
    let accessToken: string;
    try {
      ({ accessToken } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Kasir ${tag}`,
      }));
    } finally {
      await pool.end();
    }
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Petshop M5 ${tag} ${runSuffix}`,
        slug: `petshop-m5-${tag}-${runSuffix}`,
        business_type: 'MIXED',
        default_branch_name: `Cabang Utama ${tag}`,
      })
      .expect(201);
    const orgId = orgRes.body.data.organization.id as string;
    const branchId = orgRes.body.data.default_branch.id as string;
    createdOrgIds.push(orgId);
    return { accessToken, orgId, branchId };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue(storageStub)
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
    if (app) await app.close();
    if (createdOrgIds.length > 0 || createdEmails.length > 0) {
      const pool = ownerDbPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL session_replication_role = 'replica'`);
        const tables = [
          'payment_webhook_events',
          'loyalty_point_ledgers',
          'loyalty_programs',
          'voucher_redemptions',
          'promo_vouchers',
          'expenses',
          'refunds',
          'credit_note_lines',
          'credit_notes',
          'payment_allocations',
          'payments',
          'sale_lines',
          'sales',
          'invoice_lines',
          'invoices',
          'cash_movements',
          'cash_sessions',
          'stock_movements',
          'stock_balances',
          'product_variants',
          'products',
          'warehouses',
          'customers',
          'document_sequences',
          'idempotency_records',
          'outbox_events',
          'audit_logs',
          'organization_entitlements',
          'subscriptions',
          'membership_roles',
          'membership_branches',
          'role_permissions',
          'roles',
          'memberships',
          'branch_holidays',
          'branch_operating_hours',
          'branches',
          'organization_localizations',
        ];
        for (const orgId of createdOrgIds) {
          for (const t of tables) {
            await client.query(`DELETE FROM "${t}" WHERE organization_id = $1`, [orgId]);
          }
          await client.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
        }
        if (createdEmails.length > 0) {
          await client.query(
            `DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))`,
            [createdEmails],
          );
          await client.query(
            `DELETE FROM audit_logs WHERE actor_user_id IN (SELECT id FROM users WHERE email = ANY($1))`,
            [createdEmails],
          );
          await client.query(`DELETE FROM users WHERE email = ANY($1)`, [createdEmails]);
        }
        await client.query('COMMIT');
      } catch {
        await client.query('ROLLBACK');
      } finally {
        client.release();
        await pool.end();
      }
    }
  });

  it('menegakkan CashSession, POS Checkout + Voucher + Loyalitas, Anti-Double-Billing + Void Release, QRIS Webhook HMAC + Deduplikasi & Refund', async () => {
    const orgA = await bootstrapOrg('a');
    const orgB = await bootstrapOrg('b');
    const headersA = {
      Authorization: `Bearer ${orgA.accessToken}`,
      'X-Organization-Id': orgA.orgId,
      'X-Branch-Id': orgA.branchId,
    };
    const headersB = {
      Authorization: `Bearer ${orgB.accessToken}`,
      'X-Organization-Id': orgB.orgId,
      'X-Branch-Id': orgB.branchId,
    };

    // Siapkan pelanggan, produk, gudang, stok awal, voucher, & program loyalitas
    const custRes = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({ full_name: 'Pelanggan POS M5' })
      .expect(201);
    const customerId = custRes.body.data.id as string;

    const prodRes = await request(httpServer())
      .post('/api/v1/products')
      .set(headersA)
      .send({
        sku: `FOOD-${runSuffix.toUpperCase()}`,
        name: 'Pakan Kucing Premium 1kg',
        kind: 'RETAIL',
        variants: [
          {
            sku: `FOOD-${runSuffix.toUpperCase()}-1KG`,
            name: 'Kemasan 1kg',
            base_unit: 'PCS',
            sell_price: '100000.0000',
          },
        ],
      })
      .expect(201);
    const variantId = prodRes.body.data.variants[0].id as string;

    const whRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(headersA)
      .send({
        code: `TOKO-${runSuffix.toUpperCase()}`,
        name: 'Rak Toko Utama',
        warehouse_type: 'GENERAL',
      })
      .expect(201);
    const warehouseId = whRes.body.data.id as string;

    await request(httpServer())
      .post('/api/v1/inventory/adjustments')
      .set({ ...headersA, 'Idempotency-Key': `open-stk-${runSuffix}` })
      .send({
        warehouse_id: warehouseId,
        product_variant_id: variantId,
        movement_type: 'OPENING',
        quantity_delta: '20',
        reason: 'Stok awal toko',
      })
      .expect(201);

    await request(httpServer())
      .post('/api/v1/promos/vouchers')
      .set(headersA)
      .send({
        code: `HEMAT10-${runSuffix.toUpperCase()}`,
        name: 'Diskon 10%',
        discount_type: 'PERCENTAGE',
        discount_value: '10.0000',
        usage_limit_total: 5,
        starts_at: '2026-01-01T00:00:00.000Z',
        ends_at: '2028-01-01T00:00:00.000Z',
      })
      .expect(201);

    await request(httpServer())
      .put('/api/v1/loyalty/program')
      .set(headersA)
      .send({
        name: 'PetCare Rewards',
        points_per_currency_unit: '1',
        currency_unit_amount: '10000.0000',
        point_redemption_value: '1000.0000',
      })
      .expect(200);

    // 1. POS tunai tanpa CashSession OPEN -> 422 CASH_SESSION_REQUIRED
    const noCashRes = await request(httpServer())
      .post('/api/v1/sales/complete')
      .set({ ...headersA, 'Idempotency-Key': `pos-nocash-${runSuffix}` })
      .send({
        warehouse_id: warehouseId,
        customer_id: customerId,
        payment_method: 'CASH',
        lines: [{ product_variant_id: variantId, quantity: '2' }],
      })
      .expect(422);
    expect(noCashRes.body.error.sub_code).toBe('CASH_SESSION_REQUIRED');

    // 2. Buka CashSession -> POS Checkout (2 x 100.000 = 200.000 - 10% = 180.000) -> 18 poin loyalitas!
    const sessRes = await request(httpServer())
      .post('/api/v1/cash-sessions/open')
      .set(headersA)
      .send({ opening_balance: '500000.0000' })
      .expect(201);
    const sessionId = sessRes.body.data.id as string;

    const saleRes = await request(httpServer())
      .post('/api/v1/sales/complete')
      .set({ ...headersA, 'Idempotency-Key': `pos-ok-${runSuffix}` })
      .send({
        warehouse_id: warehouseId,
        customer_id: customerId,
        payment_method: 'CASH',
        voucher_code: `HEMAT10-${runSuffix.toUpperCase()}`,
        lines: [{ product_variant_id: variantId, quantity: '2' }],
      })
      .expect(201);
    expect(saleRes.body.data.subtotal).toBe('200000.0000');
    expect(saleRes.body.data.discount_total).toBe('20000.0000');
    expect(saleRes.body.data.grand_total).toBe('180000.0000');

    // Cek poin loyalitas = 18, redeem 5 -> sisa 13, coba redeem 50 -> 422 INSUFFICIENT_LOYALTY_POINTS
    const loyRes = await request(httpServer())
      .get(`/api/v1/customers/${customerId}/loyalty`)
      .set(headersA)
      .expect(200);
    expect(loyRes.body.data.balance).toBe(18);

    const redRes = await request(httpServer())
      .post(`/api/v1/customers/${customerId}/loyalty/redeem`)
      .set(headersA)
      .send({ points: 5, notes: 'Tukar diskon snack' })
      .expect(200);
    expect(redRes.body.data.balance_after).toBe(13);

    const overRed = await request(httpServer())
      .post(`/api/v1/customers/${customerId}/loyalty/redeem`)
      .set(headersA)
      .send({ points: 50 })
      .expect(422);
    expect(overRed.body.error.sub_code).toBe('INSUFFICIENT_LOYALTY_POINTS');

    // 3. Anti-Double-Billing (DBR-04) & Void pelepasan klaim
    const billableSourceId = crypto.randomUUID();
    const inv1Res = await request(httpServer())
      .post('/api/v1/invoices')
      .set(headersA)
      .send({
        customer_id: customerId,
        lines: [
          {
            description: 'Tindakan Medis X',
            quantity: '1',
            unit_price: '150000.0000',
            source_type: 'PROCEDURE',
            source_id: billableSourceId,
          },
        ],
      })
      .expect(201);
    const inv1Id = inv1Res.body.data.id as string;

    // Penagihan ganda item yang sama -> 409 DOUBLE_BILLING_CONFLICT
    const dupInv = await request(httpServer())
      .post('/api/v1/invoices')
      .set(headersA)
      .send({
        customer_id: customerId,
        lines: [
          {
            description: 'Tindakan Medis X (Ganda)',
            quantity: '1',
            unit_price: '150000.0000',
            source_type: 'PROCEDURE',
            source_id: billableSourceId,
          },
        ],
      })
      .expect(409);
    expect(dupInv.body.error.sub_code).toBe('DOUBLE_BILLING_CONFLICT');

    // Void Invoice 1 -> klaim dilepas -> Invoice 2 dengan source_id yang sama BERHASIL!
    await request(httpServer())
      .post(`/api/v1/invoices/${inv1Id}/void`)
      .set({ ...headersA, 'Idempotency-Key': `void-inv1-${runSuffix}` })
      .send({ version: 1, void_reason: 'Salah nominal item' })
      .expect(200);

    const inv2Res = await request(httpServer())
      .post('/api/v1/invoices')
      .set(headersA)
      .send({
        customer_id: customerId,
        lines: [
          {
            description: 'Tindakan Medis X (Revisi)',
            quantity: '1',
            unit_price: '150000.0000',
            source_type: 'PROCEDURE',
            source_id: billableSourceId,
          },
        ],
      })
      .expect(201);
    const inv2Id = inv2Res.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/invoices/${inv2Id}/issue`)
      .set({ ...headersA, 'Idempotency-Key': `iss-inv2-${runSuffix}` })
      .send({ version: 1 })
      .expect(200);

    // 4. Pembayaran QRIS Dinamis (PENDING) + Webhook HMAC + Replay Deduplikasi
    const qrisPayRes = await request(httpServer())
      .post('/api/v1/payments')
      .set({ ...headersA, 'Idempotency-Key': `qris-${runSuffix}` })
      .send({
        payment_method: 'QRIS',
        qris_mode: 'DYNAMIC',
        amount: '150000.0000',
        allocations: [{ invoice_id: inv2Id, amount: '150000.0000' }],
      })
      .expect(201);
    const qrisPayId = qrisPayRes.body.data.id as string;
    const providerRef = qrisPayRes.body.data.provider_ref as string;
    expect(qrisPayRes.body.data.status).toBe('PENDING');
    expect(qrisPayRes.body.data.qr_string).toContain(providerRef);

    const webhookPayload = JSON.stringify({
      event_id: `evt-${runSuffix}`,
      event_type: 'payment.settled',
      provider_ref: providerRef,
      status: 'SUCCEEDED',
    });
    const validSig = crypto
      .createHmac('sha256', WEBHOOK_DEFAULT_SECRET)
      .update(webhookPayload)
      .digest('hex');

    // Signature invalid -> 401
    await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', 'sha256=deadbeef')
      .send(webhookPayload)
      .expect(401);

    // Signature valid -> PROCESSED
    const whOk = await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${validSig}`)
      .send(webhookPayload)
      .expect(200);
    expect(whOk.body.data.status).toBe('PROCESSED');

    // Replay event yang sama -> IGNORED_DUPLICATE
    const whDup = await request(httpServer())
      .post('/api/v1/webhooks/payments/coolpay')
      .set('Content-Type', 'application/json')
      .set('X-CoolPay-Signature', `sha256=${validSig}`)
      .send(webhookPayload)
      .expect(200);
    expect(whDup.body.data.status).toBe('IGNORED_DUPLICATE');

    // Invoice 2 sekarang PAID & tidak boleh di-void (422 INVOICE_HAS_ACTIVE_PAYMENTS)
    const inv2Paid = await request(httpServer())
      .get(`/api/v1/invoices/${inv2Id}`)
      .set(headersA)
      .expect(200);
    expect(inv2Paid.body.data.status).toBe('PAID');

    const voidPaid = await request(httpServer())
      .post(`/api/v1/invoices/${inv2Id}/void`)
      .set({ ...headersA, 'Idempotency-Key': `void-paid-${runSuffix}` })
      .send({ version: inv2Paid.body.data.version, void_reason: 'Coba void lunas' })
      .expect(422);
    expect(voidPaid.body.error.sub_code).toBe('INVOICE_HAS_ACTIVE_PAYMENTS');

    // Refund sebagian (50.000) berhasil, refund lebih besar dari sisa (120.000) -> 422 REFUND_EXCEEDS_PAYMENT
    await request(httpServer())
      .post(`/api/v1/payments/${qrisPayId}/refunds`)
      .set({ ...headersA, 'Idempotency-Key': `ref1-${runSuffix}` })
      .send({ amount: '50000.0000', reason: 'Koreksi biaya tindakan' })
      .expect(201);

    const overRef = await request(httpServer())
      .post(`/api/v1/payments/${qrisPayId}/refunds`)
      .set({ ...headersA, 'Idempotency-Key': `ref2-${runSuffix}` })
      .send({ amount: '120000.0000', reason: 'Melebihi pembayaran' })
      .expect(422);
    expect(overRef.body.error.sub_code).toBe('REFUND_EXCEEDS_PAYMENT');

    // 5. Tutup sesi kas: modal 500.000 + POS tunai 180.000 = expected 680.000
    const closedSess = await request(httpServer())
      .post(`/api/v1/cash-sessions/${sessionId}/close`)
      .set(headersA)
      .send({ version: 1, counted_close_amount: '680000.0000' })
      .expect(200);
    expect(closedSess.body.data.expected_close_amount).toBe('680000.0000');
    expect(closedSess.body.data.variance_amount).toBe('0.0000');

    // 6. Isolasi lintas tenant -> 404 anti-enumerasi
    await request(httpServer()).get(`/api/v1/invoices/${inv2Id}`).set(headersB).expect(404);
  });
});
