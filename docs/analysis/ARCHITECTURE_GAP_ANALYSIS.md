# PetCare OS — Architecture & Schema Gap Analysis (Phase 1)

- **Fase:** Phase 1 — Deep Architecture Audit & Gap Analysis (Non-Implementation)
- **Basis Acuan:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma` (47 model), `SCHEMA-COVERAGE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md`, dan `docs/adr/0001`–`0010`.
- **Tujuan:** Memenuhi mandat `SCHEMA-COVERAGE.md` (*Required next action*) untuk menghasilkan **Model Coverage Matrix**, inventaris kesenjangan relasi/constraint/indeks/raw SQL PostgreSQL, kesenjangan API vs Skema vs UI, kesenjangan operasional/NFR, serta **Domain-by-Domain Completion Plan** — tanpa mengubah kode, `schema.prisma`, migrasi, maupun status ADR.

---

## Ringkasan Eksekutif Kesenjangan

| Dimensi Kesenjangan | Kondisi Baseline Saat Ini | Target Arsitektur / MVP | Tingkat Risiko |
|---|---|---|---|
| **Model Database (`schema.prisma`)** | 47 model (2 cacat kompilasi, 0 composite tenant FK, 13 tabel anak tanpa `organizationId`) | ~140+ model kanonis lintas seluruh ruang lingkup (~85–95 model untuk Slice 1–6 MVP + fondasi keamanan/relabilitas) | `BLOCKER` |
| **Database Constraints & Raw SQL** | 0 composite tenant FK, 0 exclusion constraint, 0 partial unique index, 0 CHECK constraint, 0 RLS/append-only role | Composite tenant FK, PG 15+ `NULLS NOT DISTINCT` / partial unique indexes, `btree_gist`, CHECK constraints, append-only `AuditLog`/`StockMovement`, & keputusan RLS | `BLOCKER` |
| **Kontrak API (`03-API-CONTRACT.md`)** | ~75 endpoint terdaftar; endpoint Stock Adjustment, File Storage, RBAC CRUD, Master Catalogs, Void/Credit Note, & Phase 2+ absen | Kontrak OpenAPI 3.x selaras skema, aturan `X-Branch-Id`, `Decimal` string global, `IdempotencyRecord`, dan spesifikasi webhook lengkap | `HIGH` |
| **Spesifikasi UI/UX (`04-UI-UX-WIREFRAMES.md`)** | 5 role dashboard + 8 wireframe inti; 15 modul di sidebar tanpa peta entitlement | Wireframe lengkap untuk Amendment, Partial Dispensing, Billing/Refund/CashSession, PO/Transfer, Consent, Onboarding/RBAC, & Front Desk | `HIGH` |
| **Arsitektur Operasional & Keamanan** | Konseptual (BullMQ, R2, health endpoint, structured logging) tanpa rancangan teknis | Auth/Session/MFA, Platform Admin, Outbox + Worker terpisah, Redis `noeviction`, OTel/Monitoring, PITR + R2 versioning | `BLOCKER` |

---

## Bagian 1 — Model Coverage Matrix (Domain-by-Domain)

Setiap entitas kanonis dari `01-DATA-ARCHITECTURE.md` §4, `SCHEMA-COVERAGE.md`, dan temuan `ARCHITECTURE_REVIEW.md` dipetakan terhadap `schema.prisma`:
- **`ADA (CACAT)`** = ada di `schema.prisma` namun memiliki bug kompilasi, ketiadaan FK/composite FK, enum salah, atau putus relasi.
- **`ADA (PARSIAL)`** = ada di `schema.prisma` namun kurang kolom/indeks/constraint kritis.
- **`HILANG`** = belum ada di `schema.prisma`.

### 1.1 Platform Core, Identity, Auth, & SaaS Entitlements (Target: Slice 1)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Organization` | `ADA (PARSIAL)` | Perlu `deletedAt`/archival metadata & integrasi `OrganizationLocalization`. | `HIGH` | Gelombang 1 (Slice 1) |
| `Branch` | `ADA (PARSIAL)` | `@@unique([id, organizationId])` ada tapi belum dirujuk child; butuh konfigurasi *local business date* & *blind stock opname*. | `HIGH` | Gelombang 1 (Slice 1) |
| `Department` | `HILANG` | Tercantum di `01-DATA-ARCHITECTURE.md` & `SCHEMA-COVERAGE.md`; diperlukan untuk struktur klinik/RS hewan. | `MEDIUM` | Gelombang 2 (Slice 3/7) |
| `User` | `ADA (PARSIAL)` | Tidak ada lock/login-attempt tracking, `emailVerifiedAt`, `lastLoginAt`, atau pemisahan tipe principal (Staff vs Customer vs PlatformAdmin). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `Session` / `RefreshToken` / `PasswordResetToken` / `MfaFactor` / `UserIdentity` | `HILANG` | Diperlukan oleh `/auth/*` (`03-API-CONTRACT.md` §7) dan keputusan `ADR-0011`. | `BLOCKER` | Gelombang 1 (Slice 1) |
| `PlatformAdminAccessGrant` *(Break-Glass)* | `HILANG` | Disyaratkan `01-DATA-ARCHITECTURE.md` §2.3 (akses operator platform teraudit & *time-bound*). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `Membership` | `ADA (PARSIAL)` | Tanpa `updatedAt`, tanpa `@@index([userId])`, tanpa flag akses semua cabang (`branchScopeMode`). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `MembershipBranch` | `ADA (CACAT)` | Tidak memakai composite FK ke `Membership`/`Branch`; tanpa `createdAt`. | `BLOCKER` | Gelombang 1 (Slice 1) |
| `Role`, `Permission` | `ADA (PARSIAL)` | `Role` tanpa `createdAt`/`updatedAt`; perlu guard imutabilitas `isSystem`. | `HIGH` | Gelombang 1 (Slice 1) |
| `RolePermission`, `MembershipRole` | `ADA (CACAT)` | **Tanpa `organizationId`** & tanpa composite FK → `MembershipRole` bisa mengikat `Role` milik tenant lain; butuh keputusan role per cabang (`OQ-05`). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord` | `HILANG` | Pilar strategi SaaS modular (`00-PROJECT-CONTEXT.md` §4 & `03-API-CONTRACT.md` §15) belum ada sama sekali (`AR-27`). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `IdempotencyRecord`, `OutboxEvent` | `HILANG` | Disyaratkan `03-API-CONTRACT.md` §6, §17 & `ADR-0013` (`AR-32`). | `BLOCKER` | Gelombang 1 (Slice 1) |
| `FileAsset` (+ `FileAccessAudit`) | `HILANG` | Disyaratkan `ADR-0007` untuk private R2 storage (`AR-31`). | `HIGH` | Gelombang 1 (Slice 1–2) |
| `CountryConfiguration`, `OrganizationLocalization` | `HILANG` | Disyaratkan untuk lokalisasi multi-negara (`01-DATA-ARCHITECTURE.md` §4 & §11). | `MEDIUM` | Gelombang 2 (Slice 4) |

### 1.2 Customer & Patient (Target: Slice 2)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Customer` | `ADA (PARSIAL)` | Butuh indeks `pg_trgm` pencarian nama, `deletedAt`, dan kebijakan keunikan email/phone/code. | `MEDIUM` | Gelombang 1 (Slice 2) |
| `CustomerContact` | `ADA (CACAT)` | **Tanpa `organizationId`**, tanpa composite FK, tanpa partial unique `isPrimary` per tipe. | `HIGH` | Gelombang 1 (Slice 2) |
| `CustomerAddress` | `HILANG` | Diperlukan untuk profil pelanggan, faktur/invoice, dan ecommerce (`SCHEMA-COVERAGE.md`). | `MEDIUM` | Gelombang 1 (Slice 2) |
| `Species`, `Breed` | `ADA (PARSIAL)` | Tanpa `createdAt`/`updatedAt`/`isActive`; perlu keputusan apakah tenant boleh menambah entri kustom (`OQ-13`). | `MEDIUM` | Gelombang 1 (Slice 2) |
| `Pet` | `ADA (CACAT)` | **Error kompilasi** (`membershipGrants MembershipBranch[]` pada `:222`); `photoKey` mentah tanpa `FileAsset`; perlu partial unique `microchipNo` (`AR-11`, `AR-13`). | `BLOCKER` | Gelombang 1 (Slice 2) |
| `PetOwner` / `OwnershipHistory` | `ADA (CACAT)` | Tanpa composite FK ke `Pet`/`Customer`, tanpa partial unique primary owner aktif, tanpa CHECK `validUntil >= validFrom`; tumpang-tindih definisi dengan `OwnershipHistory`. | `HIGH` | Gelombang 1 (Slice 2) |
| `PetAllergy`, `PetCondition`, `PetWeightRecord` | `HILANG` | Ditampilkan persisten di Patient Profile & Encounter UI (`04-UI-UX-WIREFRAMES.md` §5–6); wajib atribut provenans (*verified vs owner-reported*). | `HIGH` | Gelombang 1 (Slice 2) |
| `PetIdentification`, `PetPhoto`, `CustomerConsent` | `HILANG` | Identifikasi multipel (tattoo/passport/microchip), foto via `FileAsset`, preferensi privasi/komunikasi. | `MEDIUM` | Gelombang 2 (Slice 2/7) |

