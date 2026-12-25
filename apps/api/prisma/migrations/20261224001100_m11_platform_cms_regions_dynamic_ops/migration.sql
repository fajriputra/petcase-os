-- =============================================================================
-- M11: Konsol Pemilik SaaS (CMS Artikel & Pengaturan Situs Global),
-- Kurir Dinamis Biteship (TEXT), Wilayah Indonesia + Kode Pos + Biteship Area,
-- Tipe Kamar Pet Hotel Kustom, dan Relasi COA Biaya Operasional.
-- =============================================================================

-- 1. Tambah kolom kode pos & Biteship area ID pada cabang, profil publik, alamat pelanggan
ALTER TABLE "branches"
  ADD COLUMN IF NOT EXISTS "postal_code" TEXT,
  ADD COLUMN IF NOT EXISTS "biteship_area_id" TEXT;

ALTER TABLE "branch_public_profiles"
  ADD COLUMN IF NOT EXISTS "postal_code" TEXT,
  ADD COLUMN IF NOT EXISTS "biteship_area_id" TEXT;

ALTER TABLE "customer_addresses"
  ADD COLUMN IF NOT EXISTS "district" TEXT,
  ADD COLUMN IF NOT EXISTS "subdistrict" TEXT,
  ADD COLUMN IF NOT EXISTS "biteship_area_id" TEXT;

-- 2. Ubah storefront_orders.courier_provider dari enum terbatas ke TEXT agar mendukung seluruh kurir Biteship
ALTER TABLE "storefront_orders"
  ALTER COLUMN "courier_provider" TYPE TEXT USING "courier_provider"::text;

DROP TYPE IF EXISTS "CourierProvider";

ALTER TABLE "storefront_orders"
  ADD COLUMN IF NOT EXISTS "destination_province" TEXT,
  ADD COLUMN IF NOT EXISTS "destination_city" TEXT,
  ADD COLUMN IF NOT EXISTS "destination_district" TEXT,
  ADD COLUMN IF NOT EXISTS "destination_subdistrict" TEXT,
  ADD COLUMN IF NOT EXISTS "destination_postal_code" TEXT,
  ADD COLUMN IF NOT EXISTS "destination_biteship_area_id" TEXT;

-- 3. Hubungkan expenses dengan COA beban (gl_accounts) secara opsional
ALTER TABLE "expenses"
  ADD COLUMN IF NOT EXISTS "coa_account_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'expenses_coa_account_org_fkey'
  ) THEN
    ALTER TABLE "expenses"
      ADD CONSTRAINT "expenses_coa_account_org_fkey"
      FOREIGN KEY ("coa_account_id", "organization_id")
      REFERENCES "gl_accounts"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_expenses_coa_account"
  ON "expenses" ("organization_id", "coa_account_id");

-- 4. Tabel Global Platform: CMS Artikel Panduan & Edukasi (/guides)
CREATE TABLE IF NOT EXISTS "platform_cms_articles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "reading_minutes" INTEGER NOT NULL DEFAULT 5,
  "cover_image_url" TEXT,
  "target_discover_href" TEXT NOT NULL DEFAULT '/discover',
  "target_discover_label" TEXT NOT NULL DEFAULT 'Cari Mitra Terdekat',
  "recommended_business_type" TEXT NOT NULL DEFAULT 'VETERINARY_CLINIC',
  "keywords_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "sections_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "faqs_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "author_name" TEXT,
  "author_role" TEXT,
  "author_org_slug" TEXT,
  "author_branch_code" TEXT,
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_cms_articles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_cms_articles_slug_key" UNIQUE ("slug"),
  CONSTRAINT "chk_platform_cms_articles_read_min" CHECK ("reading_minutes" > 0)
);

CREATE INDEX IF NOT EXISTS "idx_platform_cms_articles_pub_cat"
  ON "platform_cms_articles" ("is_published", "category", "published_at" DESC);

-- 5. Tabel Global Platform: Pengaturan Konten Situs & Channel Pembayaran Midtrans
CREATE TABLE IF NOT EXISTS "platform_site_settings" (
  "key" TEXT NOT NULL,
  "value_json" JSONB NOT NULL,
  "updated_by_user_id" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_site_settings_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "platform_site_settings_updated_by_fkey"
    FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

-- 6. Tabel Tenant (RLS): Tipe Kamar Pet Hotel / Boarding Kustom
CREATE TABLE IF NOT EXISTS "boarding_room_tiers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "default_daily_rate" DECIMAL(20, 4),
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "boarding_room_tiers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "boarding_room_tiers_id_org_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "boarding_room_tiers_org_code_key" UNIQUE ("organization_id", "code"),
  CONSTRAINT "boarding_room_tiers_org_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "boarding_room_tiers_branch_org_fkey"
    FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_boarding_room_tiers_org_active"
  ON "boarding_room_tiers" ("organization_id", "is_active", "sort_order");

-- 7. Hak akses peran runtime petcare_app & isolasi RLS wajib pada tabel tenant baru
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "platform_cms_articles" TO petcare_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "platform_site_settings" TO petcare_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "boarding_room_tiers" TO petcare_app;

ALTER TABLE "boarding_room_tiers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_room_tiers" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_policy" ON "boarding_room_tiers";
CREATE POLICY "tenant_isolation_policy" ON "boarding_room_tiers" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
