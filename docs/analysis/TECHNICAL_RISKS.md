# PetCare OS — Technical Risk Register (Phase 1)

- **Fase:** Phase 1 — Deep Architecture Audit & Gap Analysis (Non-Implementation)
- **Tujuan:** Mendaftar seluruh risiko teknis, keamanan, integritas data, klinis, finansial, operasional, dan pengiriman proyek yang teridentifikasi selama Phase 0 & Phase 1 — lengkap dengan tingkat kemungkinan (*Likelihood*), dampak (*Impact*), prioritas, mitigasi, modul/dokumen terdampak, serta gerbang fase (*Phase Gate*).
- **Kepatuhan Guardrail:** Tidak ada kode, skema, migrasi, atau status ADR yang diubah. Seluruh risiko terkait protokol klinis veteriner, farmasi, pajak, dan privasi hukum ditandai eksplisit untuk validasi ahli kompeten.

---

## Ringkasan Register Risiko

| Prioritas | Jumlah Risiko | Fokus Utama |
|---|---:|---|
| **`BLOCKER`** | **8** | Isolasi multi-tenant, validitas skema, kontrak Farmasi↔Inventaris, konkurensi saldo stok, idempotency/outbox, immutability klinis, Auth/Platform-Admin, SaaS entitlements. |
| **`HIGH`** | **8** | Kopling modular monolith, double-booking/occupancy, optimistic lock SOAP, multi-tab salah cabang, batas Finance/pajak, SSRF/R2/PII, reliabilitas Redis/DR, risiko validasi ahli & scope creep. |
| **`MEDIUM`** | **2** | Performa indeks/reporting OLTP, serta hambatan adopsi lapangan (Offline POS, cetak termal/etiket, Grooming/Boarding). |
| **`LOW`** | **0** | *(Temuan `AR-43` local business date tercakup di mitigasi konfigurasi lokalisasi)* |
| **Total** | **18** | |

### Top-5 Executive Risk Watchlist (Perhatian Segera Sebelum Phase 2–3)
1. **`TR-01` (`BLOCKER`):** Kebocoran data medis/finansial lintas tenant karena 0 composite tenant FK + keputusan RLS/pooling belum tuntas.
2. **`TR-03` (`BLOCKER`):** Gagalnya pemotongan stok farmasi (atau salah varian dosis) akibat putusnya kontrak `PrescriptionItem(Product)` ↔ `Inventory(ProductVariant + Warehouse)`.
3. **`TR-04` (`BLOCKER`):** Korupsi saldo stok & PostgreSQL deadlock pada transaksi paralel karena `StockBalance` tanpa null-safe unique constraint dan tanpa *deterministic lock ordering*.
4. **`TR-05` (`BLOCKER`):** Pembayaran/dispensing ganda dan kehilangan event kritis akibat absennya `IdempotencyRecord`, `PaymentWebhookEvent`, dan `OutboxEvent`.
5. **`TR-06` (`BLOCKER`):** Pelanggaran integritas legal-klinis akibat *freeze boundary* finalisasi & `MedicalAmendment` belum terdefinisi dan belum divalidasi dokter hewan.

---

## Register Risiko Teknis Lengkap (`TR-01` s.d. `TR-18`)

### `TR-01` — Kebocoran Data Medis & Finansial Lintas Tenant
- **Kategori:** Multi-Tenancy & Security (`AR-06`, `AR-07`, `SEC-06`, `SEC-07`)
- **Permasalahan / Skenario Kegagalan:** Tidak ada satu pun tabel anak di `schema.prisma` yang memakai composite tenant-safe FK, 13 tabel anak tidak memiliki `organizationId`, dan strategi RLS vs connection pooler belum ditetapkan. Satu bug query atau salah konfigurasi session-level `SET` di PgBouncer dapat mengaitkan atau mengekspos data milik Org A ke Org B.
- **Dampak:** Bencana kepercayaan pelanggan, pelanggaran privasi data serius, dan penghentian operasional SaaS.
- **Likelihood / Impact:** Sedang / Katastrofik
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Putuskan strategi RLS + `SET LOCAL` di `ADR-0002` (Phase 2), wajibkan `organizationId` + composite tenant FK di seluruh tabel tenant-owned (`ADR-0012`, Phase 3), dan wajibkan automated cross-tenant test di setiap slice (Phase 8).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `docs/adr/0002`, seluruh modul tenant-owned.
- **Pemilik & Gerbang Fase:** Staff Architect + PO → **Wajib tuntas sebelum Phase 3 & Slice 1**.

