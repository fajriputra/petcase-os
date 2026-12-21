-- =============================================================================
-- M09: Fase 2 (Gelombang 2 / Pasca-MVP: EP-14 & EP-15)
-- Direktori Publik Lokasi & Darurat, Ecommerce/Kurir, Booking Online Publik,
-- Ulasan Cabang, Laboratorium Dasar, Reservasi Stok, Email OTP & UU PDP
-- Selaras dengan ADR-0002, ADR-0004, ADR-0005, ADR-0006, dan ADR-0012
-- =============================================================================

-- 1. Enum Fase 2
CREATE TYPE "DeliveryMethod" AS ENUM ('PICKUP', 'BRANCH_COURIER', 'THIRD_PARTY_COURIER');
CREATE TYPE "CourierProvider" AS ENUM ('SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'GRABEXPRESS', 'JNE', 'JNT', 'SICEPAT');
CREATE TYPE "StorefrontOrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'PACKING', 'READY_FOR_PICKUP', 'SHIPPED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "PublicBookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'CONVERTED');
CREATE TYPE "LabOrderPriority" AS ENUM ('ROUTINE', 'URGENT', 'STAT');
CREATE TYPE "LabOrderStatus" AS ENUM ('ORDERED', 'SAMPLE_COLLECTED', 'IN_ANALYSIS', 'RESULT_READY', 'VERIFIED', 'CANCELLED');
CREATE TYPE "LabSampleStatus" AS ENUM ('COLLECTED', 'RECEIVED', 'REJECTED');
CREATE TYPE "LabResultFlag" AS ENUM ('NORMAL', 'LOW', 'HIGH', 'CRITICAL');
CREATE TYPE "StockReservationSource" AS ENUM ('ECOMMERCE_ORDER', 'SURGERY', 'DISPENSING', 'MANUAL');
CREATE TYPE "StockReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED');
CREATE TYPE "AccountDeletionStatus" AS ENUM ('REQUESTED', 'SCHEDULED', 'COMPLETED', 'CANCELLED');

-- 2. Tabel Tenant Fase 2 (100% snake_case + Composite Tenant FK)
CREATE TABLE "branch_public_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "org_slug" TEXT NOT NULL,
  "org_name" TEXT NOT NULL,
  "business_type" TEXT NOT NULL,
  "branch_code" TEXT NOT NULL,
  "branch_name" TEXT NOT NULL,
  "address" TEXT,
  "city" TEXT,
  "province" TEXT,
  "phone" TEXT,
  "latitude" DECIMAL(10, 7),
  "longitude" DECIMAL(10, 7),
  "is_24_hours" BOOLEAN NOT NULL DEFAULT false,
  "is_emergency_ready" BOOLEAN NOT NULL DEFAULT false,
  "operating_hours_json" JSONB,
  "is_listed" BOOLEAN NOT NULL DEFAULT false,
  "headline" TEXT,
  "description" TEXT,
  "accepts_online_booking" BOOLEAN NOT NULL DEFAULT true,
  "accepts_ecommerce" BOOLEAN NOT NULL DEFAULT false,
  "delivery_radius_km" DECIMAL(8, 2),
  "supported_couriers_json" JSONB,
  "base_shipping_fee" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  "average_rating" DECIMAL(3, 2) NOT NULL DEFAULT 0,
  "review_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_public_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_public_profiles_branch_id_key" UNIQUE ("branch_id"),
  CONSTRAINT "branch_public_profiles_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "branch_public_profiles_org_slug_branch_code_key" UNIQUE ("org_slug", "branch_code"),
  CONSTRAINT "chk_bpp_base_shipping_nonneg" CHECK ("base_shipping_fee" >= 0),
  CONSTRAINT "chk_bpp_rating_range" CHECK ("average_rating" >= 0 AND "average_rating" <= 5),
  CONSTRAINT "branch_public_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "branch_public_profiles_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_bpp_listed_emergency" ON "branch_public_profiles" ("is_listed", "is_emergency_ready", "is_24_hours");
CREATE INDEX "idx_bpp_listed_city" ON "branch_public_profiles" ("is_listed", "city", "province");

CREATE TABLE "branch_reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "customer_name" TEXT NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "verified_source_type" TEXT NOT NULL DEFAULT 'STOREFRONT',
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "reply_text" TEXT,
  "replied_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_reviews_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_branch_reviews_rating" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "branch_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "branch_reviews_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_branch_reviews_org_branch" ON "branch_reviews" ("organization_id", "branch_id", "is_published", "created_at");

