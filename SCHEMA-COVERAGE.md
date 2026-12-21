# Cakupan Skema Prisma — Status Finalisasi Fase 3 & Pemetaan Cakupan Fase 1 vs Fase 2

- **Diperbarui:** 2026-12-17 (Finalisasi Fase 3 + Tambahan Paket Fase 1 — Node.js 24 LTS, Prisma 7.x, Penamaan DB 100% `snake_case`)
- **Baseline Skema:** `schema.prisma` — **161 model** (`PascalCase`), **59 enum**, **100% kolom DB `snake_case`** (`0` tabel/kolom non-`snake_case`), **477 foreign key** (**167 composite tenant-safe FK** pada `organization_id`), **136 indeks unik**, **176 indeks B-tree**.
- **Validasi Prisma CLI:** **LULUS (PASSED)** (`Node v24.11.1` + `npx prisma@7 validate --schema=schema.prisma`, Prisma CLI `7.10.1`) + dry-run generasi DDL & audit `snake_case` terverifikasi (`ExitCode: 0`).
- **Status Tata Kelola:** **Seluruh 14 ADR inti (`0001`–`0014`) berstatus `ACCEPTED`** (dengan gerbang validasi pakar pra-produksi wajib pada `0005`, `0006`, `0007`, `0014`). **Belum ada migrasi produksi yang dibuat.**

---

## 1. Ringkasan Cakupan Domain (Lengkap di `schema.prisma` Fase 1)

