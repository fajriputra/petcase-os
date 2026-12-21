# PetCare OS — Review of Existing ADRs & Proposed New ADRs

- **Fase:** Phase 0 — Context Ingestion (Persiapan Review Phase 2)
- **Aturan Tata Kelola Ketat:**
  1. **Seluruh 10 ADR eksisting (`docs/adr/0001` s.d. `0010`) tetap berstatus `PROPOSED`.** Tidak ada satu pun ADR yang diubah menjadi `ACCEPTED`, `REJECTED`, `DEPRECATED`, maupun `SUPERSEDED`.
  2. Tidak ada file di dalam `docs/adr/` yang dimodifikasi pada tahap ini.
  3. Tidak ada nama *Decision Makers* atau tanggal persetujuan yang dikarang (`Decision makers: TBD`).
  4. Kandidat ADR baru (`ADR-0011` s.d. `ADR-0021`) pada Bagian 2 bersifat **usulan untuk dipertimbangkan dan didraf pada Phase 2** setelah persetujuan Product Owner.

---

## Ringkasan Evaluasi 10 ADR Eksisting

| ADR | Topik | Status Saat Ini | Prioritas Review | Rekomendasi Phase 2 | Alasan Utama |
|---|---|---|---|---|---|
| [`ADR-0001`](../adr/0001-modular-monolith.md) | Modular monolith architecture | `PROPOSED` | `HIGH` | **REVISE BEFORE APPROVAL** | Arah tepat, namun perlu penegasan mekanisme enforcement batas modul (lint/facade/akses Prisma) dan ganti bagian boilerplate. |
| [`ADR-0002`](../adr/0002-multi-tenant-isolation.md) | Multi-tenant isolation strategy | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Keputusan RLS (ya/tidak), interaksi pooling, composite tenant FK, dan `organizationId` di 13 tabel anak masih terbuka. |
| [`ADR-0003`](../adr/0003-organization-branch-model.md) | Organization and branch model | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Perlu ketegasan aturan baca vs tulis lintas cabang, semantik `MembershipBranch` kosong, dan status `Warehouse` tanpa cabang. |
| [`ADR-0004`](../adr/0004-inventory-ledger.md) | Inventory movement ledger | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Perlu menuntaskan transaksi sinkron vs asinkron proyeksi saldo, unique constraint NULL batch, serta pemisahan reservasi stok ke ADR tersendiri. |
| [`ADR-0005`](../adr/0005-medical-record-immutability.md) | Medical record immutability | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Perlu definisi *freeze boundary* sub-rekam, struktur `MedicalAmendment`, aturan `VOIDED`/`PENDING_REVIEW`, serta gerbang validasi dokter hewan. |
| [`ADR-0006`](../adr/0006-financial-posting.md) | Financial posting and reversal | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Perlu mengunci batas MVP Finance vs General Ledger penuh, model `Refund`/`CreditNote`, dan idempotency webhook pembayaran. |
| [`ADR-0007`](../adr/0007-object-storage.md) | Private object storage | `PROPOSED` | `HIGH` | **REVISE BEFORE APPROVAL** | Perlu desain tabel `FileAsset`, alur upload/signed URL, enkripsi, validasi malware/ukuran, orphan cleanup, dan data residency. |
| [`ADR-0008`](../adr/0008-authorization.md) | RBAC and scoped authorization | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Perlu kejelasan role per cabang vs org-level, evaluasi entitlement modul, dan isolasi principal (Staff vs Customer Portal vs Platform Admin). |
| [`ADR-0009`](../adr/0009-rest-api.md) | REST API architecture | `PROPOSED` | `MEDIUM` | **REVISE BEFORE APPROVAL** | Arah tepat; perlu penegasan strategi versioning/deprecation, standar idempotency header, dan pola anti-enumerasi `404` lintas tenant. |
| [`ADR-0010`](../adr/0010-background-processing.md) | Background jobs and event processing | `PROPOSED` | `BLOCKER` | **REVISE BEFORE APPROVAL** | Masih menyebut outbox sebagai *"consideration"* (konflik dengan `03-API-CONTRACT.md` §17); perlu keputusan DLQ, retry, dan tenant context pada worker. |

