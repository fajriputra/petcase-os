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

describe('Milestone M6 — Grooming, Boarding, Rawat Inap, IGD & Bedah 8-Langkah', () => {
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
    const email = `m6-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);
    const pool = ownerDbPool();
    let accessToken: string;
    let userId: string;
    try {
      ({ accessToken, userId } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Dokter ${tag}`,
      }));
    } finally {
      await pool.end();
    }

    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `RSH M6 ${tag} ${runSuffix}`,
        slug: `rsh-m6-${tag}-${runSuffix}`,
        business_type: 'ANIMAL_HOSPITAL',
        default_branch_name: `Cabang Utama ${tag}`,
      })
      .expect(201);

    const orgId = orgRes.body.data.organization.id as string;
    const branchId = orgRes.body.data.default_branch.id as string;
    createdOrgIds.push(orgId);
    return { accessToken, userId, orgId, branchId };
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
    if (app) {
      await app.close();
    }
    const pool = ownerDbPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL session_replication_role = 'replica'`);
      if (createdOrgIds.length > 0) {
        const tenantTables = [
          'surgery_material_usages',
          'recovery_records',
          'surgical_notes',
          'anesthesia_observations',
          'anesthesia_records',
          'surgery_checklists',
          'surgery_team_members',
          'surgeries',
          'triage_assessments',
          'emergency_cases',
          'fluid_therapy_records',
          'feeding_schedules',
          'handovers',
          'doctor_rounds',
          'nursing_notes',
          'patient_monitorings',
          'bed_assignments',
          'admissions',
          'beds',
          'rooms',
          'wards',
          'boarding_daily_logs',
          'boarding_stays',
          'boarding_reservations',
          'boarding_facility_rooms',
          'grooming_checklists',
          'grooming_bookings',
          'stock_movements',
          'stock_balances',
          'product_variants',
          'products',
          'warehouses',
          'services',
          'pet_owners',
          'pets',
          'customers',
          'document_sequences',
          'medical_access_logs',
          'outbox_events',
          'idempotency_records',
          'audit_logs',
          'subscriptions',
          'role_permissions',
          'membership_roles',
          'membership_branches',
          'memberships',
          'roles',
          'branches',
          'organization_localizations',
        ];
        for (const t of tenantTables) {
          await client.query(`DELETE FROM "${t}" WHERE organization_id = ANY($1::uuid[])`, [
            createdOrgIds,
          ]);
        }
        await client.query(`DELETE FROM "organizations" WHERE id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
      }
      if (createdEmails.length > 0) {
        await client.query(
          `DELETE FROM "user_sessions" WHERE user_id IN (SELECT id FROM "users" WHERE email = ANY($1::text[]))`,
          [createdEmails],
        );
        await client.query(
          `DELETE FROM "audit_logs" WHERE actor_user_id IN (SELECT id FROM "users" WHERE email = ANY($1::text[]))`,
          [createdEmails],
        );
        await client.query(`DELETE FROM "users" WHERE email = ANY($1::text[])`, [createdEmails]);
      }
      await client.query('COMMIT');
    } finally {
      client.release();
      await pool.end();
    }
  });

  it('menjalankan Grooming, Boarding 409 BOARDING_ROOM_OCCUPIED, Hospital 409 BED_ALREADY_OCCUPIED + transfer + discharge outcome, Surgery 8-langkah + 422 SURGERY_PREOP_GATE_UNMET + material stock deduction + atomic freeze + isolasi RLS lintas tenant', async () => {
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

    // Siapkan Pelanggan, 2 Hewan, Layanan Grooming, Gudang & Produk Material Bedah
    const spRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set(headersA)
      .expect(200);
    const speciesId = spRes.body.data[0].id as string;

    const custRes = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({ full_name: 'Pemilik M6', phone: '081200060001' })
      .expect(201);
    const customerId = custRes.body.data.id as string;

    const pet1Res = await request(httpServer())
      .post('/api/v1/pets')
      .set(headersA)
      .send({ name: 'Milo', species_id: speciesId, primary_customer_id: customerId })
      .expect(201);
    const pet1Id = pet1Res.body.data.id as string;

    const pet2Res = await request(httpServer())
      .post('/api/v1/pets')
      .set(headersA)
      .send({ name: 'Neko', species_id: speciesId, primary_customer_id: customerId })
      .expect(201);
    const pet2Id = pet2Res.body.data.id as string;

    const svcRes = await request(httpServer())
      .post('/api/v1/catalogs/services')
      .set(headersA)
      .send({
        code: `GRM-${runSuffix.toUpperCase()}`,
        name: 'Full Grooming Anti Jamur',
        category: 'GROOMING',
        default_price: '125000.0000',
        duration_minutes: 60,
      })
      .expect(201);
    const serviceId = svcRes.body.data.id as string;

    // -------------------------------------------------------------------------
    // 1. GROOMING WORKFLOW
    // -------------------------------------------------------------------------
    const now = Date.now();
    const grmRes = await request(httpServer())
      .post('/api/v1/grooming-bookings')
      .set(headersA)
      .send({
        customer_id: customerId,
        pet_id: pet1Id,
        service_id: serviceId,
        scheduled_starts_at: new Date(now + 3600_000).toISOString(),
        scheduled_ends_at: new Date(now + 7200_000).toISOString(),
        intake_condition_note: 'Bulu agak kusut di telinga',
      })
      .expect(201);
    const groomingId = grmRes.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/grooming-bookings/${groomingId}/checklists`)
      .set(headersA)
      .send({ phase: 'INTAKE', items_json: { ears_checked: true, skin_ok: true } })
      .expect(201);

    const grmCheckIn = await request(httpServer())
      .post(`/api/v1/grooming-bookings/${groomingId}/status`)
      .set(headersA)
      .send({ status: 'CHECKED_IN', version: 1 })
      .expect(201);
    expect(grmCheckIn.body.data.status).toBe('CHECKED_IN');

    // Cross-tenant isolation check on Grooming
    await request(httpServer())
      .get(`/api/v1/grooming-bookings/${groomingId}`)
      .set(headersB)
      .expect(404);

    // -------------------------------------------------------------------------
    // 2. BOARDING WORKFLOW + 409 BOARDING_ROOM_OCCUPIED
    // -------------------------------------------------------------------------
    const bRoomRes = await request(httpServer())
      .post('/api/v1/boarding-rooms')
      .set(headersA)
      .send({
        code: `VIP-${runSuffix}`,
        name: 'Cat Condo VIP 1',
        room_tier: 'CAT_CONDO',
        daily_rate: '180000',
      })
      .expect(201);
    const bRoomId = bRoomRes.body.data.id as string;

    const bRes1 = await request(httpServer())
      .post('/api/v1/boarding-reservations')
      .set(headersA)
      .send({
        customer_id: customerId,
        pet_id: pet1Id,
        planned_check_in: new Date(now).toISOString(),
        planned_check_out: new Date(now + 86400_000 * 2).toISOString(),
      })
      .expect(201);
    const bRes1Id = bRes1.body.data.id as string;

    const bRes2 = await request(httpServer())
      .post('/api/v1/boarding-reservations')
      .set(headersA)
      .send({
        customer_id: customerId,
        pet_id: pet2Id,
        planned_check_in: new Date(now).toISOString(),
        planned_check_out: new Date(now + 86400_000 * 2).toISOString(),
      })
      .expect(201);
    const bRes2Id = bRes2.body.data.id as string;

    const stay1 = await request(httpServer())
      .post(`/api/v1/boarding-reservations/${bRes1Id}/check-in`)
      .set(headersA)
      .send({ version: 1, boarding_facility_room_id: bRoomId })
      .expect(201);
    const stay1Id = stay1.body.data.id as string;

    // Check-in reservasi #2 ke kamar yang sama harus ditolak 409 BOARDING_ROOM_OCCUPIED
    const conflictBoard = await request(httpServer())
      .post(`/api/v1/boarding-reservations/${bRes2Id}/check-in`)
      .set(headersA)
      .send({ version: 1, boarding_facility_room_id: bRoomId })
      .expect(409);
    expect(conflictBoard.body.error.sub_code).toBe('BOARDING_ROOM_OCCUPIED');

    await request(httpServer())
      .post(`/api/v1/boarding-stays/${stay1Id}/daily-logs`)
      .set(headersA)
      .send({ appetite_notes: 'Makan lahap 2x', activity_notes: 'Aktif bermain' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/boarding-stays/${stay1Id}/check-out`)
      .set(headersA)
      .expect(201);

    // Setelah check-out, kamar bebas untuk reservasi #2
    await request(httpServer())
      .post(`/api/v1/boarding-reservations/${bRes2Id}/check-in`)
      .set(headersA)
      .send({ version: 1, boarding_facility_room_id: bRoomId })
      .expect(201);

    // -------------------------------------------------------------------------
    // 3. HOSPITALIZATION, BED CONCURRENCY, TRANSFER, DISCHARGE OUTCOME & IGD
    // -------------------------------------------------------------------------
    const wardRes = await request(httpServer())
      .post('/api/v1/wards')
      .set(headersA)
      .send({ code: `ICU-${runSuffix}`, name: 'Bangsal ICU', is_isolation: false })
      .expect(201);
    const wardId = wardRes.body.data.id as string;

    const roomRes = await request(httpServer())
      .post(`/api/v1/wards/${wardId}/rooms`)
      .set(headersA)
      .send({ code: 'R1', name: 'Ruang ICU 1' })
      .expect(201);
    const roomId = roomRes.body.data.id as string;

    const bed1Res = await request(httpServer())
      .post(`/api/v1/rooms/${roomId}/beds`)
      .set(headersA)
      .send({ code: 'B1', daily_rate: '250000' })
      .expect(201);
    const bed1Id = bed1Res.body.data.id as string;

    const bed2Res = await request(httpServer())
      .post(`/api/v1/rooms/${roomId}/beds`)
      .set(headersA)
      .send({ code: 'B2', daily_rate: '250000' })
      .expect(201);
    const bed2Id = bed2Res.body.data.id as string;

    const adm1Res = await request(httpServer())
      .post('/api/v1/admissions')
      .set(headersA)
      .send({
        pet_id: pet1Id,
        acuity_level: 'SERIOUS',
        bed_id: bed1Id,
        reason: 'Observasi pasca trauma',
      })
      .expect(201);
    const adm1Id = adm1Res.body.data.id as string;

    // Admisi #2 ke bed1 yang masih terisi wajib 409 BED_ALREADY_OCCUPIED
    const bedConflict = await request(httpServer())
      .post('/api/v1/admissions')
      .set(headersA)
      .send({ pet_id: pet2Id, acuity_level: 'GUARDED', bed_id: bed1Id, reason: 'Dehidrasi' })
      .expect(409);
    expect(bedConflict.body.error.sub_code).toBe('BED_ALREADY_OCCUPIED');

    // Admisi #2 tanpa bed -> lalu transfer Admisi #1 dari B1 ke B2 secara atomik -> B1 tersedia untuk Admisi #2
    const adm2Res = await request(httpServer())
      .post('/api/v1/admissions')
      .set(headersA)
      .send({ pet_id: pet2Id, acuity_level: 'GUARDED', reason: 'Dehidrasi' })
      .expect(201);
    const adm2Id = adm2Res.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/admissions/${adm1Id}/bed-assignments`)
      .set(headersA)
      .send({ bed_id: bed2Id, transfer_reason: 'Pindah dekat monitor oksigen' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/admissions/${adm2Id}/bed-assignments`)
      .set(headersA)
      .send({ bed_id: bed1Id })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/admissions/${adm1Id}/monitorings`)
      .set(headersA)
      .send({ observation_code: 'TEMP', numeric_value: '38.6', unit: 'C' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/admissions/${adm1Id}/nursing-notes`)
      .set(headersA)
      .send({ content: 'Infus RL berjalan lancar' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/admissions/${adm1Id}/handovers`)
      .set(headersA)
      .send({ summary: 'Shift pagi ke siang stabil', pending_tasks: 'Cek suhu pukul 14:00' })
      .expect(201);

    // Discharge dengan outcome_status = TRANSFERRED
    const dischRes = await request(httpServer())
      .post(`/api/v1/admissions/${adm1Id}/discharge`)
      .set(headersA)
      .send({ version: 1, outcome_status: 'TRANSFERRED' })
      .expect(201);
    expect(dischRes.body.data.status).toBe('TRANSFERRED');

    // Verifikasi OutboxEvent patient.discharged membawa outcome_status = TRANSFERRED
    const pool = ownerDbPool();
    try {
      const outboxRes = await pool.query<{ payload: { outcome_status?: string } }>(
        `SELECT payload FROM outbox_events WHERE organization_id = $1 AND event_type = 'patient.discharged' AND aggregate_id = $2`,
        [orgA.orgId, adm1Id],
      );
      expect(outboxRes.rows[0]?.payload.outcome_status).toBe('TRANSFERRED');
    } finally {
      await pool.end();
    }

    // Emergency + Triage
    const ecRes = await request(httpServer())
      .post('/api/v1/emergency-cases')
      .set(headersA)
      .send({ pet_id: pet2Id, chief_complaint: 'Sesak napas akut', acuity_level: 'CRITICAL' })
      .expect(201);
    await request(httpServer())
      .post(`/api/v1/emergency-cases/${ecRes.body.data.id}/triages`)
      .set(headersA)
      .send({ acuity_level: 'SERIOUS', notes: 'Oksigenasi membaik' })
      .expect(201);

    // Cross-tenant isolation on Admission
    await request(httpServer()).get(`/api/v1/admissions/${adm1Id}`).set(headersB).expect(404);

    // -------------------------------------------------------------------------
    // 4. SURGERY 8-STEP + PRE-OP GATE + MATERIAL STOCK DEDUCTION + ATOMIC FREEZE
    // -------------------------------------------------------------------------
    const whRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(headersA)
      .send({
        code: `OK-${runSuffix.toUpperCase()}`,
        name: 'Gudang Kamar Operasi',
        warehouse_type: 'GENERAL',
        branch_id: orgA.branchId,
      })
      .expect(201);
    const warehouseId = whRes.body.data.id as string;

    const prodRes = await request(httpServer())
      .post('/api/v1/products')
      .set(headersA)
      .send({
        sku: `SUT-${runSuffix.toUpperCase()}`,
        name: 'Benang Jahit Absorbable 3-0',
        kind: 'CONSUMABLE',
        variants: [
          {
            sku: `SUT-${runSuffix.toUpperCase()}-1`,
            name: 'Pack 1pcs',
            base_unit: 'PCS',
            sell_price: '45000.0000',
          },
        ],
      })
      .expect(201);
    const variantId = prodRes.body.data.variants[0].id as string;

    // Opening stock 10 pcs
    await request(httpServer())
      .post('/api/v1/inventory/adjustments')
      .set({ ...headersA, 'Idempotency-Key': `m6-open-${runSuffix}` })
      .send({
        warehouse_id: warehouseId,
        product_variant_id: variantId,
        movement_type: 'OPENING',
        quantity_delta: '10',
        unit_cost: '25000',
        reason: 'Stok awal kamar operasi',
      })
      .expect(201);

    const surgRes = await request(httpServer())
      .post('/api/v1/surgeries')
      .set(headersA)
      .send({ pet_id: pet1Id, procedure_name: 'Laparotomi Eksploratif' })
      .expect(201);
    const surgeryId = surgRes.body.data.id as string;

    // Coba start TANPA pre-op checklist / signed consent -> wajib 422 SURGERY_PREOP_GATE_UNMET
    const preOpFail = await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/start`)
      .set(headersA)
      .send({ version: 1 })
      .expect(422);
    expect(preOpFail.body.error.sub_code).toBe('SURGERY_PREOP_GATE_UNMET');

    // Tetapkan tim & lengkapi PRE_OP checklist
    await request(httpServer())
      .put(`/api/v1/surgeries/${surgeryId}/team`)
      .set(headersA)
      .send({ members: [{ user_id: orgA.userId, role_in_surgery: 'LEAD_SURGEON' }] })
      .expect(200);

    await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/checklists`)
      .set(headersA)
      .send({ phase: 'PRE_OP', items_json: { fasting_ok: true, instruments_sterile: true } })
      .expect(201);

    // PRE_OP naikkan version jadi 2; sekarang start berhasil!
    const startedRes = await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/start`)
      .set(headersA)
      .send({ version: 2 })
      .expect(201);
    expect(startedRes.body.data.status).toBe('IN_PROGRESS');

    const anesRes = await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/anesthesia`)
      .set(headersA)
      .send({ protocol_summary: 'Isoflurane inhalasi 1.5%' })
      .expect(201);
    const anesthesiaId = anesRes.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/anesthesia-records/${anesthesiaId}/observations`)
      .set(headersA)
      .send({ metric_code: 'SPO2', numeric_value: '99', unit: '%' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/notes`)
      .set(headersA)
      .send({
        findings: 'Tidak ada perforasi',
        procedure_steps: 'Eksplorasi & jahit lapis demi lapis',
      })
      .expect(201);

    // Pemakaian material bedah (2 pcs) -> kurangi stok via InventoryService secara idempoten
    await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/materials`)
      .set({ ...headersA, 'Idempotency-Key': `m6-mat-${runSuffix}` })
      .send({ warehouse_id: warehouseId, product_variant_id: variantId, quantity: '2' })
      .expect(201);

    const balRes = await request(httpServer())
      .get(`/api/v1/inventory/balances?warehouse_id=${warehouseId}&product_variant_id=${variantId}`)
      .set(headersA)
      .expect(200);
    const balItems = Array.isArray(balRes.body.data) ? balRes.body.data : balRes.body.data.items;
    expect(Number(balItems[0].quantity_on_hand)).toBe(8);

    await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/recovery`)
      .set(headersA)
      .send({ status_summary: 'Sadar penuh, ekstubasi lancar' })
      .expect(201);

    // Complete -> atomic freeze (version sekarang 4: 1->2 PRE_OP -> 3 IN_PROGRESS -> 4 RECOVERY)
    const compRes = await request(httpServer())
      .post(`/api/v1/surgeries/${surgeryId}/complete`)
      .set(headersA)
      .send({ version: 4 })
      .expect(201);
    expect(compRes.body.data.status).toBe('COMPLETED');
    expect(compRes.body.data.anesthesia_records[0].finalized_at).toBeTruthy();
    expect(compRes.body.data.surgical_notes[0].finalized_at).toBeTruthy();

    // Setelah frozen, observasi anestesi baru wajib ditolak 422 SURGERY_FROZEN
    const postFreeze = await request(httpServer())
      .post(`/api/v1/anesthesia-records/${anesthesiaId}/observations`)
      .set(headersA)
      .send({ metric_code: 'HR', numeric_value: '110', unit: 'bpm' })
      .expect(422);
    expect(postFreeze.body.error.sub_code).toBe('INVALID_STATE_TRANSITION');

    // Cross-tenant isolation on Surgery
    await request(httpServer()).get(`/api/v1/surgeries/${surgeryId}`).set(headersB).expect(404);
  });
});
