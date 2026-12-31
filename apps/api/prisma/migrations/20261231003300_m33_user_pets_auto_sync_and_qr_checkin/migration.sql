-- =============================================================================
-- M33: Profil Anabul Mandiri (user_pets), Catatan Berat & Vaksin Mandiri,
--      Normalisasi HP Kanonis (+62...), Auto-Claim Email/HP & Smart Merge,
--      serta QR Check-In Walk-In Universal (PCO-CHK-...)
-- =============================================================================

-- 1. Fungsi normalisasi nomor HP kanonis Indonesia (+62...) — IMMUTABLE & idempoten
CREATE OR REPLACE FUNCTION petcare_normalize_phone_id(raw_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  cleaned TEXT;
  digits TEXT;
BEGIN
  IF raw_phone IS NULL THEN
    RETURN NULL;
  END IF;
  cleaned := btrim(raw_phone);
  IF cleaned = '' THEN
    RETURN NULL;
  END IF;

  -- Jika diawali '+' pertahankan kode negara (hapus simbol/spasi non-digit)
  IF left(cleaned, 1) = '+' THEN
    digits := regexp_replace(substr(cleaned, 2), '[^0-9]', '', 'g');
    IF digits = '' THEN
      RETURN NULL;
    END IF;
    -- Normalisasi +6208... -> +628...
    IF left(digits, 3) = '620' AND length(digits) >= 10 THEN
      RETURN '+62' || substr(digits, 4);
    END IF;
    RETURN '+' || digits;
  END IF;

  digits := regexp_replace(cleaned, '[^0-9]', '', 'g');
  IF digits = '' THEN
    RETURN NULL;
  END IF;

  IF left(digits, 2) = '00' AND length(digits) > 4 THEN
    RETURN '+' || substr(digits, 3);
  ELSIF left(digits, 1) = '0' AND length(digits) >= 8 THEN
    RETURN '+62' || substr(digits, 2);
  ELSIF left(digits, 2) = '62' AND length(digits) >= 9 THEN
    IF left(digits, 3) = '620' AND length(digits) >= 10 THEN
      RETURN '+62' || substr(digits, 4);
    END IF;
    RETURN '+' || digits;
  ELSIF left(digits, 1) = '8' AND length(digits) BETWEEN 9 AND 13 THEN
    RETURN '+62' || digits;
  END IF;

  RETURN '+' || digits;
END;
$$;

-- 2. Kolom phone_normalized pada users & customers + backfill + trigger sinkronisasi otomatis
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone_normalized" TEXT;

ALTER TABLE "customers"
  ADD COLUMN IF NOT EXISTS "phone_normalized" TEXT;

UPDATE "users"
SET "phone_normalized" = petcare_normalize_phone_id("phone")
WHERE "phone" IS NOT NULL AND ("phone_normalized" IS NULL OR "phone_normalized" <> petcare_normalize_phone_id("phone"));

UPDATE "customers"
SET "phone_normalized" = petcare_normalize_phone_id("phone")
WHERE "phone" IS NOT NULL AND ("phone_normalized" IS NULL OR "phone_normalized" <> petcare_normalize_phone_id("phone"));

CREATE OR REPLACE FUNCTION petcare_sync_phone_normalized_trg()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.phone_normalized := petcare_normalize_phone_id(NEW.phone);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_users_sync_phone_normalized" ON "users";
CREATE TRIGGER "trg_users_sync_phone_normalized"
  BEFORE INSERT OR UPDATE OF "phone" ON "users"
  FOR EACH ROW
  EXECUTE FUNCTION petcare_sync_phone_normalized_trg();

DROP TRIGGER IF EXISTS "trg_customers_sync_phone_normalized" ON "customers";
CREATE TRIGGER "trg_customers_sync_phone_normalized"
  BEFORE INSERT OR UPDATE OF "phone" ON "customers"
  FOR EACH ROW
  EXECUTE FUNCTION petcare_sync_phone_normalized_trg();

CREATE INDEX IF NOT EXISTS "idx_users_phone_normalized"
  ON "users" ("phone_normalized")
  WHERE "phone_normalized" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_customers_phone_normalized"
  ON "customers" ("phone_normalized")
  WHERE "phone_normalized" IS NOT NULL AND "deleted_at" IS NULL;

-- Perbarui RLS Portal pada customers agar mendukung pencocokan phone_normalized & auto-claim email
DROP POLICY IF EXISTS "portal_customer_self_link_policy" ON "customers";
CREATE POLICY "portal_customer_self_link_policy" ON "customers" FOR SELECT
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
      OR (
        "portal_user_id" IS NULL
        AND (
          (
            current_setting('app.current_portal_phone', true) <> ''
            AND (
              "phone" = current_setting('app.current_portal_phone', true)
              OR "phone_normalized" = petcare_normalize_phone_id(current_setting('app.current_portal_phone', true))
            )
          )
          OR (
            current_setting('app.current_portal_email', true) <> ''
            AND lower("email") = lower(current_setting('app.current_portal_email', true))
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "portal_customer_link_update_policy" ON "customers";
CREATE POLICY "portal_customer_link_update_policy" ON "customers" FOR UPDATE
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
      OR (
        "portal_user_id" IS NULL
        AND (
          (
            current_setting('app.current_portal_phone', true) <> ''
            AND (
              "phone" = current_setting('app.current_portal_phone', true)
              OR "phone_normalized" = petcare_normalize_phone_id(current_setting('app.current_portal_phone', true))
            )
          )
          OR (
            current_setting('app.current_portal_email', true) <> ''
            AND lower("email") = lower(current_setting('app.current_portal_email', true))
          )
        )
      )
    )
  )
  WITH CHECK (
    "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
  );

-- 3. Tabel Profil Anabul Pribadi Pemilik Hewan (global, non-tenant)
CREATE TABLE IF NOT EXISTS "user_pets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_user_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "species_code" TEXT NOT NULL,
  "species_label" TEXT NOT NULL,
  "breed_name" TEXT,
  "gender" TEXT NOT NULL DEFAULT 'UNKNOWN',
  "is_neutered" BOOLEAN,
  "birth_date" DATE,
  "color" TEXT,
  "microchip_no" TEXT,
  "photo_url" TEXT,
  "allergies_note" TEXT,
  "temperament_note" TEXT,
  "latest_weight_kg" NUMERIC(6, 2),
  "latest_weight_measured_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_pets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_pets_owner_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_user_pets_gender"
    CHECK ("gender" IN ('MALE', 'FEMALE', 'UNKNOWN')),
  CONSTRAINT "chk_user_pets_weight"
    CHECK ("latest_weight_kg" IS NULL OR ("latest_weight_kg" > 0 AND "latest_weight_kg" <= 500))
);

CREATE INDEX IF NOT EXISTS "idx_user_pets_owner_active"
  ON "user_pets" ("owner_user_id", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

-- 4. Catatan Berat Badan Mandiri Pemilik (selalu bertanda "Catatan Mandiri")
CREATE TABLE IF NOT EXISTS "user_pet_weight_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_pet_id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "weight_kg" NUMERIC(6, 2) NOT NULL,
  "measured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_pet_weight_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_pet_weight_logs_pet_fkey"
    FOREIGN KEY ("user_pet_id") REFERENCES "user_pets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_pet_weight_logs_owner_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_user_pet_weight_logs_kg"
    CHECK ("weight_kg" > 0 AND "weight_kg" <= 500)
);

CREATE INDEX IF NOT EXISTS "idx_user_pet_weight_logs_pet"
  ON "user_pet_weight_logs" ("user_pet_id", "measured_at" DESC);

-- 5. Catatan Vaksin & Perawatan Rutin Mandiri (selalu bertanda "Catatan Pribadi · Belum Diverifikasi Klinik")
CREATE TABLE IF NOT EXISTS "user_pet_vaccine_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_pet_id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "record_kind" TEXT NOT NULL DEFAULT 'VACCINE',
  "vaccine_name" TEXT NOT NULL,
  "administered_at" DATE NOT NULL,
  "next_due_date" DATE,
  "clinic_or_vet_note" TEXT,
  "book_photo_url" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_pet_vaccine_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_pet_vaccine_logs_pet_fkey"
    FOREIGN KEY ("user_pet_id") REFERENCES "user_pets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_pet_vaccine_logs_owner_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_user_pet_vaccine_logs_kind"
    CHECK ("record_kind" IN ('VACCINE', 'DEWORMING', 'FLEA_TICK', 'GROOMING_CARE'))
);

