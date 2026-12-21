# PetCare OS — Comprehensive ADR Review (Phase 2)

- **Fase:** Phase 2 — ADR Review & Approval Preparation (Non-Implementation)
- **Basis Telaah:** Seluruh 10 file ADR di `docs/adr/0001`–`0010`, `docs/adr/README.md`, 11 dokumen konteks `v1.1.0`, serta hasil analisis Phase 0 (`CONTEXT_SUMMARY.md`, `DOMAIN_MAP.md`, `OPEN_QUESTIONS.md`, `PROPOSED_ADRS.md`) dan Phase 1 (`ARCHITECTURE_REVIEW.md`, `ARCHITECTURE_GAP_ANALYSIS.md`, `SECURITY_REVIEW.md`, `TECHNICAL_RISKS.md`).
- **Dokumen Pendamping:** `docs/analysis/ADR_DEPENDENCY_MAP.md` (grafik ketergantungan antar-ADR, matriks konflik, pemetaan modul/dokumen/slice, dan gelombang persetujuan).
- **Kepatuhan Tata Kelola ADR:**
  1. **Seluruh 10 ADR eksisting (`ADR-0001` s.d. `ADR-0010`) tetap berstatus `PROPOSED`.** Tidak ada satu pun ADR yang diubah menjadi `ACCEPTED`.
  2. **Tidak ada file di `docs/adr/` yang dimodifikasi pada tahap ini**, karena seluruh 10 ADR memerlukan penyempurnaan isi (dan 8 di antaranya mengandung perubahan/keputusan signifikan yang perlu persetujuan Anda terlebih dahulu sebelum draf ADR ditulis ulang).
  3. Tidak ada kode aplikasi, `schema.prisma`, migrasi, keputusan bisnis, protokol klinis, regulasi, ataupun nama *Decision Makers* yang dikarang.

---

## Ringkasan Eksekutif Rekomendasi (ADR-0001 s.d. ADR-0010)

| ADR | Topik | Status Saat Ini | Rekomendasi | Skala Perubahan | Membutuhkan Keputusan / Validasi Sebelum Revisi Final |
|---|---|---|---|---|---|
| [`ADR-0001`](../adr/0001-modular-monolith.md) | Modular Monolith Architecture | `PROPOSED` | **`REVISE`** | Moderat | Konfirmasi penegakan batas modul (ESLint/Nx) & pola `TransactionContext` lintas modul. |
| [`ADR-0002`](../adr/0002-multi-tenant-isolation.md) | Multi-Tenant Isolation Strategy | `PROPOSED` | **`REVISE`** | **Signifikan** | Keputusan final **PostgreSQL RLS sekarang vs fase lanjut**, pooling `SET LOCAL`, & `organizationId` di 13 tabel anak (`OQ-29`). |
| [`ADR-0003`](../adr/0003-organization-branch-model.md) | Organization and Branch Model | `PROPOSED` | **`REVISE`** | **Signifikan** | Kebijakan baca lintas cabang (klinis vs finance), semantik `MembershipBranch` kosong, & akses gudang pusat (`OQ-06`). |
| [`ADR-0004`](../adr/0004-inventory-ledger.md) | Inventory Movement Ledger | `PROPOSED` | **`REVISE`** | **Signifikan** | Mengunci pembaruan saldo **sinkron-transaksional** (menghapus opsi *"or asynchronously"*), lock ordering, & unique NULL batch (`OQ-10`). |
| [`ADR-0005`](../adr/0005-medical-record-immutability.md) | Medical Record Immutability | `PROPOSED` | **`REVISE`** | **Signifikan** | *Freeze boundary* sub-rekam, struktur `MedicalAmendment`, aturan `VOIDED`/`PENDING_REVIEW`, & **validasi dokter hewan** (`OQ-15`, `OQ-16`). |
| [`ADR-0006`](../adr/0006-financial-posting.md) | Financial Posting and Reversal | `PROPOSED` | **`REVISE`** | **Signifikan** | Mengunci batas **MVP Sub-Ledger vs General Ledger penuh**, model `Refund`/`CreditNote`, & **validasi pajak Indonesia** (`OQ-09`, `OQ-24`). |
| [`ADR-0007`](../adr/0007-object-storage.md) | Private Object Storage | `PROPOSED` | **`REVISE`** | **Signifikan** | Desain `FileAsset`, kontrol keamanan upload (malware/SVG-XSS/EXIF), koordinasi backup R2↔PG, & cek **data residency** (`OQ-25`). |
| [`ADR-0008`](../adr/0008-authorization.md) | RBAC and Scoped Authorization | `PROPOSED` | **`REVISE`** | **Signifikan** | Role per cabang vs org-level (`OQ-05`), pipeline guard 8 tahap + Entitlements, anti-eskalasi, & isolasi Customer Portal/Platform Admin. |
| [`ADR-0009`](../adr/0009-rest-api.md) | REST API Architecture | `PROPOSED` | **`REVISE`** | Moderat | Konfirmasi kebijakan `Decimal` string global, header `X-Branch-Id`, sub-kode `422`/`409`, cursor tie-breaker, & versioning/deprecation. |
| [`ADR-0010`](../adr/0010-background-processing.md) | Background Jobs & Event Processing | `PROPOSED` | **`REVISE`** | **Signifikan** | Menyelesaikan konflik **Transactional Outbox wajib vs "consideration"**, worker terpisah, Redis `noeviction`/AOF, & DLQ (`OQ-30`). |

> **Ringkasan Vonis:** **0 `ACCEPT` apa adanya**, **10 `REVISE`**, **0 `REJECT`**. Arah arsitektur seluruh 10 ADR sudah tepat dan koheren dengan visi PetCare OS, tetapi **tidak satu pun siap disetujui dalam bentuk teks saat ini** karena semuanya memuat teks *boilerplate* identik pada 5 bagian wajib (*Problem*, *Alternatives considered*, *Security implications*, *Scalability and operations*, *Implementation notes*), dan 8 di antaranya masih menyisakan keputusan/konflik berdampak `BLOCKER` yang harus dikunci terlebih dahulu.

---

## Telaah Detail 9 Dimensi per ADR (`ADR-0001` s.d. `ADR-0010`)

---

