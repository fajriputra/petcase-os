# PetCare OS — Arsitektur Data (Draf Finalisasi Fase 3)

- **Versi:** 2.3.0 (Finalisasi Fase 3 + Tambahan Paket Fase 1 — Node.js 24 LTS, Prisma 7.x, Penamaan DB 100% `snake_case`)
- **Target Runtime, Basis Data & ORM:** Node.js **24 LTS (`v24.x`)** + PostgreSQL **16 LTS (minimum 15+)** + Prisma **7.x** (`prisma-client` + `@prisma/adapter-pg` + `prisma.config.ts`)
- **Pemberitahuan Tata Kelola:** **Seluruh 14 ADR inti (`ADR-0001`–`0014`) berstatus `ACCEPTED`** sebagai baseline arsitektur rekayasa yang disetujui, dengan **gerbang tinjauan pakar pra-produksi wajib** yang dipertahankan secara eksplisit pada `ADR-0005` (Tinjauan kedokteran hewan `OQ-15`/`OQ-16`), `ADR-0006` (Tinjauan pajak Indonesia `OQ-24` & penyedia pembayaran `OQ-11`), `ADR-0007` (Residensi data `OQ-25`), dan `ADR-0014` (Batas minimum arsip hukum `OQ-25`).
- **Artefak Terkait:** `schema.prisma` (161 model, 59 enum, tabel & kolom DB 100% `snake_case`, tervalidasi via `Node v24.11.1 + Prisma CLI 7.10.1`), `02-PRISMA-SCHEMA.md`, `SCHEMA-COVERAGE.md`, `docs/analysis/ERD.md`, `docs/analysis/DATABASE-REVIEW.md`.

---

## 1. Tujuan Arsitektur

- Menegakkan **isolasi multi-tenant berlapis (defense-in-depth)** di tingkat organisasi (penjaga backend + composite tenant-safe foreign key + PostgreSQL RLS dengan `SET LOCAL` dan `NOBYPASSRLS`, sesuai `ADR-0002` & `ADR-0012`).
- Menegakkan **cakupan operasional tingkat cabang** sambil tetap menjaga **kontinuitas rekam medis pasien di seluruh organisasi** lintas cabang (`ADR-0003`).
- Mendukung **penetapan peran RBAC berbasis cabang** dan **entitlement SaaS modular yang ditegakkan di sisi server** (`ADR-0008`, `ADR-0014`).
- Memisahkan **niat klinis (`Prescription`)**, **pemenuhan farmasi (`Dispensing`)**, dan **eksekusi klinis aktual (`MedicationAdministration`)**.
- Menjamin **imutabilitas dengan amendemen yang dapat dilacak** untuk rekam klinis yang telah difinalisasi (`ADR-0005`), **buku besar pergerakan append-only dengan saldo transaksional sinkron** untuk inventori (`ADR-0004`), serta **sub-ledger operasional yang tidak dapat diubah (immutable) dengan semantik pembalikan/kredit** untuk keuangan (`ADR-0006`).
- Menjamin **idempotensi dan pengiriman event yang andal** melalui PostgreSQL `IdempotencyRecord`, `PaymentWebhookEvent`, dan `OutboxEvent` (`ADR-0010`, `ADR-0013`).
- Mempertahankan **satu modular monolith dan satu basis data PostgreSQL** pada tahap awal dengan kepemilikan modul yang ketat (`ADR-0001`).

---

## 2. Arsitektur Tenancy, Identitas & Cakupan Cabang

### 2.1 Hierarki