| # | Domain / Modul | Model di `schema.prisma` | Status Cakupan | Peningkatan Kunci Fase 3 + Paket Fase 1 |
|---|---|---:|---|---|
| 1 | **Platform Core & Lokalisasi** | 7 | **Lengkap** | Menambahkan `Department`, `CountryConfiguration`, `OrganizationLocalization`, `BranchOperatingHour`, `BranchHoliday`, serta atribut `Branch` (`latitude`, `longitude`, kode wilayah, `is24Hours`, `isEmergencyReady`, `emergencyPhone`, `isPublicListed`, `staticQrisFileAssetId`, `staticQrisMerchantName`). |
| 2 | **Identity, Auth, RBAC & Platform Admin** | 12 | **Complete** | Added `UserIdentity`, `UserSession`, `PasswordResetToken`, `MfaFactor`, `PlatformAdminAccessGrant`; added `branchScopeMode` on `Membership`, `organizationId` on `RolePermission`/`MembershipRole`, optional branch-scoped `MembershipRole.branchId`, reverse index `Membership(userId, status)`. |
| 3 | **SaaS Subscriptions & Entitlements** | 6 | **Complete** | Added `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord` (`ADR-0014`). |
| 4 | **Reliability, Object Storage & Audit** | 6 | **Complete** | Added `FileAsset`, `IdempotencyRecord`, `OutboxEvent`, `DocumentSequence`, `MedicalAccessLog`; upgraded `AuditLog` (`actorType`, `outcome`, `ipAddress`, `userAgent`, `correlationId` index). |
| 5 | **Customer & Patient** | 13 | **Complete** | Fixed compilation bug (`Pet.membershipGrants` removed); added `CustomerAddress`, `CustomerConsent`, `PetIdentification`, `PetAllergy`, `PetCondition`, `PetWeightRecord`, `PetPhoto`, `DataProvenance`, `Customer.isPseudonymized`. |
| 6 | **Scheduling & Queue** | 8 | **Complete** | Added `Service`, `Resource`, `ResourceAvailability`, `AppointmentService`, `AppointmentResource`, `BookingChange`, `QueueTicket`; added `Appointment.depositStatus`, `cancelReason`, `version`. |
| 7 | **Veterinary Clinical** | 16 | **Complete (Schema) / Pending Vet Review** | Added `MedicalAmendment` (fixes compilation bug), `ObservationType`, `TreatmentPlan`, `TreatmentPlanItem`, `ProcedureCatalog`, `ProcedureExecution`, `ConsentTemplate`, `Consent`, `ConsentSignature`, `VaccinationRecord`, `Referral`, `DischargeSummary`; upgraded `Encounter` with `appointmentId`, `admissionId`, `attendingUserId`, `finalizedByUserId`, `attestationConfirmed`, `voidReason`, `version`. |
| 8 | **Inventory & Procurement** | 20 | **Complete (Core; Reservations/Costing Deferred)** | Added `ProductCategory`, `UnitOfMeasure`, `WarehouseLocation`, `StockCount`, `StockCountLine`, `StockTransfer`, `StockTransferLine`, `GoodsReceipt`, `GoodsReceiptLine`, `SupplierReturn`, `SupplierReturnLine`; fixed `PurchaseOrderStatus` enum; added `ProductBatch` unique constraint & FEFO index; added `StockMovement` 4-column index & `batchId` FK. |
| 9 | **Pharmacy** | 9 | **Complete (Schema) / Pending Vet & Pharmacist Review** | Resolved `AR-21`: added `ProductVariant` + `UnitOfMeasure` links on `PrescriptionItem`, explicit `branchId` + `warehouseId` on `Dispensing`, and `productVariantId` on `DispensingItem`; added `DrugProfile`, `DrugInteractionRule`, `MedicationAdministration`, `ControlledMedicineLog`, `MedicationRecall`. |
| 10 | **Hospitalization & Emergency** | 13 | **Complete (Core; Advanced ICU Deferred)** | Added `NursingNote`, `DoctorRound`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment`; added `organizationId` & composite FKs to `Room`/`Bed`/`BedAssignment`/`PatientMonitoring`/`Handover`; added `Ward.isIsolation` & `Admission.acuityLevel`. |
| 11 | **Surgery & Anesthesia** | 8 | **Complete** | Added full FKs on `Surgery` + `SurgeryTeamMember`, `SurgeryChecklist`, `AnesthesiaRecord`, `AnesthesiaObservation`, `SurgicalNote`, `RecoveryRecord`, `SurgeryMaterialUsage`. |
| 12 | **Ritel, POS, Keuangan (Sub-Ledger), Promo & Loyalitas** | 20 | **Lengkap (MVP Sub-Ledger + Promo/Loyalitas; Full GL Ditunda)** | Menambahkan `Currency`, `ExchangeRate`, `TaxRate`, `CashSession`, `CashMovement`, `Sale`, `SaleLine`, `CreditNote`, `CreditNoteLine`, `Refund`, `Expense`, `PaymentWebhookEvent`, `PromoVoucher`, `VoucherRedemption`, `LoyaltyProgram`, `LoyaltyPointLedger`; memperbarui `Payment` (`qrisMode`, `qrString`, `qrImageUrl`, `paymentExpiresAt`, `proofFileAssetId`, `verifiedByUserId`, `verifiedAt`) dan proyeksi `Customer.loyaltyPointsBalance`/`loyaltyTier`. |
| 13 | **Layanan Hewan (Grooming & Boarding)** | 6 | **Lengkap (Fondasional)** | Menambahkan `GroomingBooking`, `GroomingChecklist`, `BoardingFacilityRoom` (terisolasi ketat dari `Ward`/`Bed` klinis RS), `BoardingReservation`, `BoardingStay`, `BoardingDailyLog`. |
| 14 | **Tata Kelola (Governance)** | 9 | **Lengkap** | Menambahkan `ApprovalWorkflow`, `ApprovalStep`, `ApprovalRequest`, `ApprovalAction`, `ClinicalProtocol`, `ClinicalProtocolVersion`, `ClinicalIncident`, `CorrectiveAction`, `DataRetentionPolicy`. |
| 15 | **Notifikasi & Integrasi (Termasuk WA Gateway per Tenant)** | 8 | **Lengkap** | Menambahkan `NotificationTemplate`, `NotificationPreference`, `NotificationDelivery`, `IntegrationCredential`, `TenantWhatsappChannel`, `WebhookEndpoint`, `WebhookDelivery`, `ExternalReference`. |
| | **TOTAL** | **161** | | **141 milik tenant ketat + 7 hibrida + 12 global + 1 akar tenant (`Organization`)** |

---

## 2. Bagian yang Masih Sengaja Belum Lengkap / Ditunda (Honest Incomplete Disclosure)

Sesuai komitmen pelaporan jujur dan `00-PROJECT-CONTEXT.md` §8 (*Explicit non-goals for initial release*), komponen berikut **belum dimasukkan ke `schema.prisma`** atau **masih menunggu gerbang keputusan/validasi**:

### A. Sengaja Ditempatkan di Fase 2+ (Ekosistem B2C, Marketplace & Lanjutan)
1. **Direktori Publik Berbasis Lokasi (`Tenant by Location` `/discover`) & Klinik Darurat 24 Jam (`/emergency`):** Memanfaatkan kolom lokasi/jam operasional/darurat yang sudah disiapkan pada `Branch` & `BranchOperatingHour` di Fase 1, namun endpoint publik, pencarian radius geo-spasial, dan halaman direktori publik masuk **Fase 2**.
2. **Belanja Toko Online (`Ecommerce`) & Dukungan Kurir (`CustomerOrder`, `CustomerOrderLine`, `Shipment`, `BranchCourier` / Integrasi Kurir Pihak Ketiga GoSend/GrabExpress/JNE/J&T):** Rilis bertahap (*phased release*) di **Fase 2** per `00-PROJECT-CONTEXT.md` §5 & §8. *(Promo/Voucher & Loyalty Points sudah diangkat ke Fase 1!)*
3. **Portal & Aplikasi Pet Parent (`ADR-0019`), Booking Online Publik, Ulasan Terverifikasi (`VerifiedReview`), & Chat Real-Time / Tele-Triage:** Ditunda ke **Fase 2** menunggu isolasi principal `PORTAL_CUSTOMER` & flag pengungkapan eksplisit (`ADR-0019`).
4. **Login Sosial (Google OAuth), Passkey, Email OTP, & Permintaan Penghapusan Akun Mandiri (`/hapus-akun`, UU PDP):** Ditunda ke **Fase 2** (Fase 1 menggunakan Email+Password Argon2id + TOTP MFA + pseudonimisasi admin tenant).
5. **Full General Ledger Accounting (`Account`, `JournalEntry`, `JournalEntryLine`, `FinancialPeriod`):** Ditunda pasca-MVP sesuai `00-PROJECT-CONTEXT.md` §8 dan `ADR-0006` (MVP memakai sub-ledger operasional immutable + `OutboxEvent` siap-GL).
6. **Laboratory, Radiology & Medical Equipment (`LabTestCatalog`, `LabOrder`, `Sample`, `LabResult`, `ResultValidation`, `ImagingStudy`, `EquipmentIntegration`):** PACS/DICOM penuh dan integrasi perangkat lab universal adalah non-goal rilis awal (§8); menunggu `ADR-0018`.
7. **Blood Bank & Advanced ICU:** Secara eksplisit non-goal rilis komersial pertama (`00-PROJECT-CONTEXT.md` §8).
8. **Inventory Stock Reservations & Valuation Costing Layers (`StockReservation`, `InventoryCostLayer`):** Ditahan secara sadar sampai kandidat **`ADR-0016`** disusun dan disetujui (`ADR-0004` & `IMPLEMENTATION-PLAN.md`). Kolom `StockBalance.quantityReserved` dibiarkan `0` hingga `ADR-0016` aktif.
9. **Cross-Organization Patient Passport & Assistive AI Provenance (`PatientSharingGrant`, `AiDraftGenerationLog`):** Ditunda ke **Fase 2+** menunggu kandidat `ADR-0019` / `ADR-0021`.
10. **Dedicated Reporting / Analytics, Ekspor Excel Multi-Cabang (`/reports/*`), & `QualityIndicator`:** Ditempatkan di **Fase 2+**.

### B. Fitur PostgreSQL yang Belum Dieksekusi Menjadi File Migrasi SQL
Seluruh fitur PostgreSQL di luar kemampuan Prisma DSL (lihat `02-PRISMA-SCHEMA.md` §3) sudah **terdokumentasi lengkap** tetapi **belum dibuat sebagai file migrasi SQL** karena menunggu persetujuan final schema:
- Ekstensi `btree_gist` & `pg_trgm` (`M00`).
- ~40+ composite tenant-safe FK `MATCH SIMPLE` untuk kolom FK opsional/nullable (`M02`).
- 4 constraint `UNIQUE NULLS NOT DISTINCT` (`stock_balances`, `membership_roles`, `diagnosis_catalog`, `document_sequences`) & 9 partial unique indexes (`bed_assignments`, `boarding_stays`, `pet_owners`, `payments`, `pets`, `product_variants`, `invoice_lines.isActiveClaim`, `outbox_events`) (`M03`).
- Exclusion constraint `btree_gist` pada `appointment_resources` (`M04`).
- CHECK constraints domain (`M05`) & indeks GIN `pg_trgm` (`M06`).
- Role DB `petcare_app (NOBYPASSRLS)`, `REVOKE UPDATE, DELETE` pada 14 tabel append-only, dan kebijakan PostgreSQL RLS pada 141 tabel tenant/hybrid (`M07`).

### C. Gerbang Persetujuan & Validasi Eksternal yang Masih Terbuka
1. **Pre-Production Expert Release Gates on Accepted ADRs:** All 14 ADRs (`0001`–`0014`) are `ACCEPTED` for engineering baseline; `ADR-0005` (Veterinary), `ADR-0006` (Tax), `ADR-0007` (Data Residency), and `ADR-0014` (Archive Floor) carry mandatory pre-production validation gates before live commercial/patient launch (`DATABASE-REVIEW.md` §1).
2. **Validasi Dokter Hewan (`OQ-15`–`OQ-20`):** Syarat tanda tangan per dokumen, *freeze boundary* `ADR-0005`, `ENTERED_IN_ERROR`, standar terminologi (`DiagnosisCatalog`), dan protokol bedah/bangsal.
3. **Validasi Apoteker / Farmasi (`OQ-21`–`OQ-23`):** Konversi satuan resep vs stok (termasuk obat racikan/*compounding* bila dibutuhkan), *four-eyes review*, dan format register obat terkendali (`ControlledMedicineLog`) — memengaruhi kandidat `ADR-0015`.
4. **Validasi Pajak & Hukum Indonesia (`OQ-24`–`OQ-27`):** Aturan PPN jasa vs barang, penomoran faktur/nota kredit, residensi data Cloudflare R2 vs S3 Jakarta, masa retensi minimum per kategori rekam, dan keabsahan tanda tangan elektronik.
5. **Uji Integrasi Terhadap Instance PostgreSQL 16 Nyata:** Validasi saat ini menjalankan `prisma@7 validate` + dry-run DDL generation (`migrate diff --from-empty --to-schema=schema.prisma`) di bawah **Node `v24.11.1`**, **belum** mengeksekusi migrasi SQL terhadap PostgreSQL server aktif (dijadwalkan di Phase 7).