### ADR-0001: Modular Monolith Architecture
- **File:** `docs/adr/0001-modular-monolith.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(Perubahan Moderat — arah keputusan tepat, isi teknis & mekanisme enforcement harus dilengkapi sebelum persetujuan)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Sudah tepat — mempertanyakan apakah memulai dengan modular monolith atau langsung memisahkan layanan ke microservices.
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menyebutkan masalah nyata PetCare OS: kebutuhan transaksi ACID lintas domain (mis. `Pharmacy.confirmDispensing` + `Inventory.postMovement`, `Retail.completeSale` + `Finance.issueInvoice`), kebutuhan kecepatan tim engineering awal pada 14+ bounded context, serta pencegahan kopling ke satu database PostgreSQL bersama.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Memulai dengan *NestJS modular monolith* dengan batas domain eksplisit; ekstraksi service hanya dilakukan bila skalabilitas/deployment/kepemilikan tim membenarkannya dan dicatat melalui ADR baru.
- **Evaluasi:** Arah keputusan **sangat tepat** untuk fase awal hingga skala menengah PetCare OS. Namun keputusan ini belum mendefinisikan **bagaimana batas modul ditegakkan secara teknis** di NestJS + Prisma serta bagaimana transaksi ACID lintas modul dijalankan tanpa melanggar enkapsulasi (`AR-02`, `AR-03`, `TR-09`).

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. NestJS Modular Monolith + Boundary Enforcement + `TransactionContext` *(Direkomendasikan)*** | Transaksi ACID lintas modul (stok, farmasi, finance) mudah & andal; latensi antar-modul nol (in-process); 1 pipeline CI/CD & observability sederhana; siap diekstrak ke service nanti jika batas facade dijaga. | Risiko kopling diam-diam lewat `PrismaService` bersama bila tidak dijaga lint/CI; seluruh modul berbagi runtime scaling (kecuali worker dipisah via `ADR-0010`). |
| **B. Microservices Sejak Hari Pertama** | Isolasi deployment, skalabilitas independen, dan batas database fisik per domain. | Memerlukan distributed transactions/Saga untuk Dispensing↔Stock dan POS↔Finance; overhead operasional, service mesh, tracing, dan biaya infra terlalu tinggi untuk tim & fase MVP. |
| **C. Monolith Konvensional Tanpa Batas Modul Ketat** | Implementasi paling cepat di 2–4 minggu pertama. | Cepat merosot menjadi *big ball of mud*; melanggar peta kepemilikan data `01-DATA-ARCHITECTURE.md` §3; sangat mahal di-refactor saat masuk Hospital, Surgery, dan Ecommerce. |
| **D. Modular Monolith + Schema PostgreSQL Terpisah per Modul** | Isolasi database lebih kuat dibanding 1 schema `public`. | Relasi FK lintas modul (mis. `Encounter → Pet`, `Dispensing → StockMovement`) dan manajemen migrasi Prisma multi-schema menjadi jauh lebih kompleks tanpa nilai tambah yang sepadan di awal. |

#### 5. Dampak Keamanan
- *Single process blast radius:* Jika satu modul memiliki kerentanan (mis. SSRF di `Integration` atau RCE/DoS di parsing file), seluruh modul berbagi proses yang sama — sehingga pemisahan proses Worker (`ADR-0010`) dan hardening boundary sangat krusial.
- Akses langsung ke `PrismaService` lintas modul dapat membypass validasi otorisasi dan *business invariants* (mis. menulis ke `stock_balances` tanpa melalui `InventoryService`).

#### 6. Dampak Skalabilitas
- Aplikasi NestJS yang stateless dapat diskalakan secara horizontal (*multiple API replicas*) di belakang load balancer.
- Pekerjaan berat (ekspor laporan, notifikasi, pemindaian file, relay outbox) **harus dipisahkan ke proses worker independen** (`ADR-0010`) agar tidak mencuri CPU/memori dari API klinis & kasir.
- Titik bottleneck pertama biasanya ada pada PostgreSQL (indeks, lock stok, dan query reporting OLTP — lihat `AR-05`, `AR-16`).

#### 7. Kompleksitas Operasional
- **Rendah–Sedang:** 1 codebase/monorepo, 1 rilis API (+ 1 deployment Worker dari codebase yang sama), 1 database PostgreSQL, 1 Redis. Jauh lebih terkendali dibanding microservices sambil tetap disiplin secara arsitektural.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `IMPLEMENTATION-PLAN.md` (Phase 7–8), `DOMAIN_MAP.md`.
- **Modul:** Seluruh 14 modul kanonis + 7 kapabilitas yang perlu ditetapkan pemiliknya (`Surgery`, `Grooming/Boarding`, `FileStorage`, `CustomerPortal`, `Diagnostics`, `Reporting`, `AI`).

#### 9. Konflik dengan ADR Lain
- **Ketegangan dengan `ADR-0002` (Multi-Tenant Isolation):** Shared `PrismaService` tanpa enkapsulasi repository per modul memudahkan developer menulis query tanpa tenant filter.
- **Ketegangan dengan `ADR-0004` & `ADR-0006`:** Operasi ACID lintas modul (Pharmacy→Inventory, Retail→Inventory→Finance) membutuhkan pola `TransactionContext` agar batas modul tidak dilanggar demi atomisitas.
- **Ketegangan dengan `ADR-0010`:** Perlu penegasan bahwa *Modular Monolith* tetap boleh memiliki **deployment runtime terpisah antara API Server dan Background Worker** dari codebase yang sama.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Keputusan inti tepat, tetapi 5 bagian teks masih boilerplate dan mekanisme penegakan batas modul belum ada.
- **Konsekuensi:** Menambah disiplin awal (setup ESLint/Nx boundary rules & `TransactionContext` pada Phase 7), tetapi mencegah utang teknis besar di Slice 4–7.
- **Perubahan yang Diperlukan pada `docs/adr/0001-modular-monolith.md`:**
  1. Ganti *Problem*, *Alternatives*, *Security*, *Scalability*, dan *Implementation notes* dari boilerplate ke analisis spesifik PetCare OS.
  2. Tambahkan aturan teknis: public module facade vs internal repository, larangan direct table write lintas modul, penegakan boundary otomatis di CI (ESLint/Nx), pola propagasi transaksi (`Unit of Work / TransactionContext`), dan pemisahan proses runtime API vs Worker.
  3. Tambahkan kriteria kuantitatif/kualitatif kapan ekstraksi microservice boleh diajukan lewat ADR baru.

---

### ADR-0002: Multi-Tenant Isolation Strategy
- **File:** `docs/adr/0002-multi-tenant-isolation.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — mengandung kalimat keputusan yang belum tuntas & 2 temuan `BLOCKER`: `AR-06`, `AR-07`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (isolasi data antar organisasi pelanggan dalam satu platform SaaS).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menguraikan sifat data sensitif veteriner & finansial, bahaya relasi FK lintas tenant di database, maupun bahaya kebocoran konteks pada connection pool (PgBouncer).

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Shared PostgreSQL DB/schema dengan baris ber-`organizationId`, konteks tenant diturunkan server, filter wajib, constraint DB, dan *"Evaluate PostgreSQL row-level security before approval."*
- **Evaluasi:** Pilihan **shared PostgreSQL DB/schema** tepat untuk model ekonomi SaaS yang melayani mulai dari petshop kecil hingga RS hewan. **Namun ADR ini tidak bisa disetujui apa adanya** karena:
  1. Kalimat *"Evaluate PostgreSQL RLS before approval"* berarti keputusannya sendiri masih menggantung!
  2. `schema.prisma` belum menerapkan composite tenant-safe FK `(parentId, organizationId)` dan 13 tabel anak tidak memiliki kolom `organizationId` (`AR-06`, `SEC-06`).
  3. Tidak mencakup isolasi lapisan non-SQL (Redis cache, BullMQ jobs, Cloudflare R2 object keys, referensi polimorfik — `SEC-08`).

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Shared DB/Schema + `organizationId` di Semua Tabel Anak + Composite Tenant FK + PostgreSQL RLS (`SET LOCAL` + `NOBYPASSRLS`) *(Direkomendasikan — Defense-in-Depth Maksimal)*** | Perlindungan 3 lapis (Aplikasi + Relasi FK DB + RLS DB); melindungi bahkan dari bug `$queryRaw` atau lupa filter `where`; siap untuk audit keamanan enterprise/RS hewan. | Membutuhkan disiplin transaksi (`SET LOCAL` di setiap request & worker), role DB non-superuser, desain hati-hati untuk tabel global (`User`, `Species`, `Permission`) & `AuditLog` nullable, serta sedikit overhead setup di Phase 7. |
| **B. Shared DB/Schema + `organizationId` di Semua Tabel Anak + Composite Tenant FK + Prisma Tenant Extension *(Tanpa RLS di MVP; RLS di fase lanjut)*** | Setup Phase 7 & pooling lebih sederhana; composite FK tetap memblokir relasi lintas-tenant di level DB; lebih mudah di-debug pada tahap awal. | Tidak melindungi dari query `SELECT` yang lupa menyertakan `organizationId` (khususnya `$queryRaw` atau bug bypass extension); perlu audit & migrasi RLS belakangan. |
| **C. Schema-per-Tenant di PostgreSQL** | Isolasi tabel fisik per tenant; backup/ekspor per tenant lebih mudah. | Migrasi Prisma untuk ratusan/ribuan tenant sangat lambat dan rawan gagal parsial; membebani catalog & memory PostgreSQL; tidak efisien untuk segmen Small Petshop. |
| **D. Database-per-Tenant** | Isolasi fisik & performa terkuat; cocok untuk opsi *Dedicated Enterprise* di masa depan. | Biaya infra dan kompleksitas operasional/migrasi terlalu tinggi sebagai default SaaS multi-segmen. |

#### 5. Dampak Keamanan
- **Kritis (`TR-01`, `SEC-06`, `SEC-07`):**
  - Tanpa composite FK, relasi lintas-tenant dapat tercipta di DB.
  - Jika RLS diadopsi dengan session-level `SET` (bukan transaction-scoped `SET LOCAL`) di balik PgBouncer, **konteks Org A akan bocor ke request Org B**.
  - Role aplikasi DB wajib `NOBYPASSRLS` (bukan superuser/table owner, atau gunakan `FORCE ROW LEVEL SECURITY`).
  - Lapisan non-SQL wajib diberi isolasi setara: Redis prefix `org:{orgId}:...`, R2 prefix `{orgId}/...`, dan `404 RESOURCE_NOT_FOUND` anti-enumerasi.

#### 6. Dampak Skalabilitas
- Shared schema menskalakan secara efisien hingga ribuan organisasi petshop/klinik dalam satu cluster PostgreSQL, selama setiap indeks utama diawali `organizationId` dan tabel bervolume tinggi (`audit_logs`, `stock_movements`, `medical_access_logs`) dirancang siap partisi.
- Denormalisasi `organizationId` ke 13 tabel anak sedikit menambah ukuran baris (16 byte UUID/baris), namun **jauh meningkatkan performa** evaluasi RLS dan mencegah JOIN mahal pada setiap query.