### 1.3 Scheduling (Target: Slice 3)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Appointment` | `ADA (CACAT)` | Tanpa composite FK, tanpa `version`, tanpa `cancelReason`/`cancelledBy`, tanpa status deposit, tanpa CHECK `endsAt > startsAt`. | `HIGH` | Gelombang 2 (Slice 3) |
| `Service`, `AppointmentService` | `HILANG` | Wajib untuk payload `POST /appointments` (`serviceIds`) dan durasi/tarif layanan (`AR-19`). | `HIGH` | Gelombang 2 (Slice 3) |
| `Resource`, `ResourceAvailability`, `AppointmentResource` | `HILANG` | Wajib untuk `assignedStaffId`, ruang periksa, ruang operasi, stasiun grooming, dan **exclusion constraint anti-overlap** (`AR-14`, `AR-19`). | `BLOCKER` | Gelombang 2 (Slice 3) |
| `QueueTicket` | `HILANG` | Wajib untuk seluruh endpoint `/queues/*` (`03-API-CONTRACT.md` §9) dan QueueBoard UI. | `HIGH` | Gelombang 2 (Slice 3) |
| `BookingChange` | `HILANG` | Jejak audit reschedule/pembatalan janji temu (`01-DATA-ARCHITECTURE.md` §4). | `MEDIUM` | Gelombang 2 (Slice 3) |

