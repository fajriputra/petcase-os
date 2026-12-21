# PetCare OS — Context Summary

- **Fase:** Phase 0 — Context Ingestion (Non-Implementation Review)
- **Basis Dokumen:** PetCare OS Engineering Context Package `v1.1.0` (`generated_date: 2026-11-23`)
- **Status Dokumen:** Hasil analisis awal untuk review Product Owner / Tim Engineering sebelum memasuki Phase 1.
- **Catatan Tata Kelola:** Seluruh 10 ADR di `docs/adr/` masih berstatus `PROPOSED`. Tidak ada kode aplikasi, `schema.prisma`, migrasi database, maupun status ADR yang diubah dalam tahap ini.

---

## 1. Inventaris Sumber Kebenaran yang Ditelaah

Seluruh dokumen dalam paket konteks telah dibaca secara penuh:

| Kategori | File | Peran dalam Repositori |
|---|---|---|
| Tata Kelola & Handoff | `CLAUDE.md`, `README.md`, `MANIFEST.json`, `SESSION-HANDOFF.md`, `IMPLEMENTATION-PLAN.md` | Aturan engineering, tata kelola ADR, cakupan fase 0–9, dan status paket saat ini. |
| Konteks Produk | `00-PROJECT-CONTEXT.md` | Visi produk, pilar, segmen pasar, strategi modular, prinsip non-negotiable, non-goals, dan keputusan terbuka. |
| Arsitektur Data & Skema | `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `SCHEMA-COVERAGE.md` | Model tenancy, kepemilikan 14 domain, katalog entitas kanonis, draf awal Prisma schema, serta daftar gap model. |
| Kontrak API & UI/UX | `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | Konvensi REST `/api/v1`, katalog endpoint dan webhook, arsitektur informasi, role dashboards, dan komponen UI. |
| Keputusan Arsitektur | `docs/adr/README.md`, `docs/adr/0001` s.d. `0010` | Indeks, template, dan 10 proposal ADR awal (seluruhnya `PROPOSED`). |

---

## 2. Visi Produk, Target Pasar, dan Model Bisnis

### 2.1 Visi Produk
PetCare OS dirancang sebagai **sistem operasi digital terpadu (*unified digital operating system*)** berbasis SaaS modular untuk bisnis perawatan hewan dan penyedia layanan kesehatan veteriner — mencakup petshop, grooming/boarding, praktik dokter hewan, klinik hewan, rumah sakit hewan, hingga grup multi-cabang.

### 2.2 Target Pasar & Strategi Geografis
- **Fokus awal:** Indonesia-first, namun arsitektur disiapkan **global-ready** (mata uang ISO 4217, negara ISO 3166-1 alpha-2, locale BCP 47, zona waktu IANA, penyimpanan timestamp UTC `timestamptz`, dan konfigurasi pajak per negara).
- **Segmen pelanggan target:**
  1. **Small Petshop:** POS, produk, stok, pelanggan.
  2. **Petshop with Services:** ritel, grooming, boarding, booking.
  3. **Veterinary Practice:** janji temu, rekam pasien, encounter klinis.
  4. **Veterinary Clinic:** alur klinis, farmasi, tindakan/treatment, billing.
  5. **Animal Hospital:** bedah, rawat inap (*inpatient*), ICU, laboratorium, gawat darurat.
  6. **Multi-Branch Enterprise Groups:** identitas terpusat, kontinuitas riwayat pasien lintas cabang, operasi berbasis cabang, dan pelaporan konsolidasi.

### 2.3 Model Bisnis & Strategi Produk
- **Model Produk:** Satu platform SaaS modular dengan aktivasi fitur berbasis **subscription & feature entitlements** (`OrganizationEntitlement`).
- **Prinsip pengalaman per segmen:** Tenant hanya melihat dan menggunakan modul sesuai langganan dan konfigurasi bisnisnya. Petshop kecil tidak boleh dibebani alur rumah sakit; rumah sakit tidak boleh dipaksa beroperasi dengan struktur data ritel semata.
- **Strategi klien:** Responsive web terlebih dahulu (desktop/tablet untuk operasional klinis & kasir, mobile web untuk tugas cepat); aplikasi native iOS/Android ditunda sampai alur web tervalidasi.