#### 7. Kompleksitas Operasional
- **Opsi A (RLS sejak awal):** Sedang–Tinggi di setup Phase 7 (pengelolaan 2 DB role: `migrator` vs `app_user NOBYPASSRLS`, wrapper transaksi `withTenantContext`, dan pengujian pool leak), tetapi rendah risiko keamanan pasca-setup.
- **Opsi B (Tanpa RLS di awal):** Rendah–Sedang di Phase 7, tetapi membutuhkan disiplin review kode & static analysis yang jauh lebih ketat.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md`, `SECURITY_REVIEW.md`, kandidat `ADR-0012`.
- **Modul:** **Seluruh modul** (100% tenant-owned tables, Platform Core, Background Workers, Caching, Object Storage).

#### 9. Konflik dengan ADR Lain
- **`ADR-0010` (Background Jobs):** Worker BullMQ berjalan di luar HTTP request; jika RLS aktif, setiap handler worker wajib membungkus eksekusi DB dalam `withTenantContext(job.organizationId)` (fail-closed jika kosong).
- **Kandidat `ADR-0011` (Platform Admin Break-Glass):** Operator platform membutuhkan mekanisme terkontrol & teraudit untuk mengakses metadata tenant tanpa melemahkan RLS default `app_user`.
- **`ADR-0003` (Organization & Branch):** Isolasi tenant di `ADR-0002` adalah batas **Organization**, bukan **Branch** — pemisahan akses antar cabang ditangani di `ADR-0003` & `ADR-0008`.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** ADR ini memuat klausul *"Evaluate RLS before approval"* sehingga secara struktural belum selesai untuk di-`ACCEPT`, dan berdampak `BLOCKER` pada Phase 3.
- **Konsekuensi:** Pilihan antara **Opsi A (RLS + Composite FK sejak awal)** vs **Opsi B (Composite FK + Prisma Extension dulu, RLS ditunda)** menentukan pola seluruh repository dan migrasi Phase 3.
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. **Pilihan Opsi A vs Opsi B untuk PostgreSQL RLS (`OQ-29`).** *(Rekomendasi Staff Architect: **Opsi A** — aktifkan RLS + `SET LOCAL` + `NOBYPASSRLS` sejak fondasi Phase 7, karena jauh lebih murah dibangun di awal daripada retrofitting ke 100+ tabel setelah produksi).*
  2. Wajibkan denormalisasi `organizationId` ke seluruh 13 tabel anak dan composite tenant-safe FK `(parentId, organizationId)` di seluruh relasi tenant-owned.
  3. Tambahkan aturan isolasi non-SQL (Redis/BullMQ/R2/anti-enumerasi `404`) dan klasifikasi tabel global (`User`, `Species`, `Breed`, `Permission`, `DiagnosisCatalog`) vs hybrid (`AuditLog`).

---

### ADR-0003: Organization and Branch Model
- **File:** `docs/adr/0003-organization-branch-model.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — perlu mengunci aturan baca/tulis lintas cabang, gudang pusat, dan konteks multi-tab)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (membedakan kepemilikan tenant vs lokasi fisik/operasional).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menyoroti konflik inti domain veteriner: **rekam pasien harus kontinu lintas cabang dalam satu grup klinik**, sementara **transaksi klinis aktif, stok gudang, dan kasir harus terisolasi per cabang**.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** `Organization` sebagai tenant & billing boundary; `Branch` sebagai operational scope; pengguna memiliki `Membership` ke organisasi dan grant `Branch` secara terpisah.
- **Evaluasi:** Model ini sangat tepat untuk melayani klinik 1 cabang (punya 1 branch default secara transparan) sekaligus grup RS hewan multi-cabang. Namun **4 aturan operasional kunci belum diputuskan**:
  1. Matriks **baca vs tulis lintas cabang** (mis. dokter di Cabang A membaca riwayat medis pasien dari Cabang B vs membaca invoice/stok Cabang B).
  2. Semantik **`MembershipBranch` kosong** (wajib *fail-closed*, dan bagaimana mekanisme akses *Organization Owner* saat cabang baru dibuat).
  3. Akses & tanggung jawab atas **`Warehouse` tingkat organisasi (`branchId = null`)** (gudang pusat distribusi).
  4. Posisi **`Department`** di bawah `Branch` dan pencegahan *cross-branch mismatch* di browser multi-tab (`AR-36`).

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Organization = Tenant, Branch = Operational Scope + Matriks Org-Read / Branch-Write Eksplisit *(Direkomendasikan)*** | Mendukung kontinuitas riwayat medis pasien lintas cabang; laporan konsolidasi grup mudah; tetap aman untuk operasi per cabang. | Memerlukan disiplin pemisahan aturan *org-wide* vs *branch-scoped* pada setiap endpoint dan UI multi-tab switcher. |
| **B. Setiap Branch Menjadi Tenant Terpisah** | Query dan isolasi cabang sangat sederhana. | Menghancurkan kontinuitas rekam medis pasien antar cabang dan mempersulit transfer stok, katalog produk bersama, serta laporan grup. |
| **C. Hierarki Multi-Level Penuh (`Holding → Legal Entity → Region → Branch → Department`) Sejak MVP** | Mengakomodasi grup korporasi dengan banyak PT/NPWP terpisah dalam satu dashboard. | Kompleksitas skema, pajak, dan otorisasi terlalu berat untuk MVP; legal entity terpisah tetap dapat dimodelkan sebagai `Organization` terpisah di fase awal. |

#### 5. Dampak Keamanan
- Risiko kebocoran data finansial/kas antar cabang jika `branchId` tidak divalidasi ketat terhadap `MembershipBranch`.
- Risiko integritas lintas cabang di DB (mis. `Admission` di Cabang A menggunakan `Bed` dari `Ward` Cabang B, atau `Dispensing` Cabang A memotong stok `Warehouse` Cabang B).
- Risiko salah cabang pada klien web jika Org/Branch switcher memakai cookie global alih-alih konteks URL/per-tab (`AR-36`).

#### 6. Dampak Skalabilitas
- Indeks komposit `(organizationId, branchId, ...)` pada tabel operasional menjaga query harian per cabang tetap cepat bahkan pada organisasi dengan puluhan cabang.
- Laporan konsolidasi seluruh cabang harus dibatasi rentang tanggal dan memakai proyeksi baca teroptimasi (`AR-05`).

#### 7. Kompleksitas Operasional
- **Sedang:** Untuk tenant 1 cabang, onboarding otomatis membuat 1 `Branch` default agar pengguna petshop kecil tidak terbebani pilihan cabang, sementara tenant multi-cabang memakai switcher berbasis URL.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `ADR-0008`.
- **Modul:** `Platform Core`, `Scheduling`, `Clinical`, `Pharmacy`, `Hospital`, `Surgery`, `Inventory`, `Procurement`, `Retail`, `Finance`, `Reporting`.

#### 9. Konflik dengan ADR Lain
- **`ADR-0008` (Authorization):** `ADR-0003` memisahkan `MembershipBranch` dari `MembershipRole`, yang bentrok bila grup multi-cabang membutuhkan **role berbeda di cabang berbeda** (`OQ-05`).
- **`ADR-0004` (Inventory):** `Warehouse.branchId` nullable memungkinkan gudang pusat lintas cabang — perlu aturan siapa yang boleh mengoperasikannya.
- **`ADR-0009` (REST API):** `X-Branch-Id` disebut opsional untuk resource org-wide, tetapi belum ada aturan penolakan bila `X-Branch-Id` bertentangan dengan `branchId` milik resource target.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Konsep dasar tepat, namun tanpa matriks akses lintas cabang dan semantik `MembershipBranch` kosong, implementasi otorisasi akan ambigu dan rawan celah.
- **Konsekuensi:** Memberi kejelasan penuh bagi Phase 3 (skema & FK branch) dan Phase 5 (URL-scoped branch switcher).
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Konfirmasi matriks **baca lintas cabang**: apakah klinisi berizin di Cabang A boleh membaca riwayat klinis pasien (`Encounter`, `Vaccination`, `Prescription`, `Allergy`) dari Cabang B dalam organisasi yang sama, sementara `Invoice`, `CashSession`, `StockBalance` cabang lain tetap terkunci ke cabang yang di-grant (`OQ-06`).
  2. Tetapkan `MembershipBranch` kosong = **fail-closed (0 akses cabang)**, dengan mekanisme eksplisit `branchScopeMode: EXPLICIT | ALL_BRANCHES` untuk `Organization Owner/Admin`.
  3. Tetapkan aturan akses `Warehouse` org-level (`branchId = null`) dan konteks branch berbasis URL di frontend.

---