### 1.4 Veterinary Clinical (Target: Slice 3 & 4)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Encounter` | `ADA (CACAT)` | **Error kompilasi** (merujuk `MedicalAmendment[]`); tanpa `@@unique([id, organizationId])`, `appointmentId`, `admissionId`, `attendingUserId`, `finalizedByUserId`, `attestation`, `voidReason`, dan `version` (`AR-11`, `AR-20`). | `BLOCKER` | Gelombang 2 (Slice 3–4) |
| `MedicalAmendment` | `HILANG` | Menyebabkan `schema.prisma` gagal kompilasi dan memblokir `ADR-0005` (`AR-11`, `AR-20`). | `BLOCKER` | Gelombang 2 (Slice 4) |
| `Observation` | `ADA (CACAT)` | Tanpa composite FK, tanpa `ObservationType` referensi, tanpa provenans/freeze enforcement. | `HIGH` | Gelombang 2 (Slice 3) |
| `ObservationType` | `HILANG` | Katalog tipe tanda vital/observasi terstruktur & satuan (`01-DATA-ARCHITECTURE.md` §4). | `MEDIUM` | Gelombang 2 (Slice 3) |
| `DiagnosisCatalog` | `ADA (CACAT)` | `@@unique([codeSystem, code])` dengan `codeSystem` nullable rentan duplikasi NULL di PostgreSQL (`AR-13`). | `HIGH` | Gelombang 2 (Slice 3) |
| `EncounterDiagnosis` | `ADA (CACAT)` | Tanpa composite FK, tanpa status working vs confirmed/differential (`04-UI-UX-WIREFRAMES.md` §6). | `HIGH` | Gelombang 2 (Slice 3) |
| `Treatment` *(di skema)* vs `TreatmentPlan`, `TreatmentPlanItem`, `ProcedureCatalog`, `ProcedureExecution` | `ADA (CACAT)` / `HILANG` | Ketidakselarasan struktural antara model `Treatment` di skema vs arsitektur & `POST /encounters/:id/treatment-plans` (`AR-20`). | `HIGH` | Gelombang 2 (Slice 3–4) |
| `ClinicalNote` | `HILANG` | Perlu keputusan apakah SOAP tetap di `Encounter` atau dipisah ke `ClinicalNote` terversi. | `MEDIUM` | Gelombang 2 (Slice 3) |
| `VaccinationRecord` | `HILANG` | Wajib untuk `GET /pets/:id/vaccinations` & Patient Profile UI. | `HIGH` | Gelombang 2 (Slice 3–4) |
| `ConsentTemplate`, `Consent`, `ConsentSignature` | `HILANG` | Wajib untuk `POST /surgeries/:id/consents` dan tindakan invasif/rawat inap. | `HIGH` | Gelombang 3 (Slice 7) |
| `Referral`, `DischargeSummary` | `HILANG` | Diperlukan untuk rujukan dokter hewan dan ringkasan pulang pasien. | `MEDIUM` | Gelombang 3 (Slice 7) |