```text
Platform (Akar Referensi Global & Identitas)
├── CountryConfiguration, Currency, Species, Breed, Permission, Plan, PlanEntitlement
├── User (+ UserIdentity, UserSession, PasswordResetToken, MfaFactor)
├── PlatformAdminAccessGrant (Terbatas waktu, diaudit, default METADATA_ONLY)
└── Organization (Batas Utama Tenant & Penagihan)
    ├── OrganizationLocalization, Subscription, SubscriptionItem, OrganizationEntitlement, UsageRecord
    ├── Roles, RolePermissions, Memberships (branchScopeMode: EXPLICIT | ALL_BRANCHES), MembershipRoles (cakupan org atau cabang), MembershipBranches
    ├── Reliabilitas & Audit: IdempotencyRecord, OutboxEvent, DocumentSequence, FileAsset, AuditLog, MedicalAccessLog
    ├── Data Master Bersama Tingkat Organisasi:
    │   ├── Customers (+ Contacts, Addresses, Consents)
    │   ├── Pets / Pasien (+ PetOwners dengan masa berlaku efektif, Identifications, Allergies, Conditions, Weights, Photos)
    │   ├── Katalog (Service, ProductCategory, UnitOfMeasure, Product, ProductVariant, DrugProfile, DrugInteractionRule, DiagnosisCatalog, ObservationType, ProcedureCatalog, ConsentTemplate, Supplier, TaxRate)
    │   └── Gudang Pusat Opsional (Warehouse dengan branchId = NULL)
    └── Branch (Cakupan Fisik / Operasional; 1 cabang default dibuat otomatis untuk organisasi satu lokasi)
        ├── Departments, Resources (Staf, Ruang Periksa, Ruang Operasi/OR, Stasiun Grooming, Peralatan)
        ├── Warehouses (+ WarehouseLocations, ProductBatches, StockMovements, StockBalances, StockCounts)
        ├── Penjadwalan: Appointments, QueueTickets
        ├── Klinis: Encounters (+ Observations, Diagnoses, TreatmentPlans, Procedures, MedicalAmendments, Vaccinations, Consents, Referrals, DischargeSummaries)
        ├── Farmasi: Prescriptions, Dispensings, MedicationAdministrations, ControlledMedicineLogs
        ├── Rawat Inap / Rumah Sakit: Wards (terisolasi dari Boarding), Rooms, Beds, Admissions, BedAssignments, Monitorings, NursingNotes, DoctorRounds, Handovers, Feeding, Fluids, Emergency, Triage
        ├── Bedah: Surgeries (+ Team, Checklists, Anesthesia, SurgicalNotes, Recovery, MaterialUsage)
        ├── Layanan Hewan: GroomingBookings, BoardingFacilityRooms, BoardingReservations, BoardingStays, BoardingDailyLogs
        └── Ritel & Keuangan: CashSessions, CashMovements, Sales, Invoices, Payments, Allocations, CreditNotes, Refunds, Expenses, PurchaseOrders, GoodsReceipts, SupplierReturns
```

### 2.2 Klasifikasi Tenancy Tabel (Seluruh 161 Model)

| Klasifikasi | Jumlah | Tabel | Aturan RLS / Isolasi |
|---|---:|---|---|
| **Akar Tenant (Tenant Root)** | 1 | `Organization` | Dibatasi pada `organizationId` aktif (atau keanggotaan pengguna yang terautentikasi). |
| **Referensi Global Platform & Autentikasi** | 12 | `CountryConfiguration`, `Currency`, `Species`, `Breed`, `Permission`, `Plan`, `PlanEntitlement`, `User`, `UserIdentity`, `UserSession`, `PasswordResetToken`, `MfaFactor` | Tanpa `organizationId`; katalog global bersifat hanya-baca (read-only) bagi tenant; tabel autentikasi diakses melalui `withSystemAuthContext()` dengan cakupan sempit. |
| **Hibrida Global-atau-Tenant (`organizationId String?`)** | 7 | `AuditLog`, `ObservationType`, `DiagnosisCatalog`, `ExchangeRate`, `PaymentWebhookEvent`, `DataRetentionPolicy`, `NotificationTemplate` | Kebijakan RLS mengizinkan `organization_id = current_org` (dan hanya-baca `organization_id IS NULL` untuk katalog bersama; `AuditLog` & `PaymentWebhookEvent` dengan `NULL` dibatasi hanya untuk peran sistem/platform). |
| **Sepenuhnya Milik Tenant (`organizationId String`)** | 141 | Seluruh tabel operasional, klinis, inventori, farmasi, rawat inap, bedah, grooming/boarding, ritel, keuangan, promo/loyalitas (`PromoVoucher`, `VoucherRedemption`, `LoyaltyProgram`, `LoyaltyPointLedger`), jam operasional/libur cabang (`BranchOperatingHour`, `BranchHoliday`), kanal WA tenant (`TenantWhatsappChannel`), tata kelola, notifikasi, integrasi, serta tabel anak/junction | `organizationId` non-null pada **100% tabel anak milik tenant**; ditegakkan melalui **167 composite tenant FK Prisma** + FK SQL pendamping `MATCH SIMPLE` + PostgreSQL RLS (`SET LOCAL` + `NOBYPASSRLS`). |

### 2.3 Matriks Baca vs Tulis Lintas Cabang (`ADR-0003`, `ADR-0008`)

