-- =============================================================================
-- M16: Master Wilayah Indonesia Lengkap (38 Provinsi, 514 Kab/Kota, 7.285 Kec,
--      83.762 Kel/Desa + Kode Pos) & Dukungan Voucher Promo pada Toko Online/Booking
-- =============================================================================

-- 1) Tabel referensi publik wilayah administratif Indonesia (Kepmendagri 2025 + Kode Pos)
CREATE TABLE IF NOT EXISTS "indonesia_regions" (
  "code" TEXT NOT NULL PRIMARY KEY,
  "level" SMALLINT NOT NULL CHECK ("level" BETWEEN 1 AND 4),
  "parent_code" TEXT,
  "name" TEXT NOT NULL,
  "postal_code" TEXT,
  "search_path" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_indonesia_regions_level_parent_name"
  ON "indonesia_regions" ("level", "parent_code", "name");

CREATE INDEX IF NOT EXISTS "idx_indonesia_regions_level_lower_name"
  ON "indonesia_regions" ("level", lower("name"));

CREATE INDEX IF NOT EXISTS "idx_indonesia_regions_postal_code"
  ON "indonesia_regions" ("postal_code")
  WHERE "postal_code" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_indonesia_regions_search_trgm"
  ON "indonesia_regions" USING GIN (lower("search_path") gin_trgm_ops);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "indonesia_regions" FROM "petcare_app";
    GRANT SELECT ON TABLE "indonesia_regions" TO "petcare_app";
  END IF;
END $$;

-- 2) Kolom voucher & potongan promo pada pesanan toko online (StorefrontOrder)
ALTER TABLE "storefront_orders"
  ADD COLUMN IF NOT EXISTS "voucher_id" UUID,
  ADD COLUMN IF NOT EXISTS "voucher_code" TEXT,
  ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "idx_storefront_orders_org_voucher"
  ON "storefront_orders" ("organization_id", "voucher_id")
  WHERE "voucher_id" IS NOT NULL;

-- 3) Kolom klaim kode promo opsional pada booking layanan online
ALTER TABLE "public_booking_requests"
  ADD COLUMN IF NOT EXISTS "voucher_code" TEXT;