### ADR-0004: Inventory Movement Ledger
- **File:** `docs/adr/0004-inventory-ledger.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — harus menghilangkan ambiguitas "asynchronously" dan mengunci invariansi konkurensi `BLOCKER`: `AR-13`, `AR-14`, `AR-24`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (menjaga kuantitas stok teraudit lintas cabang, gudang, batch, dan penyesuaian).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menyebutkan ancaman nyata: *race condition* pada kasir POS & dispensing farmasi bersamaan, pelacakan kedaluwarsa batch (FEFO), serta kebutuhan rekonsiliasi opname (*stocktake*) dan transfer antar-cabang.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** `StockMovement` immutable sebagai sumber kebenaran; `StockBalance` sebagai proyeksi yang diperbarui *"transactionally or asynchronously with reconciliation"*; koreksi memakai compensating movement.
- **Evaluasi:** Prinsip movement-ledger **sangat tepat**, tetapi frasa ***"or asynchronously"*** **berbahaya dan bertentangan dengan `02-PRISMA-SCHEMA.md` §5**! Jika saldo stok diperbarui secara asinkron, dua kasir atau dua transaksi dispensing bersamaan akan membaca saldo basi (*stale projection*) dan menyebabkan oversell/over-dispensing obat. Selain itu, ADR ini belum menetapkan *deterministic lock ordering*, solusi `NULL` batch PostgreSQL pada `StockBalance`, proteksi DB append-only pada `stock_movements`, dan pemisahan keputusan reservasi/costing ke `ADR-0016`.

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Append-Only `StockMovement` + Synchronous Transactional `StockBalance` Projection + Deterministic Row Locking *(Direkomendasikan)*** | Konsistensi kuat (*strong consistency*) mencegah oversell & over-dispensing; jejak audit 100% utuh; saldo tetap bisa di-rebuild/rekonsiliasi penuh dari ledger. | Sedikit kontensi lock pada SKU yang sangat panas (*hot SKU*) saat ribuan transaksi paralel per detik — namun sangat memadai untuk skala klinik/petshop dengan pengurutan lock deterministik. |
| **B. Append-Only `StockMovement` + Asynchronous Eventual `StockBalance` Projection** | Throughput tulis ledger sangat tinggi tanpa lock saldo. | **Tidak aman untuk POS & Farmasi:** memungkinkan saldo menjadi negatif/oversell akibat *stale read*; kompleksitas kompensasi kegagalan tinggi. |
| **C. Mutable `StockBalance` Tanpa Movement Ledger** | Implementasi paling sederhana. | Gagal total dalam audit, investigasi selisih opname, pelacakan kedaluwarsa batch, dan rekonsiliasi keuangan/farmasi. |

#### 5. Dampak Keamanan
- Tabel `stock_movements` wajib dilindungi **append-only di level DB role** (`REVOKE UPDATE, DELETE`) untuk mencegah manipulasi kehilangan obat/barang (*internal theft/shrinkage*).
- Wajib memvalidasi `organizationId`, `warehouseId` (kesesuaian cabang), dan `idempotencyKey` agar retry tidak memotong stok dua kali.

#### 6. Dampak Skalabilitas
- `StockBalance` memungkinkan pembacaan stok saat ini dalam waktu $O(1)$ tanpa menjumlahkan jutaan baris `StockMovement`.
- Tabel `stock_movements` akan menjadi salah satu tabel terbesar — memerlukan indeks `(organizationId, warehouseId, productVariantId, occurredAt)` dan kesiapan partisi/snapshot periodik di skala enterprise.

#### 7. Kompleksitas Operasional
- **Sedang:** Memerlukan job rekonsiliasi periodik (memverifikasi `SUM(stock_movements.quantity_delta) == stock_balances.quantity_on_hand`), serta penanganan deadlock retry dan *rebuild projection tooling*.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md`, kandidat `ADR-0012`, `ADR-0015`, `ADR-0016`.
- **Modul:** `Inventory`, `Pharmacy` (Dispensing & Ward Consumption), `Retail` (POS & Ecommerce), `Procurement` (GoodsReceipt & SupplierReturn), `Hospital` / `Surgery` (Consumables), `Finance` (valuasi/HPP mendatang).

#### 9. Konflik dengan ADR Lain
- **Konflik Internal Dokumen:** *"transactionally or asynchronously"* bertentangan dengan pola transaksi sinkron pada `02-PRISMA-SCHEMA.md` §5.
- **`ADR-0001` (Modular Monolith):** Membutuhkan `TransactionContext` agar `Pharmacy`/`Retail`/`Procurement` dapat memanggil `InventoryService.postMovement()` di dalam transaksi ACID yang sama.
- **`ADR-0010` (Background Jobs):** Perlu tegas membedakan bahwa pembaruan `StockBalance` bersifat **sinkron-transaksional**, sementara notifikasi `stock.low`/`stock.expiring` dan rekonsiliasi audit bersifat **asinkron**.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Harus menghilangkan opsi pembaruan saldo asinkron dan mengunci perlindungan konkurensi serta keunikan NULL batch.
- **Konsekuensi:** Menjamin akurasi stok real-time di POS & Farmasi; keputusan reservasi (`quantityReserved`), transfer *in-transit*, kebijakan stok negatif, dan valuasi/costing dipecah bersih ke kandidat `ADR-0016`.
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Mengunci pembaruan `StockBalance` sebagai **wajib sinkron-transaksional** (menghapus *"or asynchronously"*).
  2. Menambahkan kewajiban *deterministic lock ordering*, null-safe unique constraint `StockBalance` (PG 15+ `UNIQUE NULLS NOT DISTINCT` / partial unique indexes), unique constraint `ProductBatch`, dan proteksi DB append-only `stock_movements`.
  3. Menetapkan batasan ruang lingkup bahwa `StockReservation`, transfer *in-transit*, kebijakan stok negatif, dan metode costing ditangani secara terpisah di kandidat `ADR-0016` (dan tidak mengaktifkan `quantityReserved` sebelum `ADR-0016` disetujui).

---

### ADR-0005: Medical Record Immutability
- **File:** `docs/adr/0005-medical-record-immutability.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan + Wajib Validasi Dokter Hewan** — `AR-11`, `AR-17`/`AR-20`, `TR-06`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (bagaimana rekam klinis final dikoreksi sambil menjaga jejak audit).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menguraikan risiko medico-legal, konflik autosave draf bersamaan, pembekuan sub-rekam klinis & lampiran medis, maupun peran revisi/review antar tenaga medis (perawat/asisten vs dokter penanggung jawab).

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Draft dapat diedit sebelum finalisasi; setelah finalisasi menjadi immutable; koreksi memakai *amendment/addendum* dengan penulis, timestamp, alasan, dan tautan ke rekam asli; divalidasi praktisi veteriner & aturan lokal.
- **Evaluasi:** Prinsipnya **sangat kuat dan tepat**, tetapi masih terlalu tinggi untuk dijadikan spesifikasi implementasi karena 4 hal krusial belum ditetapkan:
  1. **Freeze boundary:** Tabel anak mana saja (`Observation`, `EncounterDiagnosis`, `Treatment`/`ProcedureExecution`, `FileAsset` lampiran, `Prescription`) yang ikut terkunci total saat `Encounter` berstatus `FINALIZED`?
  2. **Model `MedicalAmendment`:** Belum didefinisikan sama sekali di `schema.prisma` (membuat skema gagal kompilasi!) — apakah berbentuk addendum teks saja, koreksi terstruktur per field/bagian, atau keduanya?
  3. **Transisi `PENDING_REVIEW` dan `VOIDED`:** Kapan `PENDING_REVIEW` dipakai, dan apakah `VOIDED` dilarang pasca-`FINALIZED` (atau diizinkan khusus kasus *wrong-patient entry* dengan alasan wajib & rekam tetap tersimpan)?
  4. **Optimistic locking (`version`):** Diperlukan agar autosave SOAP Editor tidak menimpa revisi rekan kerja atau status finalisasi (`TR-11`).

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Immutable Finalized Aggregate + Append-Only `MedicalAmendment` (Addendum + Structured Patch/Target Reference) *(Direkomendasikan — Menunggu Validasi Dokter Hewan)*** | Rekam asli 100% utuh; koreksi mudah dibaca kronologis berdampingan dengan catatan asli di UI; skema relasional sederhana dan cepat di-query. | Memerlukan logika UI & API yang selalu menampilkan catatan final + seluruh amandemen secara jelas agar dokter tidak membaca versi lama tanpa melihat koreksi. |
| **B. Full Versioned Document Snapshot (Immutable Revision Table per Finalisasi)** | Setiap revisi memiliki snapshot utuh yang mudah dicetak/diekspor per versi. | Duplikasi data besar jika seluruh sub-rekam (`Observation`, `Diagnosis`, `Treatment`) ikut diduplikasi setiap kali koreksi kecil; query analitik lebih rumit. |
| **C. Mutable Record + Diff Audit Log** | Implementasi UI paling mudah. | **Tidak direkomendasikan:** lemah secara pembuktian klinis/legal karena baris utama telah berubah dan mudah menimbulkan salah tafsir riwayat medis. |

#### 5. Dampak Keamanan
- Hanya pengguna dengan izin klinis terverifikasi (`attending/qualified veterinarian` sesuai aturan klinik yang divalidasi dokter hewan) yang boleh mengeksekusi `POST /encounters/:id/finalize`.
- `MedicalAmendment` wajib append-only (tidak boleh diedit/dihapus) dan selalu mencatat `authorUserId`, `createdAt`, `reason`, serta `targetSection`/`targetRecordId`.
- `FileAsset` yang tertaut ke `Encounter` final harus terkunci dari penghapusan (`ADR-0007`).

#### 6. Dampak Skalabilitas
- Rendah beban ekstra; `MedicalAmendment` bervolume relatif kecil dibanding observasi/monitoring dan selalu di-query berdasarkan `(organizationId, encounterId, createdAt)`.

#### 7. Kompleksitas Operasional
- **Sedang:** Memerlukan edukasi UX yang jelas bagi dokter hewan (perbedaan *Save Draft*, *Finalize & Sign*, dan *Add Amendment*), serta konfirmasi alur kerja bersama praktisi veteriner sebelum produksi.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md` (§10), `04-UI-UX-WIREFRAMES.md` (§6), `OPEN_QUESTIONS.md` (`OQ-15`, `OQ-16`).
- **Modul:** `Clinical`, `Pharmacy` (Prescription link), `Hospital` / `Surgery` (catatan bedah/anestesi/discharge), `FileStorage`, `Governance` (Audit & Retention), `Customer Portal`.

