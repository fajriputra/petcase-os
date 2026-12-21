# PetCare OS — Panduan Skema Prisma & Migrasi (Draf Finalisasi Fase 3)

- **Versi:** 2.3.0 (Finalisasi Fase 3 + Tambahan Paket Fase 1 — Node.js 24 LTS, Prisma 7.x, Tabel & Kolom DB 100% `snake_case`)
- **Baseline Terkunci (`ADR-0012` — `ACCEPTED`):** Node.js **24 LTS (`v24.x`)** + PostgreSQL **16 LTS (minimum 15+)** + Prisma **7.x** (`prisma-client` + `@prisma/adapter-pg` + `prisma.config.ts`, tervalidasi dengan **Node `v24.11.1` & Prisma CLI `7.10.1`**).
- **Status Validasi:** `prisma@7 validate` & dry-run DDL **LULUS (PASSED)** (161 model, 59 enum, 136 unique index, 176 index, 477 foreign key termasuk **167 composite tenant-safe FK** pada `organization_id`, **0 tabel non-snake_case**, **0 kolom non-snake_case**).
- **Gerbang Migrasi Produksi:** **BELUM ada file migrasi produksi yang dibuat.** Seluruh 14 ADR (`0001`–`0014`) kini berstatus `ACCEPTED` (dengan gerbang tinjauan pakar pra-produksi wajib pada `0005`/`0006`/`0007`/`0014`); migrasi (`M00`–`M08`) akan dihasilkan secara bersih pada fondasi repositori Fase 7.

---

## 1. Konfigurasi Prisma 7, Driver Adapter & Organisasi Multi-File

### 1.1 Blueprint Runtime Prisma 7 & `prisma.config.ts` (Pengaturan Fase 7)
Prisma 7 menghapus `url` dari `schema.prisma` dan menggunakan generator TypeScript bebas-Rust `prisma-client` yang dipasangkan dengan `prisma.config.ts` dan `@prisma/adapter-pg`:

```ts
// prisma.config.ts (to be committed in Phase 7 repository setup)
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema', // or 'schema.prisma' before splitting
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
```

Pada runtime di NestJS (`PrismaService`), lakukan instansiasi `PrismaClient` dengan `@prisma/adapter-pg` yang didukung oleh `pg.Pool` (dikonfigurasi untuk PgBouncer `transaction` pooling dan peran non-superuser `petcare_app` dengan `NOBYPASSRLS`). Setiap unit kerja tenant dijalankan di dalam `$transaction(async (tx) => { await tx.$executeRaw\`SELECT set_config('app.current_organization_id', \${orgId}, true)\`; ... })`.

### 1.2 Tata Letak Skema Multi-File
Skema Fase 3 yang telah difinalisasi disampaikan dalam bentuk satu file `schema.prisma` tervalidasi (161 model lintas 15 domain logis + paket tambahan Fase 1) untuk inspeksi menyeluruh. Pada Fase 7, pisahkan secara native melalui `prisma.config.ts` (`schema: 'prisma/schema'`) tanpa menduplikasi model:

