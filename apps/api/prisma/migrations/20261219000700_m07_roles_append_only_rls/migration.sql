-- =============================================================================
-- M07: Role Aplikasi, Perlindungan Append-Only, Trigger Immutability & RLS (141 Tenant + 7 Hybrid)
-- Selaras dengan ADR-0002, ADR-0005, ADR-0006, dan ADR-0012
-- =============================================================================

-- 1. Pastikan role runtime aplikasi non-superuser (NOBYPASSRLS) tersedia (idempoten untuk CI & lokal)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    CREATE ROLE petcare_app LOGIN PASSWORD 'petcare_app_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO petcare_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO petcare_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO petcare_app;

-- 2. Cabut hak destruktif (UPDATE, DELETE, TRUNCATE) pada 13 tabel append-only ketat untuk petcare_app
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_logs", "medical_access_logs", "stock_movements", "medical_amendments", "controlled_medicine_logs", "booking_changes", "consent_signatures", "approval_actions", "patient_monitorings", "anesthesia_observations", "handovers", "cash_movements", "loyalty_point_ledgers" FROM petcare_app;

-- Cabut DELETE & TRUNCATE pada log webhook (status tetap dapat diperbarui saat rekonsiliasi/pengiriman)
REVOKE DELETE, TRUNCATE ON "payment_webhook_events", "webhook_deliveries" FROM petcare_app;

-- 3. Trigger Immutability Rekam Medis Terfinalisasi (ADR-0005)
CREATE OR REPLACE FUNCTION petcare_guard_encounter_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('FINALIZED', 'AMENDED', 'VOIDED') THEN
      RAISE EXCEPTION 'Encounter dengan status % bersifat immutable dan tidak dapat dihapus (ADR-0005)', OLD.status USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'VOIDED' THEN
    RAISE EXCEPTION 'Encounter yang sudah VOIDED bersifat immutable (ADR-0005)' USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.status IN ('FINALIZED', 'AMENDED') THEN
    -- Setelah FINALIZED/AMENDED, seluruh konten klinis dan identitas tidak boleh berubah.
    -- Hanya transisi status FINALIZED -> AMENDED (beserta version & updated_at) yang diizinkan.
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
      OR NEW.pet_id IS DISTINCT FROM OLD.pet_id
      OR NEW.appointment_id IS DISTINCT FROM OLD.appointment_id
      OR NEW.admission_id IS DISTINCT FROM OLD.admission_id
      OR NEW.attending_user_id IS DISTINCT FROM OLD.attending_user_id
      OR NEW.chief_complaint IS DISTINCT FROM OLD.chief_complaint
      OR NEW.subjective IS DISTINCT FROM OLD.subjective
      OR NEW.objective IS DISTINCT FROM OLD.objective
      OR NEW.assessment IS DISTINCT FROM OLD.assessment
      OR NEW.plan IS DISTINCT FROM OLD.plan
      OR NEW.finalized_at IS DISTINCT FROM OLD.finalized_at
      OR NEW.finalized_by_user_id IS DISTINCT FROM OLD.finalized_by_user_id
      OR NEW.voided_at IS DISTINCT FROM OLD.voided_at
      OR NEW.voided_by_user_id IS DISTINCT FROM OLD.voided_by_user_id
      OR NEW.void_reason IS DISTINCT FROM OLD.void_reason
      OR NEW.status NOT IN ('FINALIZED', 'AMENDED')
      OR (OLD.status = 'AMENDED' AND NEW.status <> 'AMENDED') THEN
      RAISE EXCEPTION 'Konten Encounter yang sudah FINALIZED/AMENDED bersifat immutable; gunakan medical_amendments (ADR-0005)' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_encounters_immutability" ON "encounters";
CREATE TRIGGER "trg_encounters_immutability"
  BEFORE UPDATE OR DELETE ON "encounters"
  FOR EACH ROW EXECUTE FUNCTION petcare_guard_encounter_immutability();