### 1.5 Inventory & Procurement (Target: Slice 5 & 7)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Product`, `ProductVariant` | `ADA (PARSIAL)` | `ProductVariant` tanpa `@@unique([id, organizationId])`, tanpa `isActive`/`updatedAt`, tanpa composite FK; tanpa `ProductCategory` & `UnitOfMeasure`. | `HIGH` | Gelombang 2 (Slice 5) |
| `ProductCategory`, `UnitOfMeasure` | `HILANG` | `UnitOfMeasure` (+ tabel konversi satuan) **kritis** untuk resep vs stok (`AR-21`). | `BLOCKER` | Gelombang 2 (Slice 5) |
| `Warehouse` | `ADA (PARSIAL)` | Tanpa `@@unique([id, organizationId])`, tanpa `updatedAt`, tanpa aturan akses `branchId = null` & flag *blind stock opname*. | `HIGH` | Gelombang 2 (Slice 5) |
| `WarehouseLocation` | `HILANG` | Lokasi rak/bin di dalam gudang (`01-DATA-ARCHITECTURE.md` §4). | `LOW` | Gelombang 3 (Slice 7) |
| `ProductBatch` | `ADA (CACAT)` | Tanpa unique constraint `(organizationId, warehouseId, productVariantId, batchNumber)`, tanpa composite FK, tanpa indeks FEFO lintas gudang (`AR-13`, `AR-16`). | `BLOCKER` | Gelombang 2 (Slice 5) |
| `StockMovement` | `ADA (PARSIAL)` | Tanpa FK ke `ProductBatch`, tanpa indeks `(organizationId, warehouseId, productVariantId, occurredAt)`, tanpa `unitCost`, tanpa CHECK `quantityDelta <> 0` (`AR-15`, `AR-16`). | `HIGH` | Gelombang 2 (Slice 5) |
| `StockBalance` | `ADA (CACAT)` | **Tanpa unique constraint & celah NULL batch** (`AR-13`); `quantityReserved` tanpa model `StockReservation`; tanpa FK ke `ProductBatch`. | `BLOCKER` | Gelombang 2 (Slice 5) |
| `StockReservation` *(kandidat `ADR-0016`)* | `HILANG` | Dibutuhkan bila `quantityReserved` digunakan untuk order/dispensing/transfer. | `HIGH` | Gelombang 2 (Slice 5–6) |
| `StockCount`, `StockCountLine` | `HILANG` | Wajib untuk Slice 5 (`stocktake` di `IMPLEMENTATION-PLAN.md` & `/stock-counts/*` di API §12). | `BLOCKER` | Gelombang 2 (Slice 5) |
| `StockTransfer`, `StockTransferLine` | `HILANG` | Wajib untuk `/stock-transfers/*` & alur multi-cabang *in-transit* (`AR-24`). | `HIGH` | Gelombang 3 (Slice 5/7) |
| `Supplier` | `ADA (CACAT)` | Tanpa `@relation` ke `Organization`, tanpa `@@unique([id, organizationId])`, tanpa `createdAt`/`updatedAt`. | `HIGH` | Gelombang 3 (Slice 7) |
| `PurchaseOrder`, `PurchaseOrderLine` | `ADA (CACAT)` | Tanpa FK ke `Organization`/`Branch`/`ProductVariant`; `PurchaseOrderLine` tanpa `organizationId`; **enum status memakai `ApprovalStatus`** (tidak mendukung `PARTIALLY_RECEIVED`/`RECEIVED`/`CLOSED`). | `HIGH` | Gelombang 3 (Slice 7) |
| `GoodsReceipt`, `GoodsReceiptLine`, `SupplierReturn` | `HILANG` | Wajib untuk `POST /purchase-orders/:id/receive` & alur retur pemasok (`AR-24`). | `HIGH` | Gelombang 3 (Slice 7) |

### 1.6 Pharmacy (Target: Slice 6)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `DrugProfile`, `DrugInteractionRule` | `HILANG` | Wajib untuk Slice 6 (`drug profile` di `IMPLEMENTATION-PLAN.md` §Phase 8) & safety check farmasi. | `BLOCKER` | Gelombang 2 (Slice 6) |
| `Prescription` | `ADA (CACAT)` | Tanpa `@@unique([id, organizationId])`, `branchId`, `petId`, `reviewedBy`/`reviewedAt`, `expiresAt`, `version`, dan indeks `(organizationId, encounterId)`. | `BLOCKER` | Gelombang 2 (Slice 6) |
| `PrescriptionItem` | `ADA (CACAT)` | **Tanpa `organizationId`**, merujuk `productId` (bukan `productVariantId`/`DrugProfile`), tanpa `unitId`/`unitCode`, tanpa CHECK `quantityDispensed <= quantityPrescribed` (`AR-21`). | `BLOCKER` | Gelombang 2 (Slice 6) |
| `Dispensing` | `ADA (CACAT)` | **Tanpa `branchId` dan `warehouseId`**, tanpa `@@unique([id, organizationId])`, tanpa indeks `(organizationId, prescriptionId)` (`AR-21`). | `BLOCKER` | Gelombang 2 (Slice 6) |
| `DispensingItem` | `ADA (CACAT)` | **Tanpa `organizationId` dan `productVariantId`**, tanpa composite FK ke `Dispensing`/`PrescriptionItem`/`ProductBatch` (`AR-21`). | `BLOCKER` | Gelombang 2 (Slice 6) |
| `MedicationAdministration` | `HILANG` | Wajib oleh prinsip pemisahan 3 konsep (`CLAUDE.md`) dan `POST /medication-administrations` (Slice 6). | `BLOCKER` | Gelombang 2 (Slice 6) |
| `ControlledMedicineLog`, `MedicationRecall` | `HILANG` | Kepatuhan obat terkendali & penarikan batch obat (`SCHEMA-COVERAGE.md`). | `HIGH` | Gelombang 3 (Slice 6/7) |

### 1.7 Retail, POS & Finance (Target: Slice 4 & 7)

| Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| `Invoice` | `ADA (PARSIAL)` | Tanpa `@@unique([id, organizationId])`, `issuedBy`, `voidedAt`/`voidedBy`/`voidReason`, `exchangeRate`, `version`, dan indeks `(organizationId, customerId, status)`. | `HIGH` | Gelombang 2 (Slice 4) |
| `InvoiceLine` | `ADA (CACAT)` | **Tanpa `organizationId`**, tanpa composite FK, tanpa `taxRateId`/`taxAmount`/`discountAmount` baris, tanpa proteksi anti-double-billing pada `sourceType`/`sourceId`. | `HIGH` | Gelombang 2 (Slice 4) |
| `Payment` | `ADA (CACAT)` | **Tanpa `@relation` ke `Organization`**, tanpa `branchId`, `paymentMethod`, `cashSessionId`, `receivedByUserId`, `updatedAt`, dan tanpa unique `(provider, providerRef)`. | `BLOCKER` | Gelombang 2 (Slice 4) |
| `PaymentAllocation` | `ADA (CACAT)` | **Tanpa `organizationId`**, tanpa composite FK, tanpa indeks `(invoiceId)`. | `BLOCKER` | Gelombang 2 (Slice 4) |
| `Refund`, `CreditNote` | `HILANG` | Wajib untuk `ADR-0006` (reversal/credit semantics) & `POST /payments/:id/refunds` (`AR-25`). | `BLOCKER` | Gelombang 2 (Slice 4) |
| `PaymentWebhookEvent` *(ProviderEvent)* | `HILANG` | Wajib untuk deduplikasi & verifikasi `POST /webhooks/payments/:provider` (`AR-25`, `AR-32`). | `BLOCKER` | Gelombang 2 (Slice 4) |
| `TaxRate`, `Currency`, `ExchangeRate`, `DocumentSequence` | `HILANG` | Wajib untuk perhitungan pajak terkonfigurasi, multi-currency, dan nomor invoice aman konkurensi. | `HIGH` | Gelombang 2 (Slice 4) |
| `Sale`, `SaleLine`, `CashSession`, `CashMovement` | `HILANG` | Wajib untuk seluruh alur POS & kasir (`03-API-CONTRACT.md` §14, `04-UI-UX-WIREFRAMES.md` §4.5). | `BLOCKER` *(untuk POS)* | Gelombang 3 (Slice 7 / atau Slice 4 jika POS masuk MVP) |
| `Expense` | `HILANG` | Ditampilkan pada Owner Dashboard (`04-UI-UX-WIREFRAMES.md` §4.1). | `MEDIUM` | Gelombang 3 (Slice 7) |
| `Account`, `JournalEntry`, `JournalEntryLine` | `HILANG` | Sesuai `00-PROJECT-CONTEXT.md` §8 & `ADR-0006`, full GL ditunda pasca-MVP (tetapi kontrak event sub-ledger harus siap). | `LOW` *(pasca-MVP)* | Gelombang 4 (Pasca-MVP) |
| `CustomerOrder`, `CustomerOrderLine` *(Ecommerce)* | `HILANG` | Rilis bertahap (*phased release* per `00-PROJECT-CONTEXT.md` §5). | `LOW` *(pasca-MVP)* | Gelombang 4 (Pasca-MVP) |

### 1.8 Hospital, Surgery, Grooming/Boarding, Diagnostics, Governance & Ecosystem (Target: Slice 7 & Lintas-Slice)