> **Catatan Temuan Kualitas Umum (`AR-02` — `HIGH`):** Seluruh 10 ADR eksisting bertanggal `2026-11-23` dengan `Decision makers: TBD` dan memakai **teks boilerplate yang identik** pada bagian *Problem*, *Alternatives considered*, *Security implications*, *Scalability and operations*, dan *Implementation notes*. Seluruhnya perlu dilengkapi analisis domain-spesifik sebelum masuk sesi persetujuan Product Owner.

---

## Bagian 1 — Telaah Detail 10 ADR Eksisting (`docs/adr/0001`–`0010`)

### ADR-0001: Modular Monolith Architecture
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `HIGH`
- **Ringkasan Keputusan yang Diusulkan:** Memulai backend dengan NestJS *modular monolith* berbatas domain eksplisit; ekstraksi microservice hanya jika ada kebutuhan skalabilitas/deployment/tim yang tervalidasi dan dicatat lewat ADR baru.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Modular Monolith (NestJS + shared PostgreSQL)* — kompleksitas operasional rendah, transaksi ACID lintas modul (mis. Dispensing + StockMovement) mudah dijaga.
  2. *Microservices sejak awal* — isolasi deployment kuat, tetapi overhead distributed transactions/Saga, observability, dan operasional terlalu mahal untuk tahap awal.
  3. *Monolith berbasis fitur tanpa pemisahan domain ketat* — cepat di minggu pertama, tetapi cepat menjadi *big ball of mud* dan melanggar kepemilikan data di `01-DATA-ARCHITECTURE.md`.
- **Konsekuensi & Risiko:** Risiko terbesar adalah *accidental coupling* melalui akses langsung `PrismaService` antar modul.
- **Ketergantungan:** Fondasi bagi seluruh ADR (`0002`–`0010`).
- **Gap Sebelum Persetujuan:** Definisikan mekanisme enforcement batas modul (mis. lint boundary rules, public facade service per modul, larangan write langsung ke tabel modul lain) dan tetapkan pemilik untuk 7 kapabilitas yang belum terpetakan (`DM-02`, `AR-34`).

### ADR-0002: Multi-Tenant Isolation Strategy
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** Shared PostgreSQL database/schema dengan baris ber-`organizationId`, konteks tenant diturunkan di server, filter wajib, constraint DB, serta evaluasi PostgreSQL RLS sebelum persetujuan.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Shared DB/Schema + Composite Tenant FK + App-layer Prisma Tenant Extension (tanpa RLS di awal).*
  2. *Shared DB/Schema + Composite Tenant FK + PostgreSQL RLS (`SET LOCAL` per transaksi + role non-superuser).*
  3. *Schema-per-tenant* — isolasi lebih kuat namun migrasi Prisma menjadi rumit saat jumlah tenant mencapai ratusan/ribuan.
  4. *Database-per-tenant* — isolasi maksimal (cocok untuk enterprise/regulasi khusus di masa depan), tetapi biaya dan operasional terlalu tinggi untuk segmen petshop/klinik kecil.
- **Konsekuensi & Risiko:** Tanpa composite FK (`AR-11`) atau RLS (`AR-12`), satu bug filter `where` berpotensi memicu kebocoran data medis lintas tenant. Jika RLS dipakai dengan PgBouncer, wajib menggunakan transaction-scoped `SET LOCAL` (bukan session-level `SET`).
- **Ketergantungan:** Memblokir `ADR-0003`, `ADR-0008`, seluruh `schema.prisma` (Phase 3), dan Slice 1.
- **Gap Sebelum Persetujuan:** Putuskan secara eksplisit (a) apakah RLS aktif di Phase 7/Slice 1, (b) apakah `organizationId` ditambahkan ke 13 tabel anak yang saat ini tidak memilikinya, (c) kebijakan tabel global (`User`, `Species`, `Permission`) dan `AuditLog` nullable org.

### ADR-0003: Organization and Branch Model
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** `Organization` adalah batas tenant & billing; `Branch` adalah lingkup operasional di bawah organisasi; `User` punya `Membership` ke organisasi dan grant `Branch` secara terpisah.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Organization = Tenant, Branch = Operational Scope* (usulan saat ini).
  2. *Branch = Tenant terpisah* — menyederhanakan query lokal tetapi memutus kontinuitas pasien lintas cabang dan konsolidasi grup.
  3. *Hierarki multi-level (Holding → Legal Entity → Branch → Department)* — lebih fleksibel untuk grup konglomerat, namun kompleks untuk MVP.