### 2.4 Enam Pilar Produk & Ruang Lingkup Modul
1. **Platform Core:** tenant, organisasi, cabang, departemen, user, membership, role, permission, langganan, plan, entitlements, lokalisasi, dan audit.
2. **Pet Business:** customer, pet, retail, POS, ecommerce (phased), inventory, procurement, grooming, boarding, dan CRM.
3. **Veterinary Clinical:** appointment, queue, encounter, SOAP notes, diagnosis, observasi, treatment plan, prosedur, vaksinasi, resep (*prescription*), dispensing, administrasi obat, consent, amendment, rujukan, dan discharge.
4. **Hospital Operations:** admission, ward, room, bed/cage, penugasan bed, monitoring pasien, nursing notes, ronde dokter, handover, emergency, triage, ICU, laboratorium, radiologi, peralatan, dan blood bank (lanjutan).
5. **Business Operations:** finance, invoice, payment, refund, kasir (*cash session*), supplier, stok, laporan, staf, dan approval workflows.
6. **Ecosystem:** customer portal, notifikasi, otomasi, public APIs/webhooks, integrasi, dan AI-assisted administration.

### 2.5 Explicit Non-Goals pada Rilis Awal
Berdasarkan `00-PROJECT-CONTEXT.md` Bagian 8, fitur berikut secara eksplisit **tidak masuk** rilis awal:
- Diagnosis atau peresepan otonom oleh AI.
- Implementasi penuh PACS/DICOM.
- Integrasi langsung ke setiap perangkat laboratorium.
- Akuntansi *general ledger* penuh pada MVP pertama.
- Blood bank dan ICU lanjutan pada rilis komersial pertama.
- Aplikasi mobile native iOS/Android sebelum alur web responsif tervalidasi.

---

## 3. Baseline Teknologi & Batasan Arsitektur

> **Catatan Kritis:** Seluruh komponen stack di bawah ini tercantum sebagai *Locked decisions* di `00-PROJECT-CONTEXT.md` Bagian 5, **namun** `CLAUDE.md`, `README.md`, dan `docs/adr/` secara eksplisit menyatakan bahwa seluruh 10 ADR terkait masih berstatus **`PROPOSED`** sampai disetujui secara eksplisit oleh Product Owner/Tim.

| Lapisan | Baseline yang Diusulkan | Status ADR Terkait |
|---|---|---|
| Frontend | Next.js App Router + TypeScript (strict mode), responsive web first | Belum memiliki ADR khusus frontend |
| Backend | NestJS modular monolith dengan batas domain eksplisit | `ADR-0001` (`PROPOSED`) |
| Database | PostgreSQL (shared DB/schema untuk awal) + Prisma ORM | `ADR-0002` (`PROPOSED`) |
| Cache & Queue | Redis + BullMQ (+ pertimbangan transactional outbox) | `ADR-0010` (`PROPOSED`) |
| Object Storage | Private S3-compatible storage (target awal Cloudflare R2) + short-lived signed URL | `ADR-0007` (`PROPOSED`) |
| Kontrak API | REST `/api/v1`, JSON, OpenAPI 3.x dari DTO NestJS, cursor pagination, `Idempotency-Key` | `ADR-0009` (`PROPOSED`) |
| Otorisasi | RBAC + validasi scope Organization, Branch, dan Resource di backend | `ADR-0008` (`PROPOSED`) |
| Deployment | Docker; staged CI/CD | Belum memiliki ADR infrastruktur/deployment |