CREATE TABLE "public_booking_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "booking_code" TEXT NOT NULL,
  "service_id" UUID,
  "service_name_snapshot" TEXT NOT NULL,
  "customer_name" TEXT NOT NULL,
  "customer_phone" TEXT NOT NULL,
  "customer_email" TEXT,
  "pet_name" TEXT NOT NULL,
  "species_label" TEXT NOT NULL,
  "requested_start_at" TIMESTAMPTZ(6) NOT NULL,
  "notes" TEXT,
  "status" "PublicBookingStatus" NOT NULL DEFAULT 'PENDING',
  "rejection_reason" TEXT,
  "converted_appointment_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "public_booking_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "public_booking_requests_booking_code_key" UNIQUE ("booking_code"),
  CONSTRAINT "public_booking_requests_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "public_booking_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "public_booking_requests_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_pbr_org_branch_status" ON "public_booking_requests" ("organization_id", "branch_id", "status", "requested_start_at");

CREATE TABLE "storefront_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "order_number" TEXT NOT NULL,
  "customer_name" TEXT NOT NULL,
  "customer_phone" TEXT NOT NULL,
  "customer_email" TEXT,
  "status" "StorefrontOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "delivery_method" "DeliveryMethod" NOT NULL,
  "courier_provider" "CourierProvider" NOT NULL,
  "shipping_address" TEXT,
  "shipping_fee" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  "subtotal_amount" DECIMAL(20, 4) NOT NULL,
  "total_amount" DECIMAL(20, 4) NOT NULL,
  "tracking_number" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "storefront_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "storefront_orders_order_number_key" UNIQUE ("order_number"),
  CONSTRAINT "storefront_orders_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_storefront_amounts_nonneg" CHECK ("shipping_fee" >= 0 AND "subtotal_amount" >= 0 AND "total_amount" >= 0),
  CONSTRAINT "storefront_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "storefront_orders_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_storefront_orders_org_branch" ON "storefront_orders" ("organization_id", "branch_id", "status", "created_at");

CREATE TABLE "storefront_order_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "product_variant_id" UUID NOT NULL,
  "product_name" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "quantity" DECIMAL(20, 4) NOT NULL,
  "unit_price" DECIMAL(20, 4) NOT NULL,
  "line_total" DECIMAL(20, 4) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "storefront_order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "storefront_order_items_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_storefront_item_qty_pos" CHECK ("quantity" > 0 AND "unit_price" >= 0 AND "line_total" >= 0),
  CONSTRAINT "storefront_order_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "storefront_order_items_order_id_organization_id_fkey" FOREIGN KEY ("order_id", "organization_id") REFERENCES "storefront_orders"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "storefront_order_items_variant_org_fkey" FOREIGN KEY ("product_variant_id", "organization_id") REFERENCES "product_variants"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_storefront_order_items_order" ON "storefront_order_items" ("organization_id", "order_id");

CREATE TABLE "shipment_tracking_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "status" "StorefrontOrderStatus" NOT NULL,
  "location_note" TEXT,
  "description" TEXT NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shipment_tracking_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shipment_tracking_events_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "shipment_tracking_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shipment_tracking_events_order_id_organization_id_fkey" FOREIGN KEY ("order_id", "organization_id") REFERENCES "storefront_orders"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_shipment_tracking_order" ON "shipment_tracking_events" ("organization_id", "order_id", "occurred_at");

