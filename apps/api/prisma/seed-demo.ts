import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { SYSTEM_ROLE_TEMPLATES } from './seed-catalog.ts';
import {
  buildDemoBranchShowcase,
  DEMO_BUSINESSES,
  DEMO_PASSWORD,
  DEMO_PAWRENTS,
  resolveDemoProductImageUrl,
} from './seed-demo-data.ts';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const connectionString =
  process.env['DIRECT_DATABASE_URL'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';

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
    const permsRes = await client.query<{ id: string; code: string }>(
      `SELECT id, code FROM permissions`,
    );
    const permByCode = new Map(permsRes.rows.map((p) => [p.code, p.id]));

    const speciesRes = await client.query<{ id: string; code: string }>(
      `SELECT id, code FROM species WHERE code IN ('CAT', 'DOG')`,
    );
    const speciesByCode = new Map(speciesRes.rows.map((s) => [s.code, s.id]));

    const orgIdBySlug = new Map<string, string>();
    const seededSummary: Array<{
      slug: string;
      name: string;
      plan: string;
      status: string;
      branches: string[];
      staff_count: number;
    }> = [];

    for (const biz of DEMO_BUSINESSES) {
      // 1. Upsert Organisasi
      const orgRes = await client.query<{ id: string }>(
        `INSERT INTO organizations (
           id, name, slug, status, business_type, country_code, locale, timezone, currency_code,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, 'ACTIVE', $3::"BusinessType",
           'ID', 'id-ID', 'Asia/Jakarta', 'IDR', NOW(), NOW()
         )
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           business_type = EXCLUDED.business_type,
           status = 'ACTIVE',
           updated_at = NOW()
         RETURNING id`,
        [biz.name, biz.slug, biz.businessType],
      );
      const orgId = orgRes.rows[0]?.id;
      if (!orgId) throw new Error(`Gagal upsert organisasi demo ${biz.slug}`);
      orgIdBySlug.set(biz.slug, orgId);

      await client.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgId]);

      await client.query(
        `INSERT INTO organization_localizations (
           id, organization_id, country_code, locale, timezone, currency_code,
           date_format, time_format, is_tax_registered, tax_registration_no, blind_stock_opname,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, 'ID', 'id-ID', 'Asia/Jakarta', 'IDR',
           'DD/MM/YYYY', 'HH:mm', true, $2, true,
           NOW(), NOW()
         )
         ON CONFLICT (organization_id) DO UPDATE SET
           tax_registration_no = EXCLUDED.tax_registration_no,
           updated_at = NOW()`,
        [orgId, biz.taxRegNo],
      );

      // 2. Upsert 9 Peran Sistem + Role Permissions (tanpa governance.audit.read)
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
        if (!roleId) throw new Error(`Gagal upsert role ${tpl.code} pada ${biz.slug}`);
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

      // 3. Upsert Tipe Kamar Kustom Pet Hotel (jika ada)
      for (const tier of biz.customRoomTiers ?? []) {
        await client.query(
          `INSERT INTO boarding_room_tiers (
             id, organization_id, branch_id, code, name, default_daily_rate, is_active, created_at, updated_at
           )
           VALUES (gen_random_uuid(), $1, NULL, $2, $3, $4::numeric, true, NOW(), NOW())
           ON CONFLICT (organization_id, code) DO UPDATE SET
             name = EXCLUDED.name,
             default_daily_rate = EXCLUDED.default_daily_rate,
             is_active = true,
             updated_at = NOW()`,
          [orgId, tier.code, tier.name, tier.defaultDailyRate],
        );
      }

      // 4. Upsert Cabang + Cabang Utama + Jam 7 Hari + Departemen + Gudang + Kamar + Sumber Daya + Profil Publik
      const branchIdByCode = new Map<string, string>();
      const warehouseIdByBranchCode = new Map<string, string>();

      for (const br of biz.branches) {
        const bRes = await client.query<{ id: string }>(
          `INSERT INTO branches (
             id, organization_id, code, name, address, phone,
             province_code, city_code, district_code, village_code, postal_code,
             latitude, longitude, timezone, currency_code,
             is_24_hours, is_emergency_ready, emergency_phone, is_public_listed, is_active,
             created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10,
             $11, $12, $13, 'IDR',
             $14, $15, $16, true, true, NOW(), NOW()
           )
           ON CONFLICT (organization_id, code) DO UPDATE SET
             name = EXCLUDED.name,
             address = EXCLUDED.address,
             phone = EXCLUDED.phone,
             province_code = EXCLUDED.province_code,
             city_code = EXCLUDED.city_code,
             district_code = EXCLUDED.district_code,
             village_code = EXCLUDED.village_code,
             postal_code = EXCLUDED.postal_code,
             latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude,
             timezone = EXCLUDED.timezone,
             is_24_hours = EXCLUDED.is_24_hours,
             is_emergency_ready = EXCLUDED.is_emergency_ready,
             emergency_phone = EXCLUDED.emergency_phone,
             is_active = true,
             updated_at = NOW()
           RETURNING id`,
          [
            orgId,
            br.code,
            br.name,
            br.address,
            br.phone,
            br.province,
            br.city,
            br.district,
            br.subdistrict,
            br.postalCode,
            br.latitude,
            br.longitude,
            br.timezone,
            br.is24Hours,
            br.isEmergencyReady,
            br.emergencyPhone,
          ],
        );
        const branchId = bRes.rows[0]?.id;
        if (!branchId) throw new Error(`Gagal upsert cabang ${br.code} pada ${biz.slug}`);
        branchIdByCode.set(br.code, branchId);

        if (br.isPrimary) {
          await client.query(
            `INSERT INTO external_references (
               id, organization_id, provider, entity_type, entity_id,
               external_id, metadata, created_at, updated_at
             )
             VALUES (
               gen_random_uuid(), $1::uuid, 'PAWSNORA', 'PRIMARY_BRANCH', $2::uuid,
               'PRIMARY', jsonb_build_object('set_at', NOW()::text), NOW(), NOW()
             )
             ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
               entity_id = EXCLUDED.entity_id,
               updated_at = NOW()`,
            [orgId, branchId],
          );
        }

        for (let day = 0; day <= 6; day += 1) {
          await client.query(
            `INSERT INTO branch_operating_hours (
               id, organization_id, branch_id, day_of_week, is_closed, open_time, close_time,
               created_at, updated_at
             )
             VALUES (gen_random_uuid(), $1, $2, $3, false, $4, $5, NOW(), NOW())
             ON CONFLICT (organization_id, branch_id, day_of_week) DO NOTHING`,
            [
              orgId,
              branchId,
              day,
              br.is24Hours ? '00:00' : '08:00',
              br.is24Hours ? '23:59' : '20:00',
            ],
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
            [orgId, branchId, dept.code, dept.name],
          );
        }

        // Gudang default per cabang (untuk POS & etalase toko online)
        const whRes = await client.query<{ id: string }>(
          `INSERT INTO warehouses (
             id, organization_id, branch_id, code, name, warehouse_type, is_active, created_at, updated_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, 'GENERAL', true, NOW(), NOW())
           ON CONFLICT (organization_id, code) DO UPDATE SET
             name = EXCLUDED.name,
             branch_id = EXCLUDED.branch_id,
             is_active = true,
             updated_at = NOW()
           RETURNING id`,
          [orgId, branchId, `WH-${br.code}`, `Gudang ${br.name}`],
        );
        if (whRes.rows[0]?.id) {
          warehouseIdByBranchCode.set(br.code, whRes.rows[0].id);
        }

        // Kamar Pet Hotel / Boarding per cabang
        for (const rm of br.rooms) {
          await client.query(
            `INSERT INTO boarding_facility_rooms (
               id, organization_id, branch_id, code, name, room_tier, daily_rate,
               currency_code, is_active, created_at, updated_at
             )
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric, 'IDR', true, NOW(), NOW())
             ON CONFLICT (organization_id, branch_id, code) DO UPDATE SET
               name = EXCLUDED.name,
               room_tier = EXCLUDED.room_tier,
               daily_rate = EXCLUDED.daily_rate,
               is_active = true,
               updated_at = NOW()`,
            [orgId, branchId, rm.code, rm.name, rm.tier, rm.dailyRate],
          );
        }

        // Sumber daya penjadwalan (ruang periksa, meja grooming, ruang operasi)
        for (const resItem of br.resources) {
          await client.query(
            `INSERT INTO resources (
               id, organization_id, branch_id, type, code, name, is_active, created_at, updated_at
             )
             VALUES (gen_random_uuid(), $1, $2, $3::"ResourceType", $4, $5, true, NOW(), NOW())
             ON CONFLICT (organization_id, branch_id, code) DO UPDATE SET
               name = EXCLUDED.name,
               is_active = true,
               updated_at = NOW()`,
            [orgId, branchId, resItem.type, resItem.code, resItem.name],
          );
        }

        // Profil Publik Direktori & Etalase Toko
        await client.query(
          `INSERT INTO branch_public_profiles (
             id, organization_id, branch_id, org_slug, org_name, business_type,
             branch_code, branch_name, address, city, province, district, subdistrict, postal_code, phone,
             latitude, longitude, is_24_hours, is_emergency_ready,
             is_listed, headline, description, accepts_online_booking, accepts_ecommerce,
             delivery_radius_km, supported_couriers_json, base_shipping_fee,
             created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10, $11, $12, $13, $14,
             $15, $16, $17, $18,
             true, $19, $20, true, true,
             15.00, $21::jsonb, $22::numeric,
             NOW(), NOW()
           )
           ON CONFLICT (branch_id) DO UPDATE SET
             org_name = EXCLUDED.org_name,
             branch_name = EXCLUDED.branch_name,
             address = EXCLUDED.address,
             city = EXCLUDED.city,
             province = EXCLUDED.province,
             district = EXCLUDED.district,
             subdistrict = EXCLUDED.subdistrict,
             postal_code = EXCLUDED.postal_code,
             phone = EXCLUDED.phone,
             latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude,
             is_24_hours = EXCLUDED.is_24_hours,
             is_emergency_ready = EXCLUDED.is_emergency_ready,
             is_listed = true,
             headline = EXCLUDED.headline,
             description = EXCLUDED.description,
             accepts_online_booking = true,
             accepts_ecommerce = true,
             supported_couriers_json = EXCLUDED.supported_couriers_json,
             base_shipping_fee = EXCLUDED.base_shipping_fee,
             updated_at = NOW()`,
          [
            orgId,
            branchId,
            biz.slug,
            biz.name,
            biz.businessType,
            br.code,
            br.name,
            br.address,
            br.city,
            br.province,
            br.district,
            br.subdistrict,
            br.postalCode,
            br.phone,
            br.latitude,
            br.longitude,
            br.is24Hours,
            br.isEmergencyReady,
            br.headline,
            br.description,
            JSON.stringify(br.supportedCouriers),
            br.baseShippingFee,
          ],
        );

        // Galeri Foto, Video Profil, Sosmed & Slot Mitra Unggulan (PAWSNORA_SHOWCASE)
        const showcaseSeed = buildDemoBranchShowcase(biz.slug, biz.businessType, br);
        await client.query(
          `INSERT INTO external_references (
             id, organization_id, provider, entity_type, entity_id,
             external_id, metadata, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1::uuid, 'PAWSNORA_SHOWCASE', 'BRANCH_SHOWCASE', $2::uuid,
             $2::text, $3::jsonb, NOW(), NOW()
           )
           ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
             metadata = EXCLUDED.metadata || COALESCE(external_references.metadata, '{}'::jsonb) ||
               jsonb_build_object(
                 'photos', CASE
                   WHEN jsonb_typeof(external_references.metadata->'photos') = 'array'
                     AND jsonb_array_length(external_references.metadata->'photos') > 0
                   THEN external_references.metadata->'photos'
                   ELSE EXCLUDED.metadata->'photos'
                 END,
                 'video_url', COALESCE(NULLIF(external_references.metadata->>'video_url', ''), EXCLUDED.metadata->>'video_url'),
                 'is_featured', EXCLUDED.metadata->'is_featured',
                 'featured_tagline', EXCLUDED.metadata->'featured_tagline'
               ),
             updated_at = NOW()`,
          [orgId, branchId, JSON.stringify(showcaseSeed)],
        );
      }

      // 5. Upsert Staf + Membership + Cakupan Cabang + Peran
      for (const st of biz.staff) {
        const uRes = await client.query<{ id: string }>(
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
          [st.email, passwordHash, st.fullName, st.phone],
        );
        const userId = uRes.rows[0]!.id;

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
          [orgId, userId, st.branchScopeMode],
        );
        const membershipId = mRes.rows[0]!.id;

        await client.query(
          `DELETE FROM membership_branches WHERE organization_id = $1 AND membership_id = $2`,
          [orgId, membershipId],
        );
        await client.query(
          `DELETE FROM membership_roles WHERE organization_id = $1 AND membership_id = $2`,
          [orgId, membershipId],
        );

        const roleId = roleIds.get(st.roleCode);
        if (st.branchScopeMode === 'ALL_BRANCHES') {
          if (roleId) {
            await client.query(
              `INSERT INTO membership_roles (id, organization_id, membership_id, role_id, branch_id, created_at)
               VALUES (gen_random_uuid(), $1, $2, $3, NULL, NOW())`,
              [orgId, membershipId, roleId],
            );
          }
        } else {
          for (const bCode of st.branchCodes) {
            const bId = branchIdByCode.get(bCode);
            if (!bId) continue;
            await client.query(
              `INSERT INTO membership_branches (id, organization_id, membership_id, branch_id, created_at)
               VALUES (gen_random_uuid(), $1, $2, $3, NOW())`,
              [orgId, membershipId, bId],
            );
            if (roleId) {
              await client.query(
                `INSERT INTO membership_roles (id, organization_id, membership_id, role_id, branch_id, created_at)
                 VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW())`,
                [orgId, membershipId, roleId, bId],
              );
            }
          }
        }
      }

      // 6. Langganan Paket + Sinkronisasi 14 Entitlement
      const planRes = await client.query<{ id: string }>(
        `SELECT id FROM plans WHERE code = $1 LIMIT 1`,
        [biz.planCode],
      );
      const planId = planRes.rows[0]?.id;
      if (!planId) {
        throw new Error(`Plan ${biz.planCode} belum ada — jalankan pnpm prisma:seed dulu.`);
      }

      const existingSub = await client.query<{ id: string }>(
        `SELECT id FROM subscriptions WHERE organization_id = $1 LIMIT 1`,
        [orgId],
      );
      if (!existingSub.rows[0]) {
        const isTrial = biz.subscriptionStatus === 'TRIALING';
        await client.query(
          `INSERT INTO subscriptions (
             id, organization_id, plan_id, status,
             current_period_start, current_period_end, trial_ends_at,
             created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3::"SubscriptionStatus",
             NOW(),
             CASE WHEN $4 THEN NOW() + INTERVAL '14 days' ELSE NOW() + INTERVAL '30 days' END,
             CASE WHEN $4 THEN NOW() + INTERVAL '14 days' ELSE NULL END,
             NOW(), NOW()
           )`,
          [orgId, planId, biz.subscriptionStatus, isTrial],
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

      // 7. Layanan, Produk, Varian & Saldo Stok Awal di Setiap Gudang Cabang
      for (const svc of biz.services) {
        await client.query(
          `INSERT INTO services (
             id, organization_id, code, name, category, duration_minutes,
             default_price, currency_code, is_active, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5,
             $6::numeric, 'IDR', true, NOW(), NOW()
           )
           ON CONFLICT (organization_id, code) DO UPDATE SET
             name = EXCLUDED.name,
             default_price = EXCLUDED.default_price,
             is_active = true,
             updated_at = NOW()`,
          [orgId, svc.code, svc.name, svc.category, svc.durationMinutes, svc.defaultPrice],
        );
      }

      for (const prod of biz.products) {
        const productImageUrl = resolveDemoProductImageUrl(prod);
        const pRes = await client.query<{ id: string }>(
          `INSERT INTO products (
             id, organization_id, sku, name, kind, image_url, track_batch, track_expiry, is_active, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4::"ProductKind", $5,
             $6, $6, true, NOW(), NOW()
           )
           ON CONFLICT (organization_id, sku) DO UPDATE SET
             name = EXCLUDED.name,
             image_url = COALESCE(NULLIF(products.image_url, ''), EXCLUDED.image_url),
             is_active = true,
             updated_at = NOW()
           RETURNING id`,
          [orgId, prod.sku, prod.name, prod.kind, productImageUrl, prod.kind === 'DRUG'],
        );
        const productId = pRes.rows[0]!.id;

        const vRes = await client.query<{ id: string }>(
          `INSERT INTO product_variants (
             id, organization_id, product_id, sku, name, base_unit,
             sell_price, currency_code, reorder_level, is_active, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5,
             $6::numeric, 'IDR', 5, true, NOW(), NOW()
           )
           ON CONFLICT (organization_id, sku) DO UPDATE SET
             name = EXCLUDED.name,
             sell_price = EXCLUDED.sell_price,
             is_active = true,
             updated_at = NOW()
           RETURNING id`,
          [orgId, productId, `${prod.sku}-V1`, prod.variantName, prod.baseUnit, prod.sellPrice],
        );
        const variantId = vRes.rows[0]!.id;

        for (const whId of warehouseIdByBranchCode.values()) {
          const existingBal = await client.query<{ id: string }>(
            `SELECT id FROM stock_balances
             WHERE organization_id = $1 AND warehouse_id = $2
               AND product_variant_id = $3 AND batch_id IS NULL
             LIMIT 1`,
            [orgId, whId, variantId],
          );
          if (!existingBal.rows[0]) {
            await client.query(
              `INSERT INTO stock_balances (
                 id, organization_id, warehouse_id, product_variant_id, batch_id,
                 quantity_on_hand, quantity_reserved, updated_at
               )
               VALUES (gen_random_uuid(), $1, $2, $3, NULL, $4::numeric, 0, NOW())`,
              [orgId, whId, variantId, prod.initialStock],
            );
          }
        }
      }

      // 8. Ulasan Awal Cabang + Hitung Ulang Rating
      const existingRevCount = await client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM branch_reviews WHERE organization_id = $1`,
        [orgId],
      );
      if (Number(existingRevCount.rows[0]?.count ?? 0) === 0) {
        for (const rev of biz.reviews) {
          const bId = branchIdByCode.get(rev.branchCode);
          if (!bId) continue;
          await client.query(
            `INSERT INTO branch_reviews (
               id, organization_id, branch_id, customer_name, rating, comment,
               verified_source_type, is_published, created_at, updated_at
             )
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, true, NOW(), NOW())`,
            [orgId, bId, rev.customerName, rev.rating, rev.comment, rev.verifiedSourceType],
          );
        }
      }
      for (const bId of branchIdByCode.values()) {
        await client.query(
          `UPDATE branch_public_profiles
           SET average_rating = COALESCE((
                 SELECT ROUND(AVG(rating)::numeric, 2)
                 FROM branch_reviews
                 WHERE organization_id = $1 AND branch_id = $2 AND is_published = true
               ), 0),
               review_count = (
                 SELECT COUNT(*)::int
                 FROM branch_reviews
                 WHERE organization_id = $1 AND branch_id = $2 AND is_published = true
               ),
               updated_at = NOW()
           WHERE organization_id = $1 AND branch_id = $2`,
          [orgId, bId],
        );
      }

      seededSummary.push({
        slug: biz.slug,
        name: biz.name,
        plan: biz.planCode,
        status: biz.subscriptionStatus,
        branches: biz.branches.map((b) => `${b.code} (${b.name})`),
        staff_count: biz.staff.length,
      });
    }

    // 9. Upsert 2 Akun Pemilik Hewan (PORTAL_CUSTOMER) + Tautkan ke Pelanggan & Anabul
    for (const paw of DEMO_PAWRENTS) {
      const puRes = await client.query<{ id: string }>(
        `INSERT INTO users (
           id, email, password_hash, full_name, phone, principal_type,
           is_active, email_verified_at, failed_login_attempts, locked_until,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, 'PORTAL_CUSTOMER',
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
        [paw.email, passwordHash, paw.fullName, paw.phone],
      );
      const portalUserId = puRes.rows[0]!.id;

      for (const link of paw.linkedOrgs) {
        const orgId = orgIdBySlug.get(link.orgSlug);
        if (!orgId) continue;
        await client.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgId]);

        const cRes = await client.query<{ id: string }>(
          `INSERT INTO customers (
             id, organization_id, portal_user_id, code, full_name, email, phone,
             loyalty_points_balance, loyalty_tier, is_active, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5, $6,
             $7, $8, true, NOW(), NOW()
           )
           ON CONFLICT (organization_id, code) DO UPDATE SET
             portal_user_id = EXCLUDED.portal_user_id,
             full_name = EXCLUDED.full_name,
             email = EXCLUDED.email,
             phone = EXCLUDED.phone,
             loyalty_points_balance = EXCLUDED.loyalty_points_balance,
             loyalty_tier = EXCLUDED.loyalty_tier,
             updated_at = NOW()
           RETURNING id`,
          [
            orgId,
            portalUserId,
            link.customerCode,
            paw.fullName,
            paw.email,
            paw.phone,
            link.loyaltyPoints,
            link.loyaltyTier,
          ],
        );
        const customerId = cRes.rows[0]!.id;

        for (const pet of link.pets) {
          const speciesId = speciesByCode.get(pet.speciesCode);
          if (!speciesId) continue;
          const existingPet = await client.query<{ id: string }>(
            `SELECT p.id
             FROM pets p
             JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = p.organization_id
             WHERE p.organization_id = $1 AND po.customer_id = $2 AND lower(p.name) = lower($3)
             LIMIT 1`,
            [orgId, customerId, pet.name],
          );
          if (!existingPet.rows[0]) {
            const pRes = await client.query<{ id: string }>(
              `INSERT INTO pets (
                 id, organization_id, species_id, name, gender, color, created_at, updated_at
               )
               VALUES (
                 gen_random_uuid(), $1, $2, $3, $4::"PetGender", $5, NOW(), NOW()
               )
               RETURNING id`,
              [orgId, speciesId, pet.name, pet.gender, pet.color],
            );
            const petId = pRes.rows[0]!.id;
            await client.query(
              `INSERT INTO pet_owners (
                 id, organization_id, pet_id, customer_id, relationship, is_primary, created_at, updated_at
               )
               VALUES (gen_random_uuid(), $1, $2, $3, 'OWNER', true, NOW(), NOW())
               ON CONFLICT DO NOTHING`,
              [orgId, petId, customerId],
            );
          }
        }
      }
    }

    await client.query('COMMIT');

    console.log(
      JSON.stringify(
        {
          status: 'demo_seed_ok',
          password_all_demo_accounts: DEMO_PASSWORD,
          businesses: seededSummary,
          pawrent_accounts: DEMO_PAWRENTS.map((p) => p.email),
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