-- 4. Trigger Immutability Faktur Terposting (ADR-0006)
CREATE OR REPLACE FUNCTION petcare_guard_invoice_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'Invoice dengan status % tidak dapat dihapus; gunakan void atau credit_notes (ADR-0006)', OLD.status USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status <> 'DRAFT' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
      OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
      OR NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
      OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
      OR NEW.exchange_rate IS DISTINCT FROM OLD.exchange_rate
      OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
      OR NEW.tax_total IS DISTINCT FROM OLD.tax_total
      OR NEW.discount_total IS DISTINCT FROM OLD.discount_total
      OR NEW.grand_total IS DISTINCT FROM OLD.grand_total
      OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
      OR NEW.issued_by_user_id IS DISTINCT FROM OLD.issued_by_user_id
      OR NEW.status = 'DRAFT' THEN
      RAISE EXCEPTION 'Header Invoice terposting bersifat immutable; gunakan credit_notes atau void terkontrol (ADR-0006)' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_invoices_immutability" ON "invoices";
CREATE TRIGGER "trg_invoices_immutability"
  BEFORE UPDATE OR DELETE ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION petcare_guard_invoice_immutability();

-- 5. Fungsi Helper Konteks RLS Bercakupan Transaksi (SET LOCAL — Fail-Closed)
CREATE OR REPLACE FUNCTION petcare_current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_organization_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION petcare_auth_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.auth_user_id', true), '')::uuid;
$$;

GRANT EXECUTE ON FUNCTION petcare_current_org_id() TO petcare_app;
GRANT EXECUTE ON FUNCTION petcare_auth_user_id() TO petcare_app;