| Pola Cakupan Sumber Daya | Domain / Entitas | Aturan Dalam Organisasi yang Sama |
|---|---|---|
| **`ORG_WIDE`** | `Customer`, `Pet`, katalog master (`Product`, `ProductVariant`, `Service`, `Supplier`, `TaxRate`), `OrganizationEntitlement`, `ApprovalWorkflow` | Dapat diakses di seluruh organisasi sesuai izin RBAC; tidak memerlukan header `X-Branch-Id`. |
| **`ORG_READ_BRANCH_WRITE`** | Kontinuitas klinis pasien (`PetAllergy`, `PetCondition`, `PetWeightRecord`, `VaccinationRecord`, `Encounter`, `MedicalAmendment`, `Prescription`, ringkasan `Admission`, `DischargeSummary`, `FileAsset` klinis) | Klinisi dengan izin baca klinis yang sah dapat **membaca** riwayat pasien lintas cabang dalam organisasi yang sama (dicatat ke `MedicalAccessLog`); tindakan **membuat/mengubah/memfinalisasi** dikunci secara ketat hanya pada cabang yang diberi akses. |
| **`BRANCH_SCOPED`** | `Department`, `Resource`, `Appointment`, `QueueTicket`, `Warehouse`/`StockBalance`/`StockMovement` cabang, `Dispensing`, `Ward`/`Bed`/`BedAssignment`, `Surgery`, `GroomingBooking`, `BoardingStay`, `CashSession`, `Sale`, `Invoice`, `Payment`, `CreditNote`, `Refund`, `Expense`, `PurchaseOrder`, `GoodsReceipt` | Baik **baca maupun tulis** memerlukan hak `MembershipBranch` yang aktif untuk `branchId` sumber daya terkait (atau `Membership.branchScopeMode = ALL_BRANCHES`). Ketidakcocokan `X-Branch-Id` akan gagal tertutup / fail closed (`403`/`404`). |
| **`CENTRAL_INVENTORY`** | `Warehouse` dengan `branchId IS NULL` serta `StockTransfer` antar cabang/gudang pusat | Memerlukan izin RBAC khusus inventori pusat atau `ALL_BRANCHES`. |

---

## 3. Batas Kepemilikan Domain Kanonis (15 Domain)

Untuk menyelesaikan temuan Fase 0–1 `DM-02` / `AR-04`, seluruh domain platform yang aktif kini memiliki kepemilikan data yang eksplisit (domain yang ditunda pasca-MVP didokumentasikan pada `SCHEMA-COVERAGE.md`):