- **Konsekuensi & Risiko:** Perlu batasan tegas resource mana yang *org-wide* vs *branch-scoped* vs *org-read/branch-write* (`AR-15`).
- **Ketergantungan:** Bergantung pada `ADR-0002`; menjadi prasyarat `ADR-0008` dan seluruh modul operasional.
- **Gap Sebelum Persetujuan:** Tentukan (a) aturan baca lintas cabang untuk rekam klinis/invoice, (b) semantik `MembershipBranch` kosong (fail-closed vs org-owner default), (c) perlakuan `Warehouse` tanpa cabang (`branchId = null`), dan (d) pemetaan `Department` (`OQ-05`, `OQ-06`).

### ADR-0004: Inventory Movement Ledger
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** `StockMovement` immutable sebagai sumber kebenaran; `StockBalance` sebagai proyeksi yang diperbarui secara transaksional atau asinkron dengan rekonsiliasi; koreksi memakai compensating movement.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Append-only `StockMovement` + Synchronous Transactional `StockBalance` update (dengan row lock)* — konsistensi kuat untuk pencegahan oversell/over-dispensing.
  2. *Append-only `StockMovement` + Async eventual projection* — throughput tulis tinggi tetapi berisiko race condition stok pada POS/Farmasi.
  3. *Mutable balance table saja* — sederhana namun gagal audit, rekonsiliasi, dan pelacakan batch.
- **Konsekuensi & Risiko:** Teks ADR saat ini masih menggantung antara *"transactionally or asynchronously"* — untuk klinis/farmasi/POS, pembaruan saldo **harus sinkron dalam transaksi yang sama** (sejalan dengan `02-PRISMA-SCHEMA.md` §5).
- **Ketergantungan:** Bergantung pada `ADR-0002`, `ADR-0003`; berdampak langsung pada Pharmacy (`ADR-0015`), Retail, Procurement, dan `ADR-0016`.
- **Gap Sebelum Persetujuan:** Kunci pembaruan saldo secara sinkron-transaksional, selesaikan unique constraint `StockBalance` untuk `batchId IS NULL` (`AR-22`), dan pisahkan keputusan reservasi/costing/stok negatif ke kandidat `ADR-0016` (`AR-23`).

### ADR-0005: Medical Record Immutability
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** Rekam medis dapat diedit saat draft; setelah finalisasi menjadi immutable; koreksi memakai *amendment/addendum* dengan penulis, timestamp, alasan, dan tautan ke rekam asli.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Immutable finalized record + append-only `MedicalAmendment` (addendum/koreksi berjejak).*
  2. *Full event-sourced / versioned clinical document snapshot per revisi.*
  3. *Mutable record dengan audit log perubahan* — lebih sederhana di UI tetapi lemah secara pembuktian klinis/legal.
- **Konsekuensi & Risiko:** Tanpa definisi batas pembekuan (*freeze boundary*), developer bisa mengunci header `Encounter` tetapi membiarkan `Observation`/`Diagnosis`/`Treatment` anak tetap bisa diedit/dihapus!
- **Ketergantungan:** Memerlukan **validasi praktisi veteriner** (`OQ-15`, `OQ-16`) dan terkait erat dengan `ADR-0007` (lampiran medis) & `ADR-0017` (audit & retensi).
- **Gap Sebelum Persetujuan:** Tetapkan (a) tabel anak apa saja yang ikut terkunci saat finalisasi, (b) struktur `MedicalAmendment`, (c) aturan ketat status `PENDING_REVIEW` dan `VOIDED`, (d) metadata tanda tangan/attestation (`AR-05`, `AR-17`).

### ADR-0006: Financial Posting and Reversal
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** Status lifecycle eksplisit dan event keuangan immutable; koreksi memakai void/reversal/credit/refund tertaut ke dokumen asal; wajib `Decimal`, idempotency key, dan transaksi DB; full double-entry GL dapat bertahap.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Operational Sub-Ledger Immutable (Invoice/Payment/Allocation/Refund/CreditNote/CashSession) di MVP + hook event siap-GL untuk fase lanjutan.*
  2. *Full Double-Entry General Ledger (`Account`, `JournalEntry`) sejak MVP.*
  3. *Mutable Invoice/Payment* — ditolak karena melanggar integritas audit dan rekonsiliasi.