-- 6. Row-Level Security (ENABLE + FORCE) pada 141 tabel milik tenant
ALTER TABLE "organization_localizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_localizations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "organization_localizations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "branches" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "departments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "departments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "platform_admin_access_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_admin_access_grants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "platform_admin_access_grants" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_memberships_select" ON "memberships" FOR SELECT USING ("organization_id" = petcare_current_org_id() OR "user_id" = petcare_auth_user_id());
CREATE POLICY "tenant_memberships_insert" ON "memberships" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "tenant_memberships_update" ON "memberships" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "tenant_memberships_delete" ON "memberships" FOR DELETE USING ("organization_id" = petcare_current_org_id());
ALTER TABLE "membership_branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership_branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "membership_branches" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "roles" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "role_permissions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "membership_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership_roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "membership_roles" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "subscriptions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "subscription_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscription_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "subscription_items" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "organization_entitlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_entitlements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "organization_entitlements" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "usage_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usage_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "usage_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "file_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "file_assets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "file_assets" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "idempotency_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "idempotency_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "idempotency_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "outbox_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "outbox_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "outbox_events" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "document_sequences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_sequences" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "document_sequences" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "medical_access_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medical_access_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "medical_access_logs" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "customers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "customer_contacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_contacts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "customer_contacts" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "customer_addresses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_addresses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "customer_addresses" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "customer_consents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_consents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "customer_consents" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pets" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_owners" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_owners" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_owners" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_identifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_identifications" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_identifications" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_allergies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_allergies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_allergies" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_conditions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_conditions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_conditions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_weight_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_weight_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_weight_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "pet_photos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pet_photos" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "pet_photos" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "services" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "services" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "resources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resources" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "resources" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "resource_availabilities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resource_availabilities" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "resource_availabilities" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "appointments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "appointments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "appointment_services" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "appointment_services" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "appointment_services" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "appointment_resources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "appointment_resources" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "appointment_resources" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "booking_changes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "booking_changes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "booking_changes" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "queue_tickets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "queue_tickets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "queue_tickets" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "encounters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "encounters" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "encounters" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "observations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "observations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "observations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "encounter_diagnoses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "encounter_diagnoses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "encounter_diagnoses" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "treatment_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "treatment_plans" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "treatment_plans" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "treatment_plan_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "treatment_plan_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "treatment_plan_items" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "procedure_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "procedure_catalog" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "procedure_catalog" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "procedure_executions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "procedure_executions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "procedure_executions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "consent_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consent_templates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "consent_templates" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "consents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "consents" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "consent_signatures" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consent_signatures" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "consent_signatures" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "medical_amendments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medical_amendments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "medical_amendments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "vaccination_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vaccination_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "vaccination_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "referrals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referrals" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "referrals" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "discharge_summaries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "discharge_summaries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "discharge_summaries" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "product_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_categories" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "product_categories" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "units_of_measure" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "units_of_measure" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "units_of_measure" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "products" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "product_variants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_variants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "product_variants" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "warehouses" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "warehouse_locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouse_locations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "warehouse_locations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "product_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_batches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "product_batches" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_movements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_movements" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_balances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_balances" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_balances" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_counts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_counts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_counts" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_count_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_count_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_count_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_transfers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_transfers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "stock_transfer_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_transfer_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "stock_transfer_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "suppliers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "purchase_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "purchase_orders" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "purchase_order_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_order_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "purchase_order_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "goods_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "goods_receipts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "goods_receipts" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "goods_receipt_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "goods_receipt_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "goods_receipt_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "supplier_returns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_returns" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "supplier_returns" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "supplier_return_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_return_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "supplier_return_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "drug_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "drug_profiles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "drug_profiles" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "drug_interaction_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "drug_interaction_rules" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "drug_interaction_rules" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "prescriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "prescriptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "prescriptions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "prescription_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "prescription_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "prescription_items" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "dispensings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "dispensings" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "dispensings" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "dispensing_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "dispensing_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "dispensing_items" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "medication_administrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medication_administrations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "medication_administrations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "controlled_medicine_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "controlled_medicine_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "controlled_medicine_logs" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "medication_recalls" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medication_recalls" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "medication_recalls" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "wards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wards" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "wards" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "rooms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rooms" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "rooms" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "beds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "beds" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "beds" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "admissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "admissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "admissions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "bed_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bed_assignments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "bed_assignments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "patient_monitorings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "patient_monitorings" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "patient_monitorings" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "nursing_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "nursing_notes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "nursing_notes" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "doctor_rounds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "doctor_rounds" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "doctor_rounds" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "handovers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "handovers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "handovers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "feeding_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feeding_schedules" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "feeding_schedules" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "fluid_therapy_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fluid_therapy_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "fluid_therapy_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "emergency_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "emergency_cases" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "emergency_cases" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "triage_assessments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "triage_assessments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "triage_assessments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "surgeries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "surgeries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "surgeries" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "surgery_team_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "surgery_team_members" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "surgery_team_members" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "surgery_checklists" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "surgery_checklists" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "surgery_checklists" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "anesthesia_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "anesthesia_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "anesthesia_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "anesthesia_observations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "anesthesia_observations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "anesthesia_observations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "surgical_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "surgical_notes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "surgical_notes" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "recovery_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recovery_records" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "recovery_records" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "surgery_material_usages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "surgery_material_usages" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "surgery_material_usages" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "tax_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tax_rates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "tax_rates" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "cash_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cash_sessions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "cash_sessions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "cash_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cash_movements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "cash_movements" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "sales" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "sale_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sale_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "sale_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "invoices" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "invoice_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoice_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "invoice_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "payments" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "payment_allocations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_allocations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "payment_allocations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "credit_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "credit_notes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "credit_notes" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "credit_note_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "credit_note_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "credit_note_lines" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "refunds" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "refunds" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expenses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "expenses" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "grooming_bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "grooming_bookings" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "grooming_bookings" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "grooming_checklists" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "grooming_checklists" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "grooming_checklists" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "boarding_facility_rooms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_facility_rooms" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "boarding_facility_rooms" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "boarding_reservations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_reservations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "boarding_reservations" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "boarding_stays" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_stays" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "boarding_stays" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "boarding_daily_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boarding_daily_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "boarding_daily_logs" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "approval_workflows" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_workflows" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "approval_workflows" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "approval_steps" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_steps" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "approval_steps" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "approval_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "approval_requests" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "approval_actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_actions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "approval_actions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "clinical_protocols" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "clinical_protocols" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "clinical_protocols" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "clinical_protocol_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "clinical_protocol_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "clinical_protocol_versions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "clinical_incidents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "clinical_incidents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "clinical_incidents" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "corrective_actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "corrective_actions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "corrective_actions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "notification_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notification_preferences" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "notification_preferences" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "notification_deliveries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notification_deliveries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "notification_deliveries" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "integration_credentials" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "integration_credentials" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "integration_credentials" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "webhook_endpoints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_endpoints" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "webhook_endpoints" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "webhook_deliveries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_deliveries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "webhook_deliveries" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "external_references" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "external_references" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "external_references" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "branch_operating_hours" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_operating_hours" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "branch_operating_hours" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "branch_holidays" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_holidays" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "branch_holidays" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "tenant_whatsapp_channels" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_whatsapp_channels" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "tenant_whatsapp_channels" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "promo_vouchers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "promo_vouchers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "promo_vouchers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "voucher_redemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "voucher_redemptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "voucher_redemptions" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "loyalty_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_programs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "loyalty_programs" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
ALTER TABLE "loyalty_point_ledgers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_point_ledgers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy" ON "loyalty_point_ledgers" FOR ALL USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());