| # | Domain / Bounded Context | Memiliki (Tabel Otoritatif) | Tidak Boleh Memiliki | Pola Cakupan |
|---|---|---|---|---|
| 1 | **Inti Platform & Identitas** | `CountryConfiguration`, `Organization`, `OrganizationLocalization`, `Branch`, `Department`, `User`, `UserIdentity`, `UserSession`, `PasswordResetToken`, `MfaFactor`, `PlatformAdminAccessGrant`, `Membership`, `MembershipBranch`, `Role`, `Permission`, `RolePermission`, `MembershipRole`, `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord`, `IdempotencyRecord`, `OutboxEvent`, `DocumentSequence` | Dokumentasi klinis, buku besar stok/keuangan | Global + Org + Cabang |
| 2 | **Penyimpanan Berkas** *(Layanan Platform Bersama)* | `FileAsset` | Aturan otorisasi klinis/bisnis (didelegasikan ke kebijakan pemilik sumber daya) | Org + Cabang Opsional |
| 3 | **Pelanggan (Customer)** | `Customer`, `CustomerContact`, `CustomerAddress`, `CustomerConsent` | Diagnosis medis, saldo penagihan | `ORG_WIDE` |
| 4 | **Pasien (Patient)** | `Species`, `Breed`, `Pet`, `PetOwner` *(riwayat dengan tanggal efektif)*, `PetIdentification`, `PetAllergy`, `PetCondition`, `PetWeightRecord`, `PetPhoto` | Catatan SOAP encounter, penagihan | Global (`Species`/`Breed`) + `ORG_WIDE` |
| 5 | **Penjadwalan (Scheduling)** | `Service`, `Resource`, `ResourceAvailability`, `Appointment`, `AppointmentService`, `AppointmentResource`, `BookingChange`, `QueueTicket` | Keputusan klinis, stok | `BRANCH_SCOPED` |
| 6 | **Klinis Veteriner (Veterinary Clinical)** | `Encounter`, `ObservationType`, `Observation`, `DiagnosisCatalog`, `EncounterDiagnosis`, `TreatmentPlan`, `TreatmentPlanItem`, `ProcedureCatalog`, `ProcedureExecution`, `ConsentTemplate`, `Consent`, `ConsentSignature`, `MedicalAmendment`, `VaccinationRecord`, `Referral`, `DischargeSummary` | Saldo stok, pemenuhan farmasi, faktur | `ORG_READ_BRANCH_WRITE` |
| 7 | **Farmasi (Pharmacy)** | `DrugProfile`, `DrugInteractionRule`, `Prescription`, `PrescriptionItem`, `Dispensing`, `DispensingItem`, `MedicationAdministration`, `ControlledMedicineLog`, `MedicationRecall` | Penjualan ritel umum, mutasi langsung saldo stok (memanggil facade Inventory) | `ORG_READ_BRANCH_WRITE` (Rx) / `BRANCH_SCOPED` (Dispensing) |
| 8 | **Inventori (Inventory)** | `ProductCategory`, `UnitOfMeasure`, `Product`, `ProductVariant`, `Warehouse`, `WarehouseLocation`, `ProductBatch`, `StockMovement`, `StockBalance`, `StockCount`, `StockCountLine`, `StockTransfer`, `StockTransferLine` | Niat klinis resep, faktur pemasok | Katalog `ORG_WIDE`; Stok `BRANCH_SCOPED` / `CENTRAL_INVENTORY` |
| 9 | **Pengadaan (Procurement)** | `Supplier`, `PurchaseOrder`, `PurchaseOrderLine`, `GoodsReceipt`, `GoodsReceiptLine`, `SupplierReturn`, `SupplierReturnLine` | Penjualan POS ritel, mutasi langsung saldo stok (memanggil facade Inventory) | Pemasok `ORG_WIDE`; Dokumen `BRANCH_SCOPED` |
| 10 | **Rawat Inap (Hospitalization)** | `Ward`, `Room`, `Bed`, `Admission`, `BedAssignment`, `PatientMonitoring`, `NursingNote`, `DoctorRound`, `Handover`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment` | Kamar penitipan komersial (boarding), buku besar stok | `BRANCH_SCOPED` (ringkasan `ORG_READ`) |
| 11 | **Bedah (Surgery)** *(Sub-Domain Khusus)* | `Surgery`, `SurgeryTeamMember`, `SurgeryChecklist`, `AnesthesiaRecord`, `AnesthesiaObservation`, `SurgicalNote`, `RecoveryRecord`, `SurgeryMaterialUsage` | Buku besar stok umum (memanggil facade Inventory untuk konsumsi material) | `BRANCH_SCOPED` |
| 12 | **Ritel, POS & Keuangan (Sub-Ledger)** | `Currency`, `ExchangeRate`, `TaxRate`, `CashSession`, `CashMovement`, `Sale`, `SaleLine`, `Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `CreditNote`, `CreditNoteLine`, `Refund`, `Expense`, `PaymentWebhookEvent` | Otoritas klinis, mutasi langsung saldo stok | `BRANCH_SCOPED` (Katalog `ORG_WIDE`) |
| 13 | **Layanan Hewan (Grooming & Boarding)** | `GroomingBooking`, `GroomingChecklist`, `BoardingFacilityRoom`, `BoardingReservation`, `BoardingStay`, `BoardingDailyLog` | Bangsal/tempat tidur klinis, diagnosis medis | `BRANCH_SCOPED` |
| 14 | **Tata Kelola & Audit (Governance & Audit)** | `AuditLog`, `MedicalAccessLog`, `ApprovalWorkflow`, `ApprovalStep`, `ApprovalRequest`, `ApprovalAction`, `ClinicalProtocol`, `ClinicalProtocolVersion`, `ClinicalIncident`, `CorrectiveAction`, `DataRetentionPolicy` | Eksekusi state spesifik domain | `ORG_WIDE` / Hibrida |
| 15 | **Notifikasi & Integrasi** | `NotificationTemplate`, `NotificationPreference`, `NotificationDelivery`, `IntegrationCredential`, `WebhookEndpoint`, `WebhookDelivery`, `ExternalReference` | Sumber kebenaran (source of truth) bisnis inti | `ORG_WIDE` |

> **Domain yang Ditunda Secara Eksplisit (Pasca-MVP / Menunggu Penguncian Ruang Lingkup):** Akuntansi Buku Besar Penuh / General Ledger (`Account`, `JournalEntry`, `JournalEntryLine`), Etalase E-commerce & Pengiriman (`CustomerOrder`), Laboratorium & Radiologi/DICOM (`LabOrder`, `ImagingStudy`), Bank Darah & ICU Lanjutan, Reservasi Inventori & Lapisan Biaya (`ADR-0016*`), Proyeksi Pelaporan Khusus / Read Models, serta Provenans AI Asistif (`ADR-0021*`). Lihat `SCHEMA-COVERAGE.md` untuk pelacakan penundaan selengkapnya.

---

## 4. Ringkasan Entity Relationship Tingkat Tinggi