- **Konsekuensi & Risiko:** Ketidakjelasan batas MVP vs GL menimbulkan konflik antara `ADR-0006` dan `02-PRISMA-SCHEMA.md` §5 (`AR-27`).
- **Ketergantungan:** Bergantung pada `ADR-0002`, `ADR-0003`, `ADR-0013` (Idempotency/Outbox), serta validasi pajak (`OQ-24`) dan payment gateway (`OQ-11`).
- **Gap Sebelum Persetujuan:** Kunci batas MVP Finance, definisikan model `Refund`/`CreditNote`/`PaymentWebhookEvent`, aturan *anti-double-billing* `InvoiceLine`, dan strategi penomoran invoice sekuensial (`AR-25`, `AR-26`, `AR-27`).

### ADR-0007: Private Object Storage
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `HIGH`
- **Ringkasan Keputusan yang Diusulkan:** Private S3-compatible object storage (target awal Cloudflare R2), metadata dan kebijakan akses di PostgreSQL, akses via short-lived signed URL dengan otorisasi server-side.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Cloudflare R2 (private bucket + direct presigned upload/download + DB `FileAsset`).*
  2. *AWS S3 / GCS (region Jakarta `ap-southeast-3` / `asia-southeast2` jika ada syarat data residency ketat).*
  3. *Backend proxy streaming* — menghindari eksposur URL storage, tetapi membebani bandwidth & memori NestJS.
- **Konsekuensi & Risiko:** Pemilihan Cloudflare R2 harus diverifikasi terhadap persyaratan *data residency* Indonesia bila ada (`OQ-25`), karena R2 memiliki model penempatan regional/jurisdictional tertentu yang perlu dikonfirmasi.
- **Ketergantungan:** Terkait `ADR-0005` (retensi lampiran medis), `ADR-0008` (otorisasi akses file), dan `ADR-0017` (audit akses).
- **Gap Sebelum Persetujuan:** Tambahkan desain `FileAsset`, alur API presigned upload + confirm, TTL signed URL, validasi tipe/ukuran/malware, enkripsi, dan cleanup objek yatim (`AR-30`).

### ADR-0008: RBAC and Scoped Authorization
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** RBAC (permission pada role) ditambah pengecekan scope organization/branch/resource di backend; konteks diturunkan dari membership terautentikasi; *fail closed*.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *Org-level RBAC + Branch grant list + Resource policy guards* (model `schema.prisma` saat ini).
  2. *Branch-scoped Role Assignment (`MembershipRole` dengan `branchId` opsional)* — mendukung role berbeda di cabang berbeda.
  3. *External Policy Engine (OPA / SpiceDB / ReBAC)* — sangat ekspresif tetapi menambah kompleksitas infrastruktur untuk MVP.
- **Konsekuensi & Risiko:** Tanpa menyatukan evaluasi *RBAC + Branch Scope + Entitlement + Principal Type*, guard backend rentan inkonsisten antar endpoint.
- **Ketergantungan:** Bergantung pada `ADR-0002`, `ADR-0003`, kandidat `ADR-0011` (Auth), dan `ADR-0014` (Entitlements).
- **Gap Sebelum Persetujuan:** Putuskan role per cabang (`OQ-05`), urutan evaluasi guard (Auth → Principal Type → Org Membership → Entitlement → Branch Scope → RBAC Permission → Resource Policy), dan pemisahan Platform Admin / Customer Portal (`AR-14`, `AR-16`).

### ADR-0009: REST API Architecture
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `MEDIUM`
- **Ringkasan Keputusan yang Diusulkan:** Versioned REST API `/api/v1`, validasi DTO di boundary, dokumentasi OpenAPI, logika domain di service (bukan controller), state transition eksplisit, dan format error konsisten.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *REST `/api/v1` + OpenAPI generated client untuk Next.js & integrasi eksternal* (usulan saat ini).
  2. *GraphQL* — fleksibel untuk query berlapis, tetapi memperumit otorisasi per field, caching, rate limiting, dan idempotency write.
  3. *tRPC / RPC internal* — sangat cepat untuk Next.js saja, tetapi tidak ramah untuk integrasi publik/eksternal & webhook.