| Domain & Entitas | Status di `schema.prisma` | Permasalahan / Kesenjangan Spesifik | Prioritas | Gelombang Skema |
|---|---|---|---|---|
| **Hospital Core:** `Admission`, `Ward`, `Room`, `Bed`, `BedAssignment`, `PatientMonitoring`, `Handover` | `ADA (CACAT)` | `Admission`/`Ward` tanpa FK `Organization`/`Branch`; 5 tabel anak tanpa `organizationId` & composite FK; `BedAssignment` tanpa partial unique index occupancy; `Admission` tanpa `encounterId`. | `HIGH` | Gelombang 3 (Slice 7) |
| **Hospital Extended:** `NursingNote`, `DoctorRound`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment` | `HILANG` | Diperlukan untuk alur kerja perawat & RS hewan (ICU/Blood Bank eksplisit non-goal rilis awal). | `MEDIUM` | Gelombang 3–4 (Slice 7+) |
| **Surgery:** `Surgery` (ada datar) + `SurgeryTeamMember`, `SurgeryChecklist`, `AnesthesiaRecord`, `AnesthesiaObservation`, `SurgicalNote`, `RecoveryRecord` (hilang) | `ADA (CACAT)` / `HILANG` | `Surgery` tanpa FK ke `Organization`/`Branch`/`Pet`/`Encounter`; seluruh sub-model stepper bedah absen (`AR-23`). | `HIGH` | Gelombang 3 (Slice 7) |
| **Grooming & Boarding:** `GroomingBooking`, `GroomingService`, `GroomingChecklist`, `BoardingReservation`, `BoardingStay`, `BoardingRoom/Cage`, daily updates/incidents | `HILANG` | 0% di skema & API, belum punya pemilik domain resmi (`AR-26`). | `HIGH` | Gelombang 3 (atau lebih awal sesuai `OQ-02`) |
| **Laboratory & Diagnostics:** `LabTestCatalog`, `LabOrder`, `Sample`, `LabResult`, `ResultValidation`, `ImagingStudy` | `HILANG` | 0% di skema & API; PACS/DICOM penuh & integrasi semua alat lab adalah non-goal rilis awal. | `MEDIUM` | Gelombang 4 (Slice 7+) |
| **Governance:** `AuditLog` (ada parsial) + `ApprovalWorkflow/Step/Request/Action`, `ClinicalProtocol/Version`, `ClinicalIncident`, `CorrectiveAction`, `DataRetentionPolicy` (hilang) | `ADA (PARSIAL)` / `HILANG` | `AuditLog` kurang `actorType`/`outcome`/`ipAddress` & proteksi append-only DB; Approval & Incident dibutuhkan untuk PO/StockCount/Refund/Clinical. | `HIGH` | `AuditLog` di Gelombang 1; lainnya Gelombang 2–3 |
| **Notification & Integration:** `NotificationTemplate/Delivery/Preference`, `WebhookEndpoint/Delivery`, `IntegrationCredential`, `ExternalReference` | `HILANG` | 0% di skema; `IntegrationCredential` wajib enkripsi envelope, `WebhookEndpoint` wajib SSRF guard. | `HIGH` | Gelombang 2–3 (mulai Slice 4) |

---

## Bagian 2 — Database Integrity, Constraint, Index & Raw SQL Gap Matrix

Prisma schema DSL saja **tidak cukup** untuk menjamin invariansi database PetCare OS (`02-PRISMA-SCHEMA.md` §4). Berikut daftar lengkap fitur PostgreSQL yang belum ada dan wajib direncanakan sebagai migrasi SQL terdokumentasi pada Phase 3 (kandidat `ADR-0012`):

| Kategori DB | Objek / Tabel Target | Definisi / Invariant yang Hilang | Mengapa Prisma DSL Saja Tidak Cukup | Prioritas |
|---|---|---|---|---|
| **Composite Tenant FKs** | Seluruh ~41 tabel tenant-owned (termasuk menambah `organizationId` ke 13 tabel anak) | `FOREIGN KEY (parent_id, organization_id) REFERENCES parent(id, organization_id) ON DELETE RESTRICT` | Bisa sebagian di Prisma dengan `@@unique([id, organizationId])`, namun wajib diaudit SQL-nya terutama untuk nullable optional FKs (`batchId`, `branchId`, `customerId`). | `BLOCKER` |
| **Null-Safe Unique Constraint** | `stock_balances` & `diagnosis_catalog` | `UNIQUE NULLS NOT DISTINCT (organization_id, warehouse_id, product_variant_id, batch_id)` (PG 15+) atau 2 partial unique indexes (`WHERE batch_id IS NOT NULL` & `WHERE batch_id IS NULL`) | Prisma `@@unique` menghasilkan unique index PG standar di mana `NULL != NULL` → lolos duplikat! | `BLOCKER` |
| **Unique Constraints Bisnis** | `product_batches`, `payments`, `payment_webhook_events`, `idempotency_records`, `invoice_lines` | `product_batches(org, wh, variant, batch_no)`; `payments(provider, provider_ref) WHERE provider_ref IS NOT NULL`; anti-double-billing `invoice_lines(org, source_type, source_id)` (bila 1:1 non-void) | Partial unique index dengan predikat `WHERE` tidak didukung native oleh Prisma DSL. | `BLOCKER` |
| **Partial Unique Indexes (Active Occupancy)** | `bed_assignments`, `pet_owners`, `customer_contacts`, `encounter_diagnoses` | `UNIQUE (bed_id) WHERE released_at IS NULL`; `UNIQUE (admission_id) WHERE released_at IS NULL`; `UNIQUE (organization_id, pet_id) WHERE is_primary = true AND valid_until IS NULL` | Prisma tidak mendukung partial unique indexes. | `BLOCKER` |
| **Exclusion Constraints** | `appointment_resources` (+ `boarding_stays` kelak) | Ekstensi `btree_gist` + `EXCLUDE USING gist (organization_id WITH =, resource_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status NOT IN ('CANCELLED', 'NO_SHOW'))` | Prisma tidak mendukung `EXCLUDE USING gist`. | `BLOCKER` |
| **CHECK Constraints** | `appointments`, `bed_assignments`, `pet_owners`, `prescription_items`, `dispensing_items`, `stock_movements`, `stock_balances`, `invoices`, `invoice_lines`, `payments`, `payment_allocations`, `purchase_order_lines` | `ends_at > starts_at`; `quantity > 0`; `amount > 0`; `quantity_delta <> 0`; `quantity_dispensed <= quantity_prescribed`; `quantity_reserved >= 0`; `grand_total >= 0` | Prisma tidak mendukung `CHECK` constraints. | `HIGH` |
| **Missing Performance & Reverse Indexes** | `memberships(user_id)`, `payment_allocations(invoice_id)`, `stock_movements(org, wh, variant, occurred_at)`, `stock_movements(org, ref_type, ref_id)`, `product_batches(org, variant, expires_at)`, `prescriptions(org, encounter_id)`, `dispensings(org, prescription_id)`, `invoices(org, customer_id, status)`, `audit_logs(org, created_at DESC)` | Indeks reverse-lookup dan komposit query utama | Dapat dinyatakan di Prisma `@@index`, tetapi `pg_trgm` GIN untuk pencarian `customers.full_name` / `pets.name` butuh raw SQL `CREATE EXTENSION pg_trgm`. | `HIGH` |
| **Optimistic Locking** | `encounters`, `appointments`, `prescriptions`, `admissions`, `invoices`, `purchase_orders` | Kolom `version Int @default(1)` + increment tervalidasi di query update | Membutuhkan pola `updateMany({ where: { id, organizationId, version } })` dan pemeriksaan `count === 1`. | `BLOCKER` |
| **Append-Only & RLS Defense** | `audit_logs`, `stock_movements`, `medical_amendments`, + seluruh tabel tenant-owned (bila RLS dipilih) | `REVOKE UPDATE, DELETE ON audit_logs, stock_movements FROM app_user`; + kebijakan `ENABLE ROW LEVEL SECURITY` / `FORCE ROW LEVEL SECURITY` (tergantung `ADR-0002`) | Harus dikelola melalui raw SQL migration & manajemen DB role non-superuser. | `BLOCKER` |

---

## Bagian 3 — API Contract vs Schema vs UI Workflow Gap Matrix

| Area Fungsional | Kontrak API (`03-API-CONTRACT.md`) | Dukungan `schema.prisma` | Dukungan UI (`04-UI-UX-WIREFRAMES.md`) | Kesenjangan Utama & Prioritas |
|---|---|---|---|---|
| **Auth & Session** | 6 endpoint `/auth/*`, `/me`, `/me/organizations` | Tidak ada model Session/Token/MFA | Belum ada layar Login/MFA/Reset/Org Setup | Skema & wireframe Auth/Onboarding belum ada (`BLOCKER`). |
| **RBAC & Staff Management** | **Tidak ada endpoint** CRUD `/memberships`, `/roles`, `/permissions`, `/branches/:id/members` | Model ada (tapi tanpa composite FK & role per cabang) | Hanya disebut di Settings | API & wireframe manajemen staf/role absen (`HIGH`). |
| **SaaS Subscription & Entitlements** | 4 endpoint `/subscription/*` | **0% model di skema** | Disebut sebagai filter sidebar | Skema & backend entitlement guard absen (`BLOCKER`). |
| **File Storage (R2)** | **Tidak ada endpoint** upload/confirm/download signed URL | Hanya `Pet.photoKey` mentah | Komponen `FileUploader`, Documents, Before/After | Model `FileAsset` & kontrak API file absen (`HIGH`). |
| **Master Catalogs** | **Tidak ada endpoint** `/species`, `/breeds`, `/diagnoses`, `/services`, `/resources`, `/drugs` | Sebagian ada (`Species`, `Breed`, `DiagnosisCatalog`) | Dipakai di banyak form | API lookup & admin catalog absen (`HIGH`). |
| **Appointments & Queues** | `/appointments/*` (`serviceIds`, `assignedStaffId`), `/queues/*` | `Appointment` saja (tanpa Service/Resource/Queue) | Calendar & Queue + deposit/cancel reason | Skema belum mendukung payload API maupun fitur UI (`HIGH`). |
| **Encounter, Finalize & Amendment** | `/encounters/*`, `/treatment-plans`, `/finalize`, `/amendments` | `MedicalAmendment` hilang (error kompilasi); `Treatment` ≠ `TreatmentPlan` | SOAP Editor ada; **Amendment View belum ada** | Error skema + ketidaklengkapan wireframe amandemen (`BLOCKER`). |
| **Pharmacy & Administration** | `/prescriptions/*`, `/dispensings/*`, `/medication-administrations`, `/expiry-report` | `Product` vs `ProductVariant` putus; `MedicationAdministration` & `DrugProfile` hilang | Workbench ringkas; **detail FEFO/Partial UI belum ada** | Putusnya kontrak ke inventaris + gap skema & UI (`BLOCKER`). |
| **Inventory & Procurement** | `/inventory/balances|movements`, `/stock-counts/*`, `/stock-transfers/*`, `/purchase-orders/*` (**endpoint adjustment hilang dari tabel!**) | `StockCount`, `StockTransfer`, `GoodsReceipt` hilang; `StockBalance` tanpa unique | Stock Opname ada; **PO Receipt & Transfer UI belum ada** | Endpoint adjustment hilang; model & UI opname/transfer belum lengkap (`BLOCKER`). |
| **POS, Invoice, Payment, Refund, CashSession** | `/sales/*`, `/invoices/*`, `/payments/*`, `/refunds`, `/cash-sessions/*`, `/webhooks/payments/:provider` (**void/credit note absen**) | `Sale`, `Refund`, `CashSession`, `PaymentWebhookEvent` hilang | POS Checkout ada; **Refund & Shift Close UI belum ada** | Model reversal/POS/webhook absen (`BLOCKER`). |
| **Hospital & Surgery** | `/admissions/*`, `/surgeries/*` (termasuk `consents`, `checklists`) | Sub-model bedah, `Consent`, `NursingNote`, `Triage` hilang | Ward Board & Surgery Stepper ada | Sub-model & guard bed occupancy belum ada (`HIGH`). |
| **Grooming & Boarding** | **0 endpoint** | **0 model** | Ringkasan §11 + Sidebar | Belum ada pemilik domain, skema, maupun API (`HIGH`). |
| **Laboratory, Reporting, Customer Portal** | **0 endpoint** | **0 model** | Sidebar + Owner Dashboard + Customer Portal §12 | Perlu penandaan fase rilis tegas & desain read-model/disclosure (`MEDIUM`–`HIGH`). |

---

## Bagian 4 — Kesenjangan Non-Fungsional & Operasional

| Area NFR / Operasional | Status Saat Ini di Paket Konteks | Kesenjangan Spesifik | Prioritas |
|---|---|---|---|
| **Idempotency & Outbox** | Disebut di `03-API-CONTRACT.md` §17; tentatif di `ADR-0010` | Tidak ada tabel `IdempotencyRecord` (in-flight lock + payload hash) & `OutboxEvent`; tidak ada spesifikasi relay worker. | `BLOCKER` |
| **Background Worker & Redis** | `ADR-0010` menyebut Redis + BullMQ | Tidak ada pemisahan proses Worker, jalur prioritas queue, kebijakan Redis `noeviction`/AOF, DLQ & replay UI/CLI. | `BLOCKER` |
| **Notifications** | Hanya daftar entitas & 2 endpoint | Tidak ada arsitektur adapter channel (In-App/Email/WhatsApp/SMS), rate-limit/dedup, atau aturan privasi konten medis. | `HIGH` |
| **Observability & Logging** | Hanya kalimat *"health endpoints, structured logging"* | Tidak ada skema JSON log + redaction PII/SOAP, pemisahan `/health/live` vs `/health/ready`, OTel tracing, metrik DB/queue/webhook, atau alerting. | `HIGH` |
| **Backup, PITR & R2 DR** | Hanya *"Test backup and restore"* | Tidak ada target RPO/RTO, WAL/PITR PostgreSQL, koordinasi R2 versioning vs restore DB, atau panduan zero-downtime migration. | `HIGH` |
| **Modular Monolith Boundaries** | Peringatan umum di `ADR-0001` | Tidak ada aturan ESLint/Nx boundary, facade pattern, atau propagasi `TransactionContext` lintas modul. | `HIGH` |

---

## Bagian 5 — Domain-by-Domain Schema & Architecture Completion Plan

Rencana berurutan ini memetakan **kapan** setiap kesenjangan ditutup sesuai fase `IMPLEMENTATION-PLAN.md` (tanpa memulai implementasi di Phase 1):

1. **Prasyarat Phase 2 (ADR Approval Gate):**
   - Revisi dan ajukan persetujuan 10 ADR eksisting (`0001`–`0010`) + draf kandidat `BLOCKER` (`ADR-0011` Auth/Platform-Admin, `ADR-0012` DB Constraints/Prisma, `ADR-0013` Idempotency/Outbox, `ADR-0014` SaaS Entitlements) dan `HIGH` (`ADR-0015` Pharmacy–Inventory, `ADR-0016` Inventory Reservations/Transfers/Costing, `ADR-0017` Audit/Retention).
   - Kunci jawaban atas 11 `BLOCKER` di `OPEN_QUESTIONS.md` termasuk validasi dokter hewan, apoteker, dan ahli pajak/hukum.
2. **Phase 3 — Gelombang Skema 1 (Fondasi Slice 1 & 2):**
   - Kunci versi Prisma & PostgreSQL (PG 15+); pecah ke multi-file schema; hapus bug `Pet.membershipGrants`; terapkan composite tenant FK & `organizationId` di seluruh tabel anak; tambahkan model Auth/Session/MFA/PlatformAdmin, SaaS Plan/Subscription/Entitlement, `IdempotencyRecord`, `OutboxEvent`, `FileAsset`, `AuditLog` revisi, serta `CustomerAddress`, `PetAllergy`, `PetCondition`, `PetWeightRecord`.
3. **Phase 3 — Gelombang Skema 2 (Inti Klinis, Jadwal, Keuangan MVP, Inventaris & Farmasi — Slice 3–6):**
   - Tambahkan `Service`/`Resource`/`ResourceAvailability`/`AppointmentResource`/`QueueTicket` + raw SQL `btree_gist`; definisikan `MedicalAmendment`, lengkapi `Encounter`/`TreatmentPlan`/`ProcedureExecution`/`VaccinationRecord`; tambahkan `UnitOfMeasure`, `ProductCategory`, `StockCount`, `StockTransfer`, `StockReservation` (bila disetujui), null-safe unique `StockBalance` & `ProductBatch`; selesaikan kontrak `DrugProfile`/`PrescriptionItem`/`Dispensing`/`MedicationAdministration`; tambahkan `Refund`/`CreditNote`/`PaymentWebhookEvent`/`TaxRate`/`ExchangeRate`/`DocumentSequence` (+ `Sale`/`CashSession` bila POS masuk MVP).
4. **Phase 3 — Gelombang Skema 3 (Ekspansi Operasional — Slice 7):**
   - Perbaiki enum `PurchaseOrderStatus` + tambahkan `GoodsReceipt`/`SupplierReturn`; lengkapi `Hospital` (`NursingNote`, `DoctorRound`, `FeedingSchedule`, `FluidTherapyRecord`, partial unique `BedAssignment`), `Surgery` (seluruh sub-model stepper + `Consent`), `Grooming & Boarding` (setelah pemilik domain ditetapkan), `Governance` (`ApprovalWorkflow`, `ClinicalIncident`, `ClinicalProtocol`), serta `Notification` & `Integration`.
5. **Phase 4 & 5 (Sinkronisasi API & UI/UX):**
   - Sinkronkan `03-API-CONTRACT.md` (menutup `AR-32`–`AR-35`) dan lengkapi wireframe kritis serta navigasi URL-scoped pada `04-UI-UX-WIREFRAMES.md` (menutup `AR-36`–`AR-39`) sebelum Phase 6 Backlog dan Phase 7 Repository Foundation dimulai.
