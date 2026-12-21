-- =============================================================================
-- M10: Celah Fase 1 (Notifikasi/Security/Worker), Sisa Fase 2 (Passkey, Chat,
-- Compounding, FIFO/WAC Cost Layers, Re-Engagement, Wilayah 4 Level) &
-- Fase 3 (Full GL + e-Faktur, Klinis RS Lanjutan, AI Terkendali/Forecasting/EDI)
-- Selaras dengan ADR-0002, ADR-0004, ADR-0005, ADR-0006, ADR-0012, ADR-0015,
-- ADR-0016, ADR-0019, ADR-0021.
-- =============================================================================

-- 0. Tambah kolom wilayah kecamatan & kelurahan pada profil publik cabang
ALTER TABLE "branch_public_profiles"
  ADD COLUMN IF NOT EXISTS "district" TEXT,
  ADD COLUMN IF NOT EXISTS "subdistrict" TEXT;

CREATE INDEX IF NOT EXISTS "idx_bpp_region_hierarchy"
  ON "branch_public_profiles" ("is_listed", "province", "city", "district", "subdistrict");

-- 1. Enum baru M10
CREATE TYPE "ChatThreadType" AS ENUM ('GENERAL', 'TELE_TRIAGE', 'BOOKING', 'ORDER');
CREATE TYPE "ChatThreadStatus" AS ENUM ('OPEN', 'RESOLVED', 'ARCHIVED');
CREATE TYPE "ChatSenderRole" AS ENUM ('CUSTOMER', 'STAFF', 'VETERINARIAN', 'SYSTEM');
CREATE TYPE "CostValuationMethod" AS ENUM ('FIFO', 'WAC');
CREATE TYPE "GlAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');
CREATE TYPE "GlPeriodStatus" AS ENUM ('OPEN', 'CLOSED', 'LOCKED');
CREATE TYPE "GlJournalStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED');
CREATE TYPE "BloodUnitStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'TRANSFUSED', 'EXPIRED', 'DISCARDED');
CREATE TYPE "ImagingModality" AS ENUM ('XRAY', 'USG', 'CT', 'MRI', 'ENDOSCOPY');
CREATE TYPE "LabDeviceProtocol" AS ENUM ('HL7', 'ASTM');
CREATE TYPE "AiAssistKind" AS ENUM ('SOAP_DRAFT', 'DISCHARGE_SUMMARY', 'ADMIN_REPLY', 'CLINICAL_SUMMARY');
CREATE TYPE "AiReviewStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED');
CREATE TYPE "EdiMessageDirection" AS ENUM ('OUTBOUND', 'INBOUND');
CREATE TYPE "EdiMessageType" AS ENUM ('PO_OUTBOUND', 'ASN_INBOUND', 'INVOICE_INBOUND');

-- 2. Tabel Global: Passkey WebAuthn (Fase 2 FT-50)
CREATE TABLE "user_passkeys" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "credential_id" TEXT NOT NULL,
  "public_key" TEXT NOT NULL,
  "counter" BIGINT NOT NULL DEFAULT 0,
  "device_name" TEXT NOT NULL,
  "transports_json" JSONB,
  "last_used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_passkeys_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_passkeys_credential_id_key" UNIQUE ("credential_id"),
  CONSTRAINT "user_passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_user_passkeys_user" ON "user_passkeys" ("user_id");