- **Konsekuensi & Risiko:** Membutuhkan disiplin sinkronisasi kontrak DTO ↔ OpenAPI ↔ frontend.
- **Ketergantungan:** Terkait `ADR-0008`, `ADR-0011`, dan `ADR-0013` (Idempotency).
- **Gap Sebelum Persetujuan:** Lengkapi kebijakan versioning/breaking changes, konsistensi `404 RESOURCE_NOT_FOUND` anti-enumerasi lintas tenant, aturan serialisasi `Decimal` sebagai string JSON (bukan number), dan tutup celah endpoint di `03-API-CONTRACT.md` (`AR-29`).

### ADR-0010: Background Jobs and Event Processing
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Prioritas Review:** `BLOCKER`
- **Ringkasan Keputusan yang Diusulkan:** Redis + BullMQ untuk pekerjaan asinkron dengan handler idempoten, retry terbatas, visibilitas kegagalan, dan *"transactional-outbox consideration"* untuk event yang tidak boleh hilang.
- **Alternatif Nyata yang Harus Dibandingkan:**
  1. *PostgreSQL Transactional Outbox + BullMQ/Redis Worker* — menjamin *at-least-once delivery* setelah DB commit tanpa kehilangan event saat Redis restart.
  2. *BullMQ langsung tanpa Outbox* — sederhana tetapi berisiko dual-write inconsistency (DB commit sukses, enqueue Redis gagal).
  3. *PostgreSQL-native queue (mis. pg-boss / Graphile Worker)* — menghilangkan ketergantungan Redis untuk queue dan menjaga atomisitas 1 DB, tetapi fitur rate-limiting/delayed jobs/caching berbeda dengan Redis.
- **Konsekuensi & Risiko:** Konflik langsung antara kata *"consideration"* di `ADR-0010` dan kewajiban *"Outbox pattern"* di `03-API-CONTRACT.md` §17 (`AR-28`). Juga belum ada aturan propagasi `organizationId`/`branchId`/`correlationId` ke payload job dan pengelolaan Dead Letter Queue (DLQ).
- **Ketergantungan:** Erat dengan kandidat `ADR-0013` (Idempotency & Outbox), `ADR-0006` (Finance webhook), dan modul Notification/Integration.
- **Gap Sebelum Persetujuan:** Kunci keputusan Outbox (wajib vs tidak), kebijakan persistensi Redis (AOF/RDB), skema retry/DLQ, serta larangan memuat konten medis penuh di payload job/webhook eksternal.

---

## Bagian 2 — Usulan ADR Baru yang Dibutuhkan (`ADR-0011` s.d. `ADR-0021`)

Seluruh item di bawah ini adalah **kandidat ADR baru** untuk didraf ke `docs/adr/` pada **Phase 2** (belum dibuat sebagai file di `docs/adr/` pada Phase 0):

| Kandidat | Judul Usulan | Prioritas | Dibutuhkan Sebelum | Ketergantungan ADR |
|---|---|---|---|---|
| `ADR-0011` | **Authentication, Identity Provider, Session/Token & Platform Admin Access** | `BLOCKER` | Phase 3 / Slice 1 | `ADR-0002`, `ADR-0003`, `ADR-0008` |
| `ADR-0012` | **Tenant-Safe Relational Integrity, Custom PostgreSQL Constraints & Prisma Schema Governance** | `BLOCKER` | Phase 3 | `ADR-0002` |
| `ADR-0013` | **API Idempotency Store & Transactional Outbox Pattern** | `BLOCKER` | Phase 3 / Slice 4 | `ADR-0006`, `ADR-0009`, `ADR-0010` |
| `ADR-0014` | **SaaS Subscriptions, Modular Feature Entitlements & Plan Downgrade/Lapse Policy** | `BLOCKER` | Phase 3 / Slice 1 | `ADR-0003`, `ADR-0008` |
| `ADR-0015` | **Clinical Sign-Off, Prescription Authorization & Pharmacy–Inventory Fulfillment Contract** | `HIGH` | Phase 3 / Slice 6 | `ADR-0004`, `ADR-0005`, `ADR-0008` |
| `ADR-0016` | **Inventory Reservations, In-Transit Transfers, Negative Stock Policy & Costing Layers** | `HIGH` | Phase 3 / Slice 5 | `ADR-0004` |
| `ADR-0017` | **Audit Logging, Medical Access Auditing & Data Retention/Privacy Strategy** | `HIGH` | Phase 3 / Slice 1 & 3 | `ADR-0002`, `ADR-0005`, `ADR-0007` |
| `ADR-0018` | **Localization, Multi-Currency, Timezone Business Date & Pluggable Tax Configuration** | `MEDIUM` | Phase 3–4 | `ADR-0003`, `ADR-0006` |
| `ADR-0019` | **Customer Portal Identity Isolation & Explicit Data Disclosure Model** | `MEDIUM` | Phase 4 / Slice 7 | `ADR-0005`, `ADR-0008`, `ADR-0011` |
| `ADR-0020` | **POS Network Resilience & Offline Contingency Strategy** | `MEDIUM` | Phase 4 / Slice 7 | `ADR-0004`, `ADR-0006`, `ADR-0009` |
| `ADR-0021` | **Assistive AI Architecture, Data Privacy & Clinical Safety Guardrails** | `LOW` *(naik `HIGH` sebelum fitur AI)* | Sebelum fitur AI apa pun | `ADR-0005`, `ADR-0017` |