1. `00_base.prisma` — `generator`, `datasource`, enum bersama
2. `01_platform_localization.prisma` — `CountryConfiguration`, `Organization`, `OrganizationLocalization`, `Branch`, `BranchOperatingHour`, `BranchHoliday`, `Department`
3. `02_identity_rbac.prisma` — `User`, `UserIdentity`, `UserSession`, `PasswordResetToken`, `MfaFactor`, `PlatformAdminAccessGrant`, `Membership`, `MembershipBranch`, `Role`, `Permission`, `RolePermission`, `MembershipRole`
4. `03_saas_entitlements.prisma` — `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord`
5. `04_reliability_storage_audit.prisma` — `FileAsset`, `IdempotencyRecord`, `OutboxEvent`, `DocumentSequence`, `AuditLog`, `MedicalAccessLog`
6. `05_customer_patient.prisma` — `Customer*`, `Species`, `Breed`, `Pet*`
7. `06_scheduling.prisma` — `Service`, `Resource*`, `Appointment*`, `BookingChange`, `QueueTicket`
8. `07_clinical.prisma` — `Encounter`, `Observation*`, `Diagnosis*`, `TreatmentPlan*`, `Procedure*`, `Consent*`, `MedicalAmendment`, `VaccinationRecord`, `Referral`, `DischargeSummary`
9. `08_inventory_procurement.prisma` — `Product*`, `UnitOfMeasure`, `Warehouse*`, `Stock*`, `Supplier*`, `PurchaseOrder*`, `GoodsReceipt*`
10. `09_pharmacy.prisma` — `Drug*`, `Prescription*`, `Dispensing*`, `MedicationAdministration`, `ControlledMedicineLog`, `MedicationRecall`
11. `10_hospital.prisma` — `Ward`, `Room`, `Bed`, `Admission`, `BedAssignment`, `PatientMonitoring`, `NursingNote`, `DoctorRound`, `Handover`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment`
12. `11_surgery.prisma` — `Surgery*`, `Anesthesia*`, `SurgicalNote`, `RecoveryRecord`
13. `12_retail_finance.prisma` — `Currency`, `ExchangeRate`, `TaxRate`, `CashSession`, `CashMovement`, `Sale*`, `Invoice*`, `Payment*`, `CreditNote*`, `Refund`, `Expense`, `PaymentWebhookEvent`
14. `13_pet_services.prisma` — `Grooming*`, `Boarding*`
15. `14_governance_ecosystem.prisma` — `Approval*`, `ClinicalProtocol*`, `ClinicalIncident`, `CorrectiveAction`, `DataRetentionPolicy`, `Notification*`, `IntegrationCredential`, `Webhook*`, `ExternalReference`

---

## 2. Konvensi Skema yang Ditegakkan

- **Standar Penamaan (`ADR-0012` — `ACCEPTED`):**
  - Model Prisma: **`PascalCase`** (tunggal, misalnya `InvoiceLine`, `StockMovement`).
  - Field Prisma: **`camelCase`** (misalnya `organizationId`, `isActiveClaim`, `createdAt`).
  - Nama tabel PostgreSQL (`@@map`) & nama kolom (`@map`): **100% `snake_case`** (misalnya `invoice_lines.organization_id`, `invoice_lines.is_active_claim`, `invoice_lines.created_at`). Setiap field skalar multi-kata (1.280 kolom di 154 model) membawa `@map("snake_case")` secara eksplisit.
- **Primary key:** `id String @id @default(uuid()) @db.Uuid` (kecuali PK kode ISO pada `Currency.code`).
- **Timestamp:**
  - Tabel yang dapat diubah (mutable): `createdAt DateTime @default(now()) @db.Timestamptz(6)` + `updatedAt DateTime @updatedAt @db.Timestamptz(6)`.
  - Tabel immutable append-only (`StockMovement`, `AuditLog`, `MedicalAccessLog`, `MedicalAmendment`, `BookingChange`, `ConsentSignature`, `ApprovalAction`, `PatientMonitoring`, `AnesthesiaObservation`, `Handover`, `CashMovement`, `PaymentWebhookEvent`, `WebhookDelivery`, `UsageRecord`): hanya `createdAt`/`occurredAt` — **tanpa `updatedAt`**.
- **Soft deletion:** `deletedAt DateTime? @db.Timestamptz(6)` secara eksklusif hanya pada data master yang dapat diubah (`Organization`, `Branch`, `Department`, `Customer`, `Pet`, `Service`, `Resource`, `Product*`, `Warehouse*`, `Supplier`, `Ward`/`Room`/`Bed`, `BoardingFacilityRoom`, `FileAsset`). Tidak pernah diterapkan pada tabel klinis yang sudah difinalisasi atau tabel keuangan/buku besar yang sudah diposting.
- **Optimistic locking:** `version Int @default(1)` pada seluruh 14 agregat kolaboratif/stateful (`Appointment`, `Encounter`, `Prescription`, `Dispensing`, `Admission`, `Surgery`, `PurchaseOrder`, `StockCount`, `StockTransfer`, `Invoice`, `Sale`, `CashSession`, `GroomingBooking`, `BoardingReservation`).
- **Presisi numerik:** Moneter `@db.Decimal(20, 4)`; kuantitas `@db.Decimal(20, 6)`; berat `@db.Decimal(10, 4)`; kurs valuta asing (FX) `@db.Decimal(20, 8)`. Tidak pernah menggunakan `Float`.
- **Perilaku penghapusan (Delete behavior):** `onDelete: Restrict` di seluruh relasi domain, klinis, inventori, dan keuangan; `onDelete: Cascade` dibatasi secara ketat hanya pada entitas anak kredensial pengguna yang efemeral (`UserIdentity`, `UserSession`, `PasswordResetToken`, `MfaFactor`).
- **FK aman-tenant (Tenant-safe FKs):**
  - Seluruh 134 tabel yang sepenuhnya milik tenant membawa `organizationId` non-null.
  - Seluruh tabel induk milik tenant yang direferensikan oleh tabel anak tenant mendeklarasikan `@@unique([id, organizationId])`.
  - Seluruh FK induk tenant yang wajib menggunakan relasi komposit Prisma `fields: [parentId, organizationId], references: [id, organizationId]` (**163 composite tenant FK** dihasilkan secara otomatis).
  - Seluruh FK induk tenant yang opsional (`String?`) menggunakan relasi Prisma satu kolom yang dilengkapi dengan migrasi SQL composite FK `MATCH SIMPLE` PostgreSQL (Bagian 3.2).

---

## 3. Fitur PostgreSQL yang Memerlukan Migrasi SQL Mentah Pendamping (`ADR-0012`)

Prisma Schema DSL tidak dapat merepresentasikan invarian keamanan dan konkurensi PostgreSQL 15+/16 berikut ini. Semuanya WAJIB dibuat melalui `prisma migrate dev --create-only` dan di-commit sebagai migrasi SQL berversi dalam urutan dependensi yang ketat:

### 3.1 Ekstensi (`M00_extensions`)
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

### 3.2 Composite Tenant FK Opsional/Nullable — `MATCH SIMPLE` (`M02_nullable_tenant_fks`)
Di PostgreSQL, composite `FOREIGN KEY (nullable_parent_id, organization_id) REFERENCES parent(id, organization_id)` secara default menggunakan `MATCH SIMPLE`: ketika `nullable_parent_id IS NULL`, baris tetap valid; kapan pun `nullable_parent_id IS NOT NULL`, PostgreSQL **menjamin** `parent.organization_id = child.organization_id`! Wajib diterapkan pada seluruh referensi milik tenant yang opsional:
- `membership_roles(branch_id, organization_id) -> branches(id, organization_id)`
- `file_assets(branch_id, organization_id) -> branches(id, organization_id)`
- `document_sequences(branch_id, organization_id) -> branches(id, organization_id)`
- `pet_weight_records(encounter_id, organization_id) -> encounters(id, organization_id)`
- `appointments(deposit_invoice_id, organization_id) -> invoices(id, organization_id)`
- `queue_tickets(appointment_id, organization_id) -> appointments(id, organization_id)`
- `encounters(appointment_id, organization_id) -> appointments(id, organization_id)` & `(admission_id, organization_id) -> admissions(id, organization_id)`
- `treatment_plan_items(procedure_id, organization_id) -> procedure_catalog(id, organization_id)`
- `procedure_executions(procedure_id, organization_id) -> procedure_catalog(id, organization_id)`
- `consents(consent_template_id|encounter_id|surgery_id|admission_id|signed_document_asset_id, organization_id)`
- `vaccination_records(encounter_id|product_variant_id|product_batch_id, organization_id)`
- `discharge_summaries(encounter_id|admission_id, organization_id)`
- `products(category_id, organization_id)`, `product_categories(parent_id, organization_id)`
- `product_variants(unit_of_measure_id|tax_rate_id, organization_id)`, `services(tax_rate_id, organization_id)`
- `warehouses(branch_id, organization_id)`
- `stock_movements(branch_id|batch_id, organization_id)`, `stock_balances(batch_id, organization_id)`
- `stock_counts(branch_id, organization_id)`, `stock_count_lines(batch_id, organization_id)`, `stock_transfer_lines(source_batch_id, organization_id)`
- `goods_receipts(purchase_order_id, organization_id)`, `goods_receipt_lines(purchase_order_line_id|product_batch_id, organization_id)`
- `supplier_returns(purchase_order_id, organization_id)`, `supplier_return_lines(product_batch_id, organization_id)`
- `prescription_items(product_variant_id|unit_of_measure_id, organization_id)`, `dispensing_items(product_batch_id, organization_id)`
- `medication_administrations(admission_id|prescription_id|prescription_item_id|product_batch_id|source_warehouse_id, organization_id)`
- `controlled_medicine_logs(product_batch_id, organization_id)`, `medication_recalls(product_batch_id, organization_id)`
- `emergency_cases(admission_id, organization_id)`
- `surgeries(encounter_id|admission_id|operating_room_id, organization_id)`, `surgery_material_usages(product_batch_id, organization_id)`
- `sales(customer_id|cash_session_id|invoice_id, organization_id)`
- `invoices(customer_id, organization_id)`, `invoice_lines(tax_rate_id, organization_id)`
- `payments(cash_session_id, organization_id)`, `credit_notes(customer_id, organization_id)`, `refunds(credit_note_id, organization_id)`
- `grooming_bookings(station_resource_id, organization_id)`, `clinical_incidents(pet_id, organization_id)`
- `notification_preferences(customer_id, organization_id)`, `notification_deliveries(recipient_customer_id, organization_id)`

### 3.3 Constraint Unik Null-Safe & Partial Unique Index (`M03_unique_and_partial_indexes`)
```sql
-- 1. Null-safe uniqueness (PostgreSQL 15+ UNIQUE NULLS NOT DISTINCT)
ALTER TABLE stock_balances
  ADD CONSTRAINT uq_stock_balances_nullsafe
  UNIQUE NULLS NOT DISTINCT (organization_id, warehouse_id, product_variant_id, batch_id);