### `TR-02` — Kegagalan Validasi & Migrasi Awal Database
- **Kategori:** Database & Tooling (`AR-11`, `AR-05`)
- **Permasalahan / Skenario Kegagalan:** `schema.prisma` gagal kompilasi (`Pet.membershipGrants` invalid, `MedicalAmendment` tidak ada, `datasource db` tanpa `url`) sementara versi Prisma (6 vs 7) dan PostgreSQL (PG 15+) belum dikunci.
- **Dampak:** Phase 3 dan Phase 7 terhenti sejak migrasi pertama; potensi penulisan ulang konfigurasi Prisma bila versi berubah di tengah jalan.
- **Likelihood / Impact:** Pasti (jika tidak diperbaiki) / Tinggi
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Kunci versi PostgreSQL (15+ disarankan) & Prisma di kandidat `ADR-0012` (Phase 2), lalu perbaiki seluruh error skema dan jalankan `prisma validate` terhadap clean PostgreSQL di Phase 3.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `02-PRISMA-SCHEMA.md`, `SCHEMA-COVERAGE.md`, modul `Patient`, `Clinical`.
- **Pemilik & Gerbang Fase:** Staff Architect → **Wajib tuntas di Phase 2–3**.

### `TR-03` — Gagalnya Pemotongan Stok Farmasi atau Salah Varian Dosis Obat
- **Kategori:** Clinical Safety & Inventory Integrity (`AR-21`, `DM-01`)
- **Permasalahan / Skenario Kegagalan:** `PrescriptionItem` menunjuk `Product` tanpa satuan, `Dispensing` tanpa `branchId`/`warehouseId`, dan `DispensingItem` tanpa `productVariantId`, sementara ledger stok bekerja pada `(warehouseId, productVariantId, batchId)`.
- **Dampak:** Sistem tidak bisa memotong stok secara akurat saat `Dispensing.confirm`, berisiko menimbulkan kesalahan varian kekuatan obat/dosis (keselamatan pasien) dan selisih stok farmasi.
- **Likelihood / Impact:** Tinggi / Kritis
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Selesaikan kontrak Farmasi ↔ Inventaris + `UnitOfMeasure` melalui kandidat `ADR-0015` bersama **dokter hewan & apoteker** (`OQ-21`–`OQ-23`) sebelum Phase 3/Slice 6.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, modul `Pharmacy`, `Inventory`, `Clinical`.
- **Pemilik & Gerbang Fase:** Staff Architect + Dokter Hewan + Apoteker → **Wajib tuntas sebelum Phase 3 / Slice 6**.

### `TR-04` — Korupsi Proyeksi Saldo Stok & Deadlock pada Transaksi Konkuren
- **Kategori:** Database Concurrency & Inventory (`AR-13`, `AR-14`, `AR-24`)
- **Permasalahan / Skenario Kegagalan:** `StockBalance` tidak memiliki unique constraint (serta rentan celah `NULL != NULL` untuk `batchId IS NULL`), `ProductBatch` tidak memiliki unique key, dan transaksi multi-item (`Sale.complete`, `Dispensing.confirm`) belum menerapkan *deterministic lock ordering* saat `SELECT ... FOR UPDATE`.
- **Dampak:** Baris saldo stok ganda (*phantom balances*), overselling/over-dispensing, dan kegagalan transaksi akibat PostgreSQL deadlock di jam sibuk kasir/farmasi.
- **Likelihood / Impact:** Tinggi / Kritis
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Terapkan PG 15+ `UNIQUE NULLS NOT DISTINCT` (atau pasangan partial unique index), unique constraint `ProductBatch`, sinkronisasi `StockBalance` dalam satu transaksi dengan `StockMovement`, *deterministic lock ordering* berdasarkan `(warehouseId, productVariantId, batchId)`, dan uji konkurensi paralel di Slice 5–6.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `02-PRISMA-SCHEMA.md`, `docs/adr/0004`, kandidat `ADR-0012`, `ADR-0016`, modul `Inventory`, `Pharmacy`, `Retail`.
- **Pemilik & Gerbang Fase:** Staff Architect → **Wajib tuntas di Phase 3 & teruji di Slice 5**.

