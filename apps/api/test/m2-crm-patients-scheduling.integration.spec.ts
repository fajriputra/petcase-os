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

describe('Milestone M2 — CRM Pelanggan, Pasien 360, Penjadwalan btree_gist & Antrean', () => {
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
    const email = `m2-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);

    const pool = ownerDbPool();
    let accessToken: string;
    try {
      ({ accessToken } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Owner ${tag}`,
      }));
    } finally {
      await pool.end();
    }
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Klinik M2 ${tag} ${runSuffix}`,
        slug: `klinik-m2-${tag}-${runSuffix}`,
        business_type: 'VETERINARY_CLINIC',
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
    if (app) {
      await app.close();
    }
    if (createdOrgIds.length > 0 || createdEmails.length > 0) {
      const pool = ownerDbPool();
      try {
        for (const orgId of createdOrgIds) {
          await pool.query(`DELETE FROM medical_access_logs WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM queue_tickets WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM booking_changes WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM appointment_resources WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM appointment_services WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM appointments WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM resources WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM services WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_photos WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_identifications WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_weight_records WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_conditions WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_allergies WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pet_owners WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM pets WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM notification_deliveries WHERE organization_id = $1`, [
            orgId,
          ]);
          await pool.query(`DELETE FROM customer_addresses WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM customer_contacts WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM customers WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM document_sequences WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM outbox_events WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM audit_logs WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM organization_entitlements WHERE organization_id = $1`, [
            orgId,
          ]);
          await pool.query(`DELETE FROM subscriptions WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM membership_roles WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM membership_branches WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM role_permissions WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM roles WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM memberships WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM branch_holidays WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM branch_operating_hours WHERE organization_id = $1`, [
            orgId,
          ]);
          await pool.query(`DELETE FROM branches WHERE organization_id = $1`, [orgId]);
          await pool.query(`DELETE FROM organization_localizations WHERE organization_id = $1`, [
            orgId,
          ]);
          await pool.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
        }
        if (createdEmails.length > 0) {
          await pool.query(
            `DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))`,
            [createdEmails],
          );
          await pool.query(
            `DELETE FROM audit_logs WHERE actor_user_id IN (SELECT id FROM users WHERE email = ANY($1))`,
            [createdEmails],
          );
          await pool.query(`DELETE FROM users WHERE email = ANY($1)`, [createdEmails]);
        }
      } finally {
        await pool.end();
      }
    }
  });

  it('menjalankan alur penuh M2: pelanggan, pasien 360, transfer pemilik, btree_gist conflict, antrean & isolasi lintas tenant', async () => {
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

    // 1. Buat 2 Pelanggan (otomatis kode CUST-YYYYMM-xxxx via DocumentSequence)
    const cust1Res = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({
        full_name: 'Siti Rahmawati',
        email: `siti-${runSuffix}@example.test`,
        phone: '081234567890',
        contacts: [{ type: 'WHATSAPP', value: '081234567890', is_primary: true }],
        addresses: [
          { label: 'HOME', line1: 'Jl. Melati No. 12', city: 'Jakarta Selatan', is_primary: true },
        ],
      })
      .expect(201);
    const cust1Id = cust1Res.body.data.id as string;
    expect(cust1Res.body.data.code).toMatch(/^CUST-\d{6}-\d{4}$/);

    const cust2Res = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({
        full_name: 'Budi Santoso',
        phone: '081299998888',
      })
      .expect(201);
    const cust2Id = cust2Res.body.data.id as string;

    // Pencarian trigram
    const searchRes = await request(httpServer())
      .get('/api/v1/customers?search=Rahmawati')
      .set(headersA)
      .expect(200);
    expect(searchRes.body.data.items.some((c: { id: string }) => c.id === cust1Id)).toBe(true);

    // Isolasi lintas tenant -> 404 anti-enumerasi
    await request(httpServer()).get(`/api/v1/customers/${cust1Id}`).set(headersB).expect(404);

    // 2. Ambil spesies dari katalog master & buat Pasien Hewan (atomik Pet + primary PetOwner)
    const speciesRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set(headersA)
      .expect(200);
    const speciesList = Array.isArray(speciesRes.body.data)
      ? speciesRes.body.data
      : speciesRes.body.data.items;
    const catSpecies = speciesList.find((s: { code: string }) => s.code === 'CAT');
    expect(catSpecies).toBeDefined();

    const petRes = await request(httpServer())
      .post('/api/v1/pets')
      .set(headersA)
      .send({
        primary_customer_id: cust1Id,
        species_id: catSpecies.id,
        name: 'Mochi',
        gender: 'FEMALE',
        is_neutered: true,
        birth_date: '2023-05-10',
        microchip_no: `MC-${runSuffix}-001`,
        color: 'Putih Oranye',
      })
      .expect(201);
    const petId = petRes.body.data.id as string;
    expect(petRes.body.data.primary_owner.customer_id).toBe(cust1Id);

    // Transfer pemilik utama berbasis effective-date (riwayat pemilik lama tetap tersimpan!)
    await request(httpServer())
      .post(`/api/v1/pets/${petId}/owners`)
      .set(headersA)
      .send({
        customer_id: cust2Id,
        relationship: 'OWNER',
        is_primary: true,
        transfer_reason: 'Adopsi ke keluarga baru',
      })
      .expect(201);

    const petDetailAfterTransfer = await request(httpServer())
      .get(`/api/v1/pets/${petId}`)
      .set(headersA)
      .expect(200);
    expect(petDetailAfterTransfer.body.data.primary_owner.customer_id).toBe(cust2Id);
    expect(petDetailAfterTransfer.body.data.owners).toHaveLength(2);
    const closedPrev = petDetailAfterTransfer.body.data.owners.find(
      (o: { customer_id: string }) => o.customer_id === cust1Id,
    );
    expect(closedPrev.valid_until).not.toBeNull();

    // Tambah alergi (wajib provenance), kondisi, berat badan (string desimal), & identifikasi
    await request(httpServer())
      .post(`/api/v1/pets/${petId}/allergies`)
      .set(headersA)
      .send({
        allergen_name: 'Amoxicillin',
        allergen_category: 'DRUG',
        severity: 'SEVERE',
        provenance: 'CLINICIAN_VERIFIED',
        reaction: 'Ruam & bengkak wajah',
      })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/pets/${petId}/conditions`)
      .set(headersA)
      .send({
        name: 'Dermatitis Atopik',
        is_chronic: true,
        provenance: 'CLINICIAN_VERIFIED',
      })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/pets/${petId}/weights`)
      .set(headersA)
      .send({
        weight_kg: '4.3500',
        provenance: 'CLINICIAN_VERIFIED',
      })
      .expect(201);

    // Cek timeline + verifikasi MedicalAccessLog tercatat di DB
    await request(httpServer()).get(`/api/v1/pets/${petId}/timeline`).set(headersA).expect(200);
    const pool = ownerDbPool();
    try {
      const malRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM medical_access_logs WHERE organization_id = $1 AND pet_id = $2`,
        [orgA.orgId, petId],
      );
      expect(malRes.rows[0].cnt).toBeGreaterThanOrEqual(1);
    } finally {
      await pool.end();
    }

    // Pseudonimisasi pelanggan 1 (PII dibersihkan, FK relasi tetap utuh)
    const pseudoRes = await request(httpServer())
      .post(`/api/v1/customers/${cust1Id}/pseudonymize`)
      .set(headersA)
      .send({ reason: 'Permintaan penghapusan data pribadi UU PDP' })
      .expect(200);
    expect(pseudoRes.body.data.is_pseudonymized).toBe(true);
    expect(pseudoRes.body.data.email).toBeNull();
    expect(pseudoRes.body.data.phone).toBeNull();

    // Isolasi lintas tenant untuk Pet -> 404
    await request(httpServer()).get(`/api/v1/pets/${petId}`).set(headersB).expect(404);

    // 3. Penjadwalan: siapkan Service & Resource di cabang aktif
    const svcRes = await request(httpServer())
      .post('/api/v1/catalogs/services')
      .set(headersA)
      .send({
        code: `KONSUL-${runSuffix.toUpperCase()}`,
        name: 'Konsultasi Dokter Hewan',
        category: 'CONSULTATION',
        duration_minutes: 30,
        default_price: '125000.0000',
      })
      .expect(201);
    const serviceId = svcRes.body.data.id as string;

    const resRes = await request(httpServer())
      .post('/api/v1/catalogs/resources')
      .set(headersA)
      .send({
        type: 'EXAM_ROOM',
        code: `POLI-1-${runSuffix.toUpperCase()}`,
        name: 'Ruang Periksa 1',
      })
      .expect(201);
    const resourceId = resRes.body.data.id as string;

    const slotStart = '2026-12-25T09:00:00.000Z';
    const slotEnd = '2026-12-25T09:30:00.000Z';

    const apptRes = await request(httpServer())
      .post('/api/v1/appointments')
      .set(headersA)
      .send({
        pet_id: petId,
        service_ids: [serviceId],
        resource_ids: [resourceId],
        starts_at: slotStart,
        ends_at: slotEnd,
        reason: 'Kontrol gatal kulit',
      })
      .expect(201);
    const apptId = apptRes.body.data.id as string;
    expect(apptRes.body.data.version).toBe(1);

    // Slot bentrok pada resource yang sama -> 409 BOOKING_CONFLICT (PostgreSQL btree_gist 23P01)
    const conflictRes = await request(httpServer())
      .post('/api/v1/appointments')
      .set(headersA)
      .send({
        pet_id: petId,
        service_ids: [serviceId],
        resource_ids: [resourceId],
        starts_at: '2026-12-25T09:15:00.000Z',
        ends_at: '2026-12-25T09:45:00.000Z',
        reason: 'Bentrok sengaja',
      })
      .expect(409);
    expect(conflictRes.body.error.sub_code).toBe('BOOKING_CONFLICT');

    // Stale version -> 409 STALE_VERSION
    const staleRes = await request(httpServer())
      .post(`/api/v1/appointments/${apptId}/confirm`)
      .set(headersA)
      .send({ version: 99 })
      .expect(409);
    expect(staleRes.body.error.sub_code).toBe('STALE_VERSION');

    // Confirm -> Check-in (otomatis buat tiket antrean) -> Complete
    const confRes = await request(httpServer())
      .post(`/api/v1/appointments/${apptId}/confirm`)
      .set(headersA)
      .send({ version: 1 })
      .expect(200);
    expect(confRes.body.data.status).toBe('CONFIRMED');
    expect(confRes.body.data.version).toBe(2);

    const checkInRes = await request(httpServer())
      .post(`/api/v1/appointments/${apptId}/check-in`)
      .set(headersA)
      .send({ version: 2, create_queue_ticket: true, service_type: 'CLINICAL' })
      .expect(200);
    expect(checkInRes.body.data.status).toBe('CHECKED_IN');
    expect(checkInRes.body.data.queue_ticket).not.toBeNull();
    const ticketId = checkInRes.body.data.queue_ticket.id as string;

    // Transisi tiket antrean: WAITING -> CALLED -> IN_SERVICE -> COMPLETED
    await request(httpServer()).post(`/api/v1/queues/${ticketId}/call`).set(headersA).expect(200);
    await request(httpServer()).post(`/api/v1/queues/${ticketId}/start`).set(headersA).expect(200);
    const doneTicket = await request(httpServer())
      .post(`/api/v1/queues/${ticketId}/complete`)
      .set(headersA)
      .expect(200);
    expect(doneTicket.body.data.status).toBe('COMPLETED');

    // Buat janji temu kedua, batalkan -> slot bebas lagi & bisa dipesan ulang!
    const appt2Res = await request(httpServer())
      .post('/api/v1/appointments')
      .set(headersA)
      .send({
        pet_id: petId,
        service_ids: [serviceId],
        resource_ids: [resourceId],
        starts_at: '2026-12-25T10:00:00.000Z',
        ends_at: '2026-12-25T10:30:00.000Z',
      })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/appointments/${appt2Res.body.data.id}/cancel`)
      .set(headersA)
      .send({ version: 1, cancel_reason: 'Pemilik berhalangan hadir' })
      .expect(200);

    // Slot 10:00-10:30 kini bisa dipesan kembali karena AppointmentResource.is_active = false
    await request(httpServer())
      .post('/api/v1/appointments')
      .set(headersA)
      .send({
        pet_id: petId,
        service_ids: [serviceId],
        resource_ids: [resourceId],
        starts_at: '2026-12-25T10:00:00.000Z',
        ends_at: '2026-12-25T10:30:00.000Z',
      })
      .expect(201);

    // Isolasi lintas tenant untuk Appointment -> 404
    await request(httpServer()).get(`/api/v1/appointments/${apptId}`).set(headersB).expect(404);
  });
});
