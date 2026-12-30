-- =============================================================================
-- M21: Kapasitas maksimal bangsal/ruang rawat inap, struktur 2 jenjang
-- Zona/Ruang Penitipan -> Unit Kamar/Kandang, ringkasan & faktur check-out
-- penitipan, serta proteksi anti-duplikasi e-Faktur per faktur penjualan.
-- =============================================================================

-- 1. Kapasitas maksimal ruang di Bangsal & tempat tidur di Ruang Rawat Inap
ALTER TABLE "wards"
  ADD COLUMN IF NOT EXISTS "max_rooms" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wards_max_rooms_check') THEN
    ALTER TABLE "wards"
      ADD CONSTRAINT "wards_max_rooms_check"
      CHECK ("max_rooms" IS NULL OR "max_rooms" >= 1);
  END IF;
END $$;

ALTER TABLE "rooms"
  ADD COLUMN IF NOT EXISTS "max_beds" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rooms_max_beds_check') THEN
    ALTER TABLE "rooms"
      ADD CONSTRAINT "rooms_max_beds_check"
      CHECK ("max_beds" IS NULL OR "max_beds" >= 1);
  END IF;
END $$;

-- 2. Tabel Jenjang 1 Penitipan: Zona / Ruang Penitipan (boarding_zones)
CREATE TABLE IF NOT EXISTS "boarding_zones" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "max_rooms" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "boarding_zones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "boarding_zones_id_org_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "boarding_zones_org_branch_code_key" UNIQUE ("organization_id", "branch_id", "code"),
  CONSTRAINT "boarding_zones_max_rooms_check" CHECK ("max_rooms" IS NULL OR "max_rooms" >= 1),
  CONSTRAINT "boarding_zones_org_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "boarding_zones_branch_org_fkey"
    FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_boarding_zones_org_branch_active"
  ON "boarding_zones" ("organization_id", "branch_id", "is_active");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_boarding_zones_active_name"
  ON "boarding_zones" ("organization_id", "branch_id", LOWER(TRIM("name")))
  WHERE "deleted_at" IS NULL;

-- Hak akses petcare_app & RLS wajib pada boarding_zones
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "boarding_zones" TO petcare_app;
  END IF;
END $$;

ALTER TABLE "boarding_zones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_zones" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_policy" ON "boarding_zones";
CREATE POLICY "tenant_isolation_policy" ON "boarding_zones" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

-- 3. Hubungkan unit kamar penitipan ke Zona/Ruang (Jenjang 2)
ALTER TABLE "boarding_facility_rooms"
  ADD COLUMN IF NOT EXISTS "zone_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'boarding_facility_rooms_zone_org_fkey'
  ) THEN
    ALTER TABLE "boarding_facility_rooms"
      ADD CONSTRAINT "boarding_facility_rooms_zone_org_fkey"
      FOREIGN KEY ("zone_id", "organization_id")
      REFERENCES "boarding_zones"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_boarding_facility_rooms_zone"
  ON "boarding_facility_rooms" ("organization_id", "branch_id", "zone_id");

-- 4. Catatan check-out & tautan faktur otomatis pada sesi menginap penitipan
ALTER TABLE "boarding_stays"
  ADD COLUMN IF NOT EXISTS "check_out_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'boarding_stays_invoice_org_fkey'
  ) THEN
    ALTER TABLE "boarding_stays"
      ADD CONSTRAINT "boarding_stays_invoice_org_fkey"
      FOREIGN KEY ("invoice_id", "organization_id")
      REFERENCES "invoices"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Anti-duplikasi e-Faktur DJP untuk 1 faktur penjualan yang sama
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tax_efaktur_exports_org_invoice"
  ON "tax_efaktur_exports" ("organization_id", "invoice_id")
  WHERE "invoice_id" IS NOT NULL;