*(ERD lengkap per domain yang mencakup seluruh 154 entitas didokumentasikan pada `docs/analysis/ERD.md`.)*

```mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : has
  ORGANIZATION ||--o{ MEMBERSHIP : has
  ORGANIZATION ||--o{ SUBSCRIPTION : subscribes
  ORGANIZATION ||--o{ ORGANIZATION_ENTITLEMENT : grants
  USER ||--o{ MEMBERSHIP : joins
  MEMBERSHIP ||--o{ MEMBERSHIP_ROLE : assigned
  MEMBERSHIP ||--o{ MEMBERSHIP_BRANCH : scoped_to
  BRANCH ||--o{ MEMBERSHIP_BRANCH : permits
  ROLE ||--o{ MEMBERSHIP_ROLE : grants
  ROLE ||--o{ ROLE_PERMISSION : contains
  PERMISSION ||--o{ ROLE_PERMISSION : maps

  ORGANIZATION ||--o{ CUSTOMER : owns
  ORGANIZATION ||--o{ PET : registers
  CUSTOMER ||--o{ PET_OWNER : associated
  PET ||--o{ PET_OWNER : has
  PET ||--o{ PET_ALLERGY : flags

  BRANCH ||--o{ APPOINTMENT : hosts
  PET ||--o{ APPOINTMENT : books
  APPOINTMENT ||--o{ APPOINTMENT_RESOURCE : reserves
  APPOINTMENT |o--o{ ENCOUNTER : initiates
  PET ||--o{ ENCOUNTER : receives
  ENCOUNTER ||--o{ OBSERVATION : records
  ENCOUNTER ||--o{ ENCOUNTER_DIAGNOSIS : assessed
  ENCOUNTER ||--o{ MEDICAL_AMENDMENT : amended_by
  ENCOUNTER ||--o{ PRESCRIPTION : orders

  PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : contains
  PRESCRIPTION ||--o{ DISPENSING : fulfilled_by
  DISPENSING ||--o{ DISPENSING_ITEM : dispenses
  WAREHOUSE ||--o{ DISPENSING : supplies
  PRODUCT ||--o{ PRODUCT_VARIANT : has
  PRODUCT_VARIANT ||--o{ DISPENSING_ITEM : fulfilled_as
  WAREHOUSE ||--o{ STOCK_MOVEMENT : records
  PRODUCT_VARIANT ||--o{ STOCK_MOVEMENT : moved
  WAREHOUSE ||--o{ STOCK_BALANCE : projects
  PRODUCT_VARIANT ||--o{ STOCK_BALANCE : balanced

  PET ||--o{ ADMISSION : admitted
  ADMISSION ||--o{ BED_ASSIGNMENT : occupies
  BED ||--o{ BED_ASSIGNMENT : assigned
  PET ||--o{ SURGERY : undergoes

  BRANCH ||--o{ INVOICE : issues
  INVOICE ||--o{ INVOICE_LINE : contains
  INVOICE ||--o{ PAYMENT_ALLOCATION : settled_by
  PAYMENT ||--o{ PAYMENT_ALLOCATION : allocated
  INVOICE ||--o{ CREDIT_NOTE : credited_by
  PAYMENT ||--o{ REFUND : refunded_by
```

---

## 5. Desain Agregat Kritis, Transaksi, Konkurensi & Idempotensi

Seluruh transaksi ACID lintas modul dieksekusi di dalam `TransactionContext` bersama (`ADR-0001`, meneruskan satu `Prisma.TransactionClient` dengan `SET LOCAL app.current_organization_id` sesuai `ADR-0002`).

### 5.1 Finalisasi & Amendemen Encounter Klinis (`ADR-0005`)
- **Aggregate Root:** `Encounter` (dengan optimistic locking `version`).
- **Transaksi Finalisasi:**
  1. Verifikasi otorisasi klinisi, cakupan cabang, kesesuaian `version`, field klinis wajib, dan atestasi (`attestationConfirmed = true`).
  2. Secara atomik tetapkan `status = FINALIZED`, `finalizedAt`, `finalizedByUserId`, `version = version + 1`.
  3. Kunci seluruh baris `FileAsset` yang tertaut (`isLockedByFinalizedRecord = true`).
  4. Sisipkan `AuditLog` + `OutboxEvent (encounter.finalized)`.
  5. Commit.
- **Batas Pembekuan Pasca-Finalisasi:** Header SOAP, `Observation`, `EncounterDiagnosis`, `TreatmentPlan`/`ProcedureExecution`, dan `FileAsset` yang tertaut bersifat tidak dapat diubah (immutable). Koreksi dilakukan dengan membuat baris `MedicalAmendment` yang append-only (`ADDENDUM`, `CORRECTION`, `ENTERED_IN_ERROR`) serta mentransisikan `Encounter.status` menjadi `AMENDED`. Status `VOIDED` dibatasi secara ketat hanya untuk draf sebelum finalisasi.