-- 7. Row-Level Security (ENABLE + FORCE) pada 5 tabel hibrida katalog/konfigurasi (baca global + milik tenant, tulis hanya milik tenant)
ALTER TABLE "observation_types" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "observation_types" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_catalog_select" ON "observation_types" FOR SELECT USING ("organization_id" IS NULL OR "organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_insert" ON "observation_types" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_update" ON "observation_types" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_delete" ON "observation_types" FOR DELETE USING ("organization_id" = petcare_current_org_id());
ALTER TABLE "diagnosis_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "diagnosis_catalog" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_catalog_select" ON "diagnosis_catalog" FOR SELECT USING ("organization_id" IS NULL OR "organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_insert" ON "diagnosis_catalog" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_update" ON "diagnosis_catalog" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_delete" ON "diagnosis_catalog" FOR DELETE USING ("organization_id" = petcare_current_org_id());
ALTER TABLE "exchange_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exchange_rates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_catalog_select" ON "exchange_rates" FOR SELECT USING ("organization_id" IS NULL OR "organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_insert" ON "exchange_rates" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_update" ON "exchange_rates" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_delete" ON "exchange_rates" FOR DELETE USING ("organization_id" = petcare_current_org_id());
ALTER TABLE "data_retention_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "data_retention_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_catalog_select" ON "data_retention_policies" FOR SELECT USING ("organization_id" IS NULL OR "organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_insert" ON "data_retention_policies" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_update" ON "data_retention_policies" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_delete" ON "data_retention_policies" FOR DELETE USING ("organization_id" = petcare_current_org_id());
ALTER TABLE "notification_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notification_templates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_catalog_select" ON "notification_templates" FOR SELECT USING ("organization_id" IS NULL OR "organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_insert" ON "notification_templates" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_update" ON "notification_templates" FOR UPDATE USING ("organization_id" = petcare_current_org_id()) WITH CHECK ("organization_id" = petcare_current_org_id());
CREATE POLICY "hybrid_catalog_delete" ON "notification_templates" FOR DELETE USING ("organization_id" = petcare_current_org_id());

-- 8. Row-Level Security (ENABLE + FORCE) pada 2 tabel hibrida keamanan/webhook (tenant hanya lihat/tulis miliknya; platform global butuh app.platform_scope = SYSTEM)
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_security_select" ON "audit_logs" FOR SELECT USING ("organization_id" = petcare_current_org_id() OR ("organization_id" IS NULL AND current_setting('app.platform_scope', true) = 'SYSTEM'));
CREATE POLICY "hybrid_security_insert" ON "audit_logs" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id() OR ("organization_id" IS NULL AND current_setting('app.platform_scope', true) = 'SYSTEM'));
ALTER TABLE "payment_webhook_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_webhook_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "hybrid_security_select" ON "payment_webhook_events" FOR SELECT USING ("organization_id" = petcare_current_org_id() OR ("organization_id" IS NULL AND current_setting('app.platform_scope', true) = 'SYSTEM'));
CREATE POLICY "hybrid_security_insert" ON "payment_webhook_events" FOR INSERT WITH CHECK ("organization_id" = petcare_current_org_id() OR ("organization_id" IS NULL AND current_setting('app.platform_scope', true) = 'SYSTEM'));
CREATE POLICY "hybrid_security_update" ON "payment_webhook_events" FOR UPDATE USING ("organization_id" = petcare_current_org_id() OR current_setting('app.platform_scope', true) = 'SYSTEM') WITH CHECK ("organization_id" = petcare_current_org_id() OR current_setting('app.platform_scope', true) = 'SYSTEM');
