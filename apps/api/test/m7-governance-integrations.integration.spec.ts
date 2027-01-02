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

describe('Milestone M7 — Tata Kelola, Kredensial AES-256-GCM, WA Gateway & Webhook Anti-SSRF (ADR-0013)', () => {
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
    const email = `m7-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);
    const pool = ownerDbPool();
    let accessToken: string;
    try {
      ({ accessToken } = await registerVerifiedBearerUser(httpServer(), pool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Admin ${tag}`,
      }));
    } finally {
      await pool.end();
    }
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `RSH M7 ${tag} ${runSuffix}`,
        slug: `rsh-m7-${tag}-${runSuffix}`,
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
    const pool = ownerDbPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL session_replication_role = 'replica'`);
      if (createdOrgIds.length > 0) {
        const tenantTables = [
          'webhook_deliveries',
          'webhook_endpoints',
          'notification_deliveries',
          'notification_templates',
          'tenant_whatsapp_channels',
          'integration_credentials',
          'corrective_actions',
          'clinical_incidents',
          'clinical_protocol_versions',
          'clinical_protocols',
          'approval_actions',
          'approval_requests',
          'approval_steps',
          'approval_workflows',
          'stock_count_lines',
          'stock_counts',
          'warehouses',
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

  it('menegakkan enkripsi AES-256-GCM (tanpa bocor plaintext), WA 422 WHATSAPP_CHANNEL_DISCONNECTED, templat anti-SOAP, webhook 422 WEBHOOK_URL_BLOCKED_SSRF, persetujuan 2-langkah, protokol, insiden & isolasi tenant', async () => {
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

    // -------------------------------------------------------------------------
    // 1. KREDENSIAL TERENKRIPSI AES-256-GCM
    // -------------------------------------------------------------------------
    const rawSecret = `sk_live_super_secret_${runSuffix}`;
    const credRes = await request(httpServer())
      .post('/api/v1/integrations/credentials')
      .set(headersA)
      .send({
        provider: 'COOLPAY',
        label: 'CoolPay Utama',
        config: { api_key: rawSecret, webhook_secret: `cp_test_whsec_${runSuffix}` },
      })
      .expect(201);
    const credId = credRes.body.data.id as string;
    expect(JSON.stringify(credRes.body)).not.toContain(rawSecret);
    expect(credRes.body.data.has_encrypted_secret).toBe(true);

    const listCredRes = await request(httpServer())
      .get('/api/v1/integrations/credentials')
      .set(headersA)
      .expect(200);
    expect(JSON.stringify(listCredRes.body)).not.toContain(rawSecret);

    // Pastikan ciphertext di DB terenkripsi AES-256-GCM (prefix v1:) dan bebas plaintext
    const pool = ownerDbPool();
    try {
      const dbCred = await pool.query<{ encrypted_config: string }>(
        `SELECT encrypted_config FROM integration_credentials WHERE id = $1`,
        [credId],
      );
      expect(dbCred.rows[0]?.encrypted_config.startsWith('v1:')).toBe(true);
      expect(dbCred.rows[0]?.encrypted_config).not.toContain(rawSecret);
    } finally {
      await pool.end();
    }

    // Org B tidak boleh melihat/mengubah kredensial Org A
    await request(httpServer())
      .patch(`/api/v1/integrations/credentials/${credId}`)
      .set(headersB)
      .send({ label: 'Hijack' })
      .expect(404);

    // -------------------------------------------------------------------------
    // 2. WHATSAPP GATEWAY PER-TENANT + 422 WHATSAPP_CHANNEL_DISCONNECTED
    // -------------------------------------------------------------------------
    const waRes = await request(httpServer())
      .post('/api/v1/integrations/whatsapp')
      .set(headersA)
      .send({
        adapter_type: 'WHATSAPP_CLOUD_OFFICIAL',
        phone_number_display: '+6281200070001',
        sender_identifier: `wa-phone-${runSuffix}`,
        credential_id: credId,
        connection_status: 'DISCONNECTED',
        accept_opt_in_policy: true,
      })
      .expect(201);
    const waId = waRes.body.data.id as string;

    const waDisconnected = await request(httpServer())
      .post(`/api/v1/integrations/whatsapp/${waId}/test`)
      .set(headersA)
      .send({ recipient_phone: '+628111111111', message: 'Uji kirim WA' })
      .expect(422);
    expect(waDisconnected.body.error.sub_code).toBe('WHATSAPP_CHANNEL_DISCONNECTED');

    await request(httpServer())
      .patch(`/api/v1/integrations/whatsapp/${waId}`)
      .set(headersA)
      .send({ connection_status: 'CONNECTED' })
      .expect(200);

    const waSent = await request(httpServer())
      .post(`/api/v1/integrations/whatsapp/${waId}/test`)
      .set(headersA)
      .send({ recipient_phone: '+628111111111', message: 'Pengingat jadwal kontrol hewan Anda.' })
      .expect(201);
    expect(waSent.body.data.status).toBe('SENT');

    // -------------------------------------------------------------------------
    // 3. TEMPLAT NOTIFIKASI BEBAS SOAP SENSITIF
    // -------------------------------------------------------------------------
    const soapReject = await request(httpServer())
      .post('/api/v1/notification-templates')
      .set(headersA)
      .send({
        code: 'LEAK_SOAP',
        channel: 'WHATSAPP',
        body_template: 'Halo, hasil {{subjective}} pasien Anda telah terbit.',
      })
      .expect(422);
    expect(soapReject.body.error.sub_code).toBe('CLINICAL_CONTENT_REDACTED');

    await request(httpServer())
      .post('/api/v1/notification-templates')
      .set(headersA)
      .send({
        code: 'APPT_REMINDER',
        channel: 'WHATSAPP',
        body_template: 'Halo {{customer_name}}, jadwal kunjungan Anda besok pukul {{time}}.',
      })
      .expect(201);

    // -------------------------------------------------------------------------
    // 4. WEBHOOK KELUAR + BLOKIR ANTI-SSRF (ADR-0013)
    // -------------------------------------------------------------------------
    const blockedUrls = [
      'http://hooks.example.com/petcare',
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.5/internal',
      'https://192.168.1.10/hook',
      'https://localhost/hook',
    ];
    for (const badUrl of blockedUrls) {
      const blocked = await request(httpServer())
        .post('/api/v1/webhook-endpoints')
        .set(headersA)
        .send({ url: badUrl, subscribed_events: ['invoice.issued'] })
        .expect(422);
      expect(blocked.body.error.sub_code).toBe('WEBHOOK_URL_BLOCKED_SSRF');
    }

    const whRes = await request(httpServer())
      .post('/api/v1/webhook-endpoints')
      .set(headersA)
      .send({
        url: 'https://example.com/petcare-events',
        subscribed_events: ['invoice.issued', 'payment.settled'],
      })
      .expect(201);
    const whId = whRes.body.data.id as string;
    const secretOnce = whRes.body.data.signing_secret_once as string;
    expect(secretOnce.startsWith('whsec_')).toBe(true);

    // GET tidak pernah membocorkan signing secret lagi
    const whList = await request(httpServer())
      .get('/api/v1/webhook-endpoints')
      .set(headersA)
      .expect(200);
    expect(JSON.stringify(whList.body)).not.toContain(secretOnce);

    // Org B tidak dapat membaca deliveries milik Org A
    await request(httpServer())
      .get(`/api/v1/webhook-endpoints/${whId}/deliveries`)
      .set(headersB)
      .expect(404);

    // -------------------------------------------------------------------------
    // 5. GOVERNANCE: APPROVAL 2-LANGKAH, PROTOKOL, INSIDEN & LOG AKSES MEDIS
    // -------------------------------------------------------------------------
    const rolesRes = await request(httpServer()).get('/api/v1/roles').set(headersA).expect(200);
    const allRoles = (Array.isArray(rolesRes.body.data)
      ? rolesRes.body.data
      : rolesRes.body.data.items) as Array<{ id: string; code: string }>;
    const branchManagerRole = allRoles.find((r) => r.code === 'BRANCH_MANAGER') ?? allRoles[0]!;
    const roleId = branchManagerRole.id;

    // Buat dokumen target nyata (Stock Count) untuk divalidasi governance
    const warehouseRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(headersA)
      .send({
        code: `WH-M7-${runSuffix}`,
        name: 'Gudang Uji Governance',
        branch_id: orgA.branchId,
        warehouse_type: 'GENERAL',
      })
      .expect(201);
    const scRes = await request(httpServer())
      .post('/api/v1/stock-counts')
      .set(headersA)
      .send({
        warehouse_id: warehouseRes.body.data.id,
        is_blind_count: true,
        notes: 'Opname uji approval 2 tahap',
      })
      .expect(201);

    // Siapkan penyetuju kedua (BRANCH_MANAGER) agar anti-self-approval tetap terverifikasi
    const approverEmail = `m7-approver-${runSuffix}@test.petcare.local`;
    createdEmails.push(approverEmail);
    const approverPool = ownerDbPool();
    let approverToken: string;
    try {
      ({ accessToken: approverToken } = await registerVerifiedBearerUser(
        httpServer(),
        approverPool,
        {
          email: approverEmail,
          password: 'TestPassword#2026',
          full_name: 'Manajer Penyetuju M7',
        },
      ));
    } finally {
      await approverPool.end();
    }
    const invRes = await request(httpServer())
      .post('/api/v1/memberships/invite')
      .set(headersA)
      .send({
        email: approverEmail,
        full_name: 'Manajer Penyetuju M7',
        branch_scope_mode: 'ALL_BRANCHES',
      })
      .expect(201);
    await request(httpServer())
      .put(`/api/v1/memberships/${invRes.body.data.id}/roles`)
      .set(headersA)
      .send({ assignments: [{ role_id: roleId, branch_id: orgA.branchId }] })
      .expect(200);
    const approverHeadersA = {
      Authorization: `Bearer ${approverToken}`,
      'X-Organization-Id': orgA.orgId,
      'X-Branch-Id': orgA.branchId,
    };

    const wfRes = await request(httpServer())
      .post('/api/v1/approval-workflows')
      .set(headersA)
      .send({
        code: `SC-2STEP-${runSuffix}`,
        name: 'Persetujuan Opname 2 Tahap',
        target_type: 'STOCK_COUNT',
        steps: [
          { step_order: 1, approver_role_id: roleId, min_amount_threshold: '1000000' },
          { step_order: 2, approver_role_id: roleId, min_amount_threshold: '5000000' },
        ],
      })
      .expect(201);

    const appReqRes = await request(httpServer())
      .post('/api/v1/approvals')
      .set(headersA)
      .send({
        approval_workflow_id: wfRes.body.data.id,
        target_id: scRes.body.data.id,
      })
      .expect(201);
    const approvalId = appReqRes.body.data.id as string;

    // Pemohon tidak boleh menyetujui pengajuannya sendiri (anti-self-approval)
    const selfApproveRes = await request(httpServer())
      .post(`/api/v1/approvals/${approvalId}/approve`)
      .set(headersA)
      .send({ comment: 'Coba setujui sendiri' })
      .expect(422);
    expect(selfApproveRes.body.error.sub_code).toBe('SELF_APPROVAL_FORBIDDEN');

    const step1Res = await request(httpServer())
      .post(`/api/v1/approvals/${approvalId}/approve`)
      .set(approverHeadersA)
      .send({ comment: 'OK tahap 1' })
      .expect(201);
    expect(step1Res.body.data.status).toBe('SUBMITTED');
    expect(step1Res.body.data.current_step_order).toBe(2);

    const step2Res = await request(httpServer())
      .post(`/api/v1/approvals/${approvalId}/approve`)
      .set(approverHeadersA)
      .send({ comment: 'OK tahap 2 final' })
      .expect(201);
    expect(step2Res.body.data.status).toBe('APPROVED');
    expect(step2Res.body.data.actions).toHaveLength(2);

    // Protokol Klinis + Versi
    const protoRes = await request(httpServer())
      .post('/api/v1/clinical-protocols')
      .set(headersA)
      .send({
        code: `SOP-${runSuffix}`,
        title: 'SOP Checklist Pra-Bedah',
        category: 'SURGERY_CHECKLIST',
      })
      .expect(201);
    const v1Res = await request(httpServer())
      .post(`/api/v1/clinical-protocols/${protoRes.body.data.id}/versions`)
      .set(headersA)
      .send({
        content_json: { items: ['Puasa 8 jam', 'Cek identitas pasien'] },
        effective_from: '2026-12-20',
      })
      .expect(201);
    expect(v1Res.body.data.version_number).toBe(1);

    // Insiden Klinis + Tindakan Korektif
    const incRes = await request(httpServer())
      .post('/api/v1/clinical-incidents')
      .set(headersA)
      .send({
        incident_type: 'SAFETY',
        severity: 'MODERATE',
        description: 'Kandang sementara belum terkunci ganda saat pembersihan',
      })
      .expect(201);
    await request(httpServer())
      .post(`/api/v1/clinical-incidents/${incRes.body.data.id}/corrective-actions`)
      .set(headersA)
      .send({
        action_plan: 'Pasang kunci pengaman ganda pada seluruh pintu',
        due_date: '2026-12-30',
      })
      .expect(201);

    // Log Akses Medis
    const medLogRes = await request(httpServer())
      .get('/api/v1/medical-access-logs')
      .set(headersA)
      .expect(200);
    expect(Array.isArray(medLogRes.body.data.items)).toBe(true);
  });
});
