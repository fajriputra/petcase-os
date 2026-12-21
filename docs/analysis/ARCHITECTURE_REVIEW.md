# PetCare OS — Comprehensive Architecture Review (Phase 1)

- **Fase:** Phase 1 — Deep Architecture Audit & Gap Analysis (Non-Implementation)
- **Basis Audit:** Seluruh 22 dokumen paket konteks `v1.1.0` + 5 dokumen analisis Phase 0 (`CONTEXT_SUMMARY.md`, `DOMAIN_MAP.md`, `OPEN_QUESTIONS.md`, `PROPOSED_ADRS.md`).
- **Dokumen Pendamping Phase 1:**
  - `docs/analysis/ARCHITECTURE_GAP_ANALYSIS.md` — Matriks cakupan entitas, constraint/index/SQL, kontrak API vs UI, dan rencana penuntasan per domain.
  - `docs/analysis/SECURITY_REVIEW.md` — Model ancaman multi-tenancy, audit keamanan mendalam 6 area, pipeline otorisasi, klasifikasi data, dan matriks uji keamanan.
  - `docs/analysis/TECHNICAL_RISKS.md` — Register risiko teknis prioritas dengan likelihood, impact, mitigasi, dan gerbang fase.
- **Kepatuhan Guardrail:** Tidak ada kode aplikasi, `schema.prisma`, migrasi database, maupun status ADR di `docs/adr/` yang diubah (seluruh 10 ADR tetap `PROPOSED`). Tidak ada kebutuhan bisnis, protokol klinis veteriner, maupun persyaratan regulasi yang dikarang.

---

## Ringkasan Distribusi Temuan (8 Pilar Arsitektur)

| Prioritas | Jumlah | Makna Gerbang Fase |
|---|---:|---|
| **`BLOCKER`** | **14** | Wajib diselesaikan (keputusan ADR Phase 2 dan/atau perbaikan desain skema Phase 3) sebelum migrasi atau implementasi slice terkait dimulai. |
| **`HIGH`** | **22** | Risiko serius terhadap integritas data, isolasi tenant, keselamatan klinis, keamanan, atau operasional; wajib ditutup sebelum akhir Phase 2–4. |
| **`MEDIUM`** | **6** | Kesenjangan arsitektur/UX/tooling yang harus diklarifikasi sebelum Phase 5–7 agar tidak memicu refactor mahal. |
| **`LOW`** | **1** | Konvensi teknis lokalisasi untuk skalabilitas lintas zona waktu. |
| **Total** | **43** | |

---

## 1. Arsitektur Sistem

### `AR-01` — Konflik Tata Kelola Keputusan ("Locked" vs `PROPOSED`) & Kualitas ADR Awal yang Masih Boilerplate
- **Permasalahan:** `00-PROJECT-CONTEXT.md` §5 melabeli stack dan arsitektur sebagai *"Locked decisions"* dan `01-DATA-ARCHITECTURE.md` berjudul *"Final Data Architecture"*. Sebaliknya, `CLAUDE.md`, `README.md`, `MANIFEST.json`, `SESSION-HANDOFF.md`, dan `docs/adr/0001`–`0010` menegaskan seluruh 10 ADR masih berstatus **`PROPOSED`** (`Decision makers: TBD`). Selain itu, bagian *Problem*, *Alternatives considered*, *Security implications*, *Scalability*, dan *Implementation notes* di seluruh 10 ADR berisi teks kerangka (*boilerplate*) yang identik.
- **Dampak:** Menimbulkan kontradiksi sumber kebenaran; tim/agent dapat menganggap keputusan telah sah dan melanggar aturan `CLAUDE.md` #10 (*tidak mengimplementasikan keputusan berdampak tinggi saat ADR belum disetujui*), atau menyetujui ADR tanpa menimbang trade-off nyata.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Pertahankan seluruh 10 ADR dalam status `PROPOSED`, selesaikan revisi isi ADR dengan alternatif dan trade-off spesifik pada Phase 2, tetapkan *Decision Makers* resmi, lalu sinkronkan status judul pada `00-PROJECT-CONTEXT.md` dan `01-DATA-ARCHITECTURE.md` setelah persetujuan eksplisit Product Owner.
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `docs/adr/README.md`, `docs/adr/0001`–`0010`, seluruh modul platform.

### `AR-02` — Tidak Adanya Mekanisme Enforcement Batas *Modular Monolith*
- **Permasalahan:** `ADR-0001` memperingatkan bahaya kopling pada monolith dan `CLAUDE.md` melarang write langsung lintas tabel modul lain, tetapi belum ada mekanisme teknis untuk menegakkannya pada stack NestJS + shared `PrismaService`.
- **Dampak:** Tanpa penegakan otomatis, modul dapat saling mengimpor repository/service internal atau memanggil `prisma.<tabelModulLain>.update(...)` secara langsung, merusak *Separation of Concerns*, menciptakan *circular dependency* (mis. `Clinical ↔ Pharmacy ↔ Inventory`, `Finance ↔ Retail`, `Governance ↔ All`), dan menghambat ekstraksi modul di masa depan.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tetapkan standar struktur modul pada revisi `ADR-0001` (public module facade/port vs private internal folder, larangan cross-module table write, aturan lint otomatis seperti ESLint `boundaries`/`import/no-restricted-paths` atau Nx module tags di CI, serta pemisahan akses Prisma melalui repository terenkapsulasi per modul).
- **Dokumen & Modul Terdampak:** `docs/adr/0001-modular-monolith.md`, `IMPLEMENTATION-PLAN.md` (Phase 7), seluruh modul NestJS (`Platform`, `Customer`, `Patient`, `Scheduling`, `Clinical`, `Pharmacy`, `Inventory`, `Procurement`, `Retail`, `Hospital`, `Finance`, `Governance`, `Notification`, `Integration`).

### `AR-03` — Belum Didefinisikannya Layering Internal & Pola *Cross-Module Transaction Propagation*
- **Permasalahan:** `CLAUDE.md` dan `ADR-0009` mewajibkan logika domain berada di luar controller serta mewajibkan transaksi ACID lintas modul (mis. `Pharmacy.confirmDispensing` + `Inventory.postMovement`, `Retail.completeSale` + `Inventory.postMovement` + `Finance.issueInvoice`). Namun, belum ada desain standar layering (`Controller → Application Service → Domain Policy/Entity → Repository`) maupun mekanisme berbagi satu `Prisma.TransactionClient` antar-facade modul tanpa membocorkan detail Prisma ke lapisan domain.
- **Dampak:** Developer cenderung memilih salah satu dari dua anti-pattern: (a) memecah operasi menjadi dua transaksi terpisah (memicu korupsi data stok/keuangan saat terjadi kegagalan parsial), atau (b) membypass facade modul dan melakukan query langsung ke tabel modul lain.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Rancang abstraksi *Unit of Work / TransactionContext* (mis. propagasi konteks transaksi via `AsyncLocalStorage` atau parameter `txContext` terenkapsulasi) yang memungkinkan facade lintas modul berjalan dalam satu transaksi PostgreSQL atomik, disertai pemisahan tegas antara pure domain state machines dan application orchestration.
- **Dokumen & Modul Terdampak:** `docs/adr/0001-modular-monolith.md`, `02-PRISMA-SCHEMA.md`, `IMPLEMENTATION-PLAN.md`, modul `Pharmacy`, `Inventory`, `Retail`, `Finance`, `Clinical`, `Procurement`, `Hospital`.

### `AR-04` — Tujuh Kapabilitas Produk Tanpa Pemilik Bounded Context Resmi
- **Permasalahan:** `01-DATA-ARCHITECTURE.md` §3 mendefinisikan 14 domain, tetapi 7 kapabilitas yang muncul pada `00-PROJECT-CONTEXT.md`, `04-UI-UX-WIREFRAMES.md`, dan `SCHEMA-COVERAGE.md` belum memiliki pemilik domain eksplisit: `Surgery` (Clinical vs Hospital), `Grooming & Boarding`, `File Storage (FileAsset)`, `Customer Portal`, `Laboratory/Diagnostics/Radiology`, `Reporting/Analytics`, dan `AI Assistance`.
- **Dampak:** Mengaburkan kepemilikan skema, izin akses, batas modul NestJS, serta berisiko membuat tabel dan endpoint yatim atau tumpang-tindih.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Perbarui tabel batas domain di `01-DATA-ARCHITECTURE.md` §3 dan `DOMAIN_MAP.md` setelah Product Owner mengonfirmasi pembagian modul (`OQ-08`), termasuk memisahkan *Read Model / Reporting* dari modul OLTP.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `00-PROJECT-CONTEXT.md`, `SCHEMA-COVERAGE.md`, `DOMAIN_MAP.md`, modul `Clinical`, `Hospital`, `Surgery`, `Grooming/Boarding`, `Diagnostics`, `FileStorage`, `Portal`, `Reporting`, `AI`.

