-- =============================================================================
-- M23: Logo Bisnis pada Organisasi (tampil di Profil, Struk POS & Faktur A4)
-- serta penguatan constraint retensi data.
-- =============================================================================

ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "logo_file_asset_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organizations_logo_file_asset_fkey'
  ) THEN
    ALTER TABLE "organizations"
      ADD CONSTRAINT "organizations_logo_file_asset_fkey"
      FOREIGN KEY ("logo_file_asset_id")
      REFERENCES "file_assets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_data_retention_policies_days_positive'
  ) THEN
    ALTER TABLE "data_retention_policies"
      ADD CONSTRAINT "chk_data_retention_policies_days_positive"
      CHECK ("retention_days" > 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_data_retention_policies_org_country_category"
  ON "data_retention_policies" ("organization_id", "country_code", "record_category")
  NULLS NOT DISTINCT;