### Prinsip Engineering Non-Negotiable (`CLAUDE.md` & `00-PROJECT-CONTEXT.md`)
1. **Zero trust pada payload klien:** Jangan pernah memercayai `organizationId`, `branchId`, role, harga, total, permission, atau ownership dari browser tanpa validasi server-side.
2. **Fail-closed tenancy:** Konteks tenant diturunkan dari principal terautentikasi dan membership aktif yang terverifikasi; akses lintas-tenant harus ditolak tanpa membocorkan eksistensi resource.
3. **Immutability berjejak:** Rekam medis final dan catatan keuangan yang sudah diposting tidak boleh ditimpa/dihapus diam-diam — koreksi menggunakan *amendment* (klinis) atau *reversal/credit/void* (keuangan).
4. **Ledger-based inventory:** Perubahan stok wajib melalui catatan pergerakan (*StockMovement*) yang append-only; saldo stok (*StockBalance*) hanya merupakan proyeksi.
5. **Transaksi & Idempotency:** Operasi multi-langkah (stok, dispensing, pembayaran, posting keuangan, finalisasi encounter) wajib menggunakan transaksi database; callback/webhook pembayaran dan write kritis wajib idempoten.
6. **Presisi tipe data:** Gunakan `Decimal` (`numeric(20,4)` uang, `numeric(20,6)` kuantitas) — dilarang keras memakai floating point. Gunakan UUID untuk PK dan UTC `timestamptz` untuk timestamp.
7. **AI hanya bersifat asistif:** AI boleh membuat draf atau ringkasan, tetapi **tidak boleh** secara otonom mendiagnosis, meresepkan, menyetujui operasi, atau mengambil keputusan klinis.

---

## 4. Kebutuhan Multi-Tenancy & Akses Berbasis Branch

Model yang diusulkan (`01-DATA-ARCHITECTURE.md`, `ADR-0002`, `ADR-0003`, `ADR-0008`):

- **Hierarki:** `Platform` → `Organization` (batas isolasi tenant & billing) → `Branch` (lingkup operasional fisik/lokasi) → `Department`, `Warehouse`, `Ward/Room/Bed`, staf, operasional.
- **Identitas & Membership:**
  - `User` adalah identitas login. Satu `User` dapat tergabung ke lebih dari satu `Organization` melalui `Membership`.
  - Role ditetapkan pada `Membership` (bukan secara global ke `User`).
  - Akses cabang diberikan secara terpisah melalui `MembershipBranch`.
  - Operator platform harus memiliki kapabilitas terpisah yang teraudit dan *time-bound*, serta **tidak otomatis** membuka akses konten medis.
- **Kontinuitas Data Lintas Cabang vs Isolasi Lintas Organisasi:**
  - Dalam **satu organisasi**, identitas `Customer` dan `Pet` bersifat *organization-wide* agar riwayat pasien terjaga lintas cabang.
  - Antar **organisasi berbeda**, tidak ada data customer, pet, rekam medis, stok, invoice, atau staf yang dibagikan secara default.
  - Konsep *cross-organization patient passport* di masa depan wajib memakai persetujuan eksplisit pemilik (*owner consent*), *sharing grant* yang dapat dicabut, dan pengungkapan tingkat field (*field-level disclosure*).
- **Konteks Request API (`03-API-CONTRACT.md`):**
  - Header `X-Organization-Id` hanya berfungsi sebagai **pemilih** dari daftar membership yang sudah dimiliki principal terautentikasi; server wajib memverifikasi keanggotaan tersebut.
  - Header `X-Branch-Id` bersifat opsional untuk resource tingkat organisasi, tetapi wajib divalidasi oleh server setiap kali dikirim atau disyaratkan oleh endpoint.
  - UI menyembunyikan modul/cabang yang tidak diizinkan, namun **visibilitas UI bukan batas otorisasi**.

---

## 5. Ringkasan Kebutuhan Klinis, Inventaris, Keuangan, dan Audit

### 5.1 Kebutuhan Klinis & Keselamatan Pasien
- **Model Medis:** `Pet/Patient` → `Encounter` (kunjungan/episode perawatan) + catatan terstruktur (SOAP, `Observation`, `Diagnosis`, `TreatmentPlan`, `ProcedureExecution`, `Consent`, `VaccinationRecord`, `Referral`, `DischargeSummary`).
- **Immutability (`ADR-0005`):** Encounter berstatus `DRAFT`/`IN_PROGRESS` dapat diedit (termasuk autosave draf di UI). Setelah `FINALIZED` (dengan proses atomik + metadata finalisasi/attestation), catatan menjadi *read-only*; koreksi dilakukan via `MedicalAmendment` dengan penulis, timestamp, dan alasan.
- **Pemisahan Ketat Alur Obat (`01-DATA-ARCHITECTURE.md` §6.2 & `CLAUDE.md`):**
  1. `Prescription` = niat/order klinis (tidak memotong stok).
  2. `Dispensing` = pemenuhan farmasi (mendukung *partial dispensing*; stok hanya dipotong saat dispensing dikonfirmasi; tidak boleh melebihi sisa kuantitas resep tanpa amandemen/resep baru yang sah).
  3. `MedicationAdministration` = pencatatan obat yang benar-benar diberikan ke pasien (termasuk konsumsi dari stok bangsal melalui alur terkontrol).