CREATE TABLE "lab_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "order_number" TEXT NOT NULL,
  "pet_id" UUID NOT NULL,
  "encounter_id" UUID,
  "ordered_by_user_id" UUID NOT NULL,
  "panel_name" TEXT NOT NULL,
  "priority" "LabOrderPriority" NOT NULL DEFAULT 'ROUTINE',
  "status" "LabOrderStatus" NOT NULL DEFAULT 'ORDERED',
  "clinical_notes" TEXT,
  "verified_at" TIMESTAMPTZ(6),
  "verified_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lab_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_orders_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "lab_orders_organization_id_order_number_key" UNIQUE ("organization_id", "order_number"),
  CONSTRAINT "lab_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_orders_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_orders_pet_id_organization_id_fkey" FOREIGN KEY ("pet_id", "organization_id") REFERENCES "pets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_orders_ordered_by_user_id_fkey" FOREIGN KEY ("ordered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_orders_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_lab_orders_org_branch" ON "lab_orders" ("organization_id", "branch_id", "status", "created_at");

CREATE TABLE "lab_samples" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "lab_order_id" UUID NOT NULL,
  "sample_code" TEXT NOT NULL,
  "sample_type" TEXT NOT NULL,
  "status" "LabSampleStatus" NOT NULL DEFAULT 'COLLECTED',
  "notes" TEXT,
  "collected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lab_samples_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_samples_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "lab_samples_organization_id_sample_code_key" UNIQUE ("organization_id", "sample_code"),
  CONSTRAINT "lab_samples_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_samples_lab_order_id_organization_id_fkey" FOREIGN KEY ("lab_order_id", "organization_id") REFERENCES "lab_orders"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_lab_samples_order" ON "lab_samples" ("organization_id", "lab_order_id");

CREATE TABLE "lab_results" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "lab_order_id" UUID NOT NULL,
  "parameter_code" TEXT NOT NULL,
  "parameter_name" TEXT NOT NULL,
  "result_value" TEXT NOT NULL,
  "unit" TEXT,
  "reference_range" TEXT,
  "flag" "LabResultFlag" NOT NULL DEFAULT 'NORMAL',
  "notes" TEXT,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lab_results_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_results_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "lab_results_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_results_lab_order_id_organization_id_fkey" FOREIGN KEY ("lab_order_id", "organization_id") REFERENCES "lab_orders"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_lab_results_order" ON "lab_results" ("organization_id", "lab_order_id");

CREATE TABLE "stock_reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "product_variant_id" UUID NOT NULL,
  "source_type" "StockReservationSource" NOT NULL,
  "source_id" TEXT NOT NULL,
  "quantity" DECIMAL(20, 4) NOT NULL,
  "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "expires_at" TIMESTAMPTZ(6),
  "released_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_reservations_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_stock_reservation_qty_pos" CHECK ("quantity" > 0),
  CONSTRAINT "stock_reservations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_reservations_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_reservations_warehouse_org_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "stock_reservations_variant_org_fkey" FOREIGN KEY ("product_variant_id", "organization_id") REFERENCES "product_variants"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_stock_reservations_lookup" ON "stock_reservations" ("organization_id", "branch_id", "warehouse_id", "product_variant_id", "status");
CREATE INDEX "idx_stock_reservations_source" ON "stock_reservations" ("organization_id", "source_type", "source_id");

-- 3. Tabel Global Akun & Privasi Fase 2 (UU PDP & Email OTP)
CREATE TABLE "account_deletion_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "reason" TEXT,
  "status" "AccountDeletionStatus" NOT NULL DEFAULT 'REQUESTED',
  "scheduled_purge_at" TIMESTAMPTZ(6) NOT NULL,
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_deletion_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_deletion_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_account_deletion_user_status" ON "account_deletion_requests" ("user_id", "status");

CREATE TABLE "email_otp_challenges" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "consumed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_otp_challenges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "email_otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_email_otp_email_created" ON "email_otp_challenges" ("email", "created_at");

-- 4. Grant & Perlindungan Append-Only untuk petcare_app
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "branch_public_profiles",
  "branch_reviews",
  "public_booking_requests",
  "storefront_orders",
  "storefront_order_items",
  "shipment_tracking_events",
  "lab_orders",
  "lab_samples",
  "lab_results",
  "stock_reservations",
  "account_deletion_requests",
  "email_otp_challenges"
TO petcare_app;

REVOKE UPDATE, DELETE, TRUNCATE ON "shipment_tracking_events" FROM petcare_app;

-- 5. Trigger Immutability Hasil Laboratorium Terverifikasi (selaras ADR-0005)
CREATE OR REPLACE FUNCTION petcare_guard_lab_order_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'VERIFIED' THEN
      RAISE EXCEPTION 'LabOrder yang sudah VERIFIED bersifat immutable dan tidak dapat dihapus' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'VERIFIED' THEN
    RAISE EXCEPTION 'LabOrder yang sudah VERIFIED bersifat immutable dan tidak dapat diubah' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_lab_orders_immutability" ON "lab_orders";
CREATE TRIGGER "trg_lab_orders_immutability"
  BEFORE UPDATE OR DELETE ON "lab_orders"
  FOR EACH ROW EXECUTE FUNCTION petcare_guard_lab_order_immutability();

-- 6. Row-Level Security (ENABLE + FORCE) pada 10 Tabel Tenant Fase 2
ALTER TABLE "branch_public_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_public_profiles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "branch_public_profiles" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "public_directory_read_policy" ON "branch_public_profiles" FOR SELECT
  USING ("is_listed" = true AND current_setting('app.public_directory', true) = 'ENABLED');

ALTER TABLE "branch_reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_reviews" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "branch_reviews" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "public_reviews_read_policy" ON "branch_reviews" FOR SELECT
  USING ("is_published" = true AND current_setting('app.public_directory', true) = 'ENABLED');

ALTER TABLE "public_booking_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public_booking_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "public_booking_requests" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "public_booking_code_lookup" ON "public_booking_requests" FOR SELECT
  USING (current_setting('app.public_lookup_code', true) <> '' AND "booking_code" = current_setting('app.public_lookup_code', true));

ALTER TABLE "storefront_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "storefront_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "storefront_orders" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "public_order_number_lookup" ON "storefront_orders" FOR SELECT
  USING (current_setting('app.public_lookup_code', true) <> '' AND "order_number" = current_setting('app.public_lookup_code', true));

ALTER TABLE "storefront_order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "storefront_order_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "storefront_order_items" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "shipment_tracking_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_tracking_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "shipment_tracking_events" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "lab_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lab_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "lab_orders" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "lab_samples" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lab_samples" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "lab_samples" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "lab_results" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lab_results" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "lab_results" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "stock_reservations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_reservations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_reservations" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());