### `AR-05` — Skalabilitas Baca (OLTP vs Reporting/Timeline) & Versi Toolchain/Monorepo Belum Dikunci
- **Permasalahan:** (a) Owner Dashboard multi-cabang (`04-UI-UX-WIREFRAMES.md` §4.1) dan `GET /pets/:id/timeline` (`03-API-CONTRACT.md` §8) memerlukan agregasi lintas banyak domain besar (`Invoice`, `Payment`, `Encounter`, `StockMovement`, `AuditLog`) tanpa strategi *read model*, materialized projection, atau query budget. (b) Versi spesifik Node.js, NestJS, Next.js, PostgreSQL (PG 15+ sangat menentukan fitur SQL), Prisma (v6 vs v7), Redis, dan layout monorepo belum dikunci.
- **Dampak:** Query analitik dan timeline berisiko mengunci/memperlambat transaksi POS dan klinis; ketidakjelasan versi toolchain menghambat validasi skema (`AR-11`) dan penyiapan CI Phase 7.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Tetapkan versi LTS toolchain & struktur monorepo (dengan kontrak OpenAPI shared antara NestJS & Next.js) pada Phase 2–3, dan rancang strategi *dedicated read queries / summary projections* (atau read replica pada skala enterprise) untuk dashboard dan timeline pasien.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md`, modul `Reporting`, `Patient`, `Finance`, `Inventory`.

---

## 2. Multi-Tenancy

### `AR-06` — Composite Tenant-Safe Foreign Keys Tidak Diterapkan & 13 Tabel Anak Tanpa `organizationId`
- **Permasalahan:** `01-DATA-ARCHITECTURE.md` §8 mewajibkan composite FK `(parentId, organizationId) → parent(id, organizationId)`. Dari 47 model di `schema.prisma`, hanya 6 parent (`Branch`, `Membership`, `Role`, `Customer`, `Pet`, `Product`) yang memiliki `@@unique([id, organizationId])`, **nol (0) model anak** yang menggunakannya sebagai composite `@relation`, dan **13 tabel anak tenant-owned** (`RolePermission`, `MembershipRole`, `CustomerContact`, `PrescriptionItem`, `DispensingItem`, `PurchaseOrderLine`, `Room`, `Bed`, `BedAssignment`, `PatientMonitoring`, `Handover`, `InvoiceLine`, `PaymentAllocation`) tidak memiliki kolom `organizationId` sama sekali.
- **Dampak:** Database gagal mencegah tautan lintas-tenant — misalnya `PetOwner` menautkan `Pet` Org A ke `Customer` Org B, `MembershipRole` memberi `Role` Org B ke staf Org A, `BedAssignment` menempatkan pasien Org A di kandang Org B, atau `PaymentAllocation` mengalokasikan pembayaran Org A ke invoice Org B.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tambahkan `organizationId` secara konsisten ke seluruh tabel anak tenant-owned (mempermudah composite FK sekaligus PostgreSQL RLS), tambahkan `@@unique([id, organizationId])` pada semua parent tenant-owned, dan terapkan composite foreign keys pada Phase 3 (kandidat `ADR-0012`).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `docs/adr/0002-multi-tenant-isolation.md`, seluruh modul tenant-owned.

### `AR-07` — Strategi PostgreSQL RLS vs Connection Pooling Belum Diputuskan (`ADR-0002`)
- **Permasalahan:** `ADR-0002` menunda keputusan adopsi PostgreSQL Row-Level Security (RLS) hingga evaluasi sebelum persetujuan. Tidak ada rancangan konkret tentang interaksi RLS dengan connection pooler (PgBouncer transaction pooling), penggunaan `SET LOCAL app.current_organization_id`, pemisahan DB role non-superuser (karena `BYPASSRLS` pada superuser melumpuhkan RLS), serta perlakuan tabel global (`User`, `Species`, `Breed`, `Permission`) dan `AuditLog` (`organizationId String?`).
- **Dampak:** Tanpa keputusan RLS dan mekanisme scoping transaksi yang tepat, implementasi berisiko salah satu dari dua bahaya: (a) hanya bergantung pada filter aplikasi yang dapat terlewati oleh `$queryRaw` atau bug repository, atau (b) menerapkan RLS dengan session-level `SET` di balik PgBouncer yang menyebabkan **kebocoran konteks tenant antar request paralel**.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Putuskan secara eksplisit pada revisi `ADR-0002` (Phase 2): jika RLS diadopsi sejak awal, wajib gunakan role non-superuser + `SET LOCAL` per transaksi + kebijakan bypass eksplisit dan teraudit untuk migrasi/platform-admin; jika ditunda, wajibkan kombinasi Prisma tenant-scoped extension + composite tenant FK + CI static check larangan unscoped query.
- **Dokumen & Modul Terdampak:** `docs/adr/0002-multi-tenant-isolation.md`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `Platform Core` & seluruh modul database.

### `AR-08` — Ambiguitas Model Role per Cabang & Semantik `MembershipBranch` Kosong
- **Permasalahan:** Di `schema.prisma`, `MembershipRole` melekat pada `Membership` (level organisasi), terpisah dari `MembershipBranch`. Model ini tidak dapat merepresentasikan pengguna dengan role berbeda di cabang berbeda (mis. Branch Manager di Cabang A, Dokter Hewan tamu di Cabang B). Selain itu, tidak ada aturan eksplisit mengenai arti daftar `MembershipBranch` kosong (apakah *fail-closed* tidak boleh mengakses cabang mana pun, atau *all-branches* untuk Owner) maupun flag seperti `branchScopeMode` (`EXPLICIT` vs `ALL_BRANCHES`).
- **Dampak:** Membatasi adopsi segmen *Multi-Branch Enterprise Groups* dan membuka risiko *privilege over-granting* (atau lockout Owner ketika cabang baru dibuat).
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Validasi kebutuhan role per cabang dengan Product Owner (`OQ-05`, `OQ-06`), perjelas kebijakan `MembershipBranch` kosong wajib *fail-closed* kecuali eksplisit diberi flag akses semua cabang pada role/membership tingkat organisasi, dan kodifikasikan di revisi `ADR-0003` & `ADR-0008`.
- **Dokumen & Modul Terdampak:** `docs/adr/0003-organization-branch-model.md`, `docs/adr/0008-authorization.md`, `schema.prisma`, `01-DATA-ARCHITECTURE.md`, modul `Platform Core`.

### `AR-09` — Kebijakan Akses Lintas-Cabang (Read vs Write), Gudang Org-Level, & Validasi Branch di Tabel Anak
- **Permasalahan:** `Customer` dan `Pet` bersifat *organization-wide*, sementara `Encounter`, `Appointment`, `Admission`, `Invoice`, dan `Ward` bersifat *branch-scoped*, dan `Warehouse.branchId` opsional (`null` untuk gudang pusat). Belum ada matriks otorisasi yang menetapkan: (a) apakah klinisi dengan akses Branch A boleh **membaca** riwayat `Encounter`/`Prescription`/`Vaccination` pasien dari Branch B, (b) siapa yang berhak mengakses `Warehouse` tanpa `branchId`, dan (c) bagaimana mencegah `Admission` di Branch A memakai `Bed` dari `Ward` Branch B atau `Dispensing` di Branch A memotong `Warehouse` Branch B.
- **Dampak:** Inkonsistensi implementasi otorisasi antar endpoint — terlalu ketat akan memutus kontinuitas medis lintas cabang, terlalu longgar akan membocorkan data finansial/stok antar cabang atau merusak akurasi inventaris cabang.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tetapkan matriks izin *org-read vs branch-write* per domain pada revisi `ADR-0003`/`ADR-0008`, tambahkan validasi kesesuaian `branchId` lintas resource (di service & bila relevan composite FK `(id, organizationId, branchId)` untuk relasi ketat dalam satu cabang), dan definisikan izin eksplisit untuk gudang pusat.
- **Dokumen & Modul Terdampak:** `docs/adr/0003-organization-branch-model.md`, `docs/adr/0008-authorization.md`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, modul `Clinical`, `Pharmacy`, `Hospital`, `Inventory`, `Finance`.

### `AR-10` — Vektor Kebocoran Data Lintas-Tenant di Luar Query SQL
- **Permasalahan:** Desain saat ini berfokus pada isolasi baris database, tetapi belum menutup 5 vektor kebocoran non-SQL: (1) namespace kunci Redis cache & BullMQ job yang dapat tertukar antar tenant bila tidak diberi prefix `org:{orgId}`; (2) inkonsistensi respons `403 FORBIDDEN` vs `404 RESOURCE_NOT_FOUND` yang membocorkan keberadaan UUID milik tenant lain; (3) struktur key object storage R2 tanpa paksaan prefix `{organizationId}/...`; (4) stale claims pada token/sesi ketika `Membership` di salah satu organisasi diubah ke `SUSPENDED`/`REVOKED`; dan (5) referensi polimorfik (`InvoiceLine.sourceId`, `StockMovement.referenceId`) tanpa FK yang rawan menunjuk ID lintas tenant.
- **Dampak:** Kebocoran eksistensi pasien/transaksi lintas klinik, akses pasca-pencabutan izin, atau pemrosesan job asinkron di konteks tenant yang salah.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Wajibkan prefix tenant pada seluruh Redis key & object key, verifikasi ulang `Membership.status == ACTIVE` secara real-time/short-TTL revocation store, kembalikan `404 RESOURCE_NOT_FOUND` untuk resource di luar tenant sambil mencatat audit internal `DENIED`, dan validasi kepemilikan tenant untuk setiap referensi polimorfik (detail di `SECURITY_REVIEW.md`).
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0002`, `0007`, `0008`, `0010`, modul `Platform Core`, `Inventory`, `Finance`, `Notification`, `Integration`.

---

## 3. Arsitektur Database

### `AR-11` — Error Kompilasi `schema.prisma` & Ketidakcocokan `datasource db`
- **Permasalahan:** Tiga cacat langsung pada `schema.prisma`: (1) `model Pet` (`:222`) mendeklarasikan `membershipGrants MembershipBranch[]` yang tidak valid (copy-paste dari `Branch`); (2) `model Encounter` (`:289`) merujuk `amendments MedicalAmendment[]`, tetapi `model MedicalAmendment` tidak ada; (3) `datasource db` (`:5-7`) tidak memiliki `url = env("DATABASE_URL")`, yang gagal pada Prisma 5/6 dan hanya valid pada Prisma 7 dengan `prisma.config.ts`.
- **Dampak:** `prisma validate`, `prisma generate`, dan pembuatan migrasi awal pasti gagal.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Kunci versi Prisma (Phase 2), hapus relasi salah pada `Pet`, definisikan `MedicalAmendment` sesuai revisi `ADR-0005`, dan sesuaikan konfigurasi `datasource` pada Phase 3 sebelum migrasi pertama dibuat.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `02-PRISMA-SCHEMA.md`, `SCHEMA-COVERAGE.md`, modul `Patient`, `Clinical`.