### `TR-05` — Pembayaran Ganda, Transaksi Duplikat, & Kehilangan Domain Events
- **Kategori:** Financial Integrity & Reliability (`AR-25`, `AR-32`, `AR-40`, `SEC-14`)
- **Permasalahan / Skenario Kegagalan:** Tidak ada `IdempotencyRecord` (termasuk penguncian *in-flight* untuk retry simultan), tidak ada `PaymentWebhookEvent`, tidak ada unique `(provider, providerRef)` pada `Payment`, dan tidak ada `OutboxEvent` (konflik `ADR-0010` vs API §17).
- **Dampak:** Retry jaringan kasir/provider dapat mencatat pembayaran atau pemotongan stok dua kali; crash antara DB commit dan Redis enqueue menyebabkan invoice terbayar tidak pernah memicu notifikasi atau webhook keluar.
- **Likelihood / Impact:** Tinggi / Kritis
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Wajibkan `IdempotencyRecord`, `PaymentWebhookEvent`, dan `OutboxEvent` pada kandidat `ADR-0013` & revisi `ADR-0010` (Phase 2), terapkan raw-body HMAC verification, dan uji duplicate webhook serta retry paralel di Slice 4.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `03-API-CONTRACT.md`, `docs/adr/0006`, `0010`, kandidat `ADR-0013`, modul `Finance`, `Integration`, `Inventory`, `Pharmacy`.
- **Pemilik & Gerbang Fase:** Staff Architect → **Wajib tuntas di Phase 2–3 & teruji di Slice 4**.

