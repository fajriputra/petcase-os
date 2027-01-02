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

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00]);

describe('Milestone M3 — Klinis Veteriner: SOAP, Finalisasi Idempoten, Pembekuan Berkas & Amandemen (ADR-0005)', () => {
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
    headObject: jest
      .fn()
      .mockResolvedValue({ contentLength: PNG_HEAD.length, contentType: 'image/png' }),
    readObjectHeadBytes: jest.fn().mockResolvedValue(PNG_HEAD),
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
    const email = `m3-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);

    const pool = ownerDbPool();
    let accessToken: string;
    try {
      ({ accessToken } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Drh ${tag}`,
      }));
    } finally {
      await pool.end();
    }
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Klinik M3 ${tag} ${runSuffix}`,
        slug: `klinik-m3-${tag}-${runSuffix}`,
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
    if (app) await app.close();
    if (createdOrgIds.length > 0 || createdEmails.length > 0) {
      const pool = ownerDbPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL session_replication_role = 'replica'`);
        for (const orgId of createdOrgIds) {
          await client.query(`DELETE FROM medical_access_logs WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM discharge_summaries WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM referrals WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM consent_signatures WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM consents WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM vaccination_records WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM medical_amendments WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM procedure_executions WHERE organization_id = $1`, [
            orgId,
          ]);
          await client.query(`DELETE FROM treatment_plan_items WHERE organization_id = $1`, [
            orgId,
          ]);
          await client.query(`DELETE FROM treatment_plans WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM encounter_diagnoses WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM diagnosis_catalog WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM observations WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM file_assets WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM encounters WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM pet_owners WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM pets WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM customers WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM document_sequences WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM idempotency_records WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM outbox_events WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM audit_logs WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM organization_entitlements WHERE organization_id = $1`, [
            orgId,
          ]);
          await client.query(`DELETE FROM subscriptions WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM membership_roles WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM membership_branches WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM role_permissions WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM roles WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM memberships WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM branch_holidays WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM branch_operating_hours WHERE organization_id = $1`, [
            orgId,
          ]);
          await client.query(`DELETE FROM branches WHERE organization_id = $1`, [orgId]);
          await client.query(`DELETE FROM organization_localizations WHERE organization_id = $1`, [
            orgId,
          ]);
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

  it('menegakkan siklus SOAP, finalisasi idempoten, penguncian berkas, blokir mutasi/void pasca-finalisasi, amandemen & isolasi tenant', async () => {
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

    // Siapkan customer + pet + diagnosis katalog
    const custRes = await request(httpServer())
      .post('/api/v1/customers')
      .set(headersA)
      .send({ full_name: 'Pemilik Klinis M3', phone: '08111112222' })
      .expect(201);
    const customerId = custRes.body.data.id as string;

    const speciesRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set(headersA)
      .expect(200);
    const cat = speciesRes.body.data.find((s: { code: string }) => s.code === 'CAT');

    const petRes = await request(httpServer())
      .post('/api/v1/pets')
      .set(headersA)
      .send({ primary_customer_id: customerId, species_id: cat.id, name: 'Boba' })
      .expect(201);
    const petId = petRes.body.data.id as string;

    const diagCatRes = await request(httpServer())
      .post('/api/v1/catalogs/diagnoses')
      .set(headersA)
      .send({
        code_system: 'LOCAL',
        code: `GASTRITIS_${runSuffix.toUpperCase()}`,
        display_name: 'Gastritis Akut',
      })
      .expect(201);
    const diagnosisId = diagCatRes.body.data.id as string;

    // 1. Buat Encounter & perbarui draf SOAP
    const encRes = await request(httpServer())
      .post('/api/v1/encounters')
      .set(headersA)
      .send({ pet_id: petId, chief_complaint: 'Muntah 3 kali sejak pagi' })
      .expect(201);
    const encId = encRes.body.data.id as string;
    expect(encRes.body.data.status).toBe('DRAFT');
    expect(encRes.body.data.version).toBe(1);

    // Stale version -> 409 STALE_VERSION
    const staleDraft = await request(httpServer())
      .patch(`/api/v1/encounters/${encId}/draft`)
      .set(headersA)
      .send({ version: 5, subjective: 'Harus ditolak' })
      .expect(409);
    expect(staleDraft.body.error.sub_code).toBe('STALE_VERSION');

    const draftRes = await request(httpServer())
      .patch(`/api/v1/encounters/${encId}/draft`)
      .set(headersA)
      .send({
        version: 1,
        subjective: 'Nafsu makan turun, muntah cairan kuning.',
        objective: 'Suhu 39.2 C, mukosa agak kering.',
        assessment: 'Suspek gastritis akut.',
        plan: 'Terapi cairan subkutan & anti-emetik.',
      })
      .expect(200);
    expect(draftRes.body.data.status).toBe('IN_PROGRESS');
    expect(draftRes.body.data.version).toBe(2);

    // Tambah observasi, diagnosis, rencana perawatan (NUMERIC exact), & prosedur
    await request(httpServer())
      .post(`/api/v1/encounters/${encId}/observations`)
      .set(headersA)
      .send({
        code: 'TEMP_C',
        display_name: 'Suhu Rektal',
        value: '39.2',
        unit: 'C',
      })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/encounters/${encId}/diagnoses`)
      .set(headersA)
      .send({ diagnosis_id: diagnosisId, certainty: 'WORKING', is_primary: true })
      .expect(201);

    const tpRes = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/treatment-plans`)
      .set(headersA)
      .send({
        title: 'Rencana Terapi Gastritis',
        items: [
          { description: 'Injeksi anti-emetik', quantity: '1', estimated_price: '85000.0000' },
          { description: 'Cairan RL subkutan', quantity: '2', estimated_price: '45000.0000' },
        ],
      })
      .expect(201);
    expect(tpRes.body.data.estimated_total).toBe('175000.0000');

    await request(httpServer())
      .post(`/api/v1/encounters/${encId}/procedures`)
      .set(headersA)
      .send({ code: 'INJ_SC', name: 'Injeksi Subkutan' })
      .expect(201);

    // Lampirkan FileAsset ke Encounter sebelum finalisasi
    const upUrlRes = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set(headersA)
      .send({
        owner_resource_type: 'ENCOUNTER',
        owner_resource_id: encId,
        original_file_name: 'xray-boba.png',
        declared_mime_type: 'image/png',
        size_bytes: PNG_HEAD.length,
      })
      .expect(201);
    const fileId = upUrlRes.body.data.file_asset_id as string;
    await request(httpServer()).post(`/api/v1/files/${fileId}/confirm`).set(headersA).expect(200);

    // Ajukan tinjauan (IN_PROGRESS -> PENDING_REVIEW)
    const revRes = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/submit-review`)
      .set(headersA)
      .send({ version: 2 })
      .expect(200);
    expect(revRes.body.data.status).toBe('PENDING_REVIEW');
    expect(revRes.body.data.version).toBe(3);

    // 2. Finalisasi tanpa attestation -> 422 ATTESTATION_REQUIRED
    const noAttest = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/finalize`)
      .set({ ...headersA, 'Idempotency-Key': `fin-bad-${runSuffix}` })
      .send({ version: 3, attestation: false })
      .expect(422);
    expect(noAttest.body.error.sub_code).toBe('ATTESTATION_REQUIRED');

    // Finalisasi sah dengan Idempotency-Key
    const finKey = `fin-ok-${runSuffix}`;
    const finRes = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/finalize`)
      .set({ ...headersA, 'Idempotency-Key': finKey })
      .send({ version: 3, attestation: true, finalization_note: 'Diperiksa langsung oleh dokter' })
      .expect(200);
    expect(finRes.body.data.status).toBe('FINALIZED');
    expect(finRes.body.data.attestation_confirmed).toBe(true);
    expect(finRes.body.data.attachments[0].is_locked_by_finalized_record).toBe(true);

    // Replay idempotensi aman (mengembalikan 200 tanpa 409 STALE_VERSION palsu!)
    const finReplay = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/finalize`)
      .set({ ...headersA, 'Idempotency-Key': finKey })
      .send({ version: 3, attestation: true, finalization_note: 'Diperiksa langsung oleh dokter' })
      .expect(200);
    expect(finReplay.body.data.status).toBe('FINALIZED');

    // 3. Pembekuan penuh pasca-finalisasi (ADR-0005 & ADR-0007)
    const editAfterFin = await request(httpServer())
      .patch(`/api/v1/encounters/${encId}/draft`)
      .set(headersA)
      .send({ version: 4, plan: 'Ubah diam-diam' })
      .expect(422);
    expect(editAfterFin.body.error.sub_code).toBe('ENCOUNTER_FINALIZED');

    const voidAfterFin = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/void`)
      .set(headersA)
      .send({ version: 4, void_reason: 'Coba void setelah final' })
      .expect(422);
    expect(voidAfterFin.body.error.sub_code).toBe('VOID_NOT_ALLOWED_POST_FINALIZATION');

    const delLockedFile = await request(httpServer())
      .delete(`/api/v1/files/${fileId}`)
      .set(headersA)
      .expect(422);
    expect(delLockedFile.body.error.sub_code).toBe('FINALIZED_FILE_LOCKED');

    const uploadAfterFin = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set(headersA)
      .send({
        owner_resource_type: 'ENCOUNTER',
        owner_resource_id: encId,
        original_file_name: 'late.png',
        declared_mime_type: 'image/png',
        size_bytes: 120,
      })
      .expect(422);
    expect(uploadAfterFin.body.error.sub_code).toBe('ENCOUNTER_FINALIZED');

    // 4. Amandemen Medis append-only + Idempotency-Key
    const amendKey = `amend-${runSuffix}`;
    const amendRes = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/amendments`)
      .set({ ...headersA, 'Idempotency-Key': amendKey })
      .send({
        amendment_type: 'ADDENDUM',
        target_section: 'PLAN',
        amended_content: 'Tambahan diet gastrointestinal basah selama 5 hari.',
        reason: 'Hasil lab feses selesai sore hari',
      })
      .expect(201);
    const amendId = amendRes.body.data.id as string;
    expect(amendRes.body.data.previous_value_snapshot).toEqual({
      plan: 'Terapi cairan subkutan & anti-emetik.',
    });

    // Replay amandemen tidak menggandakan baris
    const amendReplay = await request(httpServer())
      .post(`/api/v1/encounters/${encId}/amendments`)
      .set({ ...headersA, 'Idempotency-Key': amendKey })
      .send({
        amendment_type: 'ADDENDUM',
        target_section: 'PLAN',
        amended_content: 'Tambahan diet gastrointestinal basah selama 5 hari.',
        reason: 'Hasil lab feses selesai sore hari',
      })
      .expect(201);
    expect(amendReplay.body.data.id).toBe(amendId);

    const encFinalDetail = await request(httpServer())
      .get(`/api/v1/encounters/${encId}`)
      .set(headersA)
      .expect(200);
    expect(encFinalDetail.body.data.status).toBe('AMENDED');
    expect(encFinalDetail.body.data.amendments).toHaveLength(1);

    // 5. Vaksinasi, Persetujuan Medis (+ Tanda Tangan), Rujukan, Ringkasan Pulang
    await request(httpServer())
      .post('/api/v1/vaccinations')
      .set(headersA)
      .send({
        pet_id: petId,
        encounter_id: encId,
        vaccine_name: 'Tricat Trio',
        batch_number: 'LOT-2026-A1',
        next_due_date: '2027-12-20',
      })
      .expect(201);

    const consentRes = await request(httpServer())
      .post('/api/v1/consents')
      .set(headersA)
      .send({
        pet_id: petId,
        customer_id: customerId,
        encounter_id: encId,
        title: 'Persetujuan Terapi Cairan',
        rendered_content:
          'Saya menyetujui tindakan medis terapi cairan untuk hewan peliharaan saya.',
      })
      .expect(201);
    const signedConsent = await request(httpServer())
      .post(`/api/v1/consents/${consentRes.body.data.id}/sign`)
      .set(headersA)
      .send({
        signer_name: 'Pemilik Klinis M3',
        signer_role: 'OWNER',
        signature_method: 'DIGITAL_DRAW',
        signature_payload: 'svg-stroke-data-demo',
      })
      .expect(200);
    expect(signedConsent.body.data.status).toBe('SIGNED');
    expect(signedConsent.body.data.signatures).toHaveLength(1);

    await request(httpServer())
      .post('/api/v1/referrals')
      .set(headersA)
      .send({
        pet_id: petId,
        encounter_id: encId,
        referred_to_name: 'Drh. Spesialis Penyakit Dalam',
        referred_to_clinic: 'RSH Rujukan Nasional',
        reason: 'Evaluasi USG abdomen lanjutan',
        clinical_summary: 'Gastritis akut berulang dengan respon parsial.',
      })
      .expect(201);

    await request(httpServer())
      .post('/api/v1/discharge-summaries')
      .set(headersA)
      .send({
        pet_id: petId,
        encounter_id: encId,
        diagnosis_summary: 'Gastritis Akut',
        home_care_instructions: 'Berikan pakan lembut porsi kecil 4x sehari, pantau muntah.',
        follow_up_date: '2026-12-23',
      })
      .expect(201);

    // 6. Isolasi lintas tenant -> 404 anti-enumerasi
    await request(httpServer()).get(`/api/v1/encounters/${encId}`).set(headersB).expect(404);
  }, 25000);
});
