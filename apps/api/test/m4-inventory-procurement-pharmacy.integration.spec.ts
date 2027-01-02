import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApiApp } from '../src/create-app';
import { StorageService } from '../src/storage/storage.service';
import { registerVerifiedBearerUser } from './helpers/auth-test.helper';

describe('Milestone M4 — Inventaris, Opname Buta, Pengadaan GRN & Farmasi FEFO (ADR-0004)', () => {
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
    const email = `m4-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);
    const pool = ownerDbPool();
    let accessToken: string;
    try {
      ({ accessToken } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Apoteker ${tag}`,
      }));
    } finally {
      await pool.end();
    }
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Klinik M4 ${tag} ${runSuffix}`,
        slug: `klinik-m4-${tag}-${runSuffix}`,
        business_type: 'ANIMAL_HOSPITAL',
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
          'medical_access_logs',
          'medication_recalls',
          'controlled_medicine_logs',
          'medication_administrations',
          'dispensing_items',
          'dispensings',
          'prescription_items',
          'prescriptions',
          'drug_interaction_rules',
          'drug_profiles',
          'goods_receipt_lines',
          'goods_receipts',
          'purchase_order_lines',
          'purchase_orders',
          'suppliers',
          'stock_transfer_lines',
          'stock_transfers',
          'stock_count_lines',
          'stock_counts',
          'stock_movements',
          'stock_balances',
          'product_batches',
          'product_variants',
          'products',
          'warehouses',
          'encounters',
          'pet_owners',
          'pets',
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

  it('menjalankan alur penuh M4: PO->GRN->Batch, Blind Opname wire redaction, Transfer, FEFO Dispensing, blokir recall/expired/over-dispense & ControlledMedicineLog', async () => {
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

    // 1. Produk Obat + Varian + DrugProfile terkontrol + 2 Gudang
    const prodRes = await request(httpServer())
      .post('/api/v1/products')
      .set(headersA)
      .send({
        sku: `DRUG-${runSuffix.toUpperCase()}`,
        name: 'Tramadol Vet 50mg',
        kind: 'DRUG',
        track_batch: true,
        track_expiry: true,
        variants: [
          {
            sku: `DRUG-${runSuffix.toUpperCase()}-TAB`,
            name: 'Tablet 50mg',
            base_unit: 'TAB',
            sell_price: '12000.0000',
          },
        ],
      })
      .expect(201);
    const productId = prodRes.body.data.id as string;
    const variantId = prodRes.body.data.variants[0].id as string;

    await request(httpServer())
      .post('/api/v1/pharmacy/drug-profiles')
      .set(headersA)
      .send({
        product_id: productId,
        generic_name: 'Tramadol HCl',
        dosage_form: 'TABLET',
        is_prescription_required: true,
        is_controlled_substance: true,
        controlled_schedule_code: 'OOT-VET',
      })
      .expect(201);

    const whMainRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(headersA)
      .send({
        code: `APOTEK-${runSuffix.toUpperCase()}`,
        name: 'Gudang Farmasi Cabang',
        warehouse_type: 'PHARMACY',
      })
      .expect(201);
    const whMainId = whMainRes.body.data.id as string;

    const whWardRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(headersA)
      .send({
        code: `WARD-${runSuffix.toUpperCase()}`,
        name: 'Gudang Rawat Inap',
        warehouse_type: 'WARD_STOCK',
      })
      .expect(201);
    const whWardId = whWardRes.body.data.id as string;

    // 2. Pengadaan: Supplier -> PO -> Approve -> Receive 3 batch (valid, expired, untuk recall)
    const supRes = await request(httpServer())
      .post('/api/v1/suppliers')
      .set(headersA)
      .send({ code: `SUP-${runSuffix.toUpperCase()}`, name: 'PT Farma Veteriner' })
      .expect(201);
    const supplierId = supRes.body.data.id as string;

    const poRes = await request(httpServer())
      .post('/api/v1/purchase-orders')
      .set(headersA)
      .send({
        supplier_id: supplierId,
        lines: [{ product_variant_id: variantId, quantity_ordered: '100', unit_cost: '5000.0000' }],
      })
      .expect(201);
    const poId = poRes.body.data.id as string;
    const poLineId = poRes.body.data.lines[0].id as string;
    expect(poRes.body.data.total).toBe('500000.0000');

    await request(httpServer())
      .post(`/api/v1/purchase-orders/${poId}/approve`)
      .set(headersA)
      .send({ version: 1 })
      .expect(200);

    const grnRes = await request(httpServer())
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set({ ...headersA, 'Idempotency-Key': `grn-${runSuffix}` })
      .send({
        warehouse_id: whMainId,
        lines: [
          {
            purchase_order_line_id: poLineId,
            quantity_received: '50',
            batch_number: 'BATCH-VALID',
            expires_at: '2028-12-31',
          },
          {
            purchase_order_line_id: poLineId,
            quantity_received: '25',
            batch_number: 'BATCH-EXPIRED',
            expires_at: '2020-01-01',
          },
          {
            purchase_order_line_id: poLineId,
            quantity_received: '25',
            batch_number: 'BATCH-RECALL',
            expires_at: '2029-06-30',
          },
        ],
      })
      .expect(201);
    const batchValidId = grnRes.body.data.lines[0].product_batch_id as string;
    const batchExpiredId = grnRes.body.data.lines[1].product_batch_id as string;
    const batchRecallId = grnRes.body.data.lines[2].product_batch_id as string;

    // 3. Blind Stock Opname (AR-29): sembunyikan system_quantity & variance_quantity di wire saat IN_PROGRESS!
    const countRes = await request(httpServer())
      .post('/api/v1/stock-counts')
      .set(headersA)
      .send({ warehouse_id: whMainId, is_blind_count: true, notes: 'Opname buta bulanan' })
      .expect(201);
    const countId = countRes.body.data.id as string;
    expect(countRes.body.data.is_blind_count).toBe(true);
    expect(countRes.body.data.lines.length).toBe(3);
    expect(countRes.body.data.lines[0].system_quantity).toBeUndefined();
    expect(countRes.body.data.lines[0].variance_quantity).toBeUndefined();

    const validCountLine = countRes.body.data.lines.find(
      (l: { batch_id: string }) => l.batch_id === batchValidId,
    );
    const allCountLines = (countRes.body.data.lines as Array<{ id: string; batch_id: string }>).map(
      (l) =>
        l.id === validCountLine.id
          ? { line_id: l.id, counted_quantity: '48', reason: '2 tablet rusak' }
          : { line_id: l.id, counted_quantity: '10', reason: 'Sesuai fisik' },
    );
    await request(httpServer())
      .put(`/api/v1/stock-counts/${countId}/lines`)
      .set(headersA)
      .send({
        lines: allCountLines,
      })
      .expect(200);

    await request(httpServer())
      .post(`/api/v1/stock-counts/${countId}/submit`)
      .set(headersA)
      .send({ version: 1 })
      .expect(200);

    const approvedCount = await request(httpServer())
      .post(`/api/v1/stock-counts/${countId}/approve`)
      .set({ ...headersA, 'Idempotency-Key': `opn-app-${runSuffix}` })
      .send({ version: 2 })
      .expect(200);
    expect(approvedCount.body.data.status).toBe('APPROVED');
    const verifiedLine = approvedCount.body.data.lines.find(
      (l: { id: string }) => l.id === validCountLine.id,
    );
    expect(verifiedLine.system_quantity).toBe('50.000000');
    expect(verifiedLine.variance_quantity).toBe('-2.000000');

    // 4. Stock Transfer: kirim 10 tablet dari Apotek ke Rawat Inap
    const trfRes = await request(httpServer())
      .post('/api/v1/stock-transfers')
      .set(headersA)
      .send({
        source_warehouse_id: whMainId,
        destination_warehouse_id: whWardId,
        lines: [
          {
            product_variant_id: variantId,
            source_batch_id: batchValidId,
            quantity_requested: '10',
          },
        ],
      })
      .expect(201);
    const trfId = trfRes.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/stock-transfers/${trfId}/ship`)
      .set({ ...headersA, 'Idempotency-Key': `ship-${runSuffix}` })
      .send({ version: 1 })
      .expect(200);
    await request(httpServer())
      .post(`/api/v1/stock-transfers/${trfId}/receive`)
      .set({ ...headersA, 'Idempotency-Key': `recv-${runSuffix}` })
      .send({ version: 2 })
      .expect(200);

    // 5. Farmasi 3-Konsep: Customer + Pet + Encounter + Prescription -> Authorize -> Dispensing safety
    const custRes = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({ full_name: 'Pemilik Farmasi M4' })
      .expect(201);
    const speciesRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set(headersA)
      .expect(200);
    const dog = speciesRes.body.data.find((s: { code: string }) => s.code === 'DOG');
    const petRes = await request(httpServer())
      .post('/api/v1/pets')
      .set(headersA)
      .send({ primary_customer_id: custRes.body.data.id, species_id: dog.id, name: 'Rex' })
      .expect(201);
    const petId = petRes.body.data.id as string;
    const encRes = await request(httpServer())
      .post('/api/v1/encounters')
      .set(headersA)
      .send({ pet_id: petId, chief_complaint: 'Pasca operasi ortopedi' })
      .expect(201);

    const rxRes = await request(httpServer())
      .post('/api/v1/prescriptions')
      .set(headersA)
      .send({
        pet_id: petId,
        encounter_id: encRes.body.data.id,
        items: [
          {
            product_id: productId,
            product_variant_id: variantId,
            instructions: '2x1 tablet sesudah makan',
            quantity_prescribed: '6',
          },
        ],
      })
      .expect(201);
    const rxId = rxRes.body.data.id as string;
    const rxItemId = rxRes.body.data.items[0].id as string;

    await request(httpServer())
      .post(`/api/v1/prescriptions/${rxId}/review`)
      .set(headersA)
      .send({ version: 1 })
      .expect(200);

    // Terbitkan recall untuk BATCH-RECALL
    await request(httpServer())
      .post('/api/v1/pharmacy/recalls')
      .set(headersA)
      .send({
        product_variant_id: variantId,
        product_batch_id: batchRecallId,
        batch_number: 'BATCH-RECALL',
        recall_reason: 'Penarikan produsen mutu kemasan',
      })
      .expect(201);

    // Uji blokir BATCH_RECALLED
    const dispRecall = await request(httpServer())
      .post(`/api/v1/prescriptions/${rxId}/dispensings`)
      .set(headersA)
      .send({
        warehouse_id: whMainId,
        items: [
          {
            prescription_item_id: rxItemId,
            product_variant_id: variantId,
            product_batch_id: batchRecallId,
            quantity: '6',
          },
        ],
      })
      .expect(201);
    const recallConfirm = await request(httpServer())
      .post(`/api/v1/dispensings/${dispRecall.body.data.id}/confirm`)
      .set({ ...headersA, 'Idempotency-Key': `disp-rec-${runSuffix}` })
      .send({ version: 1 })
      .expect(422);
    expect(recallConfirm.body.error.sub_code).toBe('BATCH_RECALLED');

    // Uji blokir BATCH_EXPIRED
    const dispExp = await request(httpServer())
      .post(`/api/v1/prescriptions/${rxId}/dispensings`)
      .set(headersA)
      .send({
        warehouse_id: whMainId,
        items: [
          {
            prescription_item_id: rxItemId,
            product_variant_id: variantId,
            product_batch_id: batchExpiredId,
            quantity: '6',
          },
        ],
      })
      .expect(201);
    const expConfirm = await request(httpServer())
      .post(`/api/v1/dispensings/${dispExp.body.data.id}/confirm`)
      .set({ ...headersA, 'Idempotency-Key': `disp-exp-${runSuffix}` })
      .send({ version: 1 })
      .expect(422);
    expect(expConfirm.body.error.sub_code).toBe('BATCH_EXPIRED');

    // Uji blokir PRESCRIPTION_OVER_DISPENSE (minta 10 padahal diresepkan 6)
    const dispOver = await request(httpServer())
      .post(`/api/v1/prescriptions/${rxId}/dispensings`)
      .set(headersA)
      .send({
        warehouse_id: whMainId,
        items: [
          {
            prescription_item_id: rxItemId,
            product_variant_id: variantId,
            product_batch_id: batchValidId,
            quantity: '10',
          },
        ],
      })
      .expect(201);
    const overConfirm = await request(httpServer())
      .post(`/api/v1/dispensings/${dispOver.body.data.id}/confirm`)
      .set({ ...headersA, 'Idempotency-Key': `disp-over-${runSuffix}` })
      .send({ version: 1 })
      .expect(422);
    expect(overConfirm.body.error.sub_code).toBe('PRESCRIPTION_OVER_DISPENSE');

    // Dispensing valid: 6 tablet dari BATCH-VALID -> stok tersisa 50 - 2 (opname) - 10 (transfer) - 6 (dispensing) = 32
    const dispOk = await request(httpServer())
      .post(`/api/v1/prescriptions/${rxId}/dispensings`)
      .set(headersA)
      .send({
        warehouse_id: whMainId,
        items: [
          {
            prescription_item_id: rxItemId,
            product_variant_id: variantId,
            product_batch_id: batchValidId,
            quantity: '6',
          },
        ],
      })
      .expect(201);
    const confirmedDisp = await request(httpServer())
      .post(`/api/v1/dispensings/${dispOk.body.data.id}/confirm`)
      .set({ ...headersA, 'Idempotency-Key': `disp-ok-${runSuffix}` })
      .send({ version: 1 })
      .expect(200);
    expect(confirmedDisp.body.data.status).toBe('CONFIRMED');

    // Verifikasi ControlledMedicineLog otomatis tercatat dengan saldo akhir eksak 32.000000
    const ctrlLogs = await request(httpServer())
      .get('/api/v1/pharmacy/controlled-logs')
      .set(headersA)
      .expect(200);
    expect(ctrlLogs.body.data.items).toHaveLength(1);
    expect(ctrlLogs.body.data.items[0].balance_after).toBe('32.000000');

    // Isolasi lintas tenant -> 404 anti-enumerasi
    await request(httpServer()).get(`/api/v1/prescriptions/${rxId}`).set(headersB).expect(404);
    await request(httpServer()).get(`/api/v1/stock-counts/${countId}`).set(headersB).expect(404);
  }, 30000);
});