ALTER TABLE membership_roles
  ADD CONSTRAINT uq_membership_roles_nullsafe
  UNIQUE NULLS NOT DISTINCT (organization_id, membership_id, role_id, branch_id);

ALTER TABLE diagnosis_catalog
  ADD CONSTRAINT uq_diagnosis_catalog_nullsafe
  UNIQUE NULLS NOT DISTINCT (organization_id, code_system, code);

ALTER TABLE document_sequences
  ADD CONSTRAINT uq_document_sequences_nullsafe
  UNIQUE NULLS NOT DISTINCT (organization_id, branch_id, document_type, period_key);

-- 2. Partial unique indexes (Active occupancy, primary owner, payment provider, anti-double-billing, identifiers)
CREATE UNIQUE INDEX uq_bed_assignments_active_bed
  ON bed_assignments (bed_id) WHERE released_at IS NULL;

CREATE UNIQUE INDEX uq_bed_assignments_active_admission
  ON bed_assignments (admission_id) WHERE released_at IS NULL;

CREATE UNIQUE INDEX uq_boarding_stays_active_room
  ON boarding_stays (boarding_facility_room_id) WHERE checked_out_at IS NULL;

CREATE UNIQUE INDEX uq_pet_owners_active_primary
  ON pet_owners (organization_id, pet_id) WHERE is_primary = true AND valid_until IS NULL;