-- 3. Tabel Tenant Fase 2: Chat Realtime & Tele-Triage
CREATE TABLE "chat_threads" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "portal_user_id" UUID,
  "customer_id" UUID,
  "pet_id" UUID,
  "thread_type" "ChatThreadType" NOT NULL DEFAULT 'GENERAL',
  "subject" TEXT NOT NULL,
  "status" "ChatThreadStatus" NOT NULL DEFAULT 'OPEN',
  "last_message_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_threads_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chat_threads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chat_threads_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chat_threads_portal_user_id_fkey" FOREIGN KEY ("portal_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "idx_chat_threads_org_branch" ON "chat_threads" ("organization_id", "branch_id", "status", "last_message_at");
CREATE INDEX "idx_chat_threads_portal_user" ON "chat_threads" ("portal_user_id", "last_message_at");

CREATE TABLE "chat_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "thread_id" UUID NOT NULL,
  "sender_user_id" UUID,
  "sender_role" "ChatSenderRole" NOT NULL,
  "sender_name" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "attachment_url" TEXT,
  "read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_messages_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chat_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chat_messages_thread_id_organization_id_fkey" FOREIGN KEY ("thread_id", "organization_id") REFERENCES "chat_threads"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_chat_messages_thread" ON "chat_messages" ("organization_id", "thread_id", "created_at");

-- 4. Tabel Tenant Fase 2: Obat Racikan / Compounding (ADR-0015)
CREATE TABLE "compounding_formulas" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "dosage_form" TEXT NOT NULL,
  "strength_label" TEXT NOT NULL,
  "ingredients_json" JSONB NOT NULL,
  "beyond_use_days" INTEGER NOT NULL DEFAULT 14,
  "instructions" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compounding_formulas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compounding_formulas_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "compounding_formulas_org_code_key" UNIQUE ("organization_id", "code"),
  CONSTRAINT "chk_compounding_bud_pos" CHECK ("beyond_use_days" > 0),
  CONSTRAINT "compounding_formulas_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "compounding_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "formula_id" UUID NOT NULL,
  "pet_id" UUID,
  "prescription_id" UUID,
  "batch_code" TEXT NOT NULL,
  "prepared_quantity" DECIMAL(20, 4) NOT NULL,
  "unit_label" TEXT NOT NULL,
  "beyond_use_date" DATE NOT NULL,
  "prepared_by_user_id" UUID NOT NULL,
  "verified_by_user_id" UUID,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compounding_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compounding_records_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_compounding_qty_pos" CHECK ("prepared_quantity" > 0),
  CONSTRAINT "compounding_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compounding_records_branch_id_organization_id_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compounding_records_formula_org_fkey" FOREIGN KEY ("formula_id", "organization_id") REFERENCES "compounding_formulas"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compounding_records_prepared_by_fkey" FOREIGN KEY ("prepared_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_compounding_records_org_branch" ON "compounding_records" ("organization_id", "branch_id", "created_at");

-- 5. Tabel Tenant Fase 2: Lapisan Biaya Inventaris FIFO/WAC (ADR-0016)
CREATE TABLE "inventory_cost_layers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "product_variant_id" UUID NOT NULL,
  "stock_movement_id" UUID,
  "valuation_method" "CostValuationMethod" NOT NULL DEFAULT 'FIFO',
  "unit_cost" DECIMAL(20, 4) NOT NULL,
  "initial_qty" DECIMAL(20, 4) NOT NULL,
  "remaining_qty" DECIMAL(20, 4) NOT NULL,
  "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_cost_layers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_cost_layers_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_cost_layer_nonneg" CHECK ("unit_cost" >= 0 AND "initial_qty" > 0 AND "remaining_qty" >= 0 AND "remaining_qty" <= "initial_qty"),
  CONSTRAINT "inventory_cost_layers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "inventory_cost_layers_warehouse_org_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "inventory_cost_layers_variant_org_fkey" FOREIGN KEY ("product_variant_id", "organization_id") REFERENCES "product_variants"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_cost_layers_fifo_lookup" ON "inventory_cost_layers" ("organization_id", "warehouse_id", "product_variant_id", "received_at");

-- 6. Tabel Tenant Fase 2: Kampanye Pengingat WA Re-Engagement
CREATE TABLE "reengagement_campaigns" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "segment_type" TEXT NOT NULL,
  "inactive_days_threshold" INTEGER NOT NULL DEFAULT 30,
  "message_template" TEXT NOT NULL,
  "target_count" INTEGER NOT NULL DEFAULT 0,
  "sent_count" INTEGER NOT NULL DEFAULT 0,
  "created_by_user_id" UUID NOT NULL,
  "executed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reengagement_campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reengagement_campaigns_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "reengagement_campaigns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reengagement_campaigns_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reengagement_campaigns_created_by_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_reengagement_org_branch" ON "reengagement_campaigns" ("organization_id", "branch_id", "executed_at");

-- 7. Tabel Tenant Fase 3: Akuntansi Buku Besar Umum Penuh & e-Faktur (ADR-0006)
CREATE TABLE "gl_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "account_type" "GlAccountType" NOT NULL,
  "normal_balance" TEXT NOT NULL,
  "parent_account_id" UUID,
  "is_system" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gl_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gl_accounts_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "gl_accounts_org_code_key" UNIQUE ("organization_id", "code"),
  CONSTRAINT "chk_gl_normal_balance" CHECK ("normal_balance" IN ('DEBIT', 'CREDIT')),
  CONSTRAINT "gl_accounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_gl_accounts_org_type" ON "gl_accounts" ("organization_id", "account_type", "is_active");

CREATE TABLE "gl_periods" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "period_code" TEXT NOT NULL,
  "starts_on" DATE NOT NULL,
  "ends_on" DATE NOT NULL,
  "status" "GlPeriodStatus" NOT NULL DEFAULT 'OPEN',
  "closed_at" TIMESTAMPTZ(6),
  "closed_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gl_periods_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gl_periods_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "gl_periods_org_code_key" UNIQUE ("organization_id", "period_code"),
  CONSTRAINT "chk_gl_period_dates" CHECK ("ends_on" >= "starts_on"),
  CONSTRAINT "gl_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "gl_journal_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID,
  "period_id" UUID,
  "entry_number" TEXT NOT NULL,
  "entry_date" DATE NOT NULL,
  "description" TEXT NOT NULL,
  "source_type" TEXT NOT NULL DEFAULT 'MANUAL',
  "source_id" TEXT,
  "status" "GlJournalStatus" NOT NULL DEFAULT 'DRAFT',
  "total_debit" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  "total_credit" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  "reversed_by_entry_id" UUID,
  "created_by_user_id" UUID NOT NULL,
  "posted_by_user_id" UUID,
  "posted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gl_journal_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gl_journal_entries_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "gl_journal_entries_org_number_key" UNIQUE ("organization_id", "entry_number"),
  CONSTRAINT "chk_gl_journal_nonneg" CHECK ("total_debit" >= 0 AND "total_credit" >= 0),
  CONSTRAINT "gl_journal_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "gl_journal_entries_created_by_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_gl_journals_org_date" ON "gl_journal_entries" ("organization_id", "entry_date", "status");

CREATE TABLE "gl_journal_lines" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "journal_entry_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "line_no" INTEGER NOT NULL,
  "memo" TEXT,
  "debit" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  "credit" DECIMAL(20, 4) NOT NULL DEFAULT 0,
  CONSTRAINT "gl_journal_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gl_journal_lines_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_gl_line_sides" CHECK ("debit" >= 0 AND "credit" >= 0 AND ("debit" > 0 OR "credit" > 0) AND NOT ("debit" > 0 AND "credit" > 0)),
  CONSTRAINT "gl_journal_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "gl_journal_lines_entry_org_fkey" FOREIGN KEY ("journal_entry_id", "organization_id") REFERENCES "gl_journal_entries"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "gl_journal_lines_account_org_fkey" FOREIGN KEY ("account_id", "organization_id") REFERENCES "gl_accounts"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_gl_journal_lines_entry" ON "gl_journal_lines" ("organization_id", "journal_entry_id");
CREATE INDEX "idx_gl_journal_lines_account" ON "gl_journal_lines" ("organization_id", "account_id");

CREATE TABLE "tax_efaktur_exports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "invoice_id" UUID,
  "faktur_serial_number" TEXT NOT NULL,
  "buyer_name" TEXT NOT NULL,
  "buyer_npwp" TEXT,
  "tax_period" TEXT NOT NULL,
  "dpp_amount" DECIMAL(20, 4) NOT NULL,
  "ppn_amount" DECIMAL(20, 4) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'READY',
  "created_by_user_id" UUID NOT NULL,
  "exported_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tax_efaktur_exports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tax_efaktur_exports_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "tax_efaktur_org_serial_key" UNIQUE ("organization_id", "faktur_serial_number"),
  CONSTRAINT "chk_efaktur_nonneg" CHECK ("dpp_amount" >= 0 AND "ppn_amount" >= 0),
  CONSTRAINT "tax_efaktur_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tax_efaktur_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_efaktur_org_period" ON "tax_efaktur_exports" ("organization_id", "tax_period");

-- 8. Tabel Tenant Fase 3: Klinis RS Lanjutan (Bank Darah, ICU/Ventilator, Kalibrasi, DICOM/PACS, HL7/ASTM)
CREATE TABLE "blood_bank_units" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "unit_code" TEXT NOT NULL,
  "species_code" TEXT NOT NULL,
  "blood_type" TEXT NOT NULL,
  "component_type" TEXT NOT NULL,
  "volume_ml" INTEGER NOT NULL,
  "donor_pet_name" TEXT,
  "collected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "status" "BloodUnitStatus" NOT NULL DEFAULT 'AVAILABLE',
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blood_bank_units_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blood_bank_units_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "blood_bank_org_code_key" UNIQUE ("organization_id", "unit_code"),
  CONSTRAINT "chk_blood_vol_pos" CHECK ("volume_ml" > 0),
  CONSTRAINT "blood_bank_units_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blood_bank_units_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_blood_bank_org_branch" ON "blood_bank_units" ("organization_id", "branch_id", "status", "expires_at");

CREATE TABLE "blood_transfusions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "blood_unit_id" UUID NOT NULL,
  "pet_id" UUID NOT NULL,
  "admission_id" UUID,
  "crossmatch_result" TEXT NOT NULL,
  "volume_administered_ml" INTEGER NOT NULL,
  "reaction_notes" TEXT,
  "administered_by_user_id" UUID NOT NULL,
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blood_transfusions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blood_transfusions_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "chk_transfusion_vol_pos" CHECK ("volume_administered_ml" > 0),
  CONSTRAINT "blood_transfusions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blood_transfusions_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blood_transfusions_unit_org_fkey" FOREIGN KEY ("blood_unit_id", "organization_id") REFERENCES "blood_bank_units"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blood_transfusions_pet_org_fkey" FOREIGN KEY ("pet_id", "organization_id") REFERENCES "pets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "icu_ventilator_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "ventilation_mode" TEXT NOT NULL,
  "fio2_percent" DECIMAL(5, 2),
  "peep_cmh2o" DECIMAL(5, 2),
  "tidal_volume_ml" INTEGER,
  "respiratory_rate" INTEGER,
  "spo2_percent" DECIMAL(5, 2),
  "etco2_mmhg" DECIMAL(5, 2),
  "map_mmhg" DECIMAL(6, 2),
  "notes" TEXT,
  "recorded_by_user_id" UUID NOT NULL,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "icu_ventilator_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "icu_ventilator_logs_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "icu_ventilator_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "icu_ventilator_logs_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "icu_ventilator_logs_admission_org_fkey" FOREIGN KEY ("admission_id", "organization_id") REFERENCES "admissions"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_icu_vent_logs_admission" ON "icu_ventilator_logs" ("organization_id", "admission_id", "recorded_at");

CREATE TABLE "medical_equipments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "asset_code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "serial_number" TEXT,
  "manufacturer" TEXT,
  "calibration_interval_days" INTEGER NOT NULL DEFAULT 180,
  "last_calibrated_at" DATE,
  "next_calibration_due_at" DATE,
  "status" TEXT NOT NULL DEFAULT 'OPERATIONAL',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "medical_equipments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "medical_equipments_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "medical_equipments_org_code_key" UNIQUE ("organization_id", "asset_code"),
  CONSTRAINT "medical_equipments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "medical_equipments_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "equipment_calibrations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "equipment_id" UUID NOT NULL,
  "calibrated_at" DATE NOT NULL,
  "next_due_at" DATE NOT NULL,
  "technician_name" TEXT NOT NULL,
  "certificate_number" TEXT,
  "result_status" TEXT NOT NULL DEFAULT 'PASS',
  "notes" TEXT,
  "recorded_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "equipment_calibrations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "equipment_calibrations_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "equipment_calibrations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "equipment_calibrations_eq_org_fkey" FOREIGN KEY ("equipment_id", "organization_id") REFERENCES "medical_equipments"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "imaging_studies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "pet_id" UUID NOT NULL,
  "encounter_id" UUID,
  "modality" "ImagingModality" NOT NULL,
  "study_instance_uid" TEXT NOT NULL,
  "body_part" TEXT NOT NULL,
  "pacs_viewer_url" TEXT,
  "findings" TEXT,
  "impression" TEXT,
  "reported_by_user_id" UUID,
  "reported_at" TIMESTAMPTZ(6),
  "performed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "imaging_studies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "imaging_studies_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "imaging_studies_org_uid_key" UNIQUE ("organization_id", "study_instance_uid"),
  CONSTRAINT "imaging_studies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "imaging_studies_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "imaging_studies_pet_org_fkey" FOREIGN KEY ("pet_id", "organization_id") REFERENCES "pets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "lab_device_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "lab_order_id" UUID,
  "device_name" TEXT NOT NULL,
  "protocol" "LabDeviceProtocol" NOT NULL,
  "raw_payload" TEXT NOT NULL,
  "parsed_results_json" JSONB NOT NULL,
  "imported_count" INTEGER NOT NULL DEFAULT 0,
  "received_by_user_id" UUID NOT NULL,
  "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lab_device_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_device_messages_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "lab_device_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "lab_device_messages_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 9. Tabel Tenant Fase 3: Asisten AI Terkendali (ADR-0021), Demand Forecasting & Supplier EDI
CREATE TABLE "ai_assist_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "assist_kind" "AiAssistKind" NOT NULL,
  "target_resource_type" TEXT,
  "target_resource_id" UUID,
  "input_summary" TEXT NOT NULL,
  "prompt_hash" TEXT NOT NULL,
  "draft_output" TEXT NOT NULL,
  "model_label" TEXT NOT NULL,
  "review_status" "AiReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "requested_by_user_id" UUID NOT NULL,
  "reviewed_by_user_id" UUID,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_assist_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_assist_logs_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "ai_assist_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ai_assist_logs_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_ai_assist_org_branch" ON "ai_assist_logs" ("organization_id", "branch_id", "created_at");

CREATE TABLE "demand_forecasts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "product_variant_id" UUID NOT NULL,
  "lookback_days" INTEGER NOT NULL DEFAULT 30,
  "avg_daily_usage" DECIMAL(20, 4) NOT NULL,
  "current_stock" DECIMAL(20, 4) NOT NULL,
  "days_of_cover" DECIMAL(10, 2) NOT NULL,
  "recommended_reorder_qty" DECIMAL(20, 4) NOT NULL,
  "lead_time_days" INTEGER NOT NULL DEFAULT 7,
  "computed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "demand_forecasts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "demand_forecasts_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "demand_forecasts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "demand_forecasts_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "demand_forecasts_warehouse_org_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "demand_forecasts_variant_org_fkey" FOREIGN KEY ("product_variant_id", "organization_id") REFERENCES "product_variants"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_demand_forecasts_org_branch" ON "demand_forecasts" ("organization_id", "branch_id", "computed_at");

CREATE TABLE "supplier_edi_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "purchase_order_id" UUID,
  "direction" "EdiMessageDirection" NOT NULL,
  "message_type" "EdiMessageType" NOT NULL,
  "document_number" TEXT NOT NULL,
  "payload_json" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SENT',
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_edi_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_edi_messages_id_organization_id_key" UNIQUE ("id", "organization_id"),
  CONSTRAINT "supplier_edi_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "supplier_edi_branch_org_fkey" FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "supplier_edi_supplier_org_fkey" FOREIGN KEY ("supplier_id", "organization_id") REFERENCES "suppliers"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_supplier_edi_org_branch" ON "supplier_edi_messages" ("organization_id", "branch_id", "created_at");

-- 10. Trigger Immutability Jurnal Buku Besar yang sudah POSTED (ADR-0006)
CREATE OR REPLACE FUNCTION petcare_guard_gl_journal_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('POSTED', 'REVERSED') THEN
      RAISE EXCEPTION 'Jurnal buku besar yang sudah POSTED atau REVERSED bersifat immutable' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'POSTED' THEN
    -- Hanya boleh menandai REVERSED dengan reversed_by_entry_id tanpa mengubah angka
    IF NEW.status = 'REVERSED'
       AND NEW.total_debit = OLD.total_debit
       AND NEW.total_credit = OLD.total_credit
       AND NEW.entry_date = OLD.entry_date
       AND NEW.description = OLD.description THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Jurnal buku besar yang sudah POSTED tidak dapat diubah langsung; gunakan jurnal pembalik' USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.status = 'REVERSED' THEN
    RAISE EXCEPTION 'Jurnal buku besar yang sudah REVERSED tidak dapat diubah lagi' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_gl_journal_immutability" ON "gl_journal_entries";
CREATE TRIGGER "trg_gl_journal_immutability"
  BEFORE UPDATE OR DELETE ON "gl_journal_entries"
  FOR EACH ROW EXECUTE FUNCTION petcare_guard_gl_journal_immutability();

-- 11. Grants untuk petcare_app
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "user_passkeys",
  "chat_threads",
  "chat_messages",
  "compounding_formulas",
  "compounding_records",
  "inventory_cost_layers",
  "reengagement_campaigns",
  "gl_accounts",
  "gl_periods",
  "gl_journal_entries",
  "gl_journal_lines",
  "tax_efaktur_exports",
  "blood_bank_units",
  "blood_transfusions",
  "icu_ventilator_logs",
  "medical_equipments",
  "equipment_calibrations",
  "imaging_studies",
  "lab_device_messages",
  "ai_assist_logs",
  "demand_forecasts",
  "supplier_edi_messages"
TO petcare_app;

-- Append-only logs untuk jejak audit AI & perangkat lab
REVOKE DELETE, TRUNCATE ON "ai_assist_logs" FROM petcare_app;
REVOKE UPDATE, DELETE, TRUNCATE ON "lab_device_messages" FROM petcare_app;
REVOKE UPDATE, DELETE, TRUNCATE ON "blood_transfusions" FROM petcare_app;
REVOKE UPDATE, DELETE, TRUNCATE ON "icu_ventilator_logs" FROM petcare_app;

-- 12. Row-Level Security (ENABLE + FORCE) pada 21 Tabel Tenant M10
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'chat_threads',
    'chat_messages',
    'compounding_formulas',
    'compounding_records',
    'inventory_cost_layers',
    'reengagement_campaigns',
    'gl_accounts',
    'gl_periods',
    'gl_journal_entries',
    'gl_journal_lines',
    'tax_efaktur_exports',
    'blood_bank_units',
    'blood_transfusions',
    'icu_ventilator_logs',
    'medical_equipments',
    'equipment_calibrations',
    'imaging_studies',
    'lab_device_messages',
    'ai_assist_logs',
    'demand_forecasts',
    'supplier_edi_messages'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation_policy" ON %I FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id())',
      tbl
    );
  END LOOP;