- **Batasan Validasi Ahli:** Semua alur klinis, aturan keamanan obat/interaksi, status kritis bangsal, checklist bedah, dan syarat tanda tangan per tipe dokumen **wajib direview dokter hewan / praktisi kompeten** sebelum produksi.

### 5.2 Kebutuhan Inventaris & Pengadaan
- **Sumber Kebenaran (`ADR-0004`):** `StockMovement` (append-only) mencatat organisasi, gudang, varian produk, batch opsional, delta bertanda, tipe pergerakan, referensi sumber, aktor, timestamp, alasan, dan `idempotencyKey`.
- **Proyeksi:** `StockBalance` adalah proyeksi yang dapat dibangun ulang dari ledger dan diperbarui dalam transaksi database dengan kontrol konkurensi (*row locking*).
- **Alur Operasional:** Mendukung `Product` & `ProductVariant`, pelacakan `ProductBatch` dan tanggal kedaluwarsa, `StockCount` (termasuk opsi *blind stock opname* sesuai `04-UI-UX-WIREFRAMES.md`), `StockTransfer` (`DRAFT → SUBMITTED → APPROVED → SHIPPED → PARTIALLY_RECEIVED/RECEIVED → CLOSED` dengan pelacakan *in-transit*), serta `Procurement` (`Supplier`, `PurchaseOrder`, `GoodsReceipt`, `SupplierReturn`).

### 5.3 Kebutuhan Keuangan & POS
- **Alur Tagihan & Pembayaran (`ADR-0006`):** `Invoice` dibuat dari item *billable* (layanan klinis, farmasi, ritel/POS, rawat inap, grooming/boarding). Satu pembayaran dapat dialokasikan ke satu atau beberapa invoice (`PaymentAllocation`), dan satu invoice dapat dibayar parsial/split method.
- **Reversal & Idempotency:** Pembayaran/invoice yang sudah diposting tidak dihapus; koreksi memakai `void`, `reversal`, `credit note`, atau `refund` yang tertaut ke transaksi asal. Webhook payment gateway wajib verifikasi tanda tangan, menyimpan ID event unik, memvalidasi nominal/mata uang/referensi, dan idempoten.
- **Ruang Lingkup Awal:** `00-PROJECT-CONTEXT.md` §8 dan `ADR-0006` menegaskan bahwa akuntansi *general ledger* (double-entry penuh) bukan target MVP pertama, meskipun model `Account`/`JournalEntry` tetap masuk katalog arsitektur target untuk fase berikutnya.

### 5.4 Kebutuhan Audit, Penyimpanan File, dan Privasi
- **Audit Trail:** Seluruh aksi sensitif (perubahan kepemilikan hewan, finalisasi/amandemen medis, koreksi stok, transaksi keuangan, akses rekam medis, akses support platform) wajib teraudit dengan `organizationId`, `branchId`, `actorUserId`, `action`, `resourceType`, `resourceId`, `reason`, `correlationId`, dan `createdAt`.
- **Object Storage (`ADR-0007`):** Lampiran medis, foto pasien, resep, dan dokumen tidak boleh berada di bucket publik. Metadata dan kebijakan akses disimpan di PostgreSQL; akses menggunakan signed URL berumur pendek yang diotorisasi server.
- **Privasi & Retensi (`01-DATA-ARCHITECTURE.md` §12):** Retensi mengikuti kategori rekam dan yurisdiksi; permintaan penghapusan data pelanggan tidak boleh otomatis menghapus rekam medis/keuangan yang wajib disimpan secara hukum (dukung *pseudonymization* bila sesuai); persyaratan regulasi privasi, farmasi, dan pajak per negara wajib ditinjau ahli kompeten.

---

## 6. Ringkasan Temuan Tingkat Konteks (Prioritas Awal)

Detail teknis lengkap berada pada `ARCHITECTURE_REVIEW.md`, `OPEN_QUESTIONS.md`, dan `PROPOSED_ADRS.md`. Ringkasan temuan utama tingkat konteks:

| ID | Temuan Ringkas | Prioritas | Dokumen Rujukan |
|---|---|---|---|
| `CS-01` | **Konflik status tata kelola:** `00-PROJECT-CONTEXT.md` §5 melabeli keputusan stack/arsitektur sebagai *"Locked decisions"* dan `01-DATA-ARCHITECTURE.md` berjudul *"Final Data Architecture"*, bertentangan dengan `CLAUDE.md`, `README.md`, dan `docs/adr/` yang menyatakan seluruh 10 ADR masih `PROPOSED` dan skema/arsitektur masih baseline review. | `BLOCKER` | `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `CLAUDE.md`, `docs/adr/README.md` |
| `CS-02` | **Ketiadaan strategi Autentikasi/IdP, Session/Token, dan Platform-Admin:** Masuk daftar keputusan terbuka di `00-PROJECT-CONTEXT.md` §10, tetapi belum punya ADR maupun model skema meskipun `/auth/*` sudah tercantum di API contract. | `BLOCKER` | `00-PROJECT-CONTEXT.md`, `03-API-CONTRACT.md`, `schema.prisma` |
| `CS-03` | **Kesenjangan besar cakupan `schema.prisma` terhadap kebutuhan MVP & API Contract:** `schema.prisma` saat ini tidak lolos validasi (error kompilasi) dan belum mencakup modul inti seperti entitlements, medical amendment, medication administration, stock count/transfer, goods receipt, POS sale, refund, cash session, file asset, outbox, dan idempotency store. | `BLOCKER` | `schema.prisma`, `SCHEMA-COVERAGE.md`, `03-API-CONTRACT.md` |
| `CS-04` | **Belum adanya penetapan batas rilis komersial pertama (MVP Scope Lock) lintas modul:** Dokumen menyebut 6 pilar penuh dan 15 menu sidebar, serta urutan 7 slice pada `IMPLEMENTATION-PLAN.md` Phase 8, namun belum menetapkan batas definitif antara MVP, Phase 2, dan rilis lanjutan (mis. batas Finance/GL, Grooming/Boarding, Lab, Ecommerce, Customer Portal, dan Offline POS). | `HIGH` | `00-PROJECT-CONTEXT.md`, `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md` |
| `CS-05` | **Kualitas draf 10 ADR awal masih bersifat kerangka (*boilerplate*):** Bagian *Problem*, *Alternatives considered*, *Security implications*, *Scalability*, dan *Implementation notes* identik di seluruh 10 ADR sehingga belum cukup kuat untuk disetujui menjadi `ACCEPTED` tanpa penyempurnaan. | `HIGH` | `docs/adr/0001`–`0010` |
| `CS-06` | **Kebutuhan validasi ahli domain (Veteriner, Farmasi, Pajak, Hukum/Privasi Indonesia) belum dipetakan ke jadwal gerbang rilis:** Dokumen secara tepat melarang rekayasa protokol klinis/regulasi, namun kriteria *sign-off* sebelum implementasi klinis/farmasi/pajak belum diputuskan. | `HIGH` | `CLAUDE.md`, `00-PROJECT-CONTEXT.md`, `IMPLEMENTATION-PLAN.md` |
| `CS-07` | **Versi toolchain & runtime belum dikunci:** Versi spesifik Node.js, NestJS, Next.js, PostgreSQL, dan khususnya **Prisma** (Prisma 6 vs Prisma 7 memengaruhi sintaks `datasource db` di `schema.prisma`) belum ditentukan. | `MEDIUM` | `02-PRISMA-SCHEMA.md`, `schema.prisma`, `SCHEMA-COVERAGE.md` |
| `CS-08` | **Arsitektur AI Asistif belum memiliki batas privasi & provenans:** Pilar 6 dan `CLAUDE.md` mengizinkan AI untuk draf/ringkasan, namun belum ada kejelasan alur penyimpanan status draf AI, kebijakan transfer data ke model eksternal, atau ADR terkait. | `LOW` *(untuk MVP non-AI; naik ke `HIGH` sebelum fitur AI dibangun)* | `00-PROJECT-CONTEXT.md`, `CLAUDE.md` |