### `TR-06` — Pelanggaran Integritas Legal-Klinis Rekam Medis Final
- **Kategori:** Clinical Safety & Governance (`AR-20`)
- **Permasalahan / Skenario Kegagalan:** `MedicalAmendment` belum dimodelkan, *freeze boundary* atas child tables (`Observation`, `EncounterDiagnosis`, `Treatment`, lampiran) setelah `Encounter.FINALIZED` belum ditentukan, semantik `VOIDED`/`PENDING_REVIEW` belum jelas, dan alur tanda tangan/attestation belum divalidasi dokter hewan.
- **Dampak:** Sub-rekam medis berisiko masih bisa diubah/dihapus diam-diam pasca-finalisasi, melemahkan akuntabilitas klinis dan nilai pembuktian medis.
- **Likelihood / Impact:** Sedang–Tinggi / Kritis
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Lengkapi revisi `ADR-0005` bersama dokter hewan (`OQ-15`, `OQ-16`), kunci seluruh sub-rekam & `FileAsset` terkait secara transaksional saat finalisasi, dan sediakan alur `MedicalAmendment` berjejak sebelum Slice 4.
- **Dokumen & Modul Terdampak:** `docs/adr/0005`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Clinical`, `FileStorage`.
- **Pemilik & Gerbang Fase:** Product Owner + Dokter Hewan + Staff Architect → **Wajib tuntas di Phase 2–3**.

### `TR-07` — Pembajakan Sesi, Pencabutan Akses Terlambat, & Penyalahgunaan Akses Platform Admin
- **Kategori:** Identity & Access Security (`AR-28`, `SEC-01`, `SEC-02`, `SEC-09`)
- **Permasalahan / Skenario Kegagalan:** Belum ada keputusan IdP/sesi/Cookie-vs-Bearer/MFA, belum ada mekanisme revokasi sesi instan untuk staf yang dinonaktifkan, dan belum ada sistem *break-glass* Platform Operator yang membatasi akses konten medis.
- **Dampak:** Pencurian sesi klinis via XSS, akses ilegal oleh mantan karyawan, atau akses tidak teraudit oleh operator internal.
- **Likelihood / Impact:** Sedang / Kritis
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Kunci keputusan Auth/Session/MFA/Platform-Admin di kandidat `ADR-0011` sebelum Phase 3 & Slice 1; wajibkan `HttpOnly Secure Cookie` + CSRF (atau pola BFF tervalidasi), revocation cache, dan JIT break-glass grant tanpa akses medis default.
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, kandidat `ADR-0011`, modul `Platform Core`.
- **Pemilik & Gerbang Fase:** Staff Architect + PO → **Wajib tuntas di Phase 2 (sebelum Slice 1)**.

### `TR-08` — Bypass Fitur Berbayar & Risiko Terkuncinya Rekam Medis Historis Saat Langganan Berakhir
- **Kategori:** SaaS Platform & Business Continuity (`AR-27`, `SEC-03`)
- **Permasalahan / Skenario Kegagalan:** Seluruh entitas `Plan`/`Subscription`/`OrganizationEntitlement` belum ada di skema, dan belum ada kebijakan saat langganan kedaluwarsa atau downgrade modul klinis.
- **Dampak:** Pelanggan paket kecil dapat memanggil API modul rumah sakit secara langsung; atau sebaliknya pemblokiran keras mengunci dokter hewan dari membaca riwayat pasien yang sedang dirawat.
- **Likelihood / Impact:** Tinggi / Tinggi
- **Prioritas:** `BLOCKER`
- **Rekomendasi Mitigasi:** Definisikan model entitlement backend guard & kebijakan *grace period + read-only/export* rekam medis/invoice historis di kandidat `ADR-0014` (`OQ-03`) sebelum Slice 1.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `00-PROJECT-CONTEXT.md`, `03-API-CONTRACT.md`, kandidat `ADR-0014`, modul `Platform Core`.
- **Pemilik & Gerbang Fase:** Product Owner + Staff Architect → **Wajib tuntas di Phase 2–3**.

### `TR-09` — Degradasi *Modular Monolith* & Kerusakan Atomisitas Transaksi Lintas Modul
- **Kategori:** System Architecture (`AR-02`, `AR-03`)
- **Permasalahan / Skenario Kegagalan:** Tanpa aturan boundary otomatis dan tanpa pola propagasi `Prisma.TransactionClient` antar facade modul, engineer akan menulis query lintas tabel secara langsung atau memecah transaksi atomik (mis. Dispensing + StockMovement) menjadi beberapa transaksi terpisah.
- **Dampak:** *Spaghetti coupling*, kesulitan perawatan/refactor di Slice 5–7, dan inkonsistensi data saat terjadi kegagalan parsial.
- **Likelihood / Impact:** Tinggi / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Tetapkan aturan ESLint/Nx boundaries, public facade pattern, dan `TransactionContext` (*Unit of Work*) pada revisi `ADR-0001` sebelum Phase 7.
- **Dokumen & Modul Terdampak:** `docs/adr/0001`, `IMPLEMENTATION-PLAN.md` (Phase 7), seluruh modul NestJS.
- **Pemilik & Gerbang Fase:** Staff Architect → **Wajib tuntas di Phase 2 & 7**.

### `TR-10` — *Double-Booking* Sumber Daya & *Double-Occupancy* Kandang Rawat Inap
- **Kategori:** Scheduling & Hospital Concurrency (`AR-13`, `AR-14`, `AR-19`, `AR-22`)
- **Permasalahan / Skenario Kegagalan:** Tanpa `AppointmentResource` + PostgreSQL exclusion constraint (`btree_gist`) dan tanpa partial unique index aktif pada `BedAssignment` (`bedId` dan `admissionId`), request bersamaan akan meloloskan dua booking pada dokter/ruang sama atau dua pasien di satu kandang.
- **Dampak:** Kekacauan operasional resepsionis/bangsal rawat inap dan risiko keselamatan pasien.
- **Likelihood / Impact:** Sedang–Tinggi / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Tambahkan raw SQL migration untuk `btree_gist` exclusion constraint & partial unique indexes di Phase 3 (`ADR-0012`) serta uji booking/assignment paralel di Slice 3 & 7.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, modul `Scheduling`, `Hospital`.
- **Pemilik & Gerbang Fase:** Staff Architect → **Wajib tuntas di Phase 3**.

### `TR-11` — Penimpaan Catatan Klinis Diam-Diam Saat Autosave SOAP Bersamaan
- **Kategori:** Clinical UX & Concurrency (`AR-14`, `AR-39`)
- **Permasalahan / Skenario Kegagalan:** `Encounter` tidak memiliki kolom `version` untuk optimistic locking. Jika perawat dan dokter (atau dua tab) membuka draft SOAP yang sama dan fitur autosave aktif, simpanan terakhir diam-diam menimpa perubahan sebelumnya atau menabrak proses finalisasi.
- **Dampak:** Hilangnya temuan klinis penting (*lost update*) tanpa disadari dokter hewan.
- **Likelihood / Impact:** Sedang–Tinggi / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Tambahkan `version` optimistic lock pada agregat stateful utama (`Encounter`, `Appointment`, `Invoice`, `Prescription`, `Admission`), kembalikan `409 OPTIMISTIC_LOCK_CONFLICT`, dan rancang UI pemulihan konflik draft di Phase 4–5.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, modul `Clinical`, Frontend Next.js.
- **Pemilik & Gerbang Fase:** Staff Architect + Frontend Lead → **Wajib tuntas di Phase 3–5**.

### `TR-12` — Kesalahan Cabang pada Operasi Multi-Tab & Ambiguitas Akses Lintas Cabang
- **Kategori:** Multi-Branch UX & Authorization (`AR-08`, `AR-09`, `AR-36`)
- **Permasalahan / Skenario Kegagalan:** Jika Org/Branch switcher menyimpan konteks di cookie global browser, staf multi-cabang yang membuka 2 tab berbeda akan menulis SOAP/invoice ke cabang yang salah; ditambah belum jelasnya aturan role per cabang dan akses baca lintas cabang.
- **Dampak:** Kesalahan dokumentasi medis, pencatatan stok di gudang cabang yang salah, dan kekacauan laporan cabang.
- **Likelihood / Impact:** Sedang / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Ikat konteks Org/Branch pada URL/state per tab, kirim header `X-Organization-Id`/`X-Branch-Id` sesuai tab aktif, validasi kecocokan `branchId` di server, dan kunci matriks izin lintas cabang pada `ADR-0003`/`ADR-0008`.
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, `03-API-CONTRACT.md`, `docs/adr/0003`, `0008`, Frontend & `Platform Core`.
- **Pemilik & Gerbang Fase:** Staff Architect + PO → **Wajib tuntas di Phase 2 & 5**.

### `TR-13` — *Double-Billing*, Kesalahan Pajak Indonesia, & Rework Akuntansi
- **Kategori:** Finance & Regulatory Compliance (`AR-25`, `AR-26`, `AR-27`)
- **Permasalahan / Skenario Kegagalan:** `InvoiceLine` polimorfik (`sourceType`/`sourceId`) tanpa proteksi anti-double-billing, tanpa pajak per baris, batas MVP Finance vs General Ledger masih ambigu, dan aturan PPN/faktur/nota kredit Indonesia belum divalidasi ahli pajak (`OQ-24`).
- **Dampak:** Pelanggan ditagih dua kali, selisih pajak/faktur yang menimbulkan risiko kepatuhan fiskal, atau rework besar saat menambahkan akuntansi lanjutan.
- **Likelihood / Impact:** Sedang–Tinggi / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Kunci batas MVP sub-ledger + hook GL pada revisi `ADR-0006`, tambahkan pajak baris & proteksi anti-double-billing di Phase 3, dan jadwalkan validasi konsultan pajak/akuntansi Indonesia sebelum Slice 4 produksi.
- **Dokumen & Modul Terdampak:** `docs/adr/0006`, `schema.prisma`, `01-DATA-ARCHITECTURE.md`, kandidat `ADR-0018`, modul `Finance`.
- **Pemilik & Gerbang Fase:** Product Owner + Konsultan Pajak + Staff Architect → **Wajib tuntas di Phase 2–3**.

### `TR-14` — Eksfiltrasi Internal via SSRF, Kompromi File Privat R2, & Kebocoran PII ke Log/Notifikasi
- **Kategori:** Application & Infrastructure Security (`AR-30`, `AR-31`, `AR-41`, `SEC-11`–`SEC-16`)
- **Permasalahan / Skenario Kegagalan:** Outbound `WebhookEndpoint` tanpa filter SSRF, unggahan R2 tanpa `FileAsset`/validasi magic-byte/malware/SVG-XSS, `IntegrationCredential` tanpa enkripsi envelope, dan konten medis/PII bocor ke debug log, `AuditLog.metadata`, atau pesan WhatsApp/SMS.
- **Dampak:** Kompromi infrastruktur server, kebocoran foto/rekam medis privat, atau serangan XSS pada staf klinik.
- **Likelihood / Impact:** Sedang / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Terapkan seluruh kontrol di `SECURITY_REVIEW.md` (`SEC-11`–`SEC-16`), lengkapi `ADR-0007` & kandidat `ADR-0017`, dan masukkan uji SSRF + malicious file upload ke Phase 8–9.
- **Dokumen & Modul Terdampak:** `docs/adr/0007`, `03-API-CONTRACT.md`, `SECURITY_REVIEW.md`, modul `FileStorage`, `Integration`, `Notification`, `Governance`.
- **Pemilik & Gerbang Fase:** Staff Architect / Security Lead → **Wajib tuntas di Phase 2–4 & teruji di Phase 8–9**.

### `TR-15` — Kehilangan Job Asinkron, Blind-Spot Operasional, & Kegagalan Pemulihan Bencana (DR)
- **Kategori:** Operational Resilience (`AR-40`, `AR-42`)
- **Permasalahan / Skenario Kegagalan:** Redis dengan kebijakan eviction default dapat menghapus job BullMQ diam-diam; tanpa OTel/alerting gangguan outbox/webhook tidak terlihat; tanpa RPO/RTO, PITR PostgreSQL, dan koordinasi R2 object versioning, insiden DB dapat menyebabkan kehilangan rekam medis atau file yatim/rusak pasca-restore.
- **Dampak:** Downtime operasional klinik/RS hewan, kehilangan bukti medis/pembayaran, dan waktu pemulihan tak terkendali.
- **Likelihood / Impact:** Sedang / Kritis
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Tetapkan Redis `AOF + noeviction`, worker terpisah + DLQ alerting (`ADR-0010`), definisikan RPO/RTO + PITR + R2 versioning + zero-downtime migration checklist sebelum Phase 7, dan wajibkan restore drill di Phase 9.
- **Dokumen & Modul Terdampak:** `docs/adr/0007`, `0010`, `IMPLEMENTATION-PLAN.md` (Phase 7 & 9), seluruh infrastruktur deployment.
- **Pemilik & Gerbang Fase:** Staff Architect + DevOps/Infra → **Wajib tuntas di Phase 2 & 7; uji di Phase 9**.

### `TR-16` — Scope Creep, Konflik Tata Kelola ADR, & Keterlambatan Validasi Ahli Domain
- **Kategori:** Delivery & Governance (`AR-01`, `AR-04`, `AR-20`, `AR-26`)
- **Permasalahan / Skenario Kegagalan:** 15 modul di UI Sidebar tanpa *MVP Scope Lock* resmi (`OQ-02`), 7 kapabilitas tanpa pemilik domain, konflik *"Locked"* vs `PROPOSED` ADR, serta ketergantungan pada review dokter hewan, apoteker, konsultan pajak, dan ahli hukum yang belum dijadwalkan.
- **Dampak:** Tim membangun fitur di luar MVP atau harus merombak ulang alur klinis/farmasi/pajak setelah kode terlanjur ditulis.
- **Likelihood / Impact:** Tinggi / Tinggi
- **Prioritas:** `HIGH`
- **Rekomendasi Mitigasi:** Kunci *MVP Scope* & *Decision Makers* di awal Phase 2, jalankan validasi ahli domain secara paralel sejak Phase 2 (bukan menunggu Phase 9), dan terapkan disiplin vertical slice satu per satu (`CLAUDE.md`).
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `IMPLEMENTATION-PLAN.md`, `OPEN_QUESTIONS.md`, `docs/adr/README.md`.
- **Pemilik & Gerbang Fase:** Product Owner → **Wajib tuntas di awal Phase 2**.

### `TR-17` — Degradasi Performa Query Utama & Kontensi OLTP vs Dashboard Multi-Cabang
- **Kategori:** Database & Scalability (`AR-05`, `AR-16`)
- **Permasalahan / Skenario Kegagalan:** Indeks reverse-lookup kunci hilang (`Membership(userId)`, `PaymentAllocation(invoiceId)`, `StockMovement` komposit, `pg_trgm` pencarian), sementara dashboard Owner multi-cabang dan `GET /pets/:id/timeline` melakukan agregasi berat langsung pada tabel OLTP.
- **Dampak:** Latensi login, checkout POS, dan pencarian pasien melambat drastis seiring pertumbuhan data transaksi multi-cabang.
- **Likelihood / Impact:** Sedang / Sedang–Tinggi
- **Prioritas:** `MEDIUM`
- **Rekomendasi Mitigasi:** Lengkapi seluruh indeks & `pg_trgm` di Phase 3, batasi query dashboard dengan date-range wajib + proyeksi/summary read model, dan lakukan load test di Phase 9.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, modul `Reporting`, `Patient`, `Finance`, `Inventory`.
- **Pemilik & Gerbang Fase:** Staff Architect → **Phase 3 & 9**.

### `TR-18` — Hambatan Adopsi Operasional Lapangan (Offline POS, Cetak Struk/Etiket, Grooming/Boarding)
- **Kategori:** Product & Field UX (`AR-26`, `AR-33`, `AR-38`, `AR-39`)
- **Permasalahan / Skenario Kegagalan:** Belum diputuskan apakah pilot membutuhkan Offline POS (`OQ-12`), belum ada rancangan pencetakan struk termal 58/80mm & etiket obat farmasi, dashboard Front Desk absen, dan Grooming/Boarding masih 0% di skema/API.
- **Dampak:** Produk secara teknis berjalan di server, tetapi sulit dipakai secara cepat di meja resepsionis, kasir petshop, dan loket farmasi klinik.
- **Likelihood / Impact:** Sedang / Sedang–Tinggi
- **Prioritas:** `MEDIUM`
- **Rekomendasi Mitigasi:** Kunci keputusan Offline POS (`ADR-0020`) dan prioritas Grooming/Boarding (`OQ-02`) di Phase 2, serta lengkapi spesifikasi cetak termal/etiket dan Front Desk UI di Phase 5.
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `04-UI-UX-WIREFRAMES.md`, kandidat `ADR-0020`, Frontend Next.js & modul `Retail`, `Pharmacy`, `Grooming/Boarding`.
- **Pemilik & Gerbang Fase:** Product Owner + UX/Frontend Lead → **Phase 2 & 5**.
