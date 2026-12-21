import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OutboxService } from '../src/common/outbox/outbox.service';
import { generateTotpCode, signAccessJwt } from '../src/common/security/crypto.util';
import { configureApiApp } from '../src/create-app';
import { StorageService } from '../src/storage/storage.service';

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00]);
const SVG_HEAD = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

describe('Milestone M1B — FileStorage 3-Langkah, Outbox Relay, MasterCatalogs & Platform Break-Glass', () => {
  let app: INestApplication | undefined;
  let outboxService: OutboxService | undefined;
  const runSuffix = crypto.randomBytes(4).toString('hex');
  const createdOrgIds: string[] = [];
  const createdEmails: string[] = [];
  const mockedObjects = new Map<string, { bytes: Buffer }>();

  const queueStub = {
    add: jest.fn().mockResolvedValue({ id: 'mock-job' }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  const storageStub = {
    provider: 'MINIO_LOCAL',
    bucket: 'petcare-os-private',
    buildTenantObjectKey: (orgId: string, resource: string, id: string, ext: string) =>
      `org/${orgId}/${resource.toLowerCase()}/${id}.${ext}`,
    createPresignedPutUrl: jest
      .fn()
      .mockImplementation(async ({ objectKey }: { objectKey: string }) => {
        return `http://localhost:9000/petcare-os-private/${objectKey}?sig=put`;
      }),
    createPresignedGetUrl: jest
      .fn()
      .mockImplementation(async ({ objectKey }: { objectKey: string }) => {
        return `http://localhost:9000/petcare-os-private/${objectKey}?sig=get`;
      }),
    headObject: jest.fn().mockImplementation(async (objectKey: string) => {
      const obj = mockedObjects.get(objectKey);
      return obj ? { contentLength: obj.bytes.length, contentType: 'image/png' } : null;
    }),
    readObjectHeadBytes: jest.fn().mockImplementation(async (objectKey: string) => {
      return mockedObjects.get(objectKey)?.bytes ?? null;
    }),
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
    outboxService = app.get(OutboxService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const pool = ownerDbPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (createdOrgIds.length > 0) {
        await client.query(
          `DELETE FROM platform_admin_access_grants WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(
          `DELETE FROM medical_access_logs WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM outbox_events WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM resource_availabilities WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM resources WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM services WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM tax_rates WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM product_categories WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM units_of_measure WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM procedure_catalog WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(
          `DELETE FROM diagnosis_catalog WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(
          `DELETE FROM observation_types WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(
          `UPDATE branches SET static_qris_file_asset_id = NULL WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM file_assets WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM audit_logs WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM organization_entitlements WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM subscriptions WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM membership_roles WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM membership_branches WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM memberships WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM role_permissions WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM roles WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM branch_operating_hours WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM branches WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM organization_localizations WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
        await client.query(`DELETE FROM organizations WHERE id = ANY($1::uuid[])`, [createdOrgIds]);
      }
      if (createdEmails.length > 0) {
        const usersRes = await client.query<{ id: string }>(
          `SELECT id FROM users WHERE email = ANY($1::text[])`,
          [createdEmails],
        );
        const userIds = usersRes.rows.map((r) => r.id);
        if (userIds.length > 0) {
          await client.query(`DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])`, [
            userIds,
          ]);
          await client.query(`DELETE FROM mfa_factors WHERE user_id = ANY($1::uuid[])`, [userIds]);
          await client.query(`DELETE FROM user_sessions WHERE user_id = ANY($1::uuid[])`, [
            userIds,
          ]);
          await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
        }
      }
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  });

  it('menegakkan FileStorage 3-langkah, QRIS Statis, Outbox Relay, Katalog Master RLS & Platform Break-Glass MFA', async () => {
    const emailA = `m1b-a-${runSuffix}@petcare.test`;
    const emailB = `m1b-b-${runSuffix}@petcare.test`;
    const adminEmail = `m1b-admin-${runSuffix}@petcare.test`;
    createdEmails.push(emailA, emailB, adminEmail);

    // 1. Siapkan Org A dan Org B
    const regA = await request(httpServer())
      .post('/api/v1/auth/register')
      .send({
        email: emailA,
        password: 'PasswordKuat!123',
        full_name: 'Owner M1B A',
        transport: 'BEARER',
      })
      .expect(201);
    const accessA = regA.body.data.access_token as string;

    const regB = await request(httpServer())
      .post('/api/v1/auth/register')
      .send({
        email: emailB,
        password: 'PasswordKuat!123',
        full_name: 'Owner M1B B',
        transport: 'BEARER',
      })
      .expect(201);
    const accessB = regB.body.data.access_token as string;

    const orgARes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessA}`)
      .send({
        name: 'Klinik M1B A',
        slug: `m1b-a-${runSuffix}`,
        business_type: 'VETERINARY_CLINIC',
      })
      .expect(201);
    const orgAId = orgARes.body.data.organization.id as string;
    const branchAId = orgARes.body.data.default_branch.id as string;
    createdOrgIds.push(orgAId);

    const orgBRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessB}`)
      .send({
        name: 'Klinik M1B B',
        slug: `m1b-b-${runSuffix}`,
        business_type: 'PETSHOP',
      })
      .expect(201);
    const orgBId = orgBRes.body.data.organization.id as string;
    const branchBId = orgBRes.body.data.default_branch.id as string;
    createdOrgIds.push(orgBId);

    // 2. FileStorage 3-Langkah: tolak SVG berbahaya
    const unsafeMime = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        owner_resource_type: 'BRANCH',
        owner_resource_id: branchAId,
        original_file_name: 'evil.svg',
        declared_mime_type: 'image/svg+xml',
        size_bytes: 120,
      })
      .expect(422);
    expect(unsafeMime.body.error.sub_code).toBe('UNSUPPORTED_OR_UNSAFE_FILE');

    // Upload PNG valid + confirm -> READY + tautkan ke QRIS Statis cabang
    const upReq = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        owner_resource_type: 'BRANCH',
        owner_resource_id: branchAId,
        original_file_name: 'qris-utama.png',
        declared_mime_type: 'image/png',
        size_bytes: PNG_HEAD.length,
      })
      .expect(201);
    const fileAId = upReq.body.data.file_asset_id as string;
    mockedObjects.set(`org/${orgAId}/branch/${fileAId}.png`, { bytes: PNG_HEAD });

    const confirmRes = await request(httpServer())
      .post(`/api/v1/files/${fileAId}/confirm`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({})
      .expect(200);
    expect(confirmRes.body.data.upload_status).toBe('READY');
    expect(confirmRes.body.data.verified_mime_type).toBe('image/png');

    // Download URL sukses untuk Org A, tetapi 404 lintas-tenant untuk Org B
    await request(httpServer())
      .get(`/api/v1/files/${fileAId}/download-url`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .expect(200);

    await request(httpServer())
      .get(`/api/v1/files/${fileAId}/download-url`)
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .expect(404);

    // Tautkan QRIS Statis sukses di Org A; Org B tidak boleh menautkan file milik Org A (404)
    const qrisRes = await request(httpServer())
      .put(`/api/v1/branches/${branchAId}/static-qris`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchAId)
      .send({ file_asset_id: fileAId, merchant_name: 'Klinik M1B A Utama' })
      .expect(200);
    expect(qrisRes.body.data.static_qris_file_asset_id).toBe(fileAId);

    await request(httpServer())
      .put(`/api/v1/branches/${branchBId}/static-qris`)
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .set('X-Branch-Id', branchBId)
      .send({ file_asset_id: fileAId, merchant_name: 'Coba Curi QRIS' })
      .expect(404);

    // Spoofing magic-bytes (SVG menyamar sebagai PNG) wajib ditolak 422
    const spoofReq = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        owner_resource_type: 'BRANCH',
        owner_resource_id: branchAId,
        original_file_name: 'palsu.png',
        declared_mime_type: 'image/png',
        size_bytes: SVG_HEAD.length,
      })
      .expect(201);
    const spoofId = spoofReq.body.data.file_asset_id as string;
    mockedObjects.set(`org/${orgAId}/branch/${spoofId}.png`, { bytes: SVG_HEAD });

    const spoofConfirm = await request(httpServer())
      .post(`/api/v1/files/${spoofId}/confirm`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({})
      .expect(422);
    expect(spoofConfirm.body.error.sub_code).toBe('UNSUPPORTED_OR_UNSAFE_FILE');

    // Berkas terkunci finalisasi wajib ditolak 422 FINALIZED_FILE_LOCKED saat DELETE
    const pool = ownerDbPool();
    try {
      await pool.query(
        `UPDATE file_assets SET is_locked_by_finalized_record = true WHERE id = $1`,
        [fileAId],
      );
    } finally {
      await pool.end();
    }
    const lockedDel = await request(httpServer())
      .delete(`/api/v1/files/${fileAId}`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .expect(422);
    expect(lockedDel.body.error.sub_code).toBe('FINALIZED_FILE_LOCKED');

    // 3. Outbox Relay: event `file.uploaded` tersalurkan ke BullMQ queue stub
    const relayRes = await outboxService!.relayPendingBatch(20);
    expect(relayRes.published).toBeGreaterThanOrEqual(1);
    expect(queueStub.add).toHaveBeenCalled();

    // 4. Master Catalogs: Global, Hibrida, Tenant & Isolasi Lintas-Tenant
    const speciesRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .expect(200);
    expect(speciesRes.body.data.length).toBeGreaterThanOrEqual(8);

    const svcRes = await request(httpServer())
      .post('/api/v1/catalogs/services')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        code: 'KONSUL-01',
        name: 'Konsultasi Umum',
        category: 'CONSULTATION',
        duration_minutes: 30,
        default_price: '125000.00',
      })
      .expect(201);
    const serviceAId = svcRes.body.data.id as string;

    await request(httpServer())
      .post('/api/v1/catalogs/tax-rates')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        code: 'PPN_11',
        name: 'PPN 11%',
        rate_percent: '11.00',
        effective_from: '2026-01-01',
      })
      .expect(201);

    const resCreated = await request(httpServer())
      .post('/api/v1/catalogs/resources')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchAId)
      .send({ type: 'EXAM_ROOM', code: 'POLI-1', name: 'Ruang Periksa 1' })
      .expect(201);
    const resourceAId = resCreated.body.data.id as string;

    await request(httpServer())
      .put(`/api/v1/resources/${resourceAId}/availability`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchAId)
      .send({
        slots: [{ day_of_week: 1, start_time: '08:00', end_time: '17:00', is_available: true }],
      })
      .expect(200);

    // Org B tidak boleh melihat atau mengubah layanan milik Org A
    const orgBServices = await request(httpServer())
      .get('/api/v1/catalogs/services')
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .expect(200);
    expect(orgBServices.body.data).toHaveLength(0);

    await request(httpServer())
      .patch(`/api/v1/catalogs/services/${serviceAId}`)
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .send({ name: 'Serangan Lintas Tenant' })
      .expect(404);

    // 5. Platform Admin Break-Glass + MFA Wajib
    // Staf tenant ditolak mengakses permukaan platform
    await request(httpServer())
      .get('/api/v1/platform/access-grants')
      .set('Authorization', `Bearer ${accessA}`)
      .expect(403);

    // Buat akun PLATFORM_ADMIN
    const regAdmin = await request(httpServer())
      .post('/api/v1/auth/register')
      .send({
        email: adminEmail,
        password: 'PasswordAdmin!123',
        full_name: 'Operator Platform',
        transport: 'BEARER',
      })
      .expect(201);
    const adminUserId = regAdmin.body.data.user.id as string;

    const adminPool = ownerDbPool();
    try {
      await adminPool.query(
        `UPDATE users SET principal_type = 'PLATFORM_ADMIN', email_verified_at = NOW() WHERE id = $1`,
        [adminUserId],
      );
    } finally {
      await adminPool.end();
    }

    // Login tanpa MFA -> ditolak 403 MFA_REQUIRED pada /platform/*
    const adminLoginNoMfa = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'PasswordAdmin!123', transport: 'BEARER' })
      .expect(200);
    const adminTokenNoMfa = adminLoginNoMfa.body.data.access_token as string;

    const noMfaRes = await request(httpServer())
      .get('/api/v1/platform/access-grants')
      .set('Authorization', `Bearer ${adminTokenNoMfa}`)
      .expect(403);
    expect(noMfaRes.body.error.sub_code).toBe('MFA_REQUIRED');

    // Daftarkan & konfirmasi MFA lalu terbitkan sesi MFA aktif
    const enrollRes = await request(httpServer())
      .post('/api/v1/me/mfa/enroll')
      .set('Authorization', `Bearer ${adminTokenNoMfa}`)
      .expect(201);
    const totpSecret = enrollRes.body.data.secret as string;
    const totpCode = generateTotpCode(totpSecret);

    await request(httpServer())
      .post('/api/v1/me/mfa/confirm')
      .set('Authorization', `Bearer ${adminTokenNoMfa}`)
      .send({ code: totpCode })
      .expect(200);

    const adminLoginStep1 = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'PasswordAdmin!123', transport: 'BEARER' })
      .expect(200);
    expect(adminLoginStep1.body.data.mfa_required).toBe(true);

    const adminMfaVerify = await request(httpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({
        mfa_challenge_token: adminLoginStep1.body.data.mfa_challenge_token,
        code: generateTotpCode(totpSecret),
        transport: 'BEARER',
      })
      .expect(200);
    const adminMfaToken = adminMfaVerify.body.data.access_token as string;
    expect(adminMfaToken).toBeTruthy();

    // Tanpa grant aktif -> 403 PLATFORM_GRANT_REQUIRED
    const noGrantRes = await request(httpServer())
      .get(`/api/v1/platform/organizations/${orgAId}/diagnostics`)
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(403);
    expect(noGrantRes.body.error.sub_code).toBe('PLATFORM_GRANT_REQUIRED');

    // Buat grant METADATA_ONLY -> diagnostik 200, permintaan klinis 403 CLINICAL_CONTENT_REDACTED
    const grantRes = await request(httpServer())
      .post('/api/v1/platform/access-grants')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .send({
        organization_id: orgAId,
        scope: 'METADATA_ONLY',
        reason: 'Investigasi status outbox sesuai tiket dukungan.',
        ticket_ref: 'SUP-M1B-001',
        duration_hours: 2,
      })
      .expect(201);
    const grantId = grantRes.body.data.id as string;

    const diagRes = await request(httpServer())
      .get(`/api/v1/platform/organizations/${orgAId}/diagnostics`)
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    expect(diagRes.body.data.organization.id).toBe(orgAId);
    expect(diagRes.body.data.counts.active_branches).toBe(1);

    const clinicalBlocked = await request(httpServer())
      .get(`/api/v1/platform/organizations/${orgAId}/diagnostics?include_clinical=true`)
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(403);
    expect(clinicalBlocked.body.error.sub_code).toBe('CLINICAL_CONTENT_REDACTED');

    // Cabut grant -> akses diagnostik kembali ditolak 403 PLATFORM_GRANT_REQUIRED
    await request(httpServer())
      .post(`/api/v1/platform/access-grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .send({})
      .expect(200);

    const afterRevoke = await request(httpServer())
      .get(`/api/v1/platform/organizations/${orgAId}/diagnostics`)
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(403);
    expect(afterRevoke.body.error.sub_code).toBe('PLATFORM_GRANT_REQUIRED');

    // Supaya import signAccessJwt tidak unused bila tidak dipakai
    expect(typeof signAccessJwt).toBe('function');
  });
});