CREATE UNIQUE INDEX uq_payments_provider_ref
  ON payments (provider, provider_ref) WHERE provider_ref IS NOT NULL;

CREATE UNIQUE INDEX uq_pets_org_microchip
  ON pets (organization_id, microchip_no) WHERE microchip_no IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_product_variants_org_barcode
  ON product_variants (organization_id, barcode) WHERE barcode IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_invoice_lines_active_billing_claim
  ON invoice_lines (organization_id, source_type, source_id)
  WHERE source_id IS NOT NULL AND is_active_claim = true;

CREATE UNIQUE INDEX uq_outbox_pending_poll
  ON outbox_events (next_attempt_at, id) WHERE status = 'PENDING';
```

### 3.4 Exclusion Constraint (`M04_exclusion_constraints`)
```sql
-- Prevent overlapping active resource reservations (staff, exam rooms, OR, grooming stations)
ALTER TABLE appointment_resources
  ADD CONSTRAINT excl_appointment_resources_no_overlap
  EXCLUDE USING gist (
    organization_id WITH =,
    resource_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (is_active = true);
```

### 3.5 Domain CHECK Constraint (`M05_check_constraints`)
- Interval waktu: `appointments(ends_at > starts_at)`, `appointment_resources(ends_at > starts_at)`, `bed_assignments(released_at IS NULL OR released_at >= assigned_at)`, `pet_owners(valid_until IS NULL OR valid_until >= valid_from)`, `boarding_reservations(planned_check_out > planned_check_in)`, `grooming_bookings(scheduled_ends_at > scheduled_starts_at)`.
- Kuantitas positif & batasan nilai: `prescription_items(quantity_prescribed > 0 AND quantity_dispensed >= 0 AND quantity_dispensed <= quantity_prescribed)`, `dispensing_items(quantity > 0)`, `stock_movements(quantity_delta <> 0)`, `stock_balances(quantity_reserved >= 0 AND quantity_reserved <= quantity_on_hand)` *(sesuaikan jika `ADR-0016*` mengizinkan stok negatif yang dapat dikonfigurasi)*, `purchase_order_lines(quantity_ordered > 0 AND quantity_received >= 0 AND unit_cost >= 0)`.
- Batasan keuangan: `invoices(subtotal >= 0 AND tax_total >= 0 AND discount_total >= 0 AND grand_total >= 0 AND amount_paid >= 0 AND amount_credited >= 0)`, `invoice_lines(quantity > 0 AND unit_price >= 0)`, `payments(amount > 0)`, `payment_allocations(amount > 0)`, `refunds(amount > 0)`, `credit_notes(grand_total >= 0)`.
- Integritas data: `stock_transfers(source_warehouse_id <> destination_warehouse_id)`, `drug_interaction_rules(drug_profile_a_id <> drug_profile_b_id)`.

### 3.6 Indeks Pencarian Full-Text / Trigram (`M06_trigram_search_indexes`)
```sql
CREATE INDEX idx_customers_full_name_trgm ON customers USING gin (full_name gin_trgm_ops);
CREATE INDEX idx_pets_name_trgm ON pets USING gin (name gin_trgm_ops);
CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
```

### 3.7 Role Basis Data, Perlindungan Append-Only & PostgreSQL RLS (`M07_roles_append_only_rls`)
- Sediakan dua role PostgreSQL yang terpisah:
  1. `petcare_migrator` (pemilik tabel, digunakan secara ketat oleh migrasi CI/CD).
  2. `petcare_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`, digunakan oleh NestJS API & BullMQ Workers).
- Cabut hak akses destruktif pada tabel immutable:
  ```sql
  REVOKE UPDATE, DELETE, TRUNCATE ON
    audit_logs, medical_access_logs, stock_movements, medical_amendments,
    controlled_medicine_logs, booking_changes, consent_signatures, approval_actions,
    patient_monitorings, anesthesia_observations, handovers, cash_movements,
    payment_webhook_events, webhook_deliveries
  FROM petcare_app;
  ```
- Aktifkan `ENABLE ROW LEVEL SECURITY` dan `FORCE ROW LEVEL SECURITY` pada seluruh 134 tabel yang sepenuhnya milik tenant (serta kebijakan khusus pada 7 tabel hibrida) menggunakan `current_setting('app.current_organization_id', true)::uuid` bercakupan transaksi, dengan perilaku gagal tertutup (fail closed) ketika tidak ditetapkan (`ADR-0002`).

---

## 4. Rantai Dependensi Migrasi, Strategi Rollout & Rollback

### 4.1 Grafik Dependensi Migrasi Berurutan
```text
M00_extensions (btree_gist, pg_trgm)
  └─► M01_baseline_prisma_ddl (dihasilkan dari schema.prisma yang disetujui: 54 enum, 154 tabel, 455 FK, 296 indeks)
        ├─► M02_nullable_tenant_fks (composite FK MATCH SIMPLE untuk referensi tenant opsional)
        ├─► M03_unique_and_partial_indexes (UNIQUE NULLS NOT DISTINCT & partial unique index)
        ├─► M04_exclusion_constraints (anti-tumpang tindih btree_gist; bergantung pada M00 + M01)
        ├─► M05_check_constraints (batasan CHECK domain; bergantung pada M01)
        ├─► M06_trigram_search_indexes (pg_trgm GIN; bergantung pada M00 + M01)
        └─► M07_roles_append_only_rls (role DB, REVOKE UPDATE/DELETE, ENABLE/FORCE RLS; bergantung pada M01)
              └─► M08_reference_seed (CountryConfiguration, Currency, Species/Breed, Permissions, templat Plan sistem)
```

### 4.2 Kebijakan Zero-Downtime Rollout & Rollback
1. **Expand-and-Contract yang Ketat:** Jangan pernah menghapus atau mengganti nama kolom/tabel dalam satu rilis sementara replika API versi lama masih berjalan. Fase 1 men-deploy perubahan skema yang bersifat aditif (kolom nullable, tabel baru, `CREATE INDEX CONCURRENTLY`), Fase 2 men-deploy kode aplikasi yang membaca/menulis kolom baru, Fase 3 melakukan backfill serta menambahkan `NOT NULL`/constraint dengan `NOT VALID` diikuti `VALIDATE CONSTRAINT` (meminimalkan durasi penguncian tabel), dan Fase 4 menghapus kolom usang pada rilis berikutnya.
2. **Gerbang Verifikasi Pra-Produksi:** Setiap PR migrasi dijalankan pada kontainer PostgreSQL 16 yang bersih di CI, mengeksekusi `prisma migrate deploy`, menjalankan seluruh rangkaian pengujian lintas-tenant / RLS / konkurensi / deadlock, serta memverifikasi replay seed yang idempoten.
3. **Strategi Rollback:**
   - **Pra-produksi / Staging:** Skrip SQL down-migration pendamping untuk setiap migrasi (`docs/migrations/rollback/`) yang diuji pada snapshot staging.
   - **Produksi:** Ambil logical snapshot otomatis pra-deploy + verifikasi pengarsipan WAL/PITR berkelanjutan sebelum menjalankan `prisma migrate deploy`. Karena Prisma tidak mengeksekusi down-migration secara otomatis—dan rollback destruktif berisiko menghilangkan baris klinis/keuangan pasca-deploy—pemulihan produksi menggunakan **(a) migrasi korektif forward-fix** (diutamakan untuk bug aditif) atau **(b) pemulihan PITR ke LSN pra-migrasi** yang dipasangkan dengan object versioning Cloudflare R2 (`ADR-0007`) untuk kegagalan katastropik.
   - **Jangan pernah menjalankan `prisma db push` atau `prisma migrate reset` pada lingkungan staging atau produksi.**

---

## 5. Pola Transaksi (Tersinkronisasi dengan `ADR-0004`, `0005`, `0006`, `0013`)

### Pencatatan Stok (Transaksional Sinkron)
1. Mulai transaksi interaktif (`withTenantContext(orgId)` -> `SET LOCAL app.current_organization_id`).
2. Urutkan target `(warehouseId, productVariantId, batchId NULLS FIRST)` secara kanonis; jalankan `SELECT ... FOR UPDATE` pada `stock_balances` (sisipkan baris nol jika belum ada melalui `ON CONFLICT DO NOTHING` lalu kunci).
3. Validasi kuantitas tersedia, penarikan/kedaluwarsa batch, dan cakupan cabang gudang.
4. Sisipkan baris `StockMovement` yang immutable dengan `idempotencyKey`.
5. Perbarui `StockBalance.quantityOnHand` secara sinkron dalam transaksi yang sama.
6. Sisipkan `AuditLog` + `OutboxEvent` (misalnya `stock.low` jika melewati `reorderLevel`).
7. Commit.

### Callback Webhook Pembayaran (MVP Sub-Ledger Operasional)
1. Verifikasi tanda tangan HMAC raw-body secara timing-safe dan jendela timestamp replay.
2. Mulai transaksi; sisipkan `PaymentWebhookEvent` (`UNIQUE (provider, providerEventId)` — duplikat mengembalikan `200 OK`).
3. Identifikasi organisasi serta verifikasi nominal, mata uang, dan `providerRef`; jika tidak cocok, tandai `RECONCILIATION_FAILED`, kirim peringatan ke tim operasional, lalu commit.
4. Tetapkan `SET LOCAL app.current_organization_id`, kunci `Invoice` + `Payment`, validasi invarian alokasi, sisipkan `PaymentAllocation`, perbarui `Invoice.amountPaid`/`status` dan `Payment.status = SUCCEEDED`.
5. Sisipkan `AuditLog` + `OutboxEvent (payment.succeeded)` *(catatan: modul General Ledger pasca-MVP di masa mendatang akan mengonsumsi event ini secara asinkron; tidak ada `JournalEntry` yang diperlukan pada MVP sesuai `ADR-0006`)*.
6. Commit.

### Finalisasi Encounter
1. Mulai transaksi `withTenantContext(orgId)`.
2. Verifikasi izin klinisi, cakupan cabang, optimistic `version`, field klinis wajib, dan `attestationConfirmed = true`.
3. Secara atomik perbarui `Encounter` (`status = FINALIZED`, `finalizedAt`, `finalizedByUserId`, `version = version + 1`) dan kunci `FileAsset` yang tertaut (`isLockedByFinalizedRecord = true`).
4. Sisipkan `AuditLog` + `OutboxEvent (encounter.finalized)`.
5. Commit.