CREATE INDEX IF NOT EXISTS "idx_user_pet_vaccine_logs_pet"
  ON "user_pet_vaccine_logs" ("user_pet_id", "administered_at" DESC);

-- 6. Tautan Smart Link / Merge lintas klinik pada pets & public_booking_requests
ALTER TABLE "pets"
  ADD COLUMN IF NOT EXISTS "user_pet_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pets_user_pet_id_fkey'
  ) THEN
    ALTER TABLE "pets"
      ADD CONSTRAINT "pets_user_pet_id_fkey"
      FOREIGN KEY ("user_pet_id") REFERENCES "user_pets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_pets_user_pet_id"
  ON "pets" ("user_pet_id")
  WHERE "user_pet_id" IS NOT NULL;

ALTER TABLE "public_booking_requests"
  ADD COLUMN IF NOT EXISTS "user_pet_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_booking_requests_user_pet_id_fkey'
  ) THEN
    ALTER TABLE "public_booking_requests"
      ADD CONSTRAINT "public_booking_requests_user_pet_id_fkey"
      FOREIGN KEY ("user_pet_id") REFERENCES "user_pets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 7. Token QR Check-In Walk-In Universal (berbatas waktu + opt-in privasi UU PDP)
CREATE TABLE IF NOT EXISTS "portal_checkin_qr_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "token_code" TEXT NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "selected_user_pet_id" UUID,
  "share_cross_clinic_summary" BOOLEAN NOT NULL DEFAULT false,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "last_scanned_at" TIMESTAMPTZ(6),
  "last_scanned_organization_id" UUID,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_checkin_qr_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "portal_checkin_qr_tokens_code_key" UNIQUE ("token_code"),
  CONSTRAINT "portal_checkin_qr_tokens_owner_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "portal_checkin_qr_tokens_pet_fkey"
    FOREIGN KEY ("selected_user_pet_id") REFERENCES "user_pets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "portal_checkin_qr_tokens_org_fkey"
    FOREIGN KEY ("last_scanned_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_portal_checkin_qr_owner"
  ON "portal_checkin_qr_tokens" ("owner_user_id", "expires_at" DESC);

-- 8. Grant akses runtime ke peran aplikasi non-superuser petcare_app
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "user_pets",
  "user_pet_weight_logs",
  "user_pet_vaccine_logs",
  "portal_checkin_qr_tokens"
TO petcare_app;