### `AR-12` — Kesenjangan Kelengkapan Entitas (~90+ Entitas Kanonis Absen dari `schema.prisma`)
- **Permasalahan:** `schema.prisma` hanya memuat **47 model**, sedangkan `01-DATA-ARCHITECTURE.md` §4 dan `SCHEMA-COVERAGE.md` mendefinisikan lebih dari **135 entitas**. Bahkan untuk vertical slice awal (Slice 1–6 di `IMPLEMENTATION-PLAN.md`), model-model fundamental belum ada: `Session`/`RefreshToken`/`MfaFactor`, `Department`, `Plan`/`Subscription`/`OrganizationEntitlement`, `PetAllergy`/`PetWeightRecord`/`VaccinationRecord`, `Service`/`Resource`/`AppointmentResource`/`QueueTicket`, `MedicalAmendment`/`Consent`/`TreatmentPlan`/`ProcedureExecution`, `DrugProfile`/`MedicationAdministration`, `StockCount`/`StockTransfer`/`GoodsReceipt`/`UnitOfMeasure`, `Sale`/`Refund`/`CreditNote`/`CashSession`/`TaxRate`/`ExchangeRate`, `PaymentWebhookEvent`, `FileAsset`, `OutboxEvent`, `IdempotencyRecord`, dan `ApprovalWorkflow`/`ApprovalRequest`.
- **Dampak:** Sebagian besar endpoint di `03-API-CONTRACT.md` dan alur di `04-UI-UX-WIREFRAMES.md` tidak memiliki fondasi tabel untuk diimplementasikan.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Gunakan **Model Coverage Matrix** dan **Domain-by-Domain Schema Completion Plan** pada `docs/analysis/ARCHITECTURE_GAP_ANALYSIS.md` sebagai acuan finalisasi skema bertahap per gelombang slice pada Phase 3.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `SCHEMA-COVERAGE.md`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, seluruh modul.

### `AR-13` — Hilangnya Unique Constraints Kritis & Celah `NULL` PostgreSQL
- **Permasalahan:** Audit `schema.prisma` menemukan 7 celah keunikan data kritis:
  1. `StockBalance` (`:498-511`) tidak memiliki unique constraint `(organizationId, warehouseId, productVariantId, batchId)` dan rentan terhadap perilaku standar PostgreSQL `NULL != NULL` saat `batchId IS NULL`.
  2. `ProductBatch` (`:461-474`) tidak memiliki unique constraint `(organizationId, warehouseId, productVariantId, batchNumber)`.
  3. `DiagnosisCatalog` (`:320`) memakai `@@unique([codeSystem, code])` dengan `codeSystem String?` nullable (celah duplikat yang sama jika `codeSystem IS NULL`).
  4. `BedAssignment` (`:606-617`) tidak memiliki partial unique index `WHERE released_at IS NULL` baik untuk `bedId` (mencegah 2 pasien di 1 kandang) maupun `admissionId` (mencegah 1 pasien menempati 2 kandang aktif).
  5. `Payment` (`:702-717`) tidak memiliki unique constraint `(provider, providerRef)` (partial `WHERE provider_ref IS NOT NULL`).
  6. `PetOwner` (`:233-247`) tidak memiliki partial unique index untuk maksimal satu pemilik utama aktif (`WHERE is_primary = true AND valid_until IS NULL`).
  7. `Pet.microchipNo` dan `ProductVariant.barcode` hanya diindeks biasa tanpa keputusan keunikan parsial per organisasi.
- **Dampak:** Kondisi balap (*race condition*) dan retry dapat menghasilkan saldo stok ganda, batch ganda, *double-occupancy* kandang rawat inap, dan pencatatan pembayaran ganda dari provider.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tetapkan PostgreSQL 15+ (`UNIQUE NULLS NOT DISTINCT`) atau pasangan partial unique indexes terdokumentasi dalam raw SQL migrations pada Phase 3 (kandidat `ADR-0012`).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, modul `Inventory`, `Clinical`, `Hospital`, `Finance`, `Patient`.

### `AR-14` — Celah Concurrency Control & Batasan Transaksi
- **Permasalahan:** Empat risiko konkurensi besar belum dimodelkan:
  1. **Deadlock pada pemotongan stok multi-item:** `Dispensing.confirm`, `Sale.complete`, dan `StockTransfer.ship` mengunci banyak baris `StockBalance` (`SELECT ... FOR UPDATE`); tanpa aturan pengurutan deterministik kunci baris, dua transaksi paralel dengan item beririsan akan memicu deadlock PostgreSQL.
  2. **Absennya Optimistic Concurrency Control (`version`):** Model kolaboratif dan stateful (`Encounter`, `Appointment`, `Prescription`, `Admission`, `Invoice`, `PurchaseOrder`) tidak memiliki kolom `version` — autosave SOAP Editor berisiko menimpa perubahan rekan kerja atau menimpa status `FINALIZED` secara diam-diam.
  3. **Absennya PostgreSQL Exclusion Constraint (`btree_gist`):** `AppointmentResource` belum memiliki constraint anti-overlap rentang waktu di level DB (`01-DATA-ARCHITECTURE.md` §6.6).
  4. **Penomoran Sekuensial (`invoiceNumber`, `poNumber`, `customer.code`):** Belum ada pola generator nomor yang aman konkurensi (counter table dengan row lock vs sequence) sehingga rawan tabrakan `409` saat kasir sibuk.
- **Dampak:** Deadlock di jam sibuk POS/Farmasi, hilangnya catatan klinis saat autosave bersamaan, double-booking dokter/ruang, dan kegagalan penerbitan invoice paralel.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tetapkan aturan *deterministic lock ordering* di layanan Inventaris, tambahkan kolom `version` untuk optimistic locking pada agregat stateful utama, siapkan raw SQL migration `btree_gist` untuk jadwal resource, dan rancang layanan `DocumentSequence` yang aman konkurensi (Phase 2–3).
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md`, modul `Inventory`, `Pharmacy`, `Clinical`, `Scheduling`, `Finance`, `Procurement`.

### `AR-15` — Foreign Key Relasional yang Hilang & Kebijakan Referensi `User`
- **Permasalahan:** Enam model (`Supplier`, `PurchaseOrder`, `Admission`, `Ward`, `Surgery`, `Payment`) tidak memiliki `@relation` ke `Organization`/`Branch`; `Surgery.petId` tanpa FK ke `Pet`; `PurchaseOrderLine.productVariantId` tanpa FK ke `ProductVariant`; `StockMovement.batchId` dan `StockBalance.batchId` tanpa FK ke `ProductBatch`; dan seluruh kolom aktor (`authorUserId`, `recordedBy`, `performedBy`, `prescribedBy`, `dispensedBy`, `createdBy`, `fromUserId`, `toUserId`, `actorUserId`) berupa scalar UUID tanpa `@relation` ke `User`.
- **Dampak:** Database mengizinkan ID yatim (*dangling UUID*) dan memutus integritas referensial historis; tanpa kebijakan eksplisit untuk FK `User`, integritas jejak aktor medis/stok tidak terjamin.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Lengkapi seluruh FK relasional dengan `onDelete: Restrict` (dalam bentuk composite tenant-safe FK) pada Phase 3, dan putuskan secara eksplisit (`OQ-32`) untuk memberi FK ke `users(id)` (`onDelete: Restrict`, karena `User` tidak pernah hard-delete).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `02-PRISMA-SCHEMA.md`, modul `Procurement`, `Hospital`, `Surgery`, `Finance`, `Inventory`, `Clinical`, `Pharmacy`, `Governance`.

### `AR-16` — Celah Indeks Kritis & Ketidaksesuaian Leading-Column B-Tree
- **Permasalahan:** Audit indeks pada `schema.prisma` terhadap pola query di `01-DATA-ARCHITECTURE.md` §10 dan `03-API-CONTRACT.md` menemukan kekurangan berdampak performa tinggi:
  - `Membership`: `@@unique([organizationId, userId])` diawali `organizationId`, **tanpa indeks pada `(userId)`** untuk `GET /me/organizations` (full scan saat auth!).
  - `PaymentAllocation`: `@@unique([paymentId, invoiceId])` diawali `paymentId`, **tanpa indeks pada `(invoiceId)`** untuk menghitung total pembayaran suatu invoice.
  - `StockMovement`: **tidak memiliki `(organizationId, warehouseId, productVariantId, occurredAt)`** (padahal wajib menurut `01-DATA-ARCHITECTURE.md:354`) dan tanpa indeks `(organizationId, referenceType, referenceId)`.
  - `ProductBatch`: tanpa indeks `(organizationId, productVariantId, expiresAt)` untuk FEFO & laporan kedaluwarsa lintas gudang.
  - `Prescription` tanpa `(organizationId, encounterId)`; `Dispensing` tanpa `(organizationId, prescriptionId)`; `Invoice` tanpa `(organizationId, customerId, status)`; `InvoiceLine` tanpa `(sourceType, sourceId)`; `Admission` & `Surgery` tanpa `(organizationId, petId, ...)`; `AuditLog` tanpa `(organizationId, createdAt DESC)` dan `(correlationId)`.
  - `Customer.fullName` dan `Pet.name` hanya memakai B-tree standar (tidak efektif untuk pencarian substring `?search=mochi` / `ILIKE '%mochi%'`).
- **Dampak:** Degradasi performa signifikan pada login/switching organisasi, halaman detail invoice, rekonsiliasi stok, laporan kedaluwarsa obat, dan pencarian pelanggan/pasien.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Lengkapi seluruh indeks komposit & reverse-lookup di Phase 3, serta siapkan indeks GIN `pg_trgm` melalui SQL migration untuk kolom pencarian teks utama.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, seluruh modul transaksional.

### `AR-17` — Absennya CHECK Constraints, Inkonsistensi Soft-Delete & Timestamps, dan Strategi Multi-File Schema
- **Permasalahan:** (a) Tidak ada CHECK constraint DB untuk invariansi dasar (`ends_at > starts_at`, `quantity > 0`, `amount > 0`, `quantity_dispensed <= quantity_prescribed`, `quantity_delta <> 0`). (b) Pola soft-delete tidak konsisten (`isActive` di sebagian master data, tidak ada `isActive`/`deletedAt` di `ProductVariant`/`Ward`/`Room`). (c) Konvensi `createdAt`/`updatedAt` (`02-PRISMA-SCHEMA.md` §3) tidak membedakan tabel mutabel vs tabel append-only, dan banyak model mutabel belum punya `updatedAt`. (d) Belum diputuskan pemecahan skema ke multi-file Prisma (`02-PRISMA-SCHEMA.md` §2) untuk menampung 135+ model.
- **Dampak:** Validasi data krusial hanya mengandalkan kode aplikasi, serta pengelolaan 1 file `schema.prisma` raksasa rawan konflik merge.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Dokumentasikan seluruh CHECK constraints pada rencana raw SQL migration (`ARCHITECTURE_GAP_ANALYSIS.md`), standarkan konvensi soft-delete & timestamp untuk tabel mutabel vs append-only, dan adopsi Prisma multi-file schema di Phase 3.
- **Dokumen & Modul Terdampak:** `02-PRISMA-SCHEMA.md`, `schema.prisma`, `01-DATA-ARCHITECTURE.md`.

---

## 4. Arsitektur Domain (9 Sub-Domain)

### `AR-18` — Customer & Patient Management: Data Keselamatan Pasien, Provenans, & Deduplikasi
- **Permasalahan:** (1) `CustomerAddress`, `PetIdentification`, `PetAllergy`, `PetCondition`, `PetWeightRecord`, dan `PetPhoto` absen dari `schema.prisma`. (2) Terdapat tumpang-tindih antara `PetOwner` (`validFrom`/`validUntil`) dan entitas `OwnershipHistory` di `01-DATA-ARCHITECTURE.md` §4. (3) `04-UI-UX-WIREFRAMES.md` §5 mewajibkan pembedaan antara *verified clinical facts* dan *owner-reported data*, tetapi tidak ada atribut sumber/verifikasi di arsitektur data. (4) Tidak ada alur deteksi/penggabungan (*merge*) data pelanggan/pasien duplikat maupun aturan operasional saat `Pet.deceasedAt` terisi.
- **Dampak:** Alert alergi persisten tidak dapat tampil sejak Slice 2–3, risiko konflik antara fakta klinis dan keterangan pemilik, serta duplikasi rekam pasien di meja resepsionis yang memecah riwayat medis.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Prioritaskan `PetAllergy`, `PetCondition`, `PetWeightRecord`, dan `CustomerAddress` pada Slice 2; tambahkan field `dataSource`/`verifiedByUserId` untuk provenans data; klarifikasi apakah `PetOwner` effective-dated menggantikan `OwnershipHistory`; dan definisikan aturan pasien `deceased` serta strategi *patient merge* teraudit sebelum fase lanjutan.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Customer`, `Patient`.