#### 9. Konflik dengan ADR Lain
- **`ADR-0007` (Object Storage):** Kebijakan *lifecycle/deletion* objek R2 tidak boleh menghapus lampiran yang terikat pada rekam medis final.
- **Kandidat `ADR-0014` (SaaS Entitlements):** Saat langganan organisasi berakhir/downgrade, rekam medis final tetap harus memiliki kebijakan akses baca/ekspor (bukan dihapus atau diblokir permanen).
- **Kandidat `ADR-0017` (Privacy/Retention):** Permintaan penghapusan data pribadi pelanggan tidak boleh otomatis menghapus rekam medis final yang masih dalam masa retensi klinis/hukum.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Tidak dapat di-`ACCEPT` sebelum *freeze boundary*, struktur `MedicalAmendment`, aturan `VOIDED`/`PENDING_REVIEW`, dan validasi praktisi veteriner (`OQ-15`, `OQ-16`) ditetapkan.
- **Konsekuensi:** Menutup error kompilasi `schema.prisma` (`AR-11`) dan menghilangkan risiko legal-klinis (`TR-06`).
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda (+ Validasi Dokter Hewan) Sebelum Revisi ADR:**
  1. Tetapkan **freeze boundary**: saat `Encounter` di-`FINALIZED`, header SOAP, `Observation`, `EncounterDiagnosis`, `ProcedureExecution`, dan lampiran `FileAsset` ikut terkunci read-only (hanya dapat dikoreksi/ditambah melalui `MedicalAmendment`).
  2. Tetapkan aturan **`VOIDED`**: hanya diizinkan pada status draft/pre-finalization; bila terjadi kesalahan input pasca-finalisasi (mis. salah pasien), gunakan status/tanda amandemen *entered-in-error* berjejak (validasi bersama dokter hewan).
  3. Tambahkan `finalizedByUserId`, `attendingUserId`, `attestation`, `version` (optimistic locking), dan daftar tipe dokumen klinis lain yang mengikuti kebijakan immutability (Surgery Note, Anesthesia Record, Discharge Summary, Vaccination).

---

### ADR-0006: Financial Posting and Reversal
- **File:** `docs/adr/0006-financial-posting.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — perlu menyelesaikan konflik MVP Sub-Ledger vs General Ledger & melengkapi model reversal/webhook: `AR-25`, `AR-27`, `TR-13`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (menjaga jejak audit untuk invoice, pembayaran, refund, dan posting akuntansi).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menguraikan masalah pajak campuran barang/jasa, *split payment*, *partial refund*, *double-billing*, rekonsiliasi shift kasir, dan konflik batas MVP vs General Ledger.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Lifecycle eksplisit + event keuangan immutable; koreksi via void/reversal/credit/refund tertaut ke dokumen asal; wajib `Decimal`, idempotency key, dan transaksi DB; full double-entry accounting dapat bertahap.
- **Evaluasi:** Prinsip dasarnya **sangat tepat**, tetapi ada **4 celah signifikan**:
  1. **Konflik dokumentasi batas GL:** `00-PROJECT-CONTEXT.md` §8 dan `ADR-0006` menyatakan full GL bukan target MVP, namun `01-DATA-ARCHITECTURE.md` §6.5 & `02-PRISMA-SCHEMA.md` §5 memasukkan posting `JournalEntry` seimbang dalam alur payment callback. Batas ini harus dikunci tegas.
  2. `schema.prisma` belum memiliki `Refund`, `CreditNote`, `CashSession`, `CashMovement`, `Sale`, `TaxRate`, `ExchangeRate`, maupun `PaymentWebhookEvent` (`AR-25`).
  3. Belum mencakup proteksi *anti-double-billing* atas `InvoiceLine(sourceType, sourceId)`, invariant `SUM(allocations) <= payment.amount`, dan generator nomor invoice sekuensial yang aman konkurensi.
  4. Persyaratan pajak/faktur Indonesia (`OQ-24`) dan provider pembayaran (`OQ-11`) belum divalidasi.

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Immutable Operational Sub-Ledger di MVP (`Invoice`, `Payment`, `Allocation`, `Refund`, `CreditNote`, `CashSession`, `TaxRate`) + GL-Ready Outbox Events *(Direkomendasikan)*** | Sesuai non-goal MVP `00-PROJECT-CONTEXT.md` §8; jauh lebih cepat dirilis dan lebih mudah dipahami klinik/petshop; arsitektur event siap dihubungkan ke modul `JournalEntry` penuh atau integrasi akuntansi (mis. Jurnal/Accurate/Xero) di fase lanjutan. | Tidak menyediakan Neraca/Buku Besar akuntansi penuh di rilis pertama (hanya laporan pendapatan, piutang, kasir, dan pengeluaran operasional). |
| **B. Full Double-Entry General Ledger (`Account`, `JournalEntry`) Sejak MVP** | Akuntansi buku besar langsung terintegrasi dari hari pertama. | Kompleksitas besar (Chart of Accounts default per segmen/negara, period closing, COGS/HPP, validasi konsultan akuntansi); memperlambat MVP dan bertentangan dengan `00-PROJECT-CONTEXT.md` §8. |
| **C. Mutable Invoice & Payment (Edit/Delete Langsung)** | Sederhana di UI. | **Tidak dapat diterima:** menghancurkan jejak audit, rekonsiliasi kasir/bank, dan kepatuhan perpajakan. |

#### 5. Dampak Keamanan
- Harga, diskon, pajak, dan grand total **wajib dihitung ulang di server** (tidak pernah memercayai nilai dari browser).
- Webhook payment gateway wajib diverifikasi raw-body HMAC + unique `PaymentWebhookEvent` + rekonsiliasi `amount`, `currencyCode`, dan `merchantRef` (`SEC-14`).
- Void invoice, refund, dan penyesuaian selisih kasir wajib melalui RBAC ketat (dan opsional `ApprovalWorkflow` untuk nominal di atas batas tertentu) serta teraudit penuh.

#### 6. Dampak Skalabilitas
- Generator nomor invoice sekuensial per `(organizationId, branchId, periode)` menggunakan row lock ringan pada tabel `DocumentSequence` untuk mencegah tabrakan di jam sibuk tanpa mengunci seluruh tabel `invoices`.
- Penggunaan `Decimal(20,4)` di PostgreSQL dan string di JSON menjaga presisi finansial di seluruh mata uang (termasuk IDR bernilai besar dan mata uang desimal 2–4 digit).

#### 7. Kompleksitas Operasional
- **Sedang:** Memerlukan alur rekonsiliasi manual untuk webhook pembayaran yang gagal cocok (*reconciliation queue*), penutupan shift kasir (`CashSession`), dan ekspor laporan keuangan/pajak yang terverifikasi konsultan pajak.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md` (§14), `OPEN_QUESTIONS.md` (`OQ-09`, `OQ-11`, `OQ-24`).
- **Modul:** `Finance`, `Retail` (POS/Ecommerce), `Clinical`, `Pharmacy`, `Hospital`, `Surgery`, `Grooming/Boarding`, `Integration` (Payment Gateway), `Reporting`.

#### 9. Konflik dengan ADR Lain
- **Konflik Dokumentasi:** `02-PRISMA-SCHEMA.md` §5 langkah 6 (*"Post financial event/journal"*) perlu diselaraskan agar tidak mewajibkan `JournalEntry` di MVP jika Opsi A dipilih.
- **`ADR-0004` (Inventory):** Urutan *Invoice/Payment vs Dispensing* (`OQ-07`) serta dampak refund/void atas barang yang dikembalikan ke stok harus terkoordinasi ketat.
- **`ADR-0009` & `ADR-0010` / Kandidat `ADR-0013`:** Bergantung langsung pada `IdempotencyRecord`, `OutboxEvent`, dan `Decimal`-as-string JSON.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Batas MVP vs GL harus dikunci tegas dan cakupan model reversal/webhook/anti-double-billing wajib dinyatakan eksplisit.
- **Konsekuensi:** Menyelaraskan ekspektasi MVP dengan `00-PROJECT-CONTEXT.md` §8 sambil tetap menjaga jalur bersih menuju General Ledger atau integrasi akuntansi eksternal.
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Kunci keputusan **Opsi A (Immutable Operational Sub-Ledger di MVP + GL-ready Outbox events; Full Double-Entry GL ditunda ke pasca-MVP)** (`OQ-09`).
  2. Wajibkan entitas `Refund`, `CreditNote`, `CashSession`, `PaymentWebhookEvent`, `TaxRate`, `DocumentSequence`, serta proteksi anti-double-billing pada `InvoiceLine` dan constraint alokasi pembayaran.
  3. Tambahkan gerbang validasi konsultan pajak/akuntansi Indonesia (`OQ-24`) sebelum modul Finance/Tax dinyatakan production-ready.

---

