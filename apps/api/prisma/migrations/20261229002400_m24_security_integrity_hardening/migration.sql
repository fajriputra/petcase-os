-- =============================================================================
-- M24: Hardening Keamanan & Integritas Multi-Tenant
-- 1. Kolom users.phone_verified_at untuk verifikasi kepemilikan nomor Portal
-- 2. Composite tenant-scoped FK pada grooming_checklists & organizations logo
-- 3. Pisah indeks unik payments.provider_ref (global untuk gateway, per-org untuk MANUAL)
-- =============================================================================

-- 1) Lacak status verifikasi nomor telepon pengguna Portal secara eksplisit
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone_verified_at" TIMESTAMPTZ(6);

-- 2) Composite tenant-scoped FK pada grooming_checklists.photo_file_asset_id
ALTER TABLE "grooming_checklists"
  DROP CONSTRAINT IF EXISTS "grooming_checklists_photo_file_asset_id_fkey";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'grooming_checklists_photo_file_org_fkey'
  ) THEN
    ALTER TABLE "grooming_checklists"
      ADD CONSTRAINT "grooming_checklists_photo_file_org_fkey"
      FOREIGN KEY ("photo_file_asset_id", "organization_id")
      REFERENCES "file_assets"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3) Composite tenant-scoped FK pada organizations.logo_file_asset_id
ALTER TABLE "organizations"
  DROP CONSTRAINT IF EXISTS "organizations_logo_file_asset_fkey";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organizations_logo_file_org_fkey'
  ) THEN
    ALTER TABLE "organizations"
      ADD CONSTRAINT "organizations_logo_file_org_fkey"
      FOREIGN KEY ("logo_file_asset_id", "id")
      REFERENCES "file_assets"("id", "organization_id")
      ON DELETE SET NULL ("logo_file_asset_id") ON UPDATE CASCADE;
  END IF;
END $$;

-- 4) Scope indeks unik payments.provider_ref agar referensi MANUAL tidak menjadi cross-tenant oracle
DROP INDEX IF EXISTS "uq_payments_provider_ref";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payments_gateway_provider_ref"
  ON "payments" ("provider", "provider_ref")
  WHERE "provider_ref" IS NOT NULL AND "provider" <> 'MANUAL';

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payments_manual_org_provider_ref"
  ON "payments" ("organization_id", "provider", "provider_ref")
  WHERE "provider_ref" IS NOT NULL AND "provider" = 'MANUAL';
