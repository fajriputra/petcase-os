-- =============================================================================
-- M22: Penagihan Terpadu Satu Pintu (invoice_id lintas modul),
-- Booking Online Hybrid DP (Opsi B — default OFF), koordinat tujuan storefront
-- untuk radius kurir cabang & Biteship Instant, serta tautan faktur toko online.
-- =============================================================================

-- 1. Pengaturan Booking Online Hybrid DP pada Profil Publik Cabang (Default OFF)
ALTER TABLE "branch_public_profiles"
  ADD COLUMN IF NOT EXISTS "require_booking_deposit" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "booking_deposit_type" TEXT NOT NULL DEFAULT 'FIXED',
  ADD COLUMN IF NOT EXISTS "booking_deposit_value" DECIMAL(20, 4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_branch_public_profiles_booking_dp') THEN
    ALTER TABLE "branch_public_profiles"
      ADD CONSTRAINT "chk_branch_public_profiles_booking_dp"
      CHECK (
        "booking_deposit_type" IN ('FIXED', 'PERCENTAGE')
        AND "booking_deposit_value" >= 0
        AND ("booking_deposit_type" <> 'PERCENTAGE' OR "booking_deposit_value" <= 100)
      );
  END IF;
END $$;

-- 2. Snapshot harga, diskon voucher, DP QRIS, & konversi cerdas pada Booking Online
ALTER TABLE "public_booking_requests"
  ADD COLUMN IF NOT EXISTS "service_price_snapshot" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deposit_required_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deposit_paid_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deposit_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "deposit_payment_proof_url" TEXT,
  ADD COLUMN IF NOT EXISTS "deposit_sender_note" TEXT,
  ADD COLUMN IF NOT EXISTS "deposit_verified_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "converted_grooming_booking_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_public_booking_requests_amounts') THEN
    ALTER TABLE "public_booking_requests"
      ADD CONSTRAINT "chk_public_booking_requests_amounts"
      CHECK (
        "service_price_snapshot" >= 0
        AND "discount_amount" >= 0
        AND "deposit_required_amount" >= 0
        AND "deposit_paid_amount" >= 0
        AND "deposit_status" IN ('NOT_REQUIRED', 'PENDING', 'PAID')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'public_booking_requests_grooming_org_fkey') THEN
    ALTER TABLE "public_booking_requests"
      ADD CONSTRAINT "public_booking_requests_grooming_org_fkey"
      FOREIGN KEY ("converted_grooming_booking_id", "organization_id")
      REFERENCES "grooming_bookings"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Koordinat tujuan & tautan faktur resmi pada Pesanan Toko Online
ALTER TABLE "storefront_orders"
  ADD COLUMN IF NOT EXISTS "destination_latitude" DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS "destination_longitude" DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'storefront_orders_invoice_org_fkey') THEN
    ALTER TABLE "storefront_orders"
      ADD CONSTRAINT "storefront_orders_invoice_org_fkey"
      FOREIGN KEY ("invoice_id", "organization_id")
      REFERENCES "invoices"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. Bawaan DP & tautan faktur pada Appointments, Grooming, Rawat Inap, IGD, SOAP, Bedah, & Lab
ALTER TABLE "appointments"
  ADD COLUMN IF NOT EXISTS "deposit_paid_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_appointments_deposit_paid_nonneg') THEN
    ALTER TABLE "appointments"
      ADD CONSTRAINT "chk_appointments_deposit_paid_nonneg"
      CHECK ("deposit_paid_amount" >= 0);
  END IF;
END $$;

ALTER TABLE "grooming_bookings"
  ADD COLUMN IF NOT EXISTS "deposit_paid_amount" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_grooming_bookings_deposit_paid_nonneg') THEN
    ALTER TABLE "grooming_bookings"
      ADD CONSTRAINT "chk_grooming_bookings_deposit_paid_nonneg"
      CHECK ("deposit_paid_amount" >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grooming_bookings_invoice_org_fkey') THEN
    ALTER TABLE "grooming_bookings"
      ADD CONSTRAINT "grooming_bookings_invoice_org_fkey"
      FOREIGN KEY ("invoice_id", "organization_id")
      REFERENCES "invoices"("id", "organization_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "admissions"
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

ALTER TABLE "emergency_cases"
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

ALTER TABLE "encounters"
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

ALTER TABLE "surgeries"
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

ALTER TABLE "lab_orders"
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID;

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('admissions',      'admissions_invoice_org_fkey'),
      ('emergency_cases', 'emergency_cases_invoice_org_fkey'),
      ('encounters',      'encounters_invoice_org_fkey'),
      ('surgeries',       'surgeries_invoice_org_fkey'),
      ('lab_orders',      'lab_orders_invoice_org_fkey')
    ) AS t(tbl, conname)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = rec.conname) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("invoice_id", "organization_id") REFERENCES "invoices"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE',
        rec.tbl, rec.conname
      );
    END IF;
  END LOOP;
END $$;
