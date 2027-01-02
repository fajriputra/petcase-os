import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AppConfigService } from '../src/config/app-config.service';
import { configureApiApp } from '../src/create-app';
import { StorageService } from '../src/storage/storage.service';

async function markEmailsVerified(emails: string[]): Promise<void> {
  const ownerPool = new Pool({
    connectionString:
      process.env['DIRECT_DATABASE_URL'] ??
      'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
  });
  try {
    await ownerPool.query(
      `UPDATE users SET email_verified_at = NOW() WHERE email = ANY($1::text[])`,
      [emails],
    );
  } finally {
    await ownerPool.end();
  }
}

describe('Milestone M1A — Auth, Onboarding, Multi-Branch, RBAC, Entitlement & Cross-Tenant Isolation (live PG16 + Redis)', () => {
  let app: INestApplication | undefined;
  const runSuffix = crypto.randomBytes(4).toString('hex');
  const createdOrgIds: string[] = [];
  const createdEmails: string[] = [];

  const queueStub = { close: jest.fn().mockResolvedValue(undefined) };
  const storageStub = {
    provider: 'MINIO_LOCAL',
    checkHealth: jest.fn().mockResolvedValue({ status: 'up', latency_ms: 1 }),
    onModuleDestroy: jest.fn(),
  };

  function httpServer() {
    if (!app) {
      throw new Error('NestJS app belum diinisialisasi.');
    }
    return app.getHttpServer();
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

    const ownerPool = new Pool({
      connectionString:
        process.env['DIRECT_DATABASE_URL'] ??
        'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
    });
    const client = await ownerPool.connect();
    try {
      await client.query('BEGIN');
      if (createdOrgIds.length > 0) {
        await client.query(`DELETE FROM outbox_events WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(
          `DELETE FROM idempotency_records WHERE organization_id = ANY($1::uuid[])`,
          [createdOrgIds],
        );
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
        await client.query(`DELETE FROM departments WHERE organization_id = ANY($1::uuid[])`, [
          createdOrgIds,
        ]);
        await client.query(`DELETE FROM branch_holidays WHERE organization_id = ANY($1::uuid[])`, [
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
          await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
        }
      }
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await ownerPool.end();
    }
  });

  it('menjalankan siklus penuh Auth (Cookie+CSRF & Refresh Reuse), Onboarding, Kuota, Idempotensi, RBAC & Isolasi Lintas-Tenant', async () => {
    const ownerAEmail = `owner-a-${runSuffix}@petcare.test`;
    const ownerBEmail = `owner-b-${runSuffix}@petcare.test`;
    const staffEmail = `staff-a-${runSuffix}@petcare.test`;
    createdEmails.push(ownerAEmail, ownerBEmail, staffEmail);

    // 1. Register Owner A & Owner B
    await request(httpServer())
      .post('/api/v1/auth/register')
      .send({ email: ownerAEmail, password: 'PasswordKuat!123', full_name: 'Owner Klinik A' })
      .expect(201);
    await request(httpServer())
      .post('/api/v1/auth/register')
      .send({ email: ownerBEmail, password: 'PasswordKuat!123', full_name: 'Owner Klinik B' })
      .expect(201);
    await markEmailsVerified([ownerAEmail, ownerBEmail]);

    // 2. Uji Cookie + CSRF pada mutasi & Refresh Reuse Detection
    const cookieLogin = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerAEmail, password: 'PasswordKuat!123', transport: 'COOKIE' })
      .expect(200);
    const setCookies = (cookieLogin.headers['set-cookie'] ?? []) as unknown as string[];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    const csrfToken = cookieLogin.body.data.csrf_token as string;
    expect(csrfToken).toBeTruthy();

    // Mutasi cookie tanpa X-CSRF-Token wajib ditolak 403 CSRF_TOKEN_INVALID
    const missingCsrfRes = await request(httpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', cookieHeader)
      .expect(403);
    expect(missingCsrfRes.body.error.sub_code).toBe('CSRF_TOKEN_INVALID');

    // Login Bearer untuk uji rotasi & deteksi pemakaian ulang refresh token
    const bearerLoginA = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerAEmail, password: 'PasswordKuat!123', transport: 'BEARER' })
      .expect(200);
    const oldRefreshA = bearerLoginA.body.data.refresh_token as string;

    const rotatedRes = await request(httpServer())
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: oldRefreshA })
      .expect(200);
    const tokenA = rotatedRes.body.data.access_token as string;

    // Replay token lama wajib mencabut seluruh keluarga sesi (401 SESSION_REVOKED)
    const reuseRes = await request(httpServer())
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: oldRefreshA })
      .expect(401);
    expect(reuseRes.body.error.sub_code).toBe('SESSION_REVOKED');

    // Token akses dari keluarga yang baru dicabut harus ikut tertolak (401 SESSION_REVOKED)
    await request(httpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(401);

    // Login ulang Owner A & Owner B dengan sesi bersih
    const freshA = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerAEmail, password: 'PasswordKuat!123', transport: 'BEARER' })
      .expect(200);
    const accessA = freshA.body.data.access_token as string;

    const freshB = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerBEmail, password: 'PasswordKuat!123', transport: 'BEARER' })
      .expect(200);
    const accessB = freshB.body.data.access_token as string;

    // 3. Onboarding ACID Org A (PETSHOP -> max_branches = 1) & Org B (VETERINARY_CLINIC)
    const orgARes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessA}`)
      .send({
        name: 'Petshop Alpha',
        slug: `petshop-alpha-${runSuffix}`,
        business_type: 'PETSHOP',
        default_branch_name: 'Cabang Alpha Utama',
      })
      .expect(201);
    const orgAId = orgARes.body.data.organization.id as string;
    const branchA1Id = orgARes.body.data.default_branch.id as string;
    createdOrgIds.push(orgAId);

    const orgBRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${accessB}`)
      .send({
        name: 'Klinik Beta',
        slug: `klinik-beta-${runSuffix}`,
        business_type: 'VETERINARY_CLINIC',
        default_branch_name: 'Cabang Beta Utama',
      })
      .expect(201);
    const orgBId = orgBRes.body.data.organization.id as string;
    createdOrgIds.push(orgBId);

    // 4. Verifikasi kuota limit.max_branches (PETSHOP_STARTER = 1 -> cabang ke-2 wajib ditolak 403 ENTITLEMENT_REQUIRED)
    const overBranchRes = await request(httpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ code: 'BR-2', name: 'Cabang Kedua' })
      .expect(403);
    expect(overBranchRes.body.error.sub_code).toBe('ENTITLEMENT_REQUIRED');

    // 5. Pemilik yang belum verifikasi email tidak boleh mengubah paket / mengundang staf
    const unverifyPool = new Pool({
      connectionString:
        process.env['DIRECT_DATABASE_URL'] ??
        'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
    });
    try {
      await unverifyPool.query(`UPDATE users SET email_verified_at = NULL WHERE email = $1`, [
        ownerAEmail,
      ]);
    } finally {
      await unverifyPool.end();
    }
    const unverifiedPlan = await request(httpServer())
      .post('/api/v1/subscription/change-plan')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('Idempotency-Key', `unverified-${runSuffix}`)
      .send({ plan_code: 'CLINIC_PRO' })
      .expect(403);
    expect(unverifiedPlan.body.error.sub_code).toBe('EMAIL_VERIFICATION_REQUIRED');
    const unverifiedInvite = await request(httpServer())
      .post('/api/v1/memberships/invite')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ email: `belum-verifikasi-${runSuffix}@petcare.test`, full_name: 'Calon Staf' })
      .expect(403);
    expect(unverifiedInvite.body.error.sub_code).toBe('EMAIL_VERIFICATION_REQUIRED');
    await markEmailsVerified([ownerAEmail, ownerBEmail]);

    // Tanpa flag bypass, upgrade langsung ke paket lebih mahal ditolak 402 (wajib via checkout)
    const blockedUpgrade = await request(httpServer())
      .post('/api/v1/subscription/change-plan')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('Idempotency-Key', `blocked-upgrade-${runSuffix}`)
      .send({ plan_code: 'CLINIC_PRO' })
      .expect(402);
    expect(blockedUpgrade.body.error.sub_code).toBe('PAYMENT_REQUIRED_FOR_UPGRADE');

    // Upgrade paket secara idempoten (mode uji direct change-plan untuk menguji replay & conflict)
    const appConfig = app!.get(AppConfigService);
    const origGet = appConfig.get.bind(appConfig);
    const cfgSpy = jest.spyOn(appConfig, 'get').mockImplementation((key) => {
      if (key === 'ALLOW_DIRECT_PLAN_CHANGE') return true as never;
      return origGet(key);
    });
    const idemKey = `upgrade-${runSuffix}`;
    try {
      const upgrade1 = await request(httpServer())
        .post('/api/v1/subscription/change-plan')
        .set('Authorization', `Bearer ${accessA}`)
        .set('X-Organization-Id', orgAId)
        .set('Idempotency-Key', idemKey)
        .send({ plan_code: 'CLINIC_PRO' })
        .expect(200);
      expect(upgrade1.body.data.plan_code).toBe('CLINIC_PRO');

      // Replay dengan payload sama mengembalikan hasil identik
      const upgradeReplay = await request(httpServer())
        .post('/api/v1/subscription/change-plan')
        .set('Authorization', `Bearer ${accessA}`)
        .set('X-Organization-Id', orgAId)
        .set('Idempotency-Key', idemKey)
        .send({ plan_code: 'CLINIC_PRO' })
        .expect(200);
      expect(upgradeReplay.body.data.plan_code).toBe('CLINIC_PRO');

      // Replay dengan payload berbeda wajib ditolak 409 IDEMPOTENCY_CONFLICT
      const upgradeConflict = await request(httpServer())
        .post('/api/v1/subscription/change-plan')
        .set('Authorization', `Bearer ${accessA}`)
        .set('X-Organization-Id', orgAId)
        .set('Idempotency-Key', idemKey)
        .send({ plan_code: 'HOSPITAL_ENTERPRISE' })
        .expect(409);
      expect(upgradeConflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
      expect(upgradeConflict.body.error.sub_code).toBe('IDEMPOTENCY_PAYLOAD_MISMATCH');
    } finally {
      cfgSpy.mockRestore();
    }

    // Setelah upgrade ke CLINIC_PRO, pembuatan cabang ke-2 berhasil
    const branch2Res = await request(httpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        code: 'JKT-SEL',
        name: 'Cabang Jakarta Selatan',
        is_24_hours: true,
        is_emergency_ready: true,
      })
      .expect(201);
    const branchA2Id = branch2Res.body.data.id as string;

    // 6. Uji Jam Operasional 7 Hari, Hari Libur & Departemen
    await request(httpServer())
      .put(`/api/v1/branches/${branchA1Id}/operating-hours`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA1Id)
      .send({
        hours: [
          { day_of_week: 0, is_closed: true },
          { day_of_week: 1, is_closed: false, open_time: '09:00', close_time: '21:00' },
        ],
      })
      .expect(200);

    const holidayRes = await request(httpServer())
      .post(`/api/v1/branches/${branchA1Id}/holidays`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA1Id)
      .send({ holiday_date: '2026-12-25', name: 'Hari Raya Natal', is_closed: true })
      .expect(201);
    const holidayId = holidayRes.body.data.id as string;

    await request(httpServer())
      .delete(`/api/v1/branches/${branchA1Id}/holidays/${holidayId}`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA1Id)
      .expect(200);

    await request(httpServer())
      .post(`/api/v1/branches/${branchA1Id}/departments`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA1Id)
      .send({ code: 'POLI', name: 'Poliklinik Umum' })
      .expect(201);

    // 7. Uji Immutability Role.isSystem (422 SYSTEM_ROLE_IMMUTABLE)
    const rolesARes = await request(httpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .expect(200);
    expect(rolesARes.body.data.length).toBe(9);
    const ownerRole = rolesARes.body.data.find((r: { code: string }) => r.code === 'ORG_OWNER');
    const receptionistRole = rolesARes.body.data.find(
      (r: { code: string }) => r.code === 'RECEPTIONIST',
    );

    const sysRoleEditRes = await request(httpServer())
      .patch(`/api/v1/roles/${ownerRole.id}`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'Coba Ubah' })
      .expect(422);
    expect(sysRoleEditRes.body.error.sub_code).toBe('SYSTEM_ROLE_IMMUTABLE');

    // Peran bawaan non-ORG_OWNER (mis. CASHIER) dapat diedit khusus di Org A tanpa memengaruhi Org B
    const cashierRoleA = rolesARes.body.data.find((r: { code: string }) => r.code === 'CASHIER');
    const cashierEditRes = await request(httpServer())
      .patch(`/api/v1/roles/${cashierRoleA.id}`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'Kasir Khusus Alpha' })
      .expect(200);
    expect(cashierEditRes.body.data.name).toBe('Kasir Khusus Alpha');

    const rolesBRes = await request(httpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .expect(200);
    const cashierRoleB = rolesBRes.body.data.find((r: { code: string }) => r.code === 'CASHIER');
    expect(cashierRoleB.name).not.toBe('Kasir Khusus Alpha');

    // 8. Uji Staf EXPLICIT (fail-closed), Anti-Privilege-Escalation, & Instant Suspend Cache Invalidation
    await request(httpServer())
      .post('/api/v1/auth/register')
      .send({ email: staffEmail, password: 'PasswordStaf!123', full_name: 'Staf Resepsionis' })
      .expect(201);
    await markEmailsVerified([staffEmail]);

    // Daftar cabang EXPLICIT kosong wajib ditolak 422
    await request(httpServer())
      .post('/api/v1/memberships/invite')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        email: staffEmail,
        full_name: 'Staf Resepsionis',
        branch_scope_mode: 'EXPLICIT',
        branch_ids: [],
      })
      .expect(422);

    const inviteRes = await request(httpServer())
      .post('/api/v1/memberships/invite')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        email: staffEmail,
        full_name: 'Staf Resepsionis',
        branch_scope_mode: 'EXPLICIT',
        branch_ids: [branchA1Id],
      })
      .expect(201);
    const staffMembershipId = inviteRes.body.data.id as string;

    // Beri peran RECEPTIONIST pada Cabang 1 saja
    await request(httpServer())
      .put(`/api/v1/memberships/${staffMembershipId}/roles`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ assignments: [{ role_id: receptionistRole.id, branch_id: branchA1Id }] })
      .expect(200);

    const staffLogin = await request(httpServer())
      .post('/api/v1/auth/login')
      .send({ email: staffEmail, password: 'PasswordStaf!123', transport: 'BEARER' })
      .expect(200);
    const staffAccess = staffLogin.body.data.access_token as string;

    // Akses Cabang 1 lulus 200, sedangkan Cabang 2 tetap ditolak 403 BRANCH_ACCESS_DENIED!
    await request(httpServer())
      .get(`/api/v1/branches/${branchA1Id}/operating-hours`)
      .set('Authorization', `Bearer ${staffAccess}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA1Id)
      .expect(200);

    await request(httpServer())
      .get(`/api/v1/branches/${branchA2Id}/operating-hours`)
      .set('Authorization', `Bearer ${staffAccess}`)
      .set('X-Organization-Id', orgAId)
      .set('X-Branch-Id', branchA2Id)
      .expect(403);

    // Staf (undangan) TIDAK boleh membuat bisnis baru; hanya pemilik
    const staffCreateOrg = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${staffAccess}`)
      .send({
        name: 'Bisnis Liar',
        slug: `bisnis-liar-${runSuffix}`,
        business_type: 'PETSHOP',
      })
      .expect(403);
    expect(staffCreateOrg.body.error.sub_code).toBe('ORGANIZATION_CREATION_NOT_ALLOWED');

    // /me/organizations memuat izin efektif staf (untuk menyembunyikan menu di UI)
    const staffOrgs = await request(httpServer())
      .get('/api/v1/me/organizations')
      .set('Authorization', `Bearer ${staffAccess}`)
      .expect(200);
    const staffOrgSummary = staffOrgs.body.data.find(
      (o: { organization_id: string }) => o.organization_id === orgAId,
    );
    expect(staffOrgSummary.permissions).toContain('org.branch.read');
    expect(staffOrgSummary.permissions).not.toContain('org.billing.manage');

    // Anti-privilege-escalation: beri staf izin terbatas org.role.manage lalu staf coba buat role dengan org.billing.manage
    const customManagerRole = await request(httpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        code: 'ROLE_ADMIN_LIMITED',
        name: 'Admin Role Terbatas',
        permission_codes: ['org.role.read', 'org.role.manage'],
      })
      .expect(201);

    await request(httpServer())
      .put(`/api/v1/memberships/${staffMembershipId}/roles`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ assignments: [{ role_id: customManagerRole.body.data.id, branch_id: null }] })
      .expect(200);

    const escalationRes = await request(httpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${staffAccess}`)
      .set('X-Organization-Id', orgAId)
      .send({
        code: 'ESCALATED_ROLE',
        name: 'Coba Eskalasi',
        permission_codes: ['org.billing.manage'],
      })
      .expect(403);
    expect(escalationRes.body.error.sub_code).toBe('PRIVILEGE_ESCALATION_DENIED');

    // Penangguhan staf langsung menginvalidasi cache Redis
    await request(httpServer())
      .patch(`/api/v1/memberships/${staffMembershipId}`)
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    const suspendedRes = await request(httpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${staffAccess}`)
      .set('X-Organization-Id', orgAId)
      .expect(403);
    expect(suspendedRes.body.error.sub_code).toBe('ORGANIZATION_ACCESS_DENIED');

    // 9. GERBANG WAJIB SERANGAN LINTAS-TENANT (Org B -> Org A)
    // 9a. Owner B memakai X-Organization-Id milik Org A -> 403 ORGANIZATION_ACCESS_DENIED
    const crossOrgHeader = await request(httpServer())
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgAId)
      .expect(403);
    expect(crossOrgHeader.body.error.sub_code).toBe('ORGANIZATION_ACCESS_DENIED');

    // 9b. Owner B memakai X-Organization-Id Org B tetapi menargetkan branchId milik Org A -> 404 anti-enumerasi!
    const crossBranchTarget = await request(httpServer())
      .patch(`/api/v1/branches/${branchA1Id}`)
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .set('X-Branch-Id', branchA1Id)
      .send({ name: 'Dibajak Org B' })
      .expect(404);
    expect(crossBranchTarget.body.error.code).toBe('RESOURCE_NOT_FOUND');

    // 9c. Owner B menargetkan roleId milik Org A -> 404 anti-enumerasi!
    const crossRoleTarget = await request(httpServer())
      .patch(`/api/v1/roles/${customManagerRole.body.data.id}`)
      .set('Authorization', `Bearer ${accessB}`)
      .set('X-Organization-Id', orgBId)
      .send({ name: 'Dibajak' })
      .expect(404);
    expect(crossRoleTarget.body.error.code).toBe('RESOURCE_NOT_FOUND');

    // 10. Verifikasi Pemisahan Akses Log Audit (Tenant ORG_OWNER ditolak 403; eksklusif PLATFORM_ADMIN)
    const auditBlockedForTenant = await request(httpServer())
      .get('/api/v1/audit-logs?limit=20')
      .set('Authorization', `Bearer ${accessA}`)
      .set('X-Organization-Id', orgAId)
      .expect(403);
    expect(auditBlockedForTenant.body.error.code).toBe('FORBIDDEN');

    const auditVerifyPool = new Pool({
      connectionString:
        process.env['DIRECT_DATABASE_URL'] ??
        'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
    });
    try {
      const auditCountDb = await auditVerifyPool.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM audit_logs WHERE organization_id = $1`,
        [orgAId],
      );
      expect(Number(auditCountDb.rows[0]?.cnt ?? 0)).toBeGreaterThanOrEqual(5);
    } finally {
      await auditVerifyPool.end();
    }
  }, 30_000);
});