### `AR-19` — Appointment & Scheduling: Ketiadaan Resource, Service, Queue, Deposit & Tautan Encounter
- **Permasalahan:** `schema.prisma` hanya memiliki `Appointment` tanpa `Service`, `AppointmentService`, `Resource`, `ResourceAvailability`, `AppointmentResource`, `QueueTicket`, dan `BookingChange`. Akibatnya payload `POST /appointments` (`serviceIds`, `assignedStaffId`) dan seluruh endpoint `/queues/*` tidak didukung skema. Selain itu, tidak ada FK penghubung `Appointment → Encounter`, tidak ada status deposit (`04-UI-UX-WIREFRAMES.md` §7), dan tidak ada kolom `cancelReason`/`cancelledBy`.
- **Dampak:** Penjadwalan tidak dapat memeriksa ketersediaan dokter/ruang/stasiun grooming, antrean walk-in tidak berfungsi, dan perjalanan pasien dari janji temu ke encounter klinis terputus.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Lengkapi model Scheduling penuh (`Service`, `Resource`, `ResourceAvailability`, `AppointmentResource`, `QueueTicket`), tambahkan `appointmentId` opsional pada `Encounter`, tambahkan metadata pembatalan/deposit, dan terapkan exclusion constraint anti-overlap di Phase 3.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Scheduling`, `Clinical`, `Grooming/Boarding`.

### `AR-20` — Veterinary Clinical Workflows: Immutability, Amendment, TreatmentPlan & Validasi Klinis
- **Permasalahan:** (1) `MedicalAmendment` hilang (`AR-11`); `Encounter` kekurangan `appointmentId`, `admissionId`, `attendingUserId`, `finalizedByUserId`, metadata `attestation`/`finalizationNote`, dan `voidedAt`/`voidedBy`/`voidReason`. (2) Batas pembekuan (*freeze boundary*) atas child records (`Observation`, `EncounterDiagnosis`, `Treatment`, lampiran) saat `Encounter` di-`FINALIZED` serta aturan transisi `PENDING_REVIEW` dan `VOIDED` belum didefinisikan. (3) Ketidakselarasan antara model tunggal `Treatment` di `schema.prisma` vs `TreatmentPlan` + `TreatmentPlanItem` + `ProcedureCatalog` + `ProcedureExecution` di Data Architecture & API Contract, serta antara field SOAP langsung di `Encounter` vs entitas `ClinicalNote`. (4) `VaccinationRecord`, `Consent`/`ConsentSignature`, `Referral`, `DischargeSummary`, dan `ObservationType` absen. (5) Standar terminologi (`DiagnosisCatalog`), syarat tanda tangan per dokumen, dan aturan alert keselamatan belum divalidasi dokter hewan.
- **Dampak:** Risiko pelanggaran integritas legal-klinis jika sub-rekam masih bisa diubah setelah finalisasi, serta potensi penolakan oleh praktisi veteriner bila alur kerja tidak sesuai praktik klinis.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Kunci desain *freeze boundary*, struktur `MedicalAmendment`, dan state machine pada revisi `ADR-0005` dengan **validasi dokter hewan** (`OQ-15`–`OQ-18`), selaraskan `TreatmentPlan`/`ProcedureExecution`, dan lengkapi model klinis inti sebelum Slice 3–4.
- **Dokumen & Modul Terdampak:** `docs/adr/0005-medical-record-immutability.md`, `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Clinical`.

### `AR-21` — Pharmacy & Dispensing: Putusnya Kontrak ke Inventaris & Ketidaklengkapan Keselamatan Obat
- **Permasalahan:** (1) **Cacat struktural:** `PrescriptionItem` merujuk `productId` (`Product`) tanpa `unit`, `Dispensing` tidak memiliki `branchId`/`warehouseId`, dan `DispensingItem` tidak memiliki `productVariantId` — padahal `StockMovement`/`StockBalance` mensyaratkan `(warehouseId, productVariantId, batchId?)`. (2) `MedicationAdministration`, `DrugProfile`, `DrugInteractionRule`, `MedicationRecall`, `ControlledMedicineLog`, dan retur/wastage farmasi belum ada di skema meski `/medication-administrations` ada di API contract. (3) `Prescription` kekurangan `branchId`, `petId`, `reviewedBy`/`reviewedAt`, `expiresAt`, dan `cancelReason`. (4) Urutan operasional **Bayar dulu vs Dispensing dulu** (`OQ-07`), aturan *four-eyes review* (`OQ-22`), dan pemotongan stok bangsal dari `MedicationAdministration` belum ditetapkan.
- **Dampak:** Alur inti Slice 6 (Dispensing → pengurangan stok) tidak dapat dieksekusi secara deterministik; risiko salah varian dosis, over-dispensing akibat konkurensi, serta ketidakpatuhan pencatatan obat terkendali.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tetapkan kontrak Farmasi ↔ Inventaris pada kandidat `ADR-0015` bersama **dokter hewan & apoteker** (`OQ-21`–`OQ-23`), tambahkan `productVariantId`/`UnitOfMeasure`/`warehouseId`/`branchId` secara konsisten, kunci baris `PrescriptionItem` secara transaksional saat `Dispensing.confirm`, dan modelkan `MedicationAdministration` beserta link ke `StockMovement(CONSUMPTION)`.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `docs/adr/0004`, kandidat `ADR-0015`, modul `Pharmacy`, `Inventory`, `Clinical`, `Hospital`.

### `AR-22` — Hospitalization: Absennya Model Keperawatan, Guard Occupancy & Billing Rawat Inap
- **Permasalahan:** (1) `NursingNote`, `DoctorRound`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment`, dan penanda ruang isolasi penyakit menular belum ada di `schema.prisma`. (2) `Admission` tidak terhubung ke `Encounter`, tidak memiliki `attendingUserId`, dan tidak memiliki atribut kondisi/akuitas pasien yang tampil di Ward Board (`04-UI-UX-WIREFRAMES.md` §8). (3) `BedAssignment` belum memiliki partial unique index anti-double-occupancy (`AR-13`) maupun transaksi atomik untuk transfer kandang. (4) Belum ada model penagihan rawat inap (tarif kandang harian, biaya monitoring/keperawatan, terapi cairan/habis pakai).
- **Dampak:** Risiko dua pasien masuk ke kandang yang sama, keterputusan catatan klinis rawat jalan → rawat inap, ketiadaan alur kerja perawat/ICU/IGD, dan kebocoran pendapatan (*unbilled inpatient charges*).
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tambahkan relasi `Admission ↔ Encounter`, partial unique indexes `BedAssignment`, dan lengkapi model rawat inap bertahap sesuai prioritas MVP (pisahkan fitur ICU/Emergency lanjutan sesuai non-goals `00-PROJECT-CONTEXT.md` §8, dengan validasi dokter hewan untuk aturan status kritis).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Hospital`, `Clinical`, `Pharmacy`, `Finance`.

### `AR-23` — Surgery: Kepemilikan Ambigu & Absennya Sub-Model Stepper Bedah
- **Permasalahan:** Kepemilikan `Surgery` terpecah antara Clinical dan Hospital (`AR-04`). Di `schema.prisma`, `Surgery` hanya berupa 1 tabel datar tanpa FK ke `Organization`, `Branch`, `Pet`, `Encounter`, `Admission`, maupun ruang operasi `Resource`. Seluruh sub-model yang dibutuhkan oleh `03-API-CONTRACT.md` §13 dan `04-UI-UX-WIREFRAMES.md` §10 (`SurgeryTeamMember`, `Consent`, `SurgeryChecklist`, `AnesthesiaRecord`, `AnesthesiaObservation`, `SurgicalNote`, material/habis pakai, `RecoveryRecord`) belum ada.
- **Dampak:** Alur stepper keselamatan bedah (termasuk gerbang consent & checklist sebelum prosedur dimulai) tidak dapat ditegakkan oleh backend.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tetapkan pemilik domain `Surgery` (`OQ-08`), lengkapi seluruh relasi dan sub-model bedah pada target slice Hospital/Surgery, serta pastikan aturan pemblokiran step wajib (mis. consent & checklist) dikonfigurasi sesuai kebijakan klinis yang divalidasi dokter hewan.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Surgery`, `Clinical`, `Hospital`, `Inventory`.

