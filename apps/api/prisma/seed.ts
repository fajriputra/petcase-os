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