### Ringkasan Ruang Lingkup Kandidat ADR Baru

1. **`ADR-0011` — Authentication, IdP, Session/Token & Platform Admin (`BLOCKER`)**
   - *Masalah:* Tidak ada keputusan mengenai in-app auth vs external IdP, mekanisme Cookie vs Bearer untuk Next.js App Router, refresh token rotation, MFA untuk peran klinis/admin, dan akses *break-glass* operator platform tanpa mengekspos rekam medis secara default (`AR-13`, `OQ-28`).
2. **`ADR-0012` — Tenant-Safe Relational Integrity & Custom PostgreSQL Constraints (`BLOCKER`)**
   - *Masalah:* Mengunci versi Prisma & PostgreSQL (PG 15+), standar composite tenant-safe FK, pola raw SQL migrations untuk exclusion constraints (`AppointmentResource`), partial unique indexes (`BedAssignment`, `StockBalance` non-batch), check constraints (`endsAt > startsAt`, jumlah positif), dan organisasi multi-file schema (`AR-03`, `AR-06`, `AR-10`, `AR-11`, `AR-19`, `AR-22`).
3. **`ADR-0013` — API Idempotency Store & Transactional Outbox (`BLOCKER`)**
   - *Masalah:* Menentukan skema `IdempotencyRecord` (request payload hash untuk `409 IDEMPOTENCY_CONFLICT`, TTL, penyimpanan response) dan skema `OutboxEvent` + worker relay ke BullMQ serta deduplikasi webhook pembayaran (`AR-28`, `OQ-30`).
4. **`ADR-0014` — SaaS Subscriptions, Modular Entitlements & Downgrade Policy (`BLOCKER`)**
   - *Masalah:* Menentukan interaksi `BusinessType` vs `OrganizationEntitlement`, evaluasi entitlement di backend guard, *usage metering*, dan akses *read-only*/ekspor rekam medis saat langganan kedaluwarsa (`AR-32`, `OQ-03`).
5. **`ADR-0015` — Clinical Sign-Off & Pharmacy–Inventory Fulfillment Contract (`HIGH`)**
   - *Masalah:* Menyelesaikan putusnya relasi `PrescriptionItem.productId` vs `ProductVariant` + `Warehouse` + `UnitOfMeasure`, urutan billing vs dispensing, FEFO/batch validation, *four-eyes review*, dan integrasi `MedicationAdministration` dari stok bangsal (`AR-21`, `OQ-07`, `OQ-21`, `OQ-22`, `OQ-23`). *Wajib validasi dokter hewan & apoteker.*
6. **`ADR-0016` — Inventory Reservations, Transfers, Negative Stock & Costing (`HIGH`)**
   - *Masalah:* Mengisi celah yang sudah diisyaratkan oleh `ADR-0004` dan `IMPLEMENTATION-PLAN.md`: semantik `quantityReserved` (`StockReservation` + expiry), representasi transfer *in-transit*, kebijakan stok negatif, dan metode valuasi/HPP (`AR-23`, `OQ-09`, `OQ-10`, `OQ-34`).
7. **`ADR-0017` — Audit Logging, Medical Access Auditing & Privacy/Retention (`HIGH`)**
   - *Masalah:* Perlindungan append-only DB untuk `AuditLog`, pencatatan akses ditolak (`DENIED`), kebijakan redaksi PII/SOAP di `metadata`, arsitektur terpisah/berpartisi untuk *read-audit* rekam medis, dan prosedur pseudonymization vs retensi wajib (`AR-31`, `OQ-25`, `OQ-33`). *Wajib validasi ahli hukum/privasi.*