### `AR-24` — Inventory & Procurement: Penyalahgunaan Enum PO, In-Transit Transfer, Reservasi & Valuasi
- **Permasalahan:** (1) `PurchaseOrder.status` (`schema.prisma:532`) memakai enum generik `ApprovalStatus` (`DRAFT SUBMITTED APPROVED REJECTED CANCELLED`) sehingga **tidak dapat merepresentasikan status siklus hidup PO pasca-persetujuan** (`SENT_TO_SUPPLIER`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CLOSED`). (2) `GoodsReceipt`, `SupplierReturn`, `StockCount`, `StockTransfer` (termasuk mekanisme kuantitas *in-transit*), `ProductCategory`, `UnitOfMeasure`, `WarehouseLocation`, dan `StockMovementLine` belum ada di skema. (3) `StockBalance.quantityReserved` hadir tanpa tabel/lifecycle `StockReservation`; kebijakan stok negatif dan metode valuasi/HPP (`FIFO`/`FEFO`/`Weighted Average`) belum diputuskan. (4) *Blind stock opname* (`04-UI-UX-WIREFRAMES.md` §9) belum memiliki spesifikasi penyembunyian `systemQty` pada lapisan API/DTO.
- **Dampak:** Alur PO → Goods Receipt → Stok terputus, transfer antar-cabang rawan kehilangan jejak stok dalam perjalanan, reservasi stok ambigu, dan HPP/margin tidak dapat dihitung.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Buat enum khusus `PurchaseOrderStatus`, definisikan seluruh keputusan reservasi/in-transit/stok negatif/valuasi pada kandidat `ADR-0016`, lengkapi model `GoodsReceipt`/`StockCount`/`StockTransfer` di Phase 3, dan tegakkan filter DTO server-side untuk *blind stock opname*.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `docs/adr/0004`, kandidat `ADR-0016`, modul `Inventory`, `Procurement`.

### `AR-25` — POS & Financial Management: Absennya Model Reversal/POS/Webhook, Invariant Invoice, & Batas GL
- **Permasalahan:** (1) `Sale`, `SaleLine`, `CustomerOrder`, `Refund`, `CreditNote`, `CashSession`, `CashMovement`, `Expense`, `TaxRate`, `Currency`, `ExchangeRate`, dan `PaymentWebhookEvent` belum ada di `schema.prisma`. (2) `Payment` tanpa `branchId`, `paymentMethod`, `cashSessionId`, `receivedByUserId`, dan unique `(provider, providerRef)`; `Invoice` tanpa `issuedBy`, `voidedAt`/`voidedBy`/`voidReason`, dan `exchangeRate`; `InvoiceLine` tanpa pajak/diskon per baris dan tanpa proteksi *anti-double-billing* atas `sourceType`/`sourceId`. (3) Konflik batas MVP Finance vs *General Ledger* (`ADR-0006` menunda GL penuh, tetapi `02-PRISMA-SCHEMA.md` §5 mencantumkan journal posting). (4) Persyaratan pajak/faktur Indonesia (`OQ-24`), aturan provider pembayaran (`OQ-11`), dan keputusan Offline POS (`OQ-12`) masih terbuka.
- **Dampak:** Prinsip reversal/credit (`ADR-0006`) tidak dapat berjalan, risiko penagihan ganda dan kesalahan hitung pajak campuran barang/jasa, kasir tidak dapat tutup shift/rekonsiliasi kas, dan webhook pembayaran rentan duplikasi.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Kunci batas MVP Finance (sub-ledger operasional immutable + event hook siap-GL) di revisi `ADR-0006`, lengkapi seluruh model keuangan/POS/webhook & constraint anti-double-billing di Phase 3, serta lakukan validasi pajak/faktur dan keputusan Offline POS (`ADR-0020`).
- **Dokumen & Modul Terdampak:** `docs/adr/0006-financial-posting.md`, `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Finance`, `Retail`, `Integration`.

### `AR-26` — Grooming & Boarding: Cakupan 0% di Skema/API & Pemisahan Fasilitas dari Hospital
- **Permasalahan:** Meskipun Grooming & Boarding adalah kapabilitas kunci bagi Segmen Target #2 (*Petshop with services*), Pilar #2, Sidebar UI, dan `04-UI-UX-WIREFRAMES.md` §11, keduanya belum memiliki pemilik domain di `01-DATA-ARCHITECTURE.md` §3, belum memiliki satu pun model di `schema.prisma` (0%), dan belum memiliki satu pun endpoint di `03-API-CONTRACT.md` (0%). Selain itu, belum ada kejelasan pemisahan ruang/kandang komersial `Boarding` dari `Ward/Room/Bed` klinis `Hospital` (penting untuk mencegah kontaminasi silang data & operasional) serta integrasinya dengan `Scheduling` (`Resource`), `FileAsset` (foto before/after), `Notification`, dan `Finance`.
- **Dampak:** Segmen *Petshop with Services* tidak dapat dilayani apabila modul ini tidak masuk peta desain domain & fase rilis secara terstruktur.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tetapkan bounded context pemilik (`PetServices` atau terpisah `Grooming` & `Boarding`) dan konfirmasi apakah masuk MVP atau Phase 2 (`OQ-02`, `OQ-08`); rancang pemisahan resource kandang Boarding vs bangsal klinis Hospital, serta integrasikan kontrak reservasi resource & penagihan ke Scheduling dan Finance.
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `SCHEMA-COVERAGE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Grooming/Boarding`, `Scheduling`, `Finance`.

### `AR-27` — Platform SaaS & Modular Entitlements: Absennya Model & Kebijakan Downgrade/Expiry
- **Permasalahan:** Strategi produk inti PetCare OS (`00-PROJECT-CONTEXT.md` §4) adalah aktivasi modul berbasis `OrganizationEntitlement`. Namun `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, dan `UsageRecord` seluruhnya absen dari `schema.prisma`, hubungan `Organization.businessType` vs `OrganizationEntitlement` tidak dijelaskan, dan belum ada kebijakan mengenai akses baca/ekspor rekam medis historis saat langganan kedaluwarsa atau turun paket.
- **Dampak:** Pembatasan fitur paket tidak dapat ditegakkan di backend (melanggar `CLAUDE.md` bahwa UI bukan batas otorisasi), dan pemblokiran total saat keterlambatan bayar berisiko mengganggu keselamatan pasien serta kepatuhan hukum retensi medis.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Buat kandidat `ADR-0014` pada Phase 2 yang menetapkan model entitlement backend guard, interaksi `BusinessType` sebagai template awal (bukan pengganti entitlement), serta kebijakan *grace period + read-only/export* atas rekam medis dan invoice historis saat langganan berakhir (`OQ-03`).
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, kandidat `ADR-0014`, modul `Platform Core`.

---

## 5. Keamanan *(Detail Lengkap & Threat Model di `SECURITY_REVIEW.md`)*

### `AR-28` — Ketiadaan Arsitektur Autentikasi, IdP, Sesi/Token Next.js, MFA, & Platform Operator
- **Permasalahan:** Strategi IdP dan sesi masih terbuka (`00-PROJECT-CONTEXT.md` §10 #1); tidak ada tabel `Session`/`RefreshToken`/`PasswordResetToken`/`MfaFactor`; ada ketegangan keamanan antara `Authorization: Bearer` di `03-API-CONTRACT.md` §3 (rentan XSS bila disimpan di `localStorage`) vs `HttpOnly Secure Cookie` (perlu proteksi CSRF); serta belum ada desain akses *break-glass* Platform Operator yang teraudit, *time-bound*, dan tidak otomatis membuka konten medis (`01-DATA-ARCHITECTURE.md` §2.3).
- **Dampak:** Memblokir Slice 1 dan membuka risiko pembajakan sesi klinis/keuangan, eskalasi akun operator, serta keterlambatan revokasi akses staf yang diberhentikan.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Rancang dan setujui kandidat `ADR-0011` pada Phase 2 (pemilihan in-app auth vs IdP, mekanisme BFF/HttpOnly cookie + CSRF atau short-lived token + refresh rotation, MFA wajib untuk peran klinis/admin, dan protokol *just-in-time* Platform Admin). Lihat `SECURITY_REVIEW.md` (`SEC-01`, `SEC-09`).
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, kandidat `ADR-0011`, modul `Platform Core`, Frontend Next.js.

### `AR-29` — Celah Penegakan Otorisasi Berlapis, Anti-Eskalasi, & Isolasi Customer Portal
- **Permasalahan:** Belum ada spesifikasi urutan baku pipeline guard backend (`Auth → Principal Type → Org Membership → Entitlement → Branch Scope → RBAC Permission → Resource Policy`), belum ada aturan anti-eskalasi peran (mencegah admin cabang memodifikasi `Role.isSystem` atau memberi izin melebihi miliknya), serta belum ada pemisahan principal dan kontrol pengungkapan data eksplisit (*disclosure flags*) untuk **Customer Portal** (`04-UI-UX-WIREFRAMES.md` §12).
- **Dampak:** Risiko bypass entitlement, eskalasi privilese internal, atau kebocoran catatan klinis internal ke pemilik hewan di Customer Portal.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Kodifikasikan pipeline guard berlapis pada revisi `ADR-0008` dan isolasi Customer Portal pada kandidat `ADR-0019` (lihat `SECURITY_REVIEW.md` `SEC-02`, `SEC-03`, `SEC-10`).
- **Dokumen & Modul Terdampak:** `docs/adr/0008-authorization.md`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Platform Core`, `Customer Portal`, seluruh modul API.

### `AR-30` — Kelemahan `AuditLog`, Perlindungan Data Sensitif, Enkripsi Kredensial, & Risiko SSRF Webhook
- **Permasalahan:** (1) `AuditLog` belum dilindungi append-only di level hak akses DB, tidak mencatat `actorType`, `outcome` (`SUCCESS`/`DENIED`), `ipAddress`, atau `userAgent`, dan `metadata Json?` belum memiliki kebijakan redaksi PII/SOAP. (2) Kewajiban audit akses baca rekam medis (*read-audit*, `01-DATA-ARCHITECTURE.md` §12) belum dirancang agar skalabel. (3) Belum ada spesifikasi enkripsi *envelope/KMS* untuk `IntegrationCredential` (API key payment gateway, secret webhook). (4) Tenant-configured `WebhookEndpoint` rentan terhadap serangan **SSRF** ke jaringan internal/cloud metadata bila URL tujuan tidak dibatasi.
- **Dampak:** Jejak audit dapat dimodifikasi oleh aplikasi yang terkompromi, kebocoran data sensitif ke log/webhook, pencurian kredensial payment gateway saat kebocoran backup DB, atau akses tidak sah ke layanan internal via SSRF.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Tetapkan standar audit & retensi pada kandidat `ADR-0017` (hak DB append-only, pemisahan/partisi *medical read-audit*, allow-list redaksi metadata), wajibkan enkripsi envelope untuk kredensial, dan terapkan SSRF egress allow-list/IP blocklist untuk outbound webhook (lihat `SECURITY_REVIEW.md` `SEC-04`, `SEC-05`, `SEC-07`, `SEC-08`).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, kandidat `ADR-0017`, modul `Governance`, `Integration`, `Clinical`.

### `AR-31` — Keamanan Akses File & Siklus Hidup Private Object Storage (`ADR-0007`)
- **Permasalahan:** Belum ada model `FileAsset` beserta kontrol akses berbasis resource, belum ada endpoint upload/download signed URL di `03-API-CONTRACT.md`, dan belum ada kebijakan keamanan unggahan (validasi magic-byte MIME, batas ukuran, pemindaian malware/karantina, perlindungan XSS dari file SVG/HTML, pembersihan EXIF, prefix tenant wajib, *orphan object cleanup*, serta kecocokan region Cloudflare R2 terhadap potensi syarat *data residency* Indonesia `OQ-25`).
- **Dampak:** Risiko unggahan file berbahaya, akses file medis tanpa otorisasi memadai, kebocoran file lintas tenant, pembengkakan biaya storage dari file yatim, dan penghapusan file yang seharusnya terkunci oleh rekam medis final.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Perkuat `ADR-0007` pada Phase 2 dan tambahkan model `FileAsset` + endpoint presigned PUT/confirm/GET signed URL berumur pendek di Phase 3–4 (lihat `SECURITY_REVIEW.md` `SEC-06`).
- **Dokumen & Modul Terdampak:** `docs/adr/0007-object-storage.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `FileStorage`, `Patient`, `Clinical`, `Grooming/Boarding`.

---

## 6. Arsitektur API

### `AR-32` — Ketiadaan `IdempotencyRecord`, `OutboxEvent`, & Infrastruktur Keamanan Webhook
- **Permasalahan:** (1) `03-API-CONTRACT.md` §6 & §17 mewajibkan `Idempotency-Key` dengan `409 IDEMPOTENCY_CONFLICT` (payload berbeda) dan pola *Outbox*, tetapi tidak ada `IdempotencyRecord` (termasuk penguncian *in-flight* untuk retry simultan, fingerprint payload, TTL, dan daftar eksplisit endpoint wajib idempoten) maupun `OutboxEvent` di `schema.prisma`. (2) Inbound webhook (`POST /webhooks/payments/:provider`) belum menspesifikasikan preservasi `rawBody` untuk validasi HMAC, jendela anti-replay timestamp, dan tabel unik `PaymentWebhookEvent`. (3) Outbound webhook (§16) belum memiliki spesifikasi HMAC signing, rotasi secret, retry/circuit breaker, dan SSRF guard.
- **Dampak:** Retry jaringan saat pembayaran/dispensing/penjualan dapat memicu transaksi ganda; crash setelah commit DB menghilangkan event; webhook pembayaran rawan *signature bypass* atau *replay attack*.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Buat dan setujui kandidat `ADR-0013` (Idempotency Store & Transactional Outbox) pada Phase 2, selaraskan `ADR-0010`, dan tambahkan spesifikasi lengkap inbound/outbound webhook pada Phase 4.
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0006`, `0009`, `0010`, kandidat `ADR-0013`, `schema.prisma`, modul `Platform Core`, `Finance`, `Inventory`, `Pharmacy`, `Integration`.

### `AR-33` — Kesenjangan Endpoint, Konsistensi Header `X-Branch-Id`, & Serialisasi `Decimal` Global
- **Permasalahan:** (1) `03-API-CONTRACT.md` §12 menampilkan contoh JSON *Stock adjustment* tanpa endpoint di tabel. (2) Endpoint fundamental tidak tercantum di kontrak: file upload/signed-download, CRUD Membership/Role/Permission/Branch-grant, master catalogs (`Species`, `Breed`, `Diagnosis`, `Service`, `Resource`, `Drug`), serta aksi enum (`Invoice` void/credit-note, `PO` cancel, `Appointment` no-show, `Prescription`/`Dispensing` cancel). (3) Tidak ada tabel definitif endpoint mana yang mewajibkan header `X-Branch-Id` vs opsional, dan tidak ada aturan penolakan bila `X-Branch-Id` bertentangan dengan `branchId` milik resource target. (4) Serialisasi angka `Decimal` sebagai string JSON hanya disebut di §11 (Dispensing), belum ditetapkan secara global untuk seluruh nominal uang dan kuantitas.
- **Dampak:** Kontrak API tidak dapat dijadikan acuan tunggal OpenAPI untuk frontend & integrasi; risiko kehilangan presisi floating-point JSON pada nominal uang dan kebingungan scope branch di klien.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Lakukan revisi menyeluruh `03-API-CONTRACT.md` pada Phase 4 dengan penandaan fase rilis eksplisit (MVP vs Phase 2+), aturan baku header `X-Branch-Id`, dan kebijakan global string-encoded `Decimal` untuk semua field uang & kuantitas.
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0009-rest-api.md`, seluruh modul API & Frontend Next.js.

### `AR-34` — Kebijakan Versioning API, Deprecation, OpenAPI Drift & Stabilitas Cursor Pagination
- **Permasalahan:** `ADR-0009` mengusulkan `/api/v1` dan OpenAPI dari DTO NestJS, tetapi tidak mendefinisikan: (a) definisi perubahan breaking vs non-breaking dan kebijakan *deprecation/sunset* bagi integrator; (b) validasi OpenAPI schema drift di CI; (c) format cursor opaque yang deterministik dengan tie-breaker `(sortField, id)` agar pagination tidak melompati/menduplikasi baris saat data baru masuk.
- **Dampak:** Risiko memecahkan klien/integrasi saat evolusi API dan inkonsistensi hasil paginasi pada daftar transaksi aktif (antrean, stok, invoice).
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Perkuat `ADR-0009` dan `03-API-CONTRACT.md` §5 dengan standar cursor tie-breaker, header deprecation, serta pipeline CI generate-and-diff OpenAPI spec ke klien TypeScript frontend.
- **Dokumen & Modul Terdampak:** `docs/adr/0009-rest-api.md`, `03-API-CONTRACT.md`, `IMPLEMENTATION-PLAN.md` (Phase 4 & 7).

### `AR-35` — Granularitas Sub-Kode Error Domain & Standar Anti-Enumerasi
- **Permasalahan:** Kode `422 BUSINESS_RULE_VIOLATION` di `03-API-CONTRACT.md` §6 terlalu luas untuk membedakan puluhan kondisi operasional (stok kurang, batch kedaluwarsa, encounter sudah final, resep melebihi sisa, shift kasir belum dibuka), dan belum ada kode khusus konflik optimistic lock (`409 OPTIMISTIC_LOCK_CONFLICT`). Selain itu, panduan anti-enumerasi lintas-tenant (`404` vs `403`) belum dipetakan per skenario.
- **Dampak:** Frontend terpaksa mem-parsing teks pesan error (rapuh terhadap lokalisasi ID/EN) untuk menampilkan aksi pemulihan yang tepat bagi dokter/kasir/apoteker.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Definisikan katalog machine-readable domain error sub-codes (mis. `INSUFFICIENT_STOCK`, `BATCH_EXPIRED`, `ENCOUNTER_FINALIZED`, `PRESCRIPTION_OVER_DISPENSE`, `OPTIMISTIC_LOCK_CONFLICT`) dan standar anti-enumerasi pada Phase 4.
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0009-rest-api.md`, Frontend Next.js & seluruh modul backend.

---

## 7. Arsitektur UI/UX

### `AR-36` — Risiko Salah Konteks Multi-Tab pada Org/Branch Switcher & Peta Navigasi Modular
- **Permasalahan:** `04-UI-UX-WIREFRAMES.md` §3 menampilkan *Organization Switcher* dan *Branch Switcher* di header global dan 15 item di sidebar, tetapi tidak mendefinisikan mekanisme persistensi konteks (URL route vs cookie/localStorage) maupun matriks visibilitas sidebar per paket/segmen bisnis. Jika konteks cabang disimpan di cookie global, membuka dua tab browser pada Cabang A dan Cabang B akan membuat tab pertama diam-diam mengirim transaksi ke Cabang B!
- **Dampak:** Risiko keselamatan klinis dan integritas finansial yang tinggi (mencatat SOAP, memotong stok, atau menerbitkan tagihan di cabang yang salah pada grup multi-cabang).
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Gunakan konteks berbasis URL (mis. `/org/:orgSlug/branch/:branchCode/...` atau tab-scoped context yang secara eksplisit menyisipkan header `X-Organization-Id` & `X-Branch-Id` sesuai URL aktif), tampilkan indikator konteks cabang yang kontras saat pengguna memiliki >1 cabang, dan petakan navigasi modular per entitlement pada Phase 5.
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, `03-API-CONTRACT.md`, Frontend Next.js (`AppShell`, `OrganizationSwitcher`, `BranchSwitcher`).

### `AR-37` — Kesenjangan Wireframe untuk Workflow Kritis Operasional
- **Permasalahan:** Sejumlah alur kerja berisiko tinggi yang sudah ada di ADR/API/Komponen §13 belum memiliki spesifikasi wireframe/alur layar pada `04-UI-UX-WIREFRAMES.md`: (1) tampilan & alur **Medical Amendment** berdampingan dengan catatan final asli; (2) **Dispensing & Partial Dispensing Workbench** (pemilihan batch/FEFO, sisa kuantitas, peringatan alergi/kedaluwarsa); (3) **Invoice Issuance, Split Payment, Refund/Credit Note & CashSession Open/Close**; (4) **Procurement (PO → Approval → Goods Receipt + input batch/expiry) & Stock Transfer (Ship → Receive dengan selisih)**; (5) **Approval Inbox & Audit Viewer**; (6) **Informed Consent Capture**; (7) **Onboarding Organisasi, Invite Staf & Pengaturan RBAC**.
- **Dampak:** Implementasi frontend pada Slice 1–7 akan menebak-nebak alur klinis/keuangan penting, memicu inkonsistensi UX dan risiko kesalahan input operator.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Lengkapi spesifikasi alur layar, dialog konfirmasi dua-langkah untuk aksi ireversibel, dan state (loading/empty/error/permission/conflict) untuk seluruh workflow kritis di atas pada Phase 5 sebelum backlog Phase 6 disusun.
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md` (Phase 5 & 6), Frontend Next.js.

### `AR-38` — Celah Dashboard Role & Definisi Metrik KPI Owner Dashboard
- **Permasalahan:** (1) `04-UI-UX-WIREFRAMES.md` §1 menyebut resepsionis (*reception*), tetapi §4 tidak menyediakan dashboard khusus untuk **Receptionist / Front Desk**, **Inventory / Procurement Manager**, maupun **Groomer / Boarding Staff**. (2) KPI Owner Dashboard (`Revenue`, `Expenses`, `Visits`, `Active inpatients`, `Branch performance`) belum memiliki definisi akuntansi/operasional yang jelas (basis akrual invoice issued vs kas diterima? bersih dari pajak & refund? konversi mata uang?).
- **Dampak:** Resepsionis dan staf gudang tidak memiliki pusat kerja efisien; angka laporan Owner berisiko disalahartikan atau berbeda dari laporan kasir/keuangan.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Tambahkan spesifikasi Front Desk & Inventory Worklist serta definisi formula metrik KPI baku pada Phase 5 (diselaraskan dengan batasan MVP Finance).
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, modul `Reporting`, `Scheduling`, `Inventory`, `Finance`.

### `AR-39` — Ergonomi Klinik/POS, Cetak Struk/Label Obat, Pemulihan Konflik Draft, & Kontingensi Jaringan
- **Permasalahan:** `04-UI-UX-WIREFRAMES.md` §14 mencantumkan *tablet layout*, *barcode scanner*, dan *draft autosave*, tetapi belum merancang kebutuhan operasional lapangan yang krusial di klinik/petshop Indonesia: (1) pencetakan struk kasir termal (58mm/80mm), kuitansi/invoice, surat vaksin/discharge, dan **label etiket obat farmasi**; (2) penanganan fokus *HID barcode scanner* di POS/Stock Opname; (3) UI resolusi konflik ketika autosave SOAP terkena `409 OPTIMISTIC_LOCK_CONFLICT` atau putus koneksi (agar catatan dokter tidak pernah hilang); (4) perilaku UX saat internet terputus (selaras dengan keputusan Offline POS `OQ-12`).
- **Dampak:** Hambatan adopsi nyata di kasir dan meja farmasi meskipun backend telah berfungsi, serta potensi kehilangan catatan medis akibat koneksi klinik yang tidak stabil.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Definisikan spesifikasi print template (web print CSS / PDF via worker), strategi local draft buffer (dengan peringatan jelas belum tersimpan di server & conflict diff), dan standar target WCAG 2.1 AA / touch-target tablet pada Phase 5.
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, `00-PROJECT-CONTEXT.md`, Frontend Next.js (`POS`, `EncounterSOAPForm`, `DispensingWorkbench`, `StockCountGrid`).

---

## 8. Arsitektur Operasional

### `AR-40` — Arsitektur Background Jobs, Outbox, & Isolasi Worker Belum Tuntas (`ADR-0010`)
- **Permasalahan:** `ADR-0010` masih menyebut transactional outbox sebagai *"consideration"* (bertentangan dengan `03-API-CONTRACT.md` §17 yang mewajibkannya) dan belum menetapkan aspek operasional kritis: (1) pemisahan proses/container Worker vs API; (2) jalur prioritas antrean (*critical financial/outbox* vs *notifications* vs *bulk export/cleanup*); (3) konfigurasi persistensi Redis (`AOF` + `maxmemory-policy noeviction` agar job BullMQ tidak terhapus otomatis oleh eviction); (4) strategi Dead Letter Queue (DLQ), alerting, dan mekanisme replay aman; serta (5) propagasi & validasi `organizationId`/`branchId`/`correlationId` pada setiap job.
- **Dampak:** Kehilangan event kritis (pembayaran/notifikasi/webhook) saat crash atau Redis restart, antrean ekspor berat menyumbat pemrosesan pembayaran, serta kegagalan job asinkron tidak terdeteksi.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Wajibkan Transactional Outbox + BullMQ worker terpisah, definisikan topologi queue/DLQ/Redis `noeviction` pada revisi `ADR-0010` & kandidat `ADR-0013` sebelum Phase 3 & Phase 7.
- **Dokumen & Modul Terdampak:** `docs/adr/0010-background-processing.md`, kandidat `ADR-0013`, `03-API-CONTRACT.md`, `IMPLEMENTATION-PLAN.md` (Phase 7), modul `Integration`, `Notification`, `Finance`, `FileStorage`.

### `AR-41` — Ketiadaan Arsitektur Notifikasi Multi-Channel & Pengaman Privasi Channel Eksternal
- **Permasalahan:** Entitas `NotificationTemplate`, `NotificationDelivery`, dan `NotificationPreference` ada di `01-DATA-ARCHITECTURE.md` §4, tetapi belum ada rancangan channel pengiriman (In-App via SSE/WebSocket vs polling, Email, serta WhatsApp Business API/SMS yang dominan di pasar Indonesia), deduplikasi/throttling pengingat (vaksinasi, appointment, stok kedaluwarsa), manajemen kegagalan provider, maupun aturan larangan menyertakan data klinis sensitif pada pesan eksternal tidak terenkripsi.
- **Dampak:** Notifikasi tidak andal (spam/duplikat atau gagal diam-diam) dan berisiko membocorkan informasi medis/pribadi melalui SMS/WhatsApp/Email.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Rancang modul `Notification` berbasis *channel adapter* (dimulai In-App + Email di MVP, WhatsApp/SMS sebagai adapter terkonfigurasi), gunakan kunci idempotensi per delivery, terapkan template allow-list bebas konten klinis sensitif, dan proses sepenuhnya via Outbox + BullMQ.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, modul `Notification`, `Scheduling`, `Pharmacy`, `Finance`.

### `AR-42` — Ketiadaan Standar Structured Logging, Observability/Monitoring, & Strategi Backup/Recovery/Migration
- **Permasalahan:** Di luar penyebutan singkat *"health endpoints, structured logging"* (Phase 7) dan *"test backup and restore"* (Phase 9), belum ada arsitektur operasional untuk:
  1. **Logging:** Format JSON baku, propagasi `correlationId`/`requestId`, serta aturan redaksi ketat (melarang log token, password, kredensial, isi SOAP, PII mentah).
  2. **Monitoring & Alerting:** Pemisahan `/health/live` vs `/health/ready`, instrumen OpenTelemetry (metrics + traces across Next.js → NestJS → PostgreSQL → BullMQ), pemantauan *outbox lag*, *DLQ depth*, *DB pool saturation*, *webhook failures*, dan lonjakan `403` lintas-tenant.
  3. **Backup & Disaster Recovery:** Belum ada target **RPO/RTO** (sangat kritis bagi rumah sakit hewan 24/7), strategi PostgreSQL **PITR (WAL archiving)**, enkripsi backup, koordinasi konsistensi backup PostgreSQL ↔ Cloudflare R2 (object versioning + delayed deletion agar hasil restore DB tidak menunjuk objek R2 yang sudah terhapus), dan jadwal uji restore berkala.
  4. **Zero-Downtime Migration:** Belum ada aturan *expand-and-contract* untuk Prisma + raw SQL migrations guna menghindari table lock panjang saat klinik/POS aktif.
- **Dampak:** Gangguan produksi sulit didiagnosis, data sensitif bocor ke agregator log, dan risiko kehilangan data klinis/finansial permanen atau *downtime* berkepanjangan saat insiden database/migrasi.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Susun spesifikasi NFR & operasional sebelum Phase 7 (fondasi repositori): tentukan RPO/RTO bersama Product Owner, wajibkan PITR + R2 versioning, adopsi Pino/JSON logger dengan redaction list, siapkan OpenTelemetry + metrik Prometheus/Cloud-native + alerting kunci, dan tetapkan checklist review migrasi zero-downtime.
- **Dokumen & Modul Terdampak:** `IMPLEMENTATION-PLAN.md` (Phase 7 & 9), `02-PRISMA-SCHEMA.md`, `docs/adr/0007`, `0010`, seluruh layanan backend & infrastruktur deployment.

### `AR-43` — Formalisasi *Local Business Date* Lintas Zona Waktu Cabang
- **Permasalahan:** Timestamp disimpan UTC (`timestamptz`), sementara Indonesia memiliki 3 zona waktu (WIB/WITA/WIT) dan platform bervisi global. Belum ditetapkan aturan penentuan *local business date* untuk tutup kasir harian (`CashSession`), kalender appointment, cut-off kedaluwarsa batch (`expiresAt` bertipe `@db.Date`), dan laporan harian konsolidasi lintas cabang.
- **Dampak:** Selisih angka harian antara laporan cabang dan laporan konsolidasi organisasi, serta potensi salah klasifikasi batch kedaluwarsa di pergantian hari UTC vs lokal.
- **Prioritas:** `LOW`
- **Rekomendasi Solusi:** Dokumentasikan konvensi *branch local business date* vs UTC timestamp dan aturan evaluasi `expiresAt` pada kandidat `ADR-0018` (`OQ-36`).
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, kandidat `ADR-0018`, modul `Finance`, `Inventory`, `Scheduling`, `Reporting`.

---

## Matriks Ringkasan Seluruh 43 Temuan Audit Phase 1

| ID | Pilar | Prioritas | Ringkasan Permasalahan | Target Fase |
|---|---|---|---|---|
| `AR-01` | 1. Sistem | `BLOCKER` | Konflik *"Locked decisions"* / *"Final Data Architecture"* vs 10 ADR `PROPOSED` + boilerplate | Phase 2 |
| `AR-06` | 2. Multi-Tenancy | `BLOCKER` | 0/41 tabel anak memakai composite tenant FK & 13 tabel anak tanpa `organizationId` | Phase 2–3 |
| `AR-07` | 2. Multi-Tenancy | `BLOCKER` | Strategi PostgreSQL RLS vs PgBouncer transaction pooling belum diputuskan (`ADR-0002`) | Phase 2–3 |
| `AR-11` | 3. Database | `BLOCKER` | Error kompilasi `schema.prisma` (`Pet.membershipGrants`, `MedicalAmendment` hilang) & `datasource` URL | Phase 3 |
| `AR-12` | 3. Database | `BLOCKER` | ~90+ entitas kanonis & inti MVP absen dari `schema.prisma` | Phase 3 |
| `AR-13` | 3. Database | `BLOCKER` | Hilangnya unique constraints & celah `NULL` PG (`StockBalance`, `ProductBatch`, `DiagnosisCatalog`, `BedAssignment`, `Payment`, `PetOwner`) | Phase 3 |
| `AR-14` | 3. Database | `BLOCKER` | Concurrency gaps: deadlock ordering stok, tanpa `version` optimistic lock, tanpa exclusion constraint & sequence generator | Phase 2–3 |
| `AR-20` | 4. Domain (Clinical) | `BLOCKER` | Model immutability/amendment, freeze boundary, `TreatmentPlan` vs `Treatment`, & validasi dokter hewan | Phase 2–3 |
| `AR-21` | 4. Domain (Pharmacy) | `BLOCKER` | Putusnya kontrak `PrescriptionItem(productId)` vs `ProductVariant`/`Warehouse`, absennya `MedicationAdministration`/`UoM` | Phase 2–3 |
| `AR-25` | 4. Domain (Finance/POS) | `BLOCKER` | Absennya `Sale`, `Refund`, `CreditNote`, `CashSession`, `TaxRate`, `PaymentWebhookEvent`, & konflik batas GL | Phase 2–3 |
| `AR-27` | 4. Domain (SaaS) | `BLOCKER` | Absennya seluruh model Subscription/Entitlements & kebijakan downgrade/expiry rekam medis | Phase 2–3 |
| `AR-28` | 5. Keamanan | `BLOCKER` | Ketiadaan arsitektur Auth, IdP, Sesi/Token Next.js, MFA, revokasi instan, & Platform Operator | Phase 2–3 |
| `AR-32` | 6. API | `BLOCKER` | Ketiadaan `IdempotencyRecord` (in-flight lock + payload hash), `OutboxEvent`, & keamanan webhook | Phase 2–4 |
| `AR-40` | 8. Operasional | `BLOCKER` | Konflik Outbox `ADR-0010`, pemisahan worker, Redis `noeviction`/AOF, DLQ & propagasi tenant | Phase 2 & 7 |
| `AR-02` | 1. Sistem | `HIGH` | Tidak ada enforcement batas Modular Monolith & risiko bypass via shared `PrismaService` | Phase 2 & 7 |
| `AR-03` | 1. Sistem | `HIGH` | Belum ada pola layering domain & *cross-module ACID transaction propagation* | Phase 2 & 7 |
| `AR-04` | 1. Sistem | `HIGH` | 7 kapabilitas produk tanpa pemilik bounded context resmi di `01-DATA-ARCHITECTURE.md` §3 | Phase 2 |
| `AR-08` | 2. Multi-Tenancy | `HIGH` | Ambiguitas role per cabang (`MembershipRole` org-level) & semantik `MembershipBranch` kosong | Phase 2 |
| `AR-09` | 2. Multi-Tenancy | `HIGH` | Kebijakan baca vs tulis lintas cabang, gudang org-level (`branchId = null`), & isolasi branch resource anak | Phase 2–3 |
| `AR-10` | 2. Multi-Tenancy | `HIGH` | Vektor kebocoran non-SQL (Redis/BullMQ namespace, `403`/`404` enumeration, R2 prefix, stale claims, polymorphic IDs) | Phase 2–4 |
| `AR-15` | 3. Database | `HIGH` | Hilangnya `@relation` FK pada 6 model inti, `Surgery.petId`, `PurchaseOrderLine`, `batchId`, & actor `User` | Phase 3 |
| `AR-16` | 3. Database | `HIGH` | Celah indeks kritis (`Membership(userId)`, `PaymentAllocation(invoiceId)`, `StockMovement`, `pg_trgm`, dll.) | Phase 3 |
| `AR-18` | 4. Domain (Cust/Pat) | `HIGH` | Absennya `PetAllergy`/`Condition`/`Weight`/`Address`, provenans fakta vs owner-reported, & deduplikasi | Phase 3 |
| `AR-19` | 4. Domain (Scheduling) | `HIGH` | Absennya `Service`, `Resource`, `AppointmentResource`, `QueueTicket`, link `Appointment↔Encounter`, deposit/cancel | Phase 3 |
| `AR-22` | 4. Domain (Hospital) | `HIGH` | Absennya model keperawatan/triage/ICU, link `Admission↔Encounter`, & billing harian rawat inap | Phase 3 |
| `AR-23` | 4. Domain (Surgery) | `HIGH` | Kepemilikan `Surgery` ambigu & absennya seluruh sub-model stepper keselamatan bedah | Phase 3 |
| `AR-24` | 4. Domain (Inv/Proc) | `HIGH` | `PurchaseOrder` menyalahgunakan `ApprovalStatus`; absennya `GoodsReceipt`/`StockCount`/`StockTransfer`/costing | Phase 2–3 |
| `AR-26` | 4. Domain (Groom/Board) | `HIGH` | Cakupan 0% di skema/API, tanpa pemilik domain, & belum dipisahkannya kandang Boarding vs Hospital | Phase 2–4 |
| `AR-29` | 5. Keamanan | `HIGH` | Pipeline guard AuthZ/Entitlement belum dibakukan, anti-eskalasi peran, & isolasi Customer Portal | Phase 2 & 4 |
| `AR-30` | 5. Keamanan | `HIGH` | `AuditLog` belum append-only/tanpa `DENIED`, risiko PII di `metadata`, *read-audit* medis, enkripsi secret, & SSRF webhook | Phase 2–4 |
| `AR-31` | 5. Keamanan | `HIGH` | `FileAsset` & endpoint signed URL belum ada, validasi magic-byte/malware/SVG-XSS, orphan cleanup, & residensi R2 | Phase 2–4 |
| `AR-33` | 6. API | `HIGH` | Endpoint stock adjustment hilang di tabel; endpoint file/RBAC/catalog/void absen; aturan `X-Branch-Id` & `Decimal` global | Phase 4 |
| `AR-36` | 7. UI/UX | `HIGH` | Risiko salah konteks multi-tab Org/Branch switcher & peta navigasi modular per entitlement | Phase 5 |
| `AR-37` | 7. UI/UX | `HIGH` | Kesenjangan wireframe untuk workflow kritis (Amendment, Dispensing, Refund/CashSession, PO/Transfer, Consent, RBAC) | Phase 5 |
| `AR-41` | 8. Operasional | `HIGH` | Ketiadaan arsitektur notifikasi multi-channel (In-App/Email/WA), deduplikasi, & proteksi privasi klinis | Phase 4 & 7 |
| `AR-42` | 8. Operasional | `HIGH` | Ketiadaan standar structured logging (redaksi PII), OTel/monitoring/alerting, backup PITR+R2, & zero-downtime migration | Phase 7 & 9 |
| `AR-05` | 1. Sistem | `MEDIUM` | Skalabilitas OLTP vs Reporting/Timeline & belum dikuncinya versi toolchain/monorepo | Phase 2–3 |
| `AR-17` | 3. Database | `MEDIUM` | Absennya CHECK constraints, inkonsistensi soft-delete/`updatedAt`, & strategi multi-file Prisma schema | Phase 3 |
| `AR-34` | 6. API | `MEDIUM` | Kebijakan versioning/deprecation API, OpenAPI CI drift, & stabilitas cursor pagination | Phase 4 |
| `AR-35` | 6. API | `MEDIUM` | Granularitas sub-kode error domain (`422`/`409`) & standar anti-enumerasi `404` | Phase 4 |
| `AR-38` | 7. UI/UX | `MEDIUM` | Celah dashboard role (Front Desk, Inventory, Grooming/Boarding) & definisi metrik KPI Owner | Phase 5 |
| `AR-39` | 7. UI/UX | `MEDIUM` | Ergonomi klinik/POS (cetak struk termal & etiket obat, barcode focus, draft conflict recovery, kontingensi jaringan) | Phase 5 |
| `AR-43` | 8. Operasional | `LOW` | Formalisasi *local business date* lintas zona waktu cabang (WIB/WITA/WIT & global) | Phase 3–4 |