### 5.2 Resep (`Prescription`), `Dispensing` & Pemberian Obat (`MedicationAdministration`) (`ADR-0004`, `ADR-0015*`)
- **Pemisahan Tiga Konsep:**
  1. `Prescription` (`DRAFT -> PENDING_REVIEW -> AUTHORIZED`): menyatakan niat klinis melalui `PrescriptionItem(productId, productVariantId?, unitOfMeasureId?, quantityPrescribed)`. **Tidak pernah mengurangi stok.**
  2. `Dispensing` (`DRAFT -> CONFIRMED`): mengikat secara eksplisit `branchId` + `warehouseId` serta `DispensingItem(prescriptionItemId, productVariantId, productBatchId?, quantity)`.
  3. `MedicationAdministration`: mencatat pemberian dosis aktual kepada pasien (baik dari obat yang telah di-dispense maupun dikonsumsi langsung dari gudang bangsal dengan `sourceWarehouseId` yang memicu `StockMovement(CONSUMPTION)`).
- **Transaksi Konfirmasi Dispensing (`Idempotency-Key` wajib):**
  1. Ambil/verifikasi `IdempotencyRecord` (kunci `IN_PROGRESS`).
  2. Kunci baris `Prescription` dan `PrescriptionItem` (`FOR UPDATE`) dalam urutan ID deterministik; validasi `Prescription.status` berada pada (`AUTHORIZED`, `PARTIALLY_DISPENSED`), `expiresAt`, dan `quantityDispensed + item.quantity <= quantityPrescribed`.
  3. Validasi bahwa `ProductBatch` tidak ditarik kembali (`isRecalled = false`) dan belum kedaluwarsa (berdasarkan tanggal bisnis lokal cabang).
  4. Panggil `InventoryService.postMovements()` di dalam `TransactionContext` yang sama (mengunci baris `StockBalance` dalam urutan kanonis `(warehouseId, productVariantId, batchId NULLS FIRST)`, menyisipkan `StockMovement(DISPENSING)`, dan memperbarui `StockBalance.quantityOnHand` secara sinkron).
  5. Perbarui `PrescriptionItem.quantityDispensed`, `Prescription.status` (`PARTIALLY_DISPENSED` atau `DISPENSED`), `Dispensing.status = CONFIRMED`, `confirmedAt`, `version + 1`.
  6. Sisipkan `ControlledMedicineLog` (apabila `DrugProfile.isControlledSubstance = true`), `AuditLog`, `OutboxEvent (dispensing.confirmed)`, dan tandai `IdempotencyRecord = COMPLETED`.
  7. Commit.

### 5.3 Buku Besar Pergerakan Inventori & Proyeksi Sinkron (`ADR-0004`)
- **Sumber Kebenaran (Source of Truth):** `StockMovement` yang bersifat append-only (peran DB mencabut hak `UPDATE` & `DELETE`).
- **Proyeksi:** `StockBalance` diperbarui **secara sinkron di dalam transaksi PostgreSQL yang sama** dengan `StockMovement`.
- **Pencegahan Deadlock:** Setiap mutasi inventori multi-baris (`Sale.complete`, `Dispensing.confirm`, `GoodsReceipt.post`, `StockCount.approve`, `StockTransfer.ship/receive`) mengurutkan kunci saldo target secara deterministik berdasarkan `(warehouseId, productVariantId, batchId NULLS FIRST)` sebelum menjalankan `SELECT ... FOR UPDATE`.
- **Keunikan Null-Safe:** Ditegakkan melalui PostgreSQL 15+ `UNIQUE NULLS NOT DISTINCT (organization_id, warehouse_id, product_variant_id, batch_id)`.
- **Siklus Hidup Transfer Stok:** `DRAFT -> SUBMITTED -> APPROVED -> SHIPPED -> PARTIALLY_RECEIVED / RECEIVED -> CLOSED` (pengiriman mencatat `TRANSFER_OUT`; penerimaan mencatat `TRANSFER_IN`; selisih dicatat pada `StockTransferLine.discrepancyNote` & `StockTransfer.discrepancyResolution`).

