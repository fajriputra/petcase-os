import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { SYSTEM_ROLE_TEMPLATES } from './seed-catalog.ts';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const connectionString =
  process.env['DIRECT_DATABASE_URL'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';

const DEMO_PASSWORD = 'PetCare#2026';
const DEMO_ORG_SLUG = 'klinik-nusantara';

function hashPasswordArgon2id(password: string): string {
  const nonce = crypto.randomBytes(16);
  const hash = crypto.argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism: 1,
    tagLength: 32,
    memory: 19_456,
    passes: 2,
  });
  return `$argon2id$v=19$m=19456,t=2,p=1$${nonce.toString('base64url')}$${hash.toString('base64url')}`;
}

async function runDemoSeed(): Promise<void> {
  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const passwordHash = hashPasswordArgon2id(DEMO_PASSWORD);

    // 1. Upsert 3 akun staf demo (selaras dengan apps/web/src/lib/dev-demo-accounts.ts)
    const demoUsers = [
      {
        email: 'pemilik@demo.petcare.test',
        fullName: 'Sari Wulandari',
        phone: '+6281210000001',
      },
      {
        email: 'drh.rina@demo.petcare.test',
        fullName: 'drh. Rina Pratama',
        phone: '+6281210000002',
      },
      {
        email: 'resepsionis@demo.petcare.test',
        fullName: 'Budi Santoso',
        phone: '+6281210000003',
      },
    ] as const;

    const userIds = new Map<string, string>();
    for (const u of demoUsers) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (
           id, email, password_hash, full_name, phone, principal_type,
           is_active, email_verified_at, failed_login_attempts, locked_until,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, 'TENANT_STAFF',
           true, NOW(), 0, NULL, NOW(), NOW()
         )
         ON CONFLICT (email) DO UPDATE SET
           password_hash = EXCLUDED.password_hash,
           full_name = EXCLUDED.full_name,
           phone = EXCLUDED.phone,
           is_active = true,
           failed_login_attempts = 0,
           locked_until = NULL,
           updated_at = NOW()
         RETURNING id`,
        [u.email, passwordHash, u.fullName, u.phone],
      );
      const id = res.rows[0]?.id;
      if (!id) throw new Error(`Gagal upsert user demo ${u.email}`);
      userIds.set(u.email, id);
    }

    // 2. Upsert Organisasi Demo: Klinik Hewan Nusantara
    const orgRes = await client.query<{ id: string }>(
      `INSERT INTO organizations (
         id, name, slug, status, business_type, country_code, locale, timezone, currency_code,
         created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), 'Klinik Hewan Nusantara', $1, 'ACTIVE', 'VETERINARY_CLINIC',
         'ID', 'id-ID', 'Asia/Jakarta', 'IDR', NOW(), NOW()
       )
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         status = 'ACTIVE',
         updated_at = NOW()
       RETURNING id`,
      [DEMO_ORG_SLUG],
    );
    const orgId = orgRes.rows[0]?.id;
    if (!orgId) throw new Error('Gagal upsert organisasi demo.');

    await client.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgId]);

    await client.query(
      `INSERT INTO organization_localizations (
         id, organization_id, country_code, locale, timezone, currency_code,
         date_format, time_format, is_tax_registered, tax_registration_no, blind_stock_opname,
         created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, 'ID', 'id-ID', 'Asia/Jakarta', 'IDR',
         'DD/MM/YYYY', 'HH:mm', true, '01.234.567.8-012.000', true,
         NOW(), NOW()
       )
       ON CONFLICT (organization_id) DO UPDATE SET
         updated_at = NOW()`,
      [orgId],
    );

    // 3. Upsert 2 Cabang Demo + Jam Operasional 7 Hari + Departemen
    const demoBranches = [
      {
        code: 'MAIN',
        name: 'Cabang Kemang Utama',
        address: 'Jl. Kemang Raya No. 48, Jakarta Selatan',
        phone: '+62217190001',
        is24Hours: true,
        isEmergencyReady: true,
        emergencyPhone: '+62217190024',
        departments: [
          { code: 'POLI', name: 'Poliklinik Umum' },
          { code: 'IGD', name: 'Unit Gawat Darurat 24 Jam' },
          { code: 'FARM', name: 'Farmasi Klinik' },
        ],
      },
      {
        code: 'BNT',
        name: 'Cabang Bintaro',
        address: 'Jl. Bintaro Utama Sektor 7 No. 12, Tangerang Selatan',
        phone: '+62217450002',
        is24Hours: false,
        isEmergencyReady: false,
        emergencyPhone: null,
        departments: [
          { code: 'POLI', name: 'Poliklinik Umum' },
          { code: 'GRM', name: 'Grooming & Perawatan' },
        ],
      },
    ] as const;

    const branchIds = new Map<string, string>();
    for (const br of demoBranches) {
      const bRes = await client.query<{ id: string }>(
        `INSERT INTO branches (
           id, organization_id, code, name, address, phone, timezone, currency_code,
           is_24_hours, is_emergency_ready, emergency_phone, is_public_listed, is_active,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5, 'Asia/Jakarta', 'IDR',
           $6, $7, $8, true, true, NOW(), NOW()
         )
         ON CONFLICT (organization_id, code) DO UPDATE SET
           name = EXCLUDED.name,
           address = EXCLUDED.address,
           is_24_hours = EXCLUDED.is_24_hours,
           is_emergency_ready = EXCLUDED.is_emergency_ready,
           is_active = true,
           updated_at = NOW()
         RETURNING id`,
        [
          orgId,
          br.code,
          br.name,
          br.address,
          br.phone,
          br.is24Hours,
          br.isEmergencyReady,
          br.emergencyPhone,
        ],
      );
      const bId = bRes.rows[0]?.id;
      if (!bId) throw new Error(`Gagal upsert cabang ${br.code}`);
      branchIds.set(br.code, bId);

      for (let day = 0; day <= 6; day += 1) {
        await client.query(
          `INSERT INTO branch_operating_hours (
             id, organization_id, branch_id, day_of_week, is_closed, open_time, close_time,
             created_at, updated_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, false, $4, $5, NOW(), NOW())
           ON CONFLICT (organization_id, branch_id, day_of_week) DO NOTHING`,
          [orgId, bId, day, br.is24Hours ? '00:00' : '08:00', br.is24Hours ? '23:59' : '20:00'],
        );
      }

      for (const dept of br.departments) {
        await client.query(
          `INSERT INTO departments (
             id, organization_id, branch_id, code, name, is_active, created_at, updated_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
           ON CONFLICT (organization_id, branch_id, code) DO UPDATE SET
             name = EXCLUDED.name,
             is_active = true,
             updated_at = NOW()`,
          [orgId, bId, dept.code, dept.name],
        );
      }
    }

    // 4. Upsert 9 Peran Sistem + Role Permissions
    const permsRes = await client.query<{ id: string; code: string }>(
      `SELECT id, code FROM permissions`,
    );
    const permByCode = new Map(permsRes.rows.map((p) => [p.code, p.id]));
    const roleIds = new Map<string, string>();

    for (const tpl of SYSTEM_ROLE_TEMPLATES) {
      const rRes = await client.query<{ id: string }>(
        `INSERT INTO roles (id, organization_id, code, name, description, is_system, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
         ON CONFLICT (organization_id, code) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           updated_at = NOW()
         RETURNING id`,
        [orgId, tpl.code, tpl.name, tpl.description],
      );
      const roleId = rRes.rows[0]?.id;
      if (!roleId) throw new Error(`Gagal upsert role ${tpl.code}`);
      roleIds.set(tpl.code, roleId);

      for (const permCode of tpl.permissions) {
        const permId = permByCode.get(permCode);
        if (!permId) continue;
        await client.query(
          `INSERT INTO role_permissions (id, organization_id, role_id, permission_id, created_at)
           VALUES (gen_random_uuid(), $1, $2, $3, NOW())
           ON CONFLICT (organization_id, role_id, permission_id) DO NOTHING`,
          [orgId, roleId, permId],
        );
      }
    }

    // 5. Upsert Memberships, Branch Scopes & Role Assignments
    const mainBranchId = branchIds.get('MAIN') as string;
    const bntBranchId = branchIds.get('BNT') as string;

    const memberConfigs = [
      {
        email: 'pemilik@demo.petcare.test',
        branchScopeMode: 'ALL_BRANCHES' as const,
        branchIds: [] as string[],
        roleAssignments: [{ roleCode: 'ORG_OWNER', branchId: null as string | null }],
      },
      {
        email: 'drh.rina@demo.petcare.test',
        branchScopeMode: 'EXPLICIT' as const,
        branchIds: [mainBranchId],
        roleAssignments: [{ roleCode: 'VETERINARIAN', branchId: mainBranchId }],
      },
      {
        email: 'resepsionis@demo.petcare.test',
        branchScopeMode: 'EXPLICIT' as const,
        branchIds: [mainBranchId, bntBranchId],
        roleAssignments: [
          { roleCode: 'RECEPTIONIST', branchId: mainBranchId },
          { roleCode: 'RECEPTIONIST', branchId: bntBranchId },
        ],
      },
    ];

    for (const cfg of memberConfigs) {
      const userId = userIds.get(cfg.email) as string;
      const mRes = await client.query<{ id: string }>(
        `INSERT INTO memberships (
           id, organization_id, user_id, status, branch_scope_mode, invited_at, joined_at,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, 'ACTIVE', $3::"BranchScopeMode", NOW(), NOW(), NOW(), NOW()
         )
         ON CONFLICT (organization_id, user_id) DO UPDATE SET
           status = 'ACTIVE',
           branch_scope_mode = EXCLUDED.branch_scope_mode,
           updated_at = NOW()
         RETURNING id`,
        [orgId, userId, cfg.branchScopeMode],
      );
      const membershipId = mRes.rows[0]?.id;
      if (!membershipId) throw new Error(`Gagal upsert membership ${cfg.email}`);

      await client.query(
        `DELETE FROM membership_branches WHERE organization_id = $1 AND membership_id = $2`,
        [orgId, membershipId],
      );
      for (const bId of cfg.branchIds) {
        await client.query(
          `INSERT INTO membership_branches (id, organization_id, membership_id, branch_id, created_at)
           VALUES (gen_random_uuid(), $1, $2, $3, NOW())`,
          [orgId, membershipId, bId],
        );
      }

      await client.query(
        `DELETE FROM membership_roles WHERE organization_id = $1 AND membership_id = $2`,
        [orgId, membershipId],
      );
      for (const ra of cfg.roleAssignments) {
        const roleId = roleIds.get(ra.roleCode);
        if (!roleId) continue;
        await client.query(
          `INSERT INTO membership_roles (id, organization_id, membership_id, role_id, branch_id, created_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW())`,
          [orgId, membershipId, roleId, ra.branchId],
        );
      }
    }

    // 6. Langganan CLINIC_PRO + sinkronisasi 14 entitlement
    const planRes = await client.query<{ id: string }>(
      `SELECT id FROM plans WHERE code = 'CLINIC_PRO' LIMIT 1`,
    );
    const planId = planRes.rows[0]?.id;
    if (!planId) {
      throw new Error('Plan CLINIC_PRO belum ada — jalankan `pnpm prisma:seed` terlebih dahulu.');
    }

    const existingSub = await client.query<{ id: string }>(
      `SELECT id FROM subscriptions WHERE organization_id = $1 LIMIT 1`,
      [orgId],
    );
    if (!existingSub.rows[0]) {
      await client.query(
        `INSERT INTO subscriptions (
           id, organization_id, plan_id, status,
           current_period_start, current_period_end, trial_ends_at,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, 'ACTIVE',
           NOW(), NOW() + INTERVAL '30 days', NULL, NOW(), NOW()
         )`,
        [orgId, planId],
      );
    }

    const planEnts = await client.query<{
      feature_code: string;
      entitlement_type: string;
      is_enabled: boolean;
      limit_value: number | null;
    }>(
      `SELECT feature_code, entitlement_type, is_enabled, limit_value FROM plan_entitlements WHERE plan_id = $1`,
      [planId],
    );
    for (const ent of planEnts.rows) {
      await client.query(
        `INSERT INTO organization_entitlements (
           id, organization_id, feature_code, entitlement_type,
           is_enabled, limit_value, source, effective_from, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3::"EntitlementType",
           $4, $5, 'PLAN', NOW(), NOW(), NOW()
         )
         ON CONFLICT (organization_id, feature_code) DO UPDATE SET
           is_enabled = EXCLUDED.is_enabled,
           limit_value = EXCLUDED.limit_value,
           updated_at = NOW()`,
        [orgId, ent.feature_code, ent.entitlement_type, ent.is_enabled, ent.limit_value],
      );
    }

    // 7. Log audit contoh awal (hanya disisipkan sekali)
    const auditCount = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM audit_logs WHERE organization_id = $1`,
      [orgId],
    );
    if (Number(auditCount.rows[0]?.count ?? 0) === 0) {
      const ownerId = userIds.get('pemilik@demo.petcare.test') as string;
      const starterEvents = [
        { action: 'ORGANIZATION_CREATED', resourceType: 'Organization', resourceId: orgId },
        { action: 'BRANCH_CREATED', resourceType: 'Branch', resourceId: mainBranchId },
        { action: 'BRANCH_CREATED', resourceType: 'Branch', resourceId: bntBranchId },
        { action: 'MEMBERSHIP_INVITED', resourceType: 'Membership', resourceId: ownerId },
      ];
      for (const ev of starterEvents) {
        await client.query(
          `INSERT INTO audit_logs (
             id, organization_id, branch_id, actor_type, actor_user_id,
             action, resource_type, resource_id, outcome, created_at
           )
           VALUES (gen_random_uuid(), $1, $2, 'USER', $3, $4, $5, $6, 'SUCCESS', NOW())`,
          [orgId, mainBranchId, ownerId, ev.action, ev.resourceType, ev.resourceId],
        );
      }
    }

    // 8. Profil Publik Direktori & Toko Online Demo (Fase 2)
    await client.query(
      `INSERT INTO branch_public_profiles (
         id, organization_id, branch_id, org_slug, org_name, business_type,
         branch_code, branch_name, address, city, province, phone,
         latitude, longitude, is_24_hours, is_emergency_ready,
         is_listed, headline, description, accepts_online_booking, accepts_ecommerce,
         delivery_radius_km, supported_couriers_json, base_shipping_fee,
         average_rating, review_count, created_at, updated_at
       )
       VALUES
         (
           gen_random_uuid(), $1, $2, $4, 'Klinik Hewan Nusantara', 'VETERINARY_CLINIC',
           'MAIN', 'Cabang Kemang Utama', 'Jl. Kemang Raya No. 88, Jakarta Selatan', 'Jakarta Selatan', 'DKI Jakarta', '+62217190001',
           -6.2607187, 106.8130198, true, true,
           true, 'Klinik & IGD Hewan 24 Jam Kemang', 'Layanan dokter hewan umum, vaksinasi, laboratorium darah, bedah minor, grooming, serta toko pakan & obat resmi.',
           true, true, 15.00, '["SELF_PICKUP","BRANCH_DRIVER","GOSEND","GRABEXPRESS","JNE","JNT"]'::jsonb, 15000.0000,
           4.90, 2, NOW(), NOW()
         ),
         (
           gen_random_uuid(), $1, $3, $4, 'Klinik Hewan Nusantara', 'VETERINARY_CLINIC',
           'BNT', 'Cabang Bintaro', 'Jl. Bintaro Utama 3A No. 12, Tangerang Selatan', 'Tangerang Selatan', 'Banten', '+62217450002',
           -6.2741120, 106.7435100, false, false,
           true, 'Poliklinik, Grooming & Petshop Bintaro', 'Pemeriksaan rutin, grooming higienis, hotel kucing/anjing, serta pengiriman pakan kilat area Bintaro.',
           true, true, 10.00, '["SELF_PICKUP","BRANCH_DRIVER","GOSEND","JNT"]'::jsonb, 12000.0000,
           4.80, 1, NOW(), NOW()
         )
       ON CONFLICT (branch_id) DO UPDATE SET
         is_listed = EXCLUDED.is_listed,
         is_24_hours = EXCLUDED.is_24_hours,
         is_emergency_ready = EXCLUDED.is_emergency_ready,
         accepts_online_booking = EXCLUDED.accepts_online_booking,
         accepts_ecommerce = EXCLUDED.accepts_ecommerce,
         latitude = EXCLUDED.latitude,
         longitude = EXCLUDED.longitude,
         updated_at = NOW()`,
      [orgId, mainBranchId, bntBranchId, DEMO_ORG_SLUG],
    );

    const existingReviews = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM branch_reviews WHERE organization_id = $1`,
      [orgId],
    );
    if (Number(existingReviews.rows[0]?.count ?? 0) === 0) {
      await client.query(
        `INSERT INTO branch_reviews (
           id, organization_id, branch_id, customer_name, rating, comment, verified_source_type, is_published, created_at, updated_at
         )
         VALUES
           (gen_random_uuid(), $1, $2, 'Nadia Kusuma', 5, 'Penanganan IGD malam hari sangat cepat, dokter ramah menjelaskan kondisi kucing saya.', 'CLINICAL_VISIT', true, NOW(), NOW()),
           (gen_random_uuid(), $1, $2, 'Dimas Pratama', 5, 'Pesan pakan via toko online dikirim kurir cabang dalam 1 jam, segel rapi.', 'STOREFRONT', true, NOW(), NOW()),
           (gen_random_uuid(), $1, $3, 'Rara Wijaya', 5, 'Grooming sangat bersih dan wangi, staf telaten menangani anjing pemalu.', 'GROOMING', true, NOW(), NOW())`,
        [orgId, mainBranchId, bntBranchId],
      );
    }

    await client.query('COMMIT');

    console.log(
      JSON.stringify(
        {
          status: 'demo_seed_ok',
          organization: { id: orgId, slug: DEMO_ORG_SLUG, name: 'Klinik Hewan Nusantara' },
          branches: ['MAIN (Cabang Kemang Utama)', 'BNT (Cabang Bintaro)'],
          demo_accounts: demoUsers.map((u) => u.email),
          password: DEMO_PASSWORD,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

runDemoSeed().catch((err: unknown) => {
  console.error('Seed demo gagal:', err);
  process.exit(1);
});