8. **`ADR-0018` — Localization, Multi-Currency, Timezone Business Date & Tax Configuration (`MEDIUM`)**
   - *Masalah:* Aturan *local business date* lintas zona waktu cabang (WIB/WITA/WIT & global), snapshot kurs mata uang pada dokumen finansial, dan desain mesin konfigurasi pajak per negara/tanggal berlaku (`AR-26`, `AR-27`, `AR-35`, `OQ-24`, `OQ-36`). *Wajib validasi ahli pajak.*
9. **`ADR-0019` — Customer Portal Identity Isolation & Explicit Data Disclosure (`MEDIUM`)**
   - *Masalah:* Pemisahan autentikasi/otorisasi pemilik hewan dari staf organisasi serta flag/grant pengungkapan eksplisit dokumen klinis & tagihan (`AR-16`, `OQ-20`).
10. **`ADR-0020` — POS Network Resilience & Offline Contingency (`MEDIUM`)**
    - *Masalah:* Menjawab `00-PROJECT-CONTEXT.md` §10 #7 — online-only dengan prosedur kontingensi operasional vs offline POS dengan sinkronisasi & resolusi konflik stok (`AR-33`, `OQ-12`).
11. **`ADR-0021` — Assistive AI Architecture & Clinical Safety Guardrails (`LOW` untuk MVP non-AI)**
    - *Masalah:* Provenans teks draf AI vs verifikasi dokter hewan, larangan aksi otonom, kebijakan pengiriman data/PII ke penyedia LLM, dan audit penggunaan AI (`CS-08`, `OQ-14`).

---

## Bagian 3 — Grafik Ketergantungan & Urutan Rekomendasi Persetujuan ADR (Phase 2)

```mermaid
flowchart LR
    subgraph Wave1["Gelombang 1: Fondasi Sistem & Tenancy (Wajib Sebelum Phase 3)"]
        A1["ADR-0001\nModular Monolith"]
        A2["ADR-0002\nMulti-Tenant Isolation"]
        A3["ADR-0003\nOrg & Branch Model"]
        A12["ADR-0012*\nDB Constraints & Prisma"]
    end

    subgraph Wave2["Gelombang 2: Identitas, Akses, Entitlements & Reliabilitas"]
        A11["ADR-0011*\nAuth, Session & Platform Admin"]
        A8["ADR-0008\nRBAC & Scoped AuthZ"]
        A14["ADR-0014*\nSaaS Entitlements"]
        A9["ADR-0009\nREST API"]
        A10["ADR-0010\nBackground Jobs"]
        A13["ADR-0013*\nIdempotency & Outbox"]
        A7["ADR-0007\nPrivate Object Storage"]
        A17["ADR-0017*\nAudit & Retention"]
    end

    subgraph Wave3["Gelombang 3: Domain Inti (Klinis, Inventaris, Farmasi, Keuangan)"]
        A5["ADR-0005\nMedical Immutability"]
        A4["ADR-0004\nInventory Ledger"]
        A16["ADR-0016*\nReservations & Transfers"]
        A15["ADR-0015*\nPharmacy Fulfillment"]
        A6["ADR-0006\nFinancial Posting"]
        A18["ADR-0018*\nLocalization & Tax"]
    end

    subgraph Wave4["Gelombang 4: Ekspansi & Ekosistem"]
        A19["ADR-0019*\nCustomer Portal"]
        A20["ADR-0020*\nPOS Contingency"]
        A21["ADR-0021*\nAssistive AI"]
    end

    A1 --> A2 --> A3
    A2 --> A12
    A3 --> A11 --> A8
    A3 --> A14 --> A8
    A8 --> A9
    A9 & A10 --> A13
    A2 & A8 --> A7
    A2 & A7 --> A17

    A8 & A17 --> A5
    A2 & A3 & A12 --> A4 --> A16
    A4 & A5 & A8 --> A15
    A3 & A13 --> A6
    A6 --> A18

    A5 & A8 & A11 --> A19
    A4 & A6 & A9 --> A20
    A5 & A17 --> A21
```

*\*Tanda bintang (`*`) menandakan kandidat ADR baru yang belum ada di `docs/adr/`.*
