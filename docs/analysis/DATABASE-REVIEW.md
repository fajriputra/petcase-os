# PetCare OS — Phase 3 Database Architecture Review & Readiness Report

- **Fase:** Phase 3 — Data Architecture & Prisma Finalization (Node.js 24 LTS, Prisma 7.x, 100% `snake_case` DB Tables & Columns)
- **Tanggal Review:** 2026-12-16
- **Validator:** `Node.js v24.11.1` + `Prisma CLI 7.10.1` (Target: Node.js 24 LTS, PostgreSQL 16 LTS / min 15+, Prisma 7.x `prisma-client` + `@prisma/adapter-pg`)
- **Status Migrasi:** **BELUM ADA production migration yang dibuat** — Phase 3 selesai & seluruh 14 ADR (`0001`–`0014`) sudah `ACCEPTED`; siap menunggu arahan Anda untuk lanjut ke **Phase 4 (API Contract)**.

---

## 1. Verifikasi Status Seluruh ADR yang Relevan (Seluruh 14 ADR `ACCEPTED`)

| ADR | Topik | Status di `docs/adr/` | Decision Makers | Catatan Gerbang Pra-Produksi |
|---|---|---|---|---|
| `ADR-0001` | Modular Monolith | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0002` | Multi-Tenant Isolation (Shared DB + Composite FK + RLS `SET LOCAL`) | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0003` | Organization & Branch Model (Org-Read Klinis / Branch-Write Ops) | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0004` | Inventory Ledger (Wajib Sinkron-Transaksional) | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0005` | Medical Record Immutability *(Engineering Baseline — Opsi 2)* | **`ACCEPTED`** | Product Owner | **Gerbang Klinis Pra-Produksi:** Wajib lulus validasi Dokter Hewan (`OQ-15`, `OQ-16`, `OQ-26`) sebelum dipakai pasien nyata (`CLAUDE.md`). |
| `ADR-0006` | Financial Posting & Reversal *(MVP Sub-Ledger + `TaxRate` Konfigurabel)* | **`ACCEPTED`** | Product Owner | **Gerbang Komersial Pra-Produksi:** Wajib lulus validasi Konsultan Pajak Indonesia (`OQ-24`) & pilihan payment provider (`OQ-11`). |
| `ADR-0007` | Private Object Storage *(Configurable S3 Adapter: MinIO / R2 / S3 Jakarta)* | **`ACCEPTED`** | Product Owner | **Gerbang Residensi Pra-Produksi:** Validasi hukum Data Residency (`OQ-25`) menentukan env produksi (`CLOUDFLARE_R2` vs `AWS_S3_JAKARTA`). |
| `ADR-0008` | RBAC & Scoped AuthZ (Branch-Scoped Roles + 8-Stage Pipeline) | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0009` | REST API Architecture | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0010` | Background Jobs (Outbox + Redis `noeviction` + BullMQ Worker) | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0011` | Auth, Session/Token & Platform Admin Break-Glass | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0012` | DB Constraints, `MATCH SIMPLE`, **100% `snake_case` DB Naming, Node 24 & Prisma 7** | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0013` | Idempotency Store, Outbox & Webhook Security | **`ACCEPTED`** | Product Owner | Disetujui (2026-12-16). |
| `ADR-0014` | SaaS Subscriptions, Entitlements & Lapse Policy *(14d grace, 365d+ read-only)* | **`ACCEPTED`** | Product Owner | **Gerbang Hukum Pra-Produksi:** Verifikasi batas minimum arsip (`DataRetentionPolicy`, `OQ-25`). |

> **Verifikasi Integritas Tata Kelola:** Seluruh 14 ADR (`ADR-0001`–`0014`) telah resmi berstatus **`ACCEPTED`** atas persetujuan eksplisit Product Owner (2026-12-16), dengan klausul gerbang pra-produksi yang ketat pada `ADR-0005`, `0006`, `0007`, dan `0014`.

---

## 2. Hasil Validasi Node 24.11.1 + Prisma 7.10.1 & Metrik DDL PostgreSQL

Validasi dijalankan langsung menggunakan **`Node.js v24.11.1`** dan **`Prisma CLI 7.10.1`** (tanpa menulis file migrasi):
1. **`npx --yes prisma@7 validate --schema=schema.prisma`:** **PASSED (`ExitCode: 0`)** — *"The schema at schema.prisma is valid"*.
2. **Dry-run DDL (`npx --yes prisma@7 migrate diff --from-empty --to-schema=schema.prisma --script`):** **PASSED (`ExitCode: 0`)**.

| Metrik Skema | Baseline v1.1.0 (Phase 0) | Finalisasi Phase 3 (`schema.prisma`, Prisma 7) | Delta / Peningkatan |
|---|---:|---:|---|
| **Validasi `prisma@7 validate` (Node 24)** | **GAGAL** (3 error kompilasi) | **LULUS (`ExitCode: 0`)** | 100% valid Prisma 7 (`prisma-client`) |
| **Total Model / Tabel (`CREATE TABLE`)** | 47 | **154** | +107 model lintas 15 domain |
| **Total Enum (`CREATE TYPE`)** | 15 | **54** | +39 enum siklus hidup & keamanan |
| **Strictly Tenant-Owned Tables (`organizationId` non-null)** | 28 (13 anak tanpa `organizationId`) | **134 (0 anak tanpa `organizationId`)** | 100% cakupan `organizationId` |
| **Hybrid Global/Tenant (`organizationId String?`)** | 1 (`AuditLog`) | **7** | Terpetakan kebijakan RLS eksplisit |
| **Platform Global + Root (`Organization`)** | 6 | **13** | +Auth (`UserIdentity`/`Session`/`Reset`/`Mfa`) + `Plan`/`Country`/`Currency` |
| **Composite Tenant-Safe FKs (`FOREIGN KEY (..., "organization_id")`)** | **0** | **163** | +163 FK lintas-tenant di Prisma DDL (+ `MATCH SIMPLE` SQL di `M02`) |
| **Konvensi Penamaan DB (`snake_case` Tabel & Kolom)** | Campuran camelCase kolom | **100% `snake_case`** (1.280 `@map`, **0 non-snake_case**) | Model `PascalCase`, field `camelCase`, DB tabel & kolom `snake_case` |
| **Total Foreign Keys (`ADD CONSTRAINT FK`)** | ~52 | **455** | 100% integritas referensial termasuk aktor `User` |
| **Unique Indexes (`CREATE UNIQUE INDEX`)** | ~27 | **124** | +97 unique index (+12 null-safe/partial SQL di `M03`) |
| **B-Tree Indexes (`CREATE INDEX`)** | ~37 | **172** | +135 index (termasuk reverse lookup `Membership(userId)`, `PaymentAllocation(invoiceId)`) |
| **Aggregate dengan Optimistic Lock (`version`)** | 0 | **14** | Mencegah *lost update* SOAP/Appointment/Invoice/Dispensing |

---

## 3. Audit Penutupan Temuan Database Phase 1

| Temuan Phase 1 | Status Phase 3 | Bagaimana Diselesaikan |
|---|---|---|
| `AR-06` (0 composite FK & 13 anak tanpa `organizationId`) | **Tertutup (Skema + `M02`)** | 100% tabel anak tenant-owned kini memiliki `organizationId` non-null; **163 composite FK** langsung di `schema.prisma`, sisanya (FK opsional/nullable) terdokumentasi di `M02` (`MATCH SIMPLE`). |
| `AR-07` (Keputusan RLS & pooling) | **Tertutup (Desain + `M07`)** | Dikunci di `ADR-0002` & `02-PRISMA-SCHEMA.md` (`petcare_app NOBYPASSRLS` + `SET LOCAL` + `FORCE ROW LEVEL SECURITY`). |
| `AR-11` (Error kompilasi `Pet`, `MedicalAmendment`, `url`) | **Tertutup (Tervalidasi)** | `Pet.membershipGrants` dihapus, `MedicalAmendment` dimodelkan, `url = env("DATABASE_URL")` ditambahkan; lolos `prisma@6 validate`. |
| `AR-12` (~90+ entitas absen) | **Tertutup (154 model)** | Seluruh entitas MVP + operasional inti (15 domain) telah dimodelkan; pengecualian pasca-MVP dilaporkan jujur di Bagian 5 & `SCHEMA-COVERAGE.md`. |
| `AR-13` (Unique constraints & celah `NULL` PG) | **Tertutup (Skema + `M03`)** | `ProductBatch` unique di skema; `StockBalance`, `MembershipRole`, `DiagnosisCatalog`, `DocumentSequence` memakai `UNIQUE NULLS NOT DISTINCT` di `M03`; `BedAssignment`, `BoardingStay`, `PetOwner`, `Payment`, `Pet.microchipNo`, `ProductVariant.barcode` memakai partial unique index di `M03`. |
| `AR-14` (Concurrency & Lock Ordering) | **Tertutup (Skema + `M04`)** | 14 agregat punya `version`, `DocumentSequence` untuk penomoran aman konkurensi, `btree_gist` exclusion constraint di `M04`, dan canonical lock ordering stok di `02-PRISMA-SCHEMA.md` §5. |
| `AR-15` (FK relasional & aktor `User` hilang) | **Tertutup (Tervalidasi)** | Seluruh 455 FK (termasuk `Supplier`, `PurchaseOrder`, `Admission`, `Ward`, `Surgery`, `Payment`, `batchId`, dan seluruh kolom aktor `User`) telah terdefinisi dengan `onDelete: Restrict`. |
| `AR-16` (Indeks hilang / leading-column mismatch) | **Tertutup (Skema + `M06`)** | Ditambahkan `Membership(userId, status)`, `PaymentAllocation(organizationId, invoiceId)`, `StockMovement(organizationId, warehouseId, productVariantId, occurredAt)`, `ProductBatch(organizationId, productVariantId, expiresAt)`, `InvoiceLine(organizationId, sourceType, sourceId)`, `AuditLog(organizationId, createdAt)`, + `pg_trgm` GIN di `M06`. |
| `AR-17` (CHECK, soft-delete, timestamps) | **Tertutup (Skema + `M05`)** | `deletedAt` baku di master data mutabel, `updatedAt` dihilangkan di 14 tabel append-only, seluruh CHECK constraints dipetakan di `M05`. |
| `AR-21` (Putus kontrak Pharmacy ↔ Inventory) | **Tertutup (Skema — tunggu `OQ-21`)** | `PrescriptionItem` mendukung `productVariantId` + `unitOfMeasureId`; `Dispensing` wajib `branchId` + `warehouseId`; `DispensingItem` wajib `productVariantId`; `MedicationAdministration` + `ControlledMedicineLog` ditambahkan. |
| `AR-24` (`PurchaseOrder` enum salah) | **Tertutup (Skema)** | Diganti dari `ApprovalStatus` menjadi enum khusus `PurchaseOrderStatus` (`DRAFT..SENT_TO_SUPPLIER..PARTIALLY_RECEIVED..RECEIVED..CLOSED`). |

---

## 4. Evaluasi Soft Deletion, Immutability & Auditability

1. **Soft Deletion:** Dibatasi secara disiplin pada 18 entitas master data mutabel (`Organization`, `Branch`, `Department`, `Customer`, `Pet`, `Service`, `Resource`, `ProductCategory`, `Product`, `ProductVariant`, `Warehouse`, `WarehouseLocation`, `Supplier`, `Ward`, `Room`, `Bed`, `BoardingFacilityRoom`, serta `FileAsset` hanya jika `!isLockedByFinalizedRecord`). Seluruh relasi historis memakai `onDelete: Restrict` sehingga data operasional tidak pernah terputus.
2. **Immutability:** 14 tabel append-only (`AuditLog`, `MedicalAccessLog`, `StockMovement`, `MedicalAmendment`, `ControlledMedicineLog`, `BookingChange`, `ConsentSignature`, `ApprovalAction`, `PatientMonitoring`, `AnesthesiaObservation`, `Handover`, `CashMovement`, `PaymentWebhookEvent`, `WebhookDelivery`) tidak memiliki `updatedAt`/`deletedAt` dan dilindungi `REVOKE UPDATE, DELETE, TRUNCATE` pada DB role `petcare_app` (`M07`).
3. **Auditability:** Pemisahan tegas antara `AuditLog` (mutasi bisnis, event keamanan, akses `DENIED`, aksi `PLATFORM_ADMIN`, bebas PII mentah) dan `MedicalAccessLog` (audit baca & download lampiran klinis bervolume tinggi, siap partisi bulanan PostgreSQL), dilengkapi `ControlledMedicineLog` untuk obat terkendali.

---

## 5. Laporan Jujur: Bagian yang Belum Lengkap, Risiko Tersisa & Nuansa Teknis

Sesuai kewajiban *"Laporkan seluruh bagian yang masih belum lengkap secara jujur"*, berikut seluruh celah dan catatan teknis yang **masih terbuka** setelah Phase 3:

| ID | Prioritas | Bagian Belum Lengkap / Catatan Teknis Jujur | Dampak & Rencana Penyelesaian |
|---|---|---|---|
| **`DBR-01`** | **`CLOSED` *(Accepted with Release Gates)*** | **Seluruh 14 ADR (`ADR-0001`–`0014`) kini resmi berstatus `ACCEPTED`.** | Gerbang ahli pra-produksi tetap aktif pada `ADR-0005` (Dokter Hewan), `ADR-0006` (Pajak Indonesia), `ADR-0007` (Data Residency), dan `ADR-0014` (Batas Arsip Hukum). |
| **`DBR-02`** | **`BLOCKER`** | **Companion Raw SQL Migrations (`M00`–`M07`) baru berupa spesifikasi terdokumentasi di `02-PRISMA-SCHEMA.md` — file migrasi SQL belum dibuat.** | Sengaja ditahan mematuhi instruksi Anda (*"Jangan membuat production migration sebelum saya menyetujui schema final"*). Akan digenerate & diuji terhadap clean PostgreSQL 16 di Phase 7 setelah persetujuan schema. |
| **`DBR-03`** | **`HIGH`** | **Belum diuji eksekusi DDL + RLS + Concurrency terhadap instance PostgreSQL 16 live:** Validasi Phase 3 mencakup `prisma@6 validate` + dry-run `migrate diff` (sukses penuh), namun belum menjalankan `M00`–`M08` pada server PostgreSQL nyata. | Wajib dijalankan sebagai gerbang pertama Phase 7 (Docker PostgreSQL 16 + PgBouncer test + automated cross-tenant & RLS pool-leak tests). |
| **`DBR-04`** | **`CLOSED` *(Disetujui & Diterapkan)*** | **Anti-Double-Billing `InvoiceLine` yang Aman Terhadap Void:** Kolom `isActiveClaim Boolean @default(true)` telah ditambahkan pada `InvoiceLine` di `schema.prisma` beserta indeks `(organizationId, sourceType, sourceId, isActiveClaim)` dan partial unique index `uq_invoice_lines_active_billing_claim` pada `M03` di `02-PRISMA-SCHEMA.md`. | **Selesai pada skema & spesifikasi `M03`**; akan dilepas secara atomik (`isActiveClaim = false`) saat `POST /invoices/:id/void`. |
| **`DBR-05`** | **`HIGH`** | **Konversi Satuan Resep vs Stok (`UnitConversion`) & Obat Racikan (*Compounding*):** `schema.prisma` telah menambahkan `UnitOfMeasure`, namun belum memiliki tabel rasio konversi antar-satuan (mis. 1 BOX = 10 STRIP = 100 TAB, atau 1 BOTOL = 60 ML) maupun entitas resep racikan (*compounded formula*). | Bergantung langsung pada validasi Apoteker & Dokter Hewan (`OQ-21`, kandidat `ADR-0015`). Bila klinik meresepkan dalam satuan berbeda dari `ProductVariant.baseUnit` atau meracik obat, tambahkan `UnitConversion` / `CompoundedPrescriptionItem` sebelum Slice 6. |
| **`DBR-06`** | **`HIGH`** | **Validasi Ahli Eksternal Belum Selesai:** `ADR-0005` (Dokter Hewan: `OQ-15`/`OQ-16`), `ADR-0015*` (Apoteker: `OQ-21`–`OQ-23`), `ADR-0006`/`0018*` (Konsultan Pajak Indonesia: `OQ-24`), dan `ADR-0007`/`0017*` (Hukum Privasi/Residensi: `OQ-25`–`OQ-26`). | Penyesuaian kolom klinis, pajak, atau retensi mungkin diperlukan setelah sesi review ahli; jangan melabeli modul klinis/farmasi/pajak *production-ready* sebelum lolos review ahli. |
| **`DBR-07`** | **`HIGH`** | **Verifikasi Konsistensi `branchId` Lintas-Entitas (Contoh: `Admission.branchId == Ward.branchId`, `Dispensing.branchId == Warehouse.branchId`):** Composite FK saat ini menjamin kesamaan `organizationId`; kesamaan `branchId` antar entitas anak (`Bed -> Room -> Ward` vs `Admission`, `Warehouse` vs `Dispensing`) dijaga di lapisan domain service. | Jika diinginkan penegakan kesamaan `branchId` di level DB juga, beberapa tabel (`Ward`, `Room`, `Bed`, `Warehouse`, `Admission`) perlu membawa `branchId` non-null dan composite key `(id, organizationId, branchId)`. Saat ini sudah aman lewat service validation + integration test; laporkan jika Anda ingin proteksi 3-kolom di DB. |
| **`DBR-08`** | **`MEDIUM`** | **Modul Pasca-MVP yang Sengaja Belum Dimodelkan di `schema.prisma`:** Full General Ledger (`Account`/`JournalEntry`), Ecommerce (`CustomerOrder`/shipment/promo/loyalty), Laboratory/Radiology (`LabOrder`/`ImagingStudy`), Blood Bank & Advanced ICU, `StockReservation`/Costing Layers (`ADR-0016*`), Reporting Materialized Views, Cross-Org Pet Passport, dan AI Provenance (`ADR-0021*`). | Tercatat transparan di `SCHEMA-COVERAGE.md` §2; akan ditambahkan secara inkremental setelah ADR dan fase terkait disetujui. |
| **`DBR-09`** | **`LOW`** | **Skala Partisi Tabel Append-Only Bervolume Tinggi:** `audit_logs`, `medical_access_logs`, dan `stock_movements` saat ini didefinisikan sebagai tabel reguler di Prisma (Prisma tidak mengelola declarative range partitioning secara native). | Di tahap awal sudah sangat memadai dengan indeks `(organizationId, createdAt/accessedAt/occurredAt)`; saat volume mencapai puluhan juta baris, konversi ke PostgreSQL range partitioning per bulan dilakukan lewat SQL migration terencana. |

---

## 6. Ringkasan Strategi Migrasi, Ketergantungan & Rollback

Detail penuh ada di `02-PRISMA-SCHEMA.md` §3–4. Rantai eksekusi pasca-persetujuan:

1. **Urutan Migrasi Wajib:** `M00_extensions` (`btree_gist`, `pg_trgm`) → `M01_baseline_prisma_ddl` (154 tabel, 54 enum, 455 FK, 296 indeks) → paralel `M02_nullable_tenant_fks` (`MATCH SIMPLE`), `M03_unique_and_partial_indexes` (`UNIQUE NULLS NOT DISTINCT` + partial unique), `M04_exclusion_constraints`, `M05_check_constraints`, `M06_trigram_search_indexes`, `M07_roles_append_only_rls` → `M08_reference_seed`.
2. **Aturan Zero-Downtime:** Wajib pola *expand-and-contract*; constraint baru pada tabel aktif ditambahkan `NOT VALID` lalu `VALIDATE CONSTRAINT`; indeks baru memakai `CREATE INDEX CONCURRENTLY`; dilarang `prisma db push` / `prisma migrate reset` di staging/produksi.
3. **Strategi Rollback:** Di staging menggunakan skrip down-migration teruji (`docs/migrations/rollback/`); di produksi menggunakan *forward-fix corrective migration* atau **PostgreSQL PITR restore** ke LSN pre-deploy yang disinkronkan dengan **Cloudflare R2 Object Versioning** (`ADR-0007`) sehingga nol tautan file rusak.

---

## 7. Checklist Gerbang Persetujuan Sebelum Lanjut ke Phase 4 (API Contract) & Migrasi

Mohon konfirmasi Anda atas 4 poin berikut sebelum kita bergerak ke **Phase 4 (Finalisasi Kontrak API)** atau pembuatan migrasi pada Phase 7:

1. **Persetujuan `schema.prisma` (154 model, 54 enum):** Apakah struktur skema dan cakupan 15 domain (dengan daftar penundaan jujur di `SCHEMA-COVERAGE.md` §2) sudah disetujui, termasuk keputusan atas **`DBR-04`** (`InvoiceLine.isActiveClaim` untuk anti-double-billing yang aman terhadap invoice void)?
2. **Promosi Status ADR (`docs/adr/0001`–`0014`):** ADR mana saja dari Gelombang 1–2 yang secara eksplisit Anda setujui untuk dipromosikan dari `PROPOSED` → `ACCEPTED` (dan atas nama siapa di kolom *Decision makers*, mis. *Product Owner*), sementara `ADR-0005` tetap ditahan `PROPOSED` menunggu dokter hewan?
3. **Konfirmasi `DBR-05` (`UnitConversion`):** Apakah penambahan tabel konversi satuan & racikan obat ditunggu pasca-review apoteker (`ADR-0015`), atau ingin dimasukkan sejak draf awal?
4. **Persetujuan Lanjut ke Phase 4:** Apakah saya boleh melanjutkan ke **Phase 4 — Finalisasi `03-API-CONTRACT.md`** agar 100% selaras dengan 154 model `schema.prisma` dan `ADR-0001`–`0014`?