### ADR-0007: Private Object Storage
- **File:** `docs/adr/0007-object-storage.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — perlu melengkapi desain `FileAsset`, keamanan upload, koordinasi DR, dan cek residensi data: `AR-31`, `SEC-16`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (penyimpanan lampiran pasien, resep, invoice, dan file unggahan).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menguraikan ancaman *stored XSS* (SVG/HTML), unggahan malware, file yatim (*orphan objects*), sinkronisasi dengan immutability rekam medis, serta kemungkinan syarat *data residency* Indonesia.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Private S3-compatible object storage dengan Cloudflare R2 sebagai target awal; metadata & kebijakan akses di PostgreSQL; akses melalui short-lived signed URL dengan otorisasi server-side.
- **Evaluasi:** Arsitektur **private S3-compatible + DB metadata + short-lived signed URL** adalah standar industri yang sangat tepat. Namun implementasinya masih menyisakan celah besar karena belum mendefinisikan model `FileAsset`, alur upload aman, pemindaian/validasi file, penguncian file medis final, koordinasi backup R2↔PostgreSQL, dan validasi *data residency* Cloudflare R2 (`OQ-25`).

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Private S3-Compatible Storage via Thin Storage Adapter (Target Awal Cloudflare R2; Siap Switch ke S3 Jakarta/GCS bila Residensi Wajib) + Tabel `FileAsset` + Direct Presigned Upload/Download *(Direkomendasikan)*** | Biaya egress R2 sangat efisien (0 egress fee); beban bandwidth tidak melewati NestJS; portabel via S3 SDK jika ahli hukum mensyaratkan region fisik Indonesia (mis. AWS `ap-southeast-3` / GCS `asia-southeast2`). | Memerlukan mekanisme konfirmasi upload + *orphan cleanup job* + pemindaian/validasi file asinkron; perlu verifikasi penempatan wilayah R2 terhadap regulasi lokal. |
| **B. AWS S3 Region Jakarta (`ap-southeast-3`) atau GCP Cloud Storage Jakarta (`asia-southeast2`) Sejak Hari Pertama** | Kepastian penuh *data residency* di Indonesia sejak awal; fitur KMS, object lock (WORM), dan antivirus pipeline matang. | Biaya egress & penyimpanan lebih tinggi dibanding R2. |
| **C. Backend Proxy Streaming (Semua Upload/Download Melalui NestJS)** | URL storage tidak pernah terekspos ke klien; validasi stream langsung di backend. | Membebani CPU, memori, dan bandwidth API server saat klinik mengunggah foto/PDF/hasil radiologi besar secara bersamaan. |
| **D. Menyimpan Binary File (`bytea`) di PostgreSQL** | Transaksi atomik & backup tunggal. | **Tidak direkomendasikan:** membengkakkan database, memperlambat PITR/backup, dan mahal secara penyimpanan. |

#### 5. Dampak Keamanan
- **Kritis (`SEC-16`):** Wajib menerapkan: (1) bucket 100% privat tanpa public access; (2) key non-prediktif ber-prefix `{organizationId}/{uuid}`; (3) validasi *magic bytes* MIME & batas ukuran; (4) larangan unggah HTML/SVG aktif atau paksa `Content-Disposition: attachment` di domain terisolasi; (5) karantina & pemindaian malware sebelum `status = READY`; (6) strip EXIF/GPS pada foto publik/portal; (7) TTL signed URL singkat (60–300 detik) + pencatatan *medical access audit* untuk dokumen klinis.

#### 6. Dampak Skalabilitas
- Direct-to-storage presigned PUT/GET memisahkan beban transfer binary dari NestJS, sehingga API server tetap responsif saat ratusan klinik mengunggah foto pasien, hasil lab PDF, dan foto grooming before/after.

#### 7. Kompleksitas Operasional
- **Sedang:** Membutuhkan lifecycle rule & BullMQ job pembersihan file *pending/orphan* (>24 jam tidak dikonfirmasi), pengaktifan **Object Versioning + delayed deletion** agar restore PITR PostgreSQL tidak menghasilkan tautan file rusak (`AR-42`), serta rotasi kredensial S3/R2.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md` (perlu penambahan endpoint `/files/*`), `04-UI-UX-WIREFRAMES.md` (`FileUploader`), `SECURITY_REVIEW.md`.
- **Modul:** `FileStorage` (perlu penetapan pemilik domain `AR-04`), `Patient` (foto & dokumen), `Clinical` (lampiran encounter, consent scan, hasil lab), `Grooming/Boarding` (foto before/after), `Finance` (PDF invoice), `Customer Portal`.

#### 9. Konflik dengan ADR Lain
- **`ADR-0005` (Medical Immutability):** Lampiran pada `Encounter` yang sudah `FINALIZED` tidak boleh dihapus atau ditimpa (harus ditandai `isLockedByFinalizedRecord`).
- **`ADR-0010` (Background Jobs):** Pemindaian malware & pembersihan *orphan object* bergantung pada BullMQ worker.
- **Kandidat `ADR-0017` (Privacy & Retention):** Akses download dokumen klinis memerlukan audit baca; pemilihan R2 vs S3 Jakarta bergantung hasil validasi *data residency* (`OQ-25`).

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Arah private S3-compatible tepat, tetapi tanpa spesifikasi `FileAsset`, kontrol keamanan upload, proteksi lampiran medis final, dan verifikasi residensi, risiko keamanannya terlalu tinggi (`HIGH`).
- **Konsekuensi:** Menambah tabel `FileAsset` di Phase 3, endpoint `/files/*` di Phase 4, dan *thin S3 adapter* sehingga bisa berpindah provider jika syarat *data residency* Indonesia mewajibkannya.
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Menambahkan desain `FileAsset`, alur 3 langkah (`upload-url → direct PUT → confirm`), prefix tenant `{orgId}/{uuid}`, dan seluruh kontrol keamanan upload (magic-byte, anti-SVG-XSS, quarantine/scan, TTL signed URL).
  2. Menambahkan syarat **Object Versioning + koordinasi backup dengan PostgreSQL PITR** serta penguncian penghapusan untuk lampiran medis final (`ADR-0005`).
  3. Menyatakan eksplisit bahwa Cloudflare R2 adalah target awal *dengan syarat lolos verifikasi data residency Indonesia* (`OQ-25`), dengan S3 Jakarta sebagai opsi fallback yang didukung oleh abstraksi S3 API.

---