### 5.4 Pencatatan Keuangan, Alokasi, Pembalikan & Idempotensi Webhook (`ADR-0006`, `ADR-0013`)
- **Cakupan MVP:** Sub-ledger operasional yang tidak dapat diubah (`Sale`, `Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `CreditNote`, `Refund`, `CashSession`, `CashMovement`, `Expense`, `PaymentWebhookEvent`). Entri ganda penuh (`JournalEntry`) ditunda pasca-MVP dan nantinya akan berlangganan pada `OutboxEvent` keuangan.
- **Penerbitan Faktur & Anti-Double-Billing:** Mengunci baris `DocumentSequence` untuk menerbitkan `invoiceNumber` yang aman terhadap konkurensi, menegakkan anti-double-billing melalui `InvoiceLine.isActiveClaim = true` (partial unique index `(organizationId, sourceType, sourceId) WHERE sourceId IS NOT NULL AND isActiveClaim = true`, di-reset ke `false` secara atomik saat `Invoice.void` agar penagihan ulang hasil koreksi tetap dimungkinkan), menghitung pajak baris di sisi server (`TaxRate`), merekam `exchangeRate`, mentransisikan `DRAFT -> ISSUED`, dan menulis `OutboxEvent (invoice.issued)`.
- **Transaksi Webhook Pembayaran:**
  1. Verifikasi tanda tangan HMAC raw-body secara timing-safe + jendela replay timestamp (di luar/sebelum mutasi).
  2. Sisipkan `PaymentWebhookEvent` (`UNIQUE (provider, providerEventId)`); duplikat mengembalikan `200 OK` tanpa mutasi.
  3. Rekonsiliasi `amount`, `currencyCode`, dan `providerRef`; jika tidak cocok, tandai `RECONCILIATION_FAILED` dan kirim peringatan ke tim operasional.
  4. Kunci baris `Invoice` & `Payment` (`FOR UPDATE`), verifikasi invarian alokasi (`SUM(allocations) <= payment.amount` dan `amountPaid + alloc <= grandTotal - amountCredited`), sisipkan `PaymentAllocation`, perbarui `Invoice.amountPaid` & `status` (`PARTIALLY_PAID`/`PAID`), tulis `CashMovement` (jika tunai), `AuditLog`, dan `OutboxEvent (payment.succeeded)`.
  5. Commit.
- **Pembalikan (Reversals):** Faktur yang telah diterbitkan menggunakan `VOIDED` (hanya bila pembayaran neto = 0) atau `CreditNote`; pembayaran yang berhasil menggunakan `Refund` yang ditautkan ke `Payment` dan opsional ke `CreditNote`.

### 5.5 Konkurensi Penjadwalan & Rawat Inap
- **Janji Temu (`AppointmentResource`):** Mencegah tumpang tindih reservasi aktif di tingkat basis data melalui exclusion constraint PostgreSQL `btree_gist` (`EXCLUDE USING gist`) ditambah pemeriksaan ulang di dalam transaksi.
- **Tempat Tidur Rawat Inap (`BedAssignment`) & Kamar Boarding (`BoardingStay`):** Mencegah okupansi ganda melalui partial unique index (`WHERE released_at IS NULL` pada `bed_id` maupun `admission_id`; `WHERE checked_out_at IS NULL` pada `boarding_facility_room_id`). Pemindahan tempat tidur melepaskan penempatan lama dan menyisipkan penempatan baru dalam satu transaksi atomik.

---

## 6. Kebijakan Tipe Data, Soft Deletion, Retensi & Auditabilitas

### 6.1 Standar Tipe Data
- **Konvensi Penamaan (`ADR-0012` — `ACCEPTED`):** Model Prisma menggunakan `PascalCase` (tunggal), field Prisma menggunakan `camelCase`, dan tabel PostgreSQL (`@@map`) serta kolom (`@map`) secara ketat menggunakan `snake_case` (`0` huruf kapital pada DDL tabel/kolom PostgreSQL).
- **Primary key:** UUID (`@db.Uuid`).
- **Timestamp:** UTC PostgreSQL `timestamptz(6)`; tanggal bisnis lokal (`queueDate`, `businessDate`, `expiresAt`, `birthDate`, `incurredDate`) menggunakan `@db.Date` yang dievaluasi pada zona waktu cabang (`ADR-0018*`).
- **Moneter:** `DECIMAL(20,4)` — tidak pernah menggunakan floating point; diserialisasi sebagai string JSON.
- **Kuantitas:** `DECIMAL(20,6)`; berat `DECIMAL(10,4)`; kurs valuta asing (FX) `DECIMAL(20,8)`.
- **Kode:** Kode unik dengan cakupan tenant (`@@unique([organizationId, code])`).

### 6.2 Matriks Penghapusan, Soft-Delete & Imutabilitas

| Kategori Tabel | Kebijakan | Contoh | Perlindungan DB |
|---|---|---|---|
| **Buku Besar Append-Only & Audit yang Tidak Dapat Diubah** | **JANGAN PERNAH mengubah atau menghapus** (gunakan amendemen atau entri kompensasi). Tanpa `updatedAt`, tanpa `deletedAt`. | `StockMovement`, `AuditLog`, `MedicalAccessLog`, `MedicalAmendment`, `BookingChange`, `ConsentSignature`, `ApprovalAction`, `PatientMonitoring`, `AnesthesiaObservation`, `Handover`, `CashMovement`, `PaymentWebhookEvent`, `WebhookDelivery` | `REVOKE UPDATE, DELETE` dari peran DB `app_user`; `onDelete: Restrict`. |
| **Dokumen Operasional Immutable Berdasarkan Siklus Hidup** | Hanya dapat diubah pada status `DRAFT`; dikunci setelah difinalisasi/diterbitkan/dikonfirmasi/diposting; koreksi dilakukan melalui `MedicalAmendment`, `CreditNote`, `Refund`, atau `StockMovement` kompensasi. | `Encounter`, `Prescription`, `Dispensing`, `Invoice`, `Payment`, `CreditNote`, `Refund`, `Sale`, `CashSession`, `GoodsReceipt`, `Consent` | Penjaga state-machine domain + optimistic lock `version` + `onDelete: Restrict`. |
| **Data Master yang Dapat Di-Soft-Delete** | Soft-delete melalui `deletedAt` (+ `isActive = false`) untuk menjaga integritas FK historis. | `Organization`, `Branch`, `Department`, `Customer`, `Pet`, `Service`, `Resource`, `Product`, `ProductCategory`, `ProductVariant`, `Warehouse`, `WarehouseLocation`, `Supplier`, `Ward`, `Room`, `Bed`, `BoardingFacilityRoom`, `FileAsset` (hanya jika `!isLockedByFinalizedRecord`) | `onDelete: Restrict` pada seluruh FK historis. |
| **Autentikasi Efemeral / State Teknis** | Pembersihan TTL melalui job terjadwal BullMQ (`ADR-0010`). | `UserSession`, `PasswordResetToken`, `IdempotencyRecord`, `OutboxEvent` yang sudah dipublikasikan | `onDelete: Cascade` hanya diizinkan pada `User` -> `UserIdentity`/`UserSession`/`PasswordResetToken`/`MfaFactor`. |

### 6.3 Retensi Data, Privasi & Pseudonimisasi
- Durasi retensi per kategori (`MEDICAL_RECORD`, `FINANCIAL_RECORD`, `AUDIT_LOG`, `CONTROLLED_DRUG_LOG`, `CUSTOMER_PII`) dikonfigurasi melalui `DataRetentionPolicy` dan **wajib divalidasi terhadap peraturan perundang-undangan Indonesia dan pasar sasaran oleh penasihat hukum yang berkualifikasi (`OQ-25`)**.
- Permintaan penghapusan data pelanggan **tidak boleh pernah melakukan hard-delete** pada faktur keuangan yang diwajibkan hukum atau riwayat klinis pasien; sebagai gantinya, `Customer` mendukung **pseudonimisasi** terkontrol (`isPseudonymized = true`, `pseudonymizedAt`, membersihkan PII kontak langsung sambil mempertahankan integritas referensial dan dokumen hukum).
- Berbagi data pasien lintas organisasi (Pet Passport di masa mendatang) dikecualikan dari kueri default dan akan memerlukan pemberian persetujuan eksplisit yang dapat dicabut (`ADR-0019*`).

### 6.4 Arsitektur Auditabilitas (`ADR-0017*`)
- **Audit Mutasi & Keamanan (`AuditLog`):** Merekam `organizationId`, `branchId`, `actorType`, `actorUserId`, `action`, `resourceType`, `resourceId`, `outcome` (`SUCCESS`/`DENIED`/`FAILED`), `reason`, `correlationId`, `ipAddress`, `userAgent`, serta `metadata` yang tersaring secara ketat melalui allow-list dan telah disamarkan dari PII/SOAP.
- **Audit Akses Baca Medis (`MedicalAccessLog`):** Tabel khusus append-only yang siap partisi untuk merekam setiap tampilan data klinis, unduhan berkas medis melalui signed-URL, dan ekspor klinis (`organizationId`, `branchId`, `actorUserId`, `petId`, `resourceType`, `resourceId`, `fileAssetId`, `accessAction`, `accessedAt`).
- **Register Obat Terkendali (`ControlledMedicineLog`):** Register khusus append-only dengan `balanceAfter` dan `witnessName` opsional untuk obat-obatan veteriner terkendali (menunggu validasi apoteker/regulator `OQ-23`).
