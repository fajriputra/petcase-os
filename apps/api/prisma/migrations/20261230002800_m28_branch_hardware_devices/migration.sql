-- =============================================================================
-- M28: Fase 4 — Setup Konfigurasi & Integrasi Alat Fisik/Medis Cabang
-- (Barcode HID, Thermal Printer 58/80mm + Laci Kasir, Label Printer ZPL/TSPL,
-- Timbangan Digital WebSerial, Lab Analyzer HL7, Radiologi USG/X-Ray DICOM,
-- Monitor Vital ICU, serta Token & Log Pawsnora Local Device Bridge).
-- =============================================================================

CREATE TABLE IF NOT EXISTS "branch_hardware_devices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "connection_mode" TEXT NOT NULL,
  "station_label" TEXT,
  "vendor_model" TEXT,
  "config_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "is_default_for_category" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "status" TEXT NOT NULL DEFAULT 'CONFIGURED',
  "last_heartbeat_at" TIMESTAMPTZ(6),
  "last_test_at" TIMESTAMPTZ(6),
  "last_test_result" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_hardware_devices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_hardware_devices_org_branch_code_key"
    UNIQUE ("organization_id", "branch_id", "code"),
  CONSTRAINT "branch_hardware_devices_org_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "branch_hardware_devices_branch_org_fkey"
    FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chk_branch_hw_category" CHECK (
    "category" IN (
      'BARCODE_SCANNER',
      'THERMAL_PRINTER',
      'LABEL_PRINTER',
      'PET_SCALE',
      'LAB_ANALYZER_HL7',
      'RADIOLOGY_DICOM',
      'ICU_MONITOR'
    )
  ),
  CONSTRAINT "chk_branch_hw_conn_mode" CHECK (
    "connection_mode" IN (
      'BROWSER_PRINT',
      'HID_KEYBOARD',
      'WEB_USB',
      'WEB_SERIAL',
      'LOCAL_BRIDGE_LAN',
      'HL7_TCP',
      'DICOM_CSTORE'
    )
  ),
  CONSTRAINT "chk_branch_hw_status" CHECK (
    "status" IN ('CONFIGURED', 'ONLINE', 'OFFLINE', 'ERROR')
  )
);

CREATE INDEX IF NOT EXISTS "idx_branch_hw_org_branch_cat"
  ON "branch_hardware_devices" ("organization_id", "branch_id", "category", "is_active");

CREATE TABLE IF NOT EXISTS "branch_device_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "device_id" UUID NOT NULL,
  "event_type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SUCCESS',
  "payload_summary" TEXT,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_device_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_device_events_device_fkey"
    FOREIGN KEY ("device_id") REFERENCES "branch_hardware_devices"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_branch_dev_event_type" CHECK (
    "event_type" IN ('HEARTBEAT', 'TEST_PING', 'TEST_PRINT', 'PRINT_JOB', 'WEIGHT_READING', 'HL7_INGEST', 'DICOM_INGEST', 'ERROR')
  ),
  CONSTRAINT "chk_branch_dev_event_status" CHECK (
    "status" IN ('SUCCESS', 'FAILED', 'QUEUED')
  )
);

CREATE INDEX IF NOT EXISTS "idx_branch_dev_events_device_created"
  ON "branch_device_events" ("organization_id", "device_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "branch_bridge_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "label" TEXT NOT NULL DEFAULT 'Bridge LAN Cabang',
  "token_prefix" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMPTZ(6),
  "last_bridge_version" TEXT,
  "last_bridge_host" TEXT,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_bridge_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "uq_branch_bridge_tokens_hash" UNIQUE ("token_hash"),
  CONSTRAINT "branch_bridge_tokens_branch_org_fkey"
    FOREIGN KEY ("branch_id", "organization_id") REFERENCES "branches"("id", "organization_id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_branch_bridge_tokens_org_branch"
  ON "branch_bridge_tokens" ("organization_id", "branch_id", "is_active");

-- Grant & RLS Wajib untuk semua tabel tenant baru
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "branch_hardware_devices",
  "branch_device_events",
  "branch_bridge_tokens"
TO petcare_app;

ALTER TABLE "branch_hardware_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_hardware_devices" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "branch_hardware_devices";
CREATE POLICY "tenant_isolation_policy" ON "branch_hardware_devices" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

ALTER TABLE "branch_device_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_device_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "branch_device_events";
CREATE POLICY "tenant_isolation_policy" ON "branch_device_events" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

-- Catatan: branch_bridge_tokens dicari melalui token_hash SHA-256 saat Local Device Bridge
-- mengirim heartbeat (belum memiliki konteks tenant sebelumnya), lalu semua operasi
-- branch_hardware_devices dan branch_device_events dieksekusi di dalam transaksi tenant (RLS).
