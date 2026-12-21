-- =============================================================================
-- M03: Constraint Unik Null-Safe (PostgreSQL 15+/16) & Partial Unique Indexes
-- Selaras dengan ADR-0012, 02-PRISMA-SCHEMA.md §3.3, dan penutupan DBR-04
-- =============================================================================

-- 1. Null-safe uniqueness (PostgreSQL 15+ UNIQUE NULLS NOT DISTINCT)
ALTER TABLE "stock_balances"
  ADD CONSTRAINT "uq_stock_balances_nullsafe"
  UNIQUE NULLS NOT DISTINCT ("organization_id", "warehouse_id", "product_variant_id", "batch_id");

ALTER TABLE "membership_roles"
  ADD CONSTRAINT "uq_membership_roles_nullsafe"
  UNIQUE NULLS NOT DISTINCT ("organization_id", "membership_id", "role_id", "branch_id");

ALTER TABLE "diagnosis_catalog"
  ADD CONSTRAINT "uq_diagnosis_catalog_nullsafe"
  UNIQUE NULLS NOT DISTINCT ("organization_id", "code_system", "code");

ALTER TABLE "document_sequences"
  ADD CONSTRAINT "uq_document_sequences_nullsafe"
  UNIQUE NULLS NOT DISTINCT ("organization_id", "branch_id", "document_type", "period_key");

-- 2. Partial unique indexes (Okupansi aktif, pemilik utama, provider pembayaran, anti-double-billing)
CREATE UNIQUE INDEX "uq_bed_assignments_active_bed"
  ON "bed_assignments" ("bed_id")
  WHERE "released_at" IS NULL;

CREATE UNIQUE INDEX "uq_bed_assignments_active_admission"
  ON "bed_assignments" ("admission_id")
  WHERE "released_at" IS NULL;

CREATE UNIQUE INDEX "uq_boarding_stays_active_room"
  ON "boarding_stays" ("boarding_facility_room_id")
  WHERE "checked_out_at" IS NULL;

CREATE UNIQUE INDEX "uq_pet_owners_active_primary"
  ON "pet_owners" ("organization_id", "pet_id")
  WHERE "is_primary" = true AND "valid_until" IS NULL;

CREATE UNIQUE INDEX "uq_payments_provider_ref"
  ON "payments" ("provider", "provider_ref")
  WHERE "provider_ref" IS NOT NULL;

CREATE UNIQUE INDEX "uq_pets_org_microchip"
  ON "pets" ("organization_id", "microchip_no")
  WHERE "microchip_no" IS NOT NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "uq_product_variants_org_barcode"
  ON "product_variants" ("organization_id", "barcode")
  WHERE "barcode" IS NOT NULL AND "deleted_at" IS NULL;

-- Anti-double-billing yang aman terhadap void invoice (DBR-04)
CREATE UNIQUE INDEX "uq_invoice_lines_active_billing_claim"
  ON "invoice_lines" ("organization_id", "source_type", "source_id")
  WHERE "source_id" IS NOT NULL AND "is_active_claim" = true;

-- Indeks polling antrean transactional outbox (ADR-0013)
CREATE UNIQUE INDEX "uq_outbox_pending_poll"
  ON "outbox_events" ("next_attempt_at", "id")
  WHERE "status" = 'PENDING';