### ADR-0008: RBAC and Scoped Authorization
- **File:** `docs/adr/0008-authorization.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — perlu menyelesaikan role per cabang, integrasi Entitlements, pipeline guard 8 tahap, anti-eskalasi, & isolasi Principal: `AR-08`, `AR-29`, `SEC-03`, `SEC-04`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (bagaimana role dan permission berlaku lintas platform, organisasi, cabang, dan resource).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menguraikan ancaman eskalasi privilese, bypass modul berbayar (entitlements), kebutuhan peran berbeda di cabang berbeda, serta pemisahan 3 kelas principal (`TENANT_STAFF`, `PORTAL_CUSTOMER`, `PLATFORM_ADMIN`).

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** RBAC (permission pada role) + explicit organization/branch/resource scope checks di backend; konteks diturunkan dari membership terautentikasi; *fail closed*.
- **Evaluasi:** Pilihan RBAC + scoped resource policy adalah keseimbangan terbaik antara kekuatan ekspresif dan kemudahan pengujian. Namun ADR ini perlu diperkuat pada 5 titik kritis:
  1. Keputusan apakah **`MembershipRole` mendukung cakupan per cabang** (mis. `branchId String?` pada penugasan role, `OQ-05`).
  2. Pembakuan **Global Default-Deny Guard Pipeline (8 gerbang)** termasuk evaluasi **`OrganizationEntitlement`** (`ADR-0014`) dan status revokasi sesi (`ADR-0011`).
  3. Aturan **anti-eskalasi peran** & imutabilitas `Role.isSystem`.
  4. Pemisahan tegas antara **Tenant Staff**, **Customer Portal**, dan **Platform Operator Break-Glass**.
  5. Standar respons **`404 RESOURCE_NOT_FOUND`** untuk ID di luar tenant (anti-enumerasi) + pencatatan `AuditLog (outcome: DENIED)`.

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. RBAC + Optional Branch-Scoped Role Assignment + Default-Deny 8-Stage Backend Guard Pipeline *(Direkomendasikan bila `OQ-05` = Ya)*** | Mendukung skenario nyata grup multi-cabang (mis. Branch Manager di Cabang A, Dokter tamu di Cabang B); tetap sederhana & 100% dapat diuji dengan unit/integration test di NestJS. | Skema `MembershipRole` sedikit lebih kaya (memiliki `branchId String?` dengan null-safe uniqueness) dan UI pengaturan staf sedikit lebih rinci. |
| **B. Org-Level RBAC Saja + `MembershipBranch` Terpisah *(Model `schema.prisma` saat ini)*** | Model data & evaluasi permission paling sederhana. | Tidak dapat membedakan peran pengguna di cabang berbeda; memaksa organisasi membuat akun/email berbeda untuk staf yang merangkap peran lintas cabang. |
| **C. External Policy Engine (OPA / SpiceDB / Zanzibar ReBAC)** | Sangat ekspresif untuk graf relasi kompleks. | Menambah layanan terpisah, latensi jaringan, dan kompleksitas sinkronisasi state/operasional yang berlebihan untuk tahap awal. |

#### 5. Dampak Keamanan
- **Kritis (`SEC-03`, `SEC-04`, `SEC-09`, `SEC-10`):** Default-deny guard mencegah endpoint baru tanpa dekorator izin terbuka secara tidak sengaja. Pencabutan `Membership` atau perubahan role harus segera berefek (tidak menunggu JWT panjang kedaluwarsa).

#### 6. Dampak Skalabilitas
- Evaluasi izin per request dapat di-cache singkat di Redis dengan kunci `org:{orgId}:authz:member:{membershipId}` dan diinvalidasi segera saat role/permission/branch-grant/entitlement diubah.

#### 7. Kompleksitas Operasional
- **Sedang:** Memerlukan seeding daftar `Permission` kanonis dan template `Role.isSystem` per `BusinessType` (Petshop, Klinik, RS Hewan) agar onboarding cepat tanpa admin harus menyusun ratusan permission manual.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `SECURITY_REVIEW.md`, `ADR-0003`, kandidat `ADR-0011`, `ADR-0014`, `ADR-0019`.
- **Modul:** **Seluruh modul** API & Frontend (sebagai referensi visibilitas UI).

#### 9. Konflik dengan ADR Lain
- **`ADR-0003` (Org & Branch):** Harus 100% sinkron soal `branchScopeMode` dan matriks baca lintas cabang.
- **Kandidat `ADR-0011` (Auth) & `ADR-0014` (Entitlements):** `ADR-0008` tidak lengkap tanpa mendefinisikan integrasinya dengan tipe principal (Staff/Customer/Platform) dan evaluasi entitlement modul.
- **`ADR-0009` (REST API):** Harus sinkron mengenai kapan mengembalikan `403 FORBIDDEN` vs `404 RESOURCE_NOT_FOUND`.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Tanpa mengunci default-deny guard pipeline, integrasi entitlements, anti-eskalasi, dan keputusan role per cabang, implementasi Slice 1 akan ambigu.
- **Konsekuensi:** Memberi fondasi keamanan yang seragam dan teruji untuk seluruh vertical slice (Slice 1–7).
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Putuskan **Opsi A (dukung role berbeda per cabang)** vs **Opsi B (role level organisasi saja)** (`OQ-05`).
  2. Wajibkan **Global Default-Deny 8-Stage Guard Pipeline** (mencakup cek Principal Type, Membership Active, Entitlement, Branch Scope, RBAC Permission, dan Resource Policy).
  3. Tambahkan aturan anti-eskalasi peran, imutabilitas `Role.isSystem`, cache invalidasi otorisasi, serta standar anti-enumerasi `404` + audit `DENIED`.

---

### ADR-0009: REST API Architecture
- **File:** `docs/adr/0009-rest-api.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(Perubahan Moderat — arah sangat kuat, perlu mengganti boilerplate & mengunci standar kontrak API konkret: `AR-33`, `AR-34`, `AR-35`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (interaksi frontend dan integrasi eksternal dengan backend).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menyoroti kebutuhan kontrak statis untuk klien web Next.js + integrator publik, keamanan input/validasi, konsistensi representasi angka finansial, dan ketahanan retry jaringan.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Versioned REST API `/api/v1`, validasi DTO di boundary, dokumentasi OpenAPI, logika domain di service (bukan controller), state transition eksplisit (mis. `POST /encounters/:id/finalize`), dan format error konsisten.
- **Evaluasi:** **Keputusan paling matang di antara 10 ADR.** Hanya perlu mengganti bagian boilerplate dengan klausul teknis konkret yang teridentifikasi di Phase 1 agar tidak ada ambiguitas antara `03-API-CONTRACT.md`, backend NestJS, dan frontend Next.js.

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. Versioned REST `/api/v1` + OpenAPI 3.x Codegen + Explicit State Action Endpoints *(Direkomendasikan)*** | Sederhana, mudah di-cache/rate-limit, sangat cocok untuk webhook/integrasi publik, pemetaan izin per endpoint jelas, OpenAPI menghasilkan TypeScript client aman untuk Next.js. | Membutuhkan disiplin kontrak DTO dan menghindari over-fetching/under-fetching melalui endpoint/DTO agregasi yang dirancang baik (mis. `/pets/:id/timeline`). |
| **B. GraphQL** | Query fleksibel untuk layar kompleks seperti Patient Profile dan Dashboard. | Memperumit otorisasi per field/tenant, rate-limiting/query-depth DoS, caching HTTP, idempotency write, dan integrasi webhook/eksternal. |
| **C. tRPC / Internal RPC** | End-to-end TypeScript sangat cepat untuk Next.js ↔ NestJS/Node. | Tidak sesuai sebagai kontrak publik untuk ekosistem integrasi pihak ketiga, mobile app mendatang, dan standar OpenAPI (`00-PROJECT-CONTEXT.md` Pillar 6). |

#### 5. Dampak Keamanan
- Wajib `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` mencegah *mass assignment* (`organizationId`, `price`, `status`).
- Wajib *allow-list* filter & sort (tidak pernah menerima objek Prisma `where` dari klien).
- Wajib batas ukuran payload JSON, rate limiting bertingkat, dan standar `404` anti-enumerasi lintas tenant (`SEC-15`).

#### 6. Dampak Skalabilitas
- Cursor pagination opaque dengan tie-breaker deterministik `(sortField, id)` mencegah masalah performa `OFFSET` besar dan duplikasi/skip baris pada data aktif.
- Endpoint stateless memudahkan load balancing & HTTP caching pada katalog referensi global.

#### 7. Kompleksitas Operasional
- **Rendah–Sedang:** Generate OpenAPI otomatis dari NestJS + pengecekan drift di CI menjaga dokumentasi dan TypeScript client Next.js tetap 100% sinkron.

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md` (Phase 4 & 7).
- **Modul:** Seluruh controller REST NestJS, Next.js API client layer, dan integrasi eksternal.

#### 9. Konflik dengan ADR Lain
- **Kandidat `ADR-0011` (Auth/Session):** `03-API-CONTRACT.md` §3 mencontohkan `Authorization: Bearer`, yang perlu diselaraskan bila browser Next.js menggunakan `HttpOnly Secure Cookie` + CSRF (`SEC-01`).
- **Kandidat `ADR-0013` (Idempotency & Outbox):** Daftar endpoint wajib `Idempotency-Key` dan perilaku *in-flight lock* harus merujuk `ADR-0013`.
- **`ADR-0003` & `ADR-0008`:** Aturan wajib vs opsional `X-Branch-Id` dan respons `403` vs `404` harus konsisten.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Arah REST `/api/v1` sangat tepat dan minim kontroversi, namun perlu mengganti boilerplate dan mengunci 5 konvensi kontrak sebelum Phase 4.
- **Konsekuensi:** Memberi kepastian penuh bagi sinkronisasi `03-API-CONTRACT.md` (Phase 4) dan codegen klien frontend (Phase 7).
- **Perubahan yang Diperlukan pada `docs/adr/0009-rest-api.md`:**
  1. Ganti seluruh bagian boilerplate dengan analisis spesifik.
  2. Tetapkan aturan global **serialisasi `Decimal` sebagai string JSON** (untuk seluruh field uang & kuantitas), **`ValidationPipe` strict whitelist**, **cursor pagination tie-breaker `(sortField, id)`**, **katalog sub-kode error `422` & `409 OPTIMISTIC_LOCK_CONFLICT`**, serta **aturan `X-Branch-Id` mismatch = fail closed**.
  3. Tambahkan kebijakan *breaking vs non-breaking changes*, header `Deprecation`/`Sunset`, dan OpenAPI drift check di CI.

---

### ADR-0010: Background Jobs and Event Processing
- **File:** `docs/adr/0010-background-processing.md`
- **Status Saat Ini:** `PROPOSED` (`Date: 2026-11-23`, `Decision makers: TBD`)
- **Rekomendasi:** **`REVISE`** *(**Perubahan Signifikan** — menyelesaikan konflik langsung Outbox wajib vs "consideration" & celah ketahanan operasional `BLOCKER`: `AR-32`, `AR-40`, `TR-05`, `TR-15`)*

#### 1. Verifikasi Konteks & Pernyataan Masalah
- **Konteks:** Tepat (pemrosesan reminder, notifikasi, ekspor, integrasi, dan pekerjaan asinkron secara andal).
- **Pernyataan Masalah:** **Belum memadai (boilerplate generik).** Tidak menyebutkan masalah *dual-write* antara commit PostgreSQL dan enqueue Redis, bahaya kehilangan job karena kebijakan eviction Redis, propagasi konteks tenant pada worker, dan risiko kebocoran data medis di payload event.

#### 2. Evaluasi Keputusan yang Diusulkan
- **Keputusan saat ini:** Redis + BullMQ awalnya, dengan handler idempoten, retry terbatas, visibilitas kegagalan, dan *"transactional-outbox consideration for events that must not be lost."*
- **Evaluasi:** Pilihan **Redis + BullMQ** sangat solid di ekosistem NestJS, **tetapi memiliki 1 konflik langsung dan 4 celah operasional kritis**:
  1. **Konflik Langsung:** `ADR-0010` menyebut transactional outbox hanya sebagai *"consideration"*, sedangkan `03-API-CONTRACT.md` §17 mewajibkan *"Outbox pattern for reliable domain events"* dan `02-PRISMA-SCHEMA.md` §5 sudah menyertakan penulisan outbox pada transaksi stok dan encounter!
  2. Tidak mensyaratkan konfigurasi Redis **`appendonly yes` (AOF) + `maxmemory-policy noeviction`** (jika Redis menggunakan LRU/eviction default, job BullMQ dapat hilang diam-diam saat memori penuh!).
  3. Tidak menetapkan **pemisahan proses/container Worker** dari API server dan pemisahan jalur antrean (*critical financial/outbox* vs *notifications* vs *bulk export/cleanup*).
  4. Tidak menetapkan propagasi & validasi ulang `(organizationId, branchId, correlationId)` di setiap job, proteksi DLQ/replay, serta larangan memuat catatan medis penuh di payload event/webhook umum.

#### 3. Alternatif Solusi & 4. Perbandingan Kelebihan/Kekurangan Teknis

| Alternatif | Kelebihan Teknis | Kekurangan Teknis |
|---|---|---|
| **A. PostgreSQL Transactional Outbox + Redis (`AOF` + `noeviction`) + BullMQ Worker Terpisah *(Direkomendasikan)*** | Menjamin *at-least-once delivery* bebas *dual-write bug*; Redis sekaligus melayani rate limiting, revocation cache, dan delayed/repeatable BullMQ jobs dengan throughput tinggi; pemisahan worker melindungi latensi API. | Mengelola 2 komponen penyimpanan state (PostgreSQL + Redis); memerlukan relay process dari `outbox_events` ke BullMQ serta monitoring *outbox lag* & DLQ. |
| **B. BullMQ Langsung Tanpa Transactional Outbox** | Lebih sedikit tabel & komponen relay. | **Berisiko tinggi untuk pembayaran/webhook/notifikasi klinis:** jika proses crash atau Redis bermasalah tepat setelah PostgreSQL commit, event hilang permanen tanpa jejak. |
| **C. PostgreSQL-Native Queue (`pg-boss` / `Graphile Worker`) Tanpa Redis untuk Queue** | 100% atomik di 1 database (outbox & queue menyatu); mengurangi ketergantungan Redis untuk reliabilitas job. | Menambah beban polling/vacuum pada PostgreSQL primer di skala tinggi; tetap membutuhkan Redis bila dipakai untuk rate limiting, cache otorisasi, dan revocation store. |
| **D. Message Broker Terdedikasi (RabbitMQ / Kafka / NATS)** | Fitur routing, replay, dan throughput ekstrem. | *Over-engineering* operasional untuk Modular Monolith tahap awal. |

#### 5. Dampak Keamanan
- Setiap job wajib menyertakan `organizationId`, `correlationId`, dan (bila relevan) `branchId`; worker wajib memvalidasi ulang kepemilikan tenant dan menjalankan query dalam konteks tenant (`SET LOCAL` bila RLS aktif di `ADR-0002`).
- Payload job/event **dilarang** berisi catatan SOAP penuh, kredensial mentah, atau token; gunakan referensi minimal (`resourceId`) sesuai `03-API-CONTRACT.md` §16.
- Worker outbound webhook wajib melewati filter SSRF (`SEC-14`).

#### 6. Dampak Skalabilitas
- Pemisahan jalur antrean (*queues* `critical`, `default`, `bulk`) dengan concurrency terukur mencegah ekspor PDF/laporan besar menunda pengiriman pengingat atau pemrosesan webhook pembayaran.
- Worker dapat diskalakan secara independen dari container API.

#### 7. Kompleksitas Operasional
- **Sedang:** Wajib memantau *outbox lag*, *queue depth*, *job failure rate*, dan *DLQ count*; wajib menyediakan mekanisme inspeksi dan *safe replay* untuk job yang masuk DLQ; wajib mengonfigurasi Redis persistence (`AOF`) & `noeviction` (atau memisahkan instance Redis untuk cache vs BullMQ).

#### 8. Modul & Dokumen yang Bergantung
- **Dokumen:** `02-PRISMA-SCHEMA.md` (§5), `03-API-CONTRACT.md` (§16–17), `IMPLEMENTATION-PLAN.md` (Phase 7), kandidat `ADR-0013`.
- **Modul:** `Notification`, `Integration` (inbound/outbound webhook), `Finance` (reconciliation, PDF invoice), `Inventory` (low-stock/expiry alerts & ledger reconciliation), `Scheduling` (reminders), `FileStorage` (malware scan & orphan cleanup).

#### 9. Konflik dengan ADR Lain
- **Konflik Langsung dengan `03-API-CONTRACT.md` §17 & `02-PRISMA-SCHEMA.md` §5:** Harus mengubah status Transactional Outbox dari *"consideration"* menjadi **wajib** (terkoordinasi dengan kandidat `ADR-0013`).
- **`ADR-0004` (Inventory):** Memperjelas bahwa pembaruan `StockBalance` **tidak** didelegasikan ke BullMQ (harus sinkron-transaksional), sedangkan alert `stock.low`/`stock.expiring` dan audit rekonsiliasi dijalankan via BullMQ.
- **`ADR-0002` (Multi-Tenant Isolation):** Worker harus mematuhi kontrak konteks tenant/RLS yang sama dengan HTTP API.

#### Alasan Rekomendasi, Konsekuensi & Perubahan yang Diperlukan
- **Alasan `REVISE`:** Mengandung konflik langsung mengenai kewajiban Outbox dan belum menutup celah kehilangan job (Redis eviction) serta isolasi tenant di worker.
- **Konsekuensi:** Menambah tabel `OutboxEvent` (terkoordinasi dengan `ADR-0013`) dan 1 proses Worker terpisah di Docker/CI Phase 7, sebagai imbalan atas keandalan event produksi.
- **Perubahan Signifikan yang Memerlukan Persetujuan Anda Sebelum Revisi ADR:**
  1. Mengubah Transactional Outbox dari *"consideration"* menjadi **wajib untuk seluruh domain event kritis** (`OQ-30`) — atau memilih **Opsi C (PostgreSQL-native queue)** jika Anda ingin menyederhanakan infrastruktur awal.
  2. Mewajibkan **proses Worker terpisah**, jalur antrean terprioritas, **Redis `AOF + noeviction`** (terpisah dari cache LRU), DLQ + alerting, dan propagasi konteks tenant di setiap job.
  3. Menambahkan aturan privasi larangan menyertakan konten klinis penuh dalam payload event/webhook umum.

---

## Ringkasan Keputusan Signifikan yang Menunggu Persetujuan Anda Sebelum File `docs/adr/` Dimodifikasi

Agar kami tidak membuat keputusan sepihak pada perubahan signifikan di `docs/adr/0001`–`0010` maupun mendraf ADR baru (`0011`+), mohon konfirmasi arahan Anda pada 7 poin inti berikut:

| # | ADR Terkait | Keputusan Signifikan yang Perlu Arahan Anda | Rekomendasi Staff Architect |
|---|---|---|---|
| 1 | `ADR-0002` | **PostgreSQL RLS:** Aktifkan RLS (`SET LOCAL` + `NOBYPASSRLS`) sejak fondasi Phase 7 (Opsi A), atau Composite FK + Prisma Extension dulu dan RLS di fase lanjut (Opsi B)? | **Opsi A** (RLS + Composite FK sejak awal) |
| 2 | `ADR-0003` & `ADR-0008` | **Model Branch & Role:** (a) Dukung role berbeda per cabang (Opsi A) atau role org-level saja (Opsi B)? (b) Bolehkan klinisi membaca riwayat medis pasien lintas cabang dalam 1 org sambil mengunci tulis/finance/stok per cabang? | **(a) Opsi A** (siap multi-cabang enterprise); **(b) Ya** (org-read klinis, branch-write operasional) |
| 3 | `ADR-0004` | **Proyeksi Saldo Stok:** Kunci pembaruan `StockBalance` sebagai **wajib sinkron-transaksional** (hapus opsi *"or asynchronously"*) dan pisahkan reservasi/costing/stok negatif ke kandidat `ADR-0016`? | **Ya, wajib sinkron-transaksional** |
| 4 | `ADR-0005` | **Immutability Klinis:** Kunci *freeze boundary* mencakup seluruh sub-rekam & lampiran `Encounter` saat `FINALIZED`, dan tahan persetujuan final `ACCEPTED` hingga validasi dokter hewan atas `OQ-15`/`OQ-16`? | **Ya** (tetap `PROPOSED` hingga validasi klinis selesai) |
| 5 | `ADR-0006` | **Batas MVP Finance:** Kunci MVP = **Immutable Operational Sub-Ledger + GL-ready Outbox events** (Full Double-Entry GL ditunda ke pasca-MVP sesuai `00-PROJECT-CONTEXT.md` §8)? | **Ya (Opsi A)** |
| 6 | `ADR-0007` | **Private Object Storage:** Tetap gunakan **Cloudflare R2** sebagai target awal melalui *thin S3 adapter* (dengan gerbang cek *data residency* Indonesia `OQ-25` & fallback S3 Jakarta bila wajib)? | **Ya (Opsi A)** |
| 7 | `ADR-0010` (+ `0011`–`0014`) | **Event Processing & ADR Baru:** (a) Wajibkan **PostgreSQL Transactional Outbox + Redis (`noeviction`) + BullMQ Worker terpisah** (Opsi A) atau PostgreSQL-native queue (Opsi C)? (b) Apakah Anda menyetujui kami merevisi teks `docs/adr/0001`–`0010` (tetap `PROPOSED`) sekaligus mendraf 4 kandidat ADR `BLOCKER` baru (`ADR-0011` Auth/Platform-Admin, `ADR-0012` DB Constraints/Prisma, `ADR-0013` Idempotency/Outbox, `ADR-0014` SaaS Entitlements) sebagai `PROPOSED`? | **(a) Opsi A**; **(b) Ya, revisi `0001`–`0010` & draf `0011`–`0014` sebagai `PROPOSED`** |
