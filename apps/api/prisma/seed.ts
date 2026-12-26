import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import {
  SYSTEM_ROLE_TEMPLATES,
  SEED_COUNTRIES,
  SEED_CURRENCIES,
  SEED_PERMISSIONS,
  SEED_PLANS,
  SEED_SPECIES_AND_BREEDS,
} from './seed-catalog.ts';
import { DEFAULT_CMS_ARTICLES, DEFAULT_PLATFORM_SITE_SETTINGS } from './seed-platform-defaults.ts';
import { seedIndonesiaRegions } from './seed-regions.ts';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const connectionString =
  process.env['DIRECT_DATABASE_URL'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';

async function runSeed(): Promise<void> {
  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Currencies
    for (const c of SEED_CURRENCIES) {
      await client.query(
        `
        INSERT INTO "currencies" ("code", "name", "symbol", "decimal_places", "is_active", "created_at", "updated_at")
        VALUES ($1, $2, $3, $4, true, NOW(), NOW())
        ON CONFLICT ("code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "symbol" = EXCLUDED."symbol",
          "decimal_places" = EXCLUDED."decimal_places",
          "is_active" = true,
          "updated_at" = NOW()
        `,
        [c.code, c.name, c.symbol, c.decimalPlaces],
      );
    }

    // 2. Country Configurations
    for (const country of SEED_COUNTRIES) {
      await client.query(
        `
        INSERT INTO "country_configurations" (
          "id", "country_code", "name", "default_currency_code",
          "default_locale", "default_timezone", "tax_system_metadata",
          "is_active", "created_at", "updated_at"
        )
        VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::jsonb, true, NOW(), NOW())
        ON CONFLICT ("country_code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "default_currency_code" = EXCLUDED."default_currency_code",
          "default_locale" = EXCLUDED."default_locale",
          "default_timezone" = EXCLUDED."default_timezone",
          "tax_system_metadata" = EXCLUDED."tax_system_metadata",
          "is_active" = true,
          "updated_at" = NOW()
        `,
        [
          country.countryCode,
          country.name,
          country.defaultCurrencyCode,
          country.defaultLocale,
          country.defaultTimezone,
          JSON.stringify(country.taxSystemMetadata),
        ],
      );
    }

    // 3. Species & Breeds
    let breedCount = 0;
    for (const sp of SEED_SPECIES_AND_BREEDS) {
      const spRes = await client.query<{ id: string }>(
        `
        INSERT INTO "species" ("id", "code", "name", "is_active", "created_at", "updated_at")
        VALUES (gen_random_uuid(), $1, $2, true, NOW(), NOW())
        ON CONFLICT ("code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "is_active" = true,
          "updated_at" = NOW()
        RETURNING "id"
        `,
        [sp.code, sp.name],
      );
      const speciesId = spRes.rows[0]?.id;
      if (!speciesId) {
        throw new Error(`Gagal memperoleh id spesies untuk kode ${sp.code}`);
      }

      for (const breedName of sp.breeds) {
        await client.query(
          `
          INSERT INTO "breeds" ("id", "species_id", "name", "is_active", "created_at", "updated_at")
          VALUES (gen_random_uuid(), $1, $2, true, NOW(), NOW())
          ON CONFLICT ("species_id", "name") DO UPDATE SET
            "is_active" = true,
            "updated_at" = NOW()
          `,
          [speciesId, breedName],
        );
        breedCount += 1;
      }
    }

    // 4. Permissions (92 izin RBAC kanonis)
    for (const perm of SEED_PERMISSIONS) {
      await client.query(
        `
        INSERT INTO "permissions" ("id", "code", "module_code", "description", "created_at")
        VALUES (gen_random_uuid(), $1, $2, $3, NOW())
        ON CONFLICT ("code") DO UPDATE SET
          "module_code" = EXCLUDED."module_code",
          "description" = EXCLUDED."description"
        `,
        [perm.code, perm.moduleCode, perm.description],
      );
    }

    // 5. Plans & Plan Entitlements (3 paket x 14 feature_code)
    let entitlementCount = 0;
    for (const plan of SEED_PLANS) {
      const planRes = await client.query<{ id: string }>(
        `
        INSERT INTO "plans" (
          "id", "code", "name", "description", "billing_interval",
          "currency_code", "price_amount", "is_active", "created_at", "updated_at"
        )
        VALUES (gen_random_uuid(), $1, $2, $3, $4::"BillingInterval", $5, $6::numeric, true, NOW(), NOW())
        ON CONFLICT ("code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "description" = EXCLUDED."description",
          "billing_interval" = EXCLUDED."billing_interval",
          "currency_code" = EXCLUDED."currency_code",
          "price_amount" = EXCLUDED."price_amount",
          "is_active" = true,
          "updated_at" = NOW()
        RETURNING "id"
        `,
        [
          plan.code,
          plan.name,
          plan.description,
          plan.billingInterval,
          plan.currencyCode,
          plan.priceAmount,
        ],
      );
      const planId = planRes.rows[0]?.id;
      if (!planId) {
        throw new Error(`Gagal memperoleh id plan untuk kode ${plan.code}`);
      }

      for (const ent of plan.entitlements) {
        await client.query(
          `
          INSERT INTO "plan_entitlements" (
            "id", "plan_id", "feature_code", "entitlement_type",
            "is_enabled", "limit_value", "created_at", "updated_at"
          )
          VALUES (gen_random_uuid(), $1, $2, $3::"EntitlementType", $4, $5, NOW(), NOW())
          ON CONFLICT ("plan_id", "feature_code") DO UPDATE SET
            "entitlement_type" = EXCLUDED."entitlement_type",
            "is_enabled" = EXCLUDED."is_enabled",
            "limit_value" = EXCLUDED."limit_value",
            "updated_at" = NOW()
          `,
          [planId, ent.featureCode, ent.entitlementType, ent.isEnabled, ent.limitValue],
        );
        entitlementCount += 1;
      }
    }

    // 6. Sinkronkan izin peran sistem bawaan pada seluruh organisasi yang sudah ada
    //    & cabut `governance.audit.read` dari peran tenant (eksklusif Pemilik SaaS / PLATFORM_ADMIN)
    await client.query(
      `
      DELETE FROM "role_permissions" rp
      USING "permissions" p
      WHERE rp.permission_id = p.id
        AND p.code = 'governance.audit.read'
      `,
    );
    for (const roleDef of SYSTEM_ROLE_TEMPLATES) {
      await client.query(
        `
        INSERT INTO "role_permissions" ("id", "organization_id", "role_id", "permission_id", "created_at")
        SELECT gen_random_uuid(), r.organization_id, r.id, p.id, NOW()
        FROM "roles" r
        JOIN "permissions" p ON p.code = ANY($2::text[])
        WHERE r.code = $1 AND r.is_system = true
        ON CONFLICT DO NOTHING
        `,
        [roleDef.code, [...roleDef.permissions]],
      );
    }

    // 7. Seed awal CMS Artikel Panduan & Pengaturan Situs Global (idempoten, tidak menimpa edit admin)
    for (const article of DEFAULT_CMS_ARTICLES) {
      await client.query(
        `
        INSERT INTO "platform_cms_articles" (
          "id", "slug", "title", "summary", "category", "reading_minutes",
          "target_discover_href", "target_discover_label", "recommended_business_type",
          "keywords_json", "sections_json", "faqs_json",
          "author_name", "author_role", "is_published", "published_at", "created_at", "updated_at"
        )
        VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5,
          $6, $7, $8,
          $9::jsonb, $10::jsonb, $11::jsonb,
          $12, $13, true, NOW(), NOW(), NOW()
        )
        ON CONFLICT ("slug") DO NOTHING
        `,
        [
          article.slug,
          article.title,
          article.summary,
          article.category,
          article.readingMinutes,
          article.targetDiscoverHref,
          article.targetDiscoverLabel,
          article.recommendedBusinessType,
          JSON.stringify(article.keywords),
          JSON.stringify(article.sections),
          JSON.stringify(article.faqs),
          article.authorName,
          article.authorRole,
        ],
      );
    }

    for (const [settingKey, settingVal] of Object.entries(DEFAULT_PLATFORM_SITE_SETTINGS)) {
      await client.query(
        `
        INSERT INTO "platform_site_settings" ("key", "value_json", "updated_at")
        VALUES ($1, $2::jsonb, NOW())
        ON CONFLICT ("key") DO NOTHING
        `,
        [settingKey, JSON.stringify(settingVal)],
      );
    }

    // 8. Promosikan atau buat akun Pemilik SaaS (PLATFORM_ADMIN) dari env PLATFORM_ADMIN_EMAIL
    const platformAdminEmail = (process.env['PLATFORM_ADMIN_EMAIL'] ?? 'hellopawsnora@gmail.com')
      .trim()
      .toLowerCase();
    const explicitAdminPassword = process.env['PLATFORM_ADMIN_PASSWORD']?.trim();
    if (platformAdminEmail && platformAdminEmail.includes('@')) {
      const existingAdmin = await client.query<{ id: string }>(
        `SELECT id FROM "users" WHERE lower("email") = lower($1) LIMIT 1`,
        [platformAdminEmail],
      );
      if (existingAdmin.rows[0]) {
        await client.query(
          `
          UPDATE "users"
          SET "principal_type" = 'PLATFORM_ADMIN'::"PrincipalType",
              "email_verified_at" = COALESCE("email_verified_at", NOW()),
              "is_active" = true,
              "updated_at" = NOW()
          WHERE "id" = $1
          `,
          [existingAdmin.rows[0].id],
        );
      } else {
        const defaultPw =
          explicitAdminPassword ||
          (process.env['NODE_ENV'] !== 'production' ? 'PawsnoraAdmin!2026' : null);
        if (defaultPw) {
          const nonce = crypto.randomBytes(16);
          const hash = crypto.argon2Sync('argon2id', {
            message: defaultPw,
            nonce,
            parallelism: 1,
            tagLength: 32,
            memory: 19_456,
            passes: 2,
          });
          const encoded = `$argon2id$v=19$m=19456,t=2,p=1$${nonce.toString('base64url')}$${hash.toString('base64url')}`;
          await client.query(
            `
            INSERT INTO "users" (
              "id", "email", "password_hash", "full_name", "principal_type",
              "is_active", "email_verified_at", "created_at", "updated_at"
            )
            VALUES (
              gen_random_uuid(), $1, $2, 'Pemilik SaaS Pawsnora',
              'PLATFORM_ADMIN'::"PrincipalType", true, NOW(), NOW(), NOW()
            )
            `,
            [platformAdminEmail, encoded],
          );
        }
      }
    }

    const regionsResult = await seedIndonesiaRegions(client);

    await client.query('COMMIT');

    console.log(
      JSON.stringify(
        {
          status: 'seed_ok',
          currencies: SEED_CURRENCIES.length,
          countries: SEED_COUNTRIES.length,
          species: SEED_SPECIES_AND_BREEDS.length,
          breeds: breedCount,
          permissions: SEED_PERMISSIONS.length,
          plans: SEED_PLANS.length,
          plan_entitlements: entitlementCount,
          cms_articles_seeded: DEFAULT_CMS_ARTICLES.length,
          site_settings_seeded: Object.keys(DEFAULT_PLATFORM_SITE_SETTINGS).length,
          indonesia_regions_rows: regionsResult.totalRows,
          indonesia_regions_skipped: regionsResult.skipped,
          platform_admin_email: platformAdminEmail,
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

runSeed().catch((err: unknown) => {
  console.error('Seed M08 gagal:', err);
  process.exit(1);
});
