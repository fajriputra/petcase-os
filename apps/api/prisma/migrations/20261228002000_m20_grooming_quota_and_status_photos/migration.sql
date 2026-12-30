-- M20: Kuota harian grooming per cabang, foto progres status grooming, & paket master grooming standar

ALTER TABLE "branches"
  ADD COLUMN IF NOT EXISTS "max_daily_grooming_bookings" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'branches_max_daily_grooming_bookings_check'
  ) THEN
    ALTER TABLE "branches"
      ADD CONSTRAINT "branches_max_daily_grooming_bookings_check"
      CHECK ("max_daily_grooming_bookings" IS NULL OR "max_daily_grooming_bookings" >= 1);
  END IF;
END
$$;

ALTER TABLE "grooming_checklists"
  ADD COLUMN IF NOT EXISTS "photo_file_asset_id" UUID REFERENCES "file_assets"("id") ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS "photo_caption" TEXT;

-- Seed 5 paket master grooming standar untuk organisasi aktif yang belum memilikinya
INSERT INTO "services" (
  "id", "organization_id", "code", "name", "category",
  "duration_minutes", "default_price", "currency_code", "is_active", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(),
  o."id",
  pkg."code",
  pkg."name",
  'GROOMING',
  pkg."duration_minutes",
  pkg."default_price"::numeric(20,4),
  COALESCE(o."currency_code", 'IDR'),
  true,
  NOW(),
  NOW()
FROM "organizations" o
CROSS JOIN (
  VALUES
    ('GRM-BASIC-BATH',   'Grooming Mandi Bersih (Basic Bath)',         60,  '75000.0000'),
    ('GRM-ANTI-FLEA',    'Grooming Anti-Kutu & Jamur',                 75,  '115000.0000'),
    ('GRM-FULL-STYLING', 'Full Grooming & Potong Bulu (Styling)',      90,  '150000.0000'),
    ('GRM-MEDICATED',    'Medicated Bath (Kulit Sensitif / Terapi)',   75,  '135000.0000'),
    ('GRM-SPA-DETANGLE', 'Spa & Detangling Bulu Gimbal',               90,  '165000.0000')
) AS pkg("code", "name", "duration_minutes", "default_price")
WHERE o."deleted_at" IS NULL
ON CONFLICT ("organization_id", "code") DO NOTHING;