END $$;

-- Kebijakan akses khusus Portal Pemilik Hewan (PORTAL_CUSTOMER) pada chat_threads & chat_messages
CREATE POLICY "portal_customer_chat_threads_policy" ON "chat_threads" FOR ALL
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
  )
  WITH CHECK (
    current_setting('app.current_portal_user_id', true) <> ''
    AND "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
  );

CREATE POLICY "portal_customer_chat_messages_policy" ON "chat_messages" FOR ALL
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND EXISTS (
      SELECT 1 FROM "chat_threads" ct
      WHERE ct.id = "chat_messages"."thread_id"
        AND ct."portal_user_id"::text = current_setting('app.current_portal_user_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.current_portal_user_id', true) <> ''
    AND EXISTS (
      SELECT 1 FROM "chat_threads" ct
      WHERE ct.id = "chat_messages"."thread_id"
        AND ct."portal_user_id"::text = current_setting('app.current_portal_user_id', true)
    )
  );

-- Kebijakan baca sempit khusus Portal Pelanggan (PORTAL_CUSTOMER) pada customers, bookings & orders
CREATE POLICY "portal_customer_self_link_policy" ON "customers" FOR SELECT
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
      OR (
        current_setting('app.current_portal_phone', true) <> ''
        AND "phone" = current_setting('app.current_portal_phone', true)
      )
      OR (
        current_setting('app.current_portal_email', true) <> ''
        AND lower("email") = lower(current_setting('app.current_portal_email', true))
      )
    )
  );

CREATE POLICY "portal_customer_link_update_policy" ON "customers" FOR UPDATE
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
      OR (
        "portal_user_id" IS NULL
        AND current_setting('app.current_portal_phone', true) <> ''
        AND "phone" = current_setting('app.current_portal_phone', true)
      )
    )
  )
  WITH CHECK (
    "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
  );

CREATE POLICY "portal_customer_orders_policy" ON "storefront_orders" FOR SELECT
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      (current_setting('app.current_portal_phone', true) <> '' AND "customer_phone" = current_setting('app.current_portal_phone', true))
      OR (current_setting('app.current_portal_email', true) <> '' AND lower("customer_email") = lower(current_setting('app.current_portal_email', true)))
    )
  );

CREATE POLICY "portal_customer_bookings_policy" ON "public_booking_requests" FOR SELECT
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      (current_setting('app.current_portal_phone', true) <> '' AND "customer_phone" = current_setting('app.current_portal_phone', true))
      OR (current_setting('app.current_portal_email', true) <> '' AND lower("customer_email") = lower(current_setting('app.current_portal_email', true)))
    )
  );
