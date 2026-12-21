# PetCare OS — Daftar Product Epics & Features (Fase 6)

- **Skala Prioritas:** `P0` (Fondasi kritis), `P1` (Kebutuhan utama MVP), `P2` (Pengembangan penting berikutnya / Fase 2), `P3` (Fitur lanjutan / Enterprise).
- **Skala Estimasi Kompleksitas:** `XS` (1–2 SP), `S` (3–5 SP), `M` (8–13 SP), `L` (20–34 SP), `XL` (40+ SP).

---

## Ringkasan 16 Product Epics

| ID Epic | Nama Epic | Milestone | Prioritas | Estimasi | Cakupan | ADR Terkait |
|---|---|---|---:|---|---|---|
| `EP-01` | Fondasi Repositori, Prisma 7, RLS, Guard 8-Tahap & Shell Frontend | `M0` | `P0` | `XL` (45 SP) | MVP | `ADR-0001`, `0002`, `0008`, `0009`, `0012` |
| `EP-02` | Autentikasi Ganda, Onboarding 7 Tipe Bisnis, Multi-Cabang, Jam Operasional, RBAC & Langganan | `M1` | `P0` | `XL` (50 SP) | MVP | `ADR-0003`, `0008`, `0011`, `0014` |
| `EP-03` | Object Storage Privat (S3/R2), Outbox/BullMQ Worker & Katalog Master | `M1` | `P0` | `L` (30 SP) | MVP | `ADR-0007`, `0010`, `0013` |
| `EP-04` | Manajemen Pelanggan & Pasien 360 (Lini Masa Lintas Cabang) | `M2` | `P1` | `L` (26 SP) | MVP | `ADR-0002`, `0003`, `0005`, `0007` |
| `EP-05` | Penjadwalan Multi-Resource, Check-In & Antrean Walk-In | `M2` | `P1` | `M` (21 SP) | MVP | `ADR-0003`, `0009`, `0012` |
| `EP-06` | Klinis Veteriner (SOAP, Finalisasi Atomik, Amandemen, Vaksin & Persetujuan) | `M3` | `P1` | `XL` (42 SP) | MVP | `ADR-0005`, `0007`, `0012`, `0013` |
| `EP-07` | Inventaris Buku Besar, Blind Stock Opname, Transfer & Pengadaan (PO/GRN/Retur) | `M4` | `P1` | `XL` (40 SP) | MVP | `ADR-0004`, `0012`, `0013` |
| `EP-08` | Farmasi 3-Konsep (Resep, Penyerahan FEFO, MAR, Obat Terkendali & Recall) | `M4` | `P1` | `L` (32 SP) | MVP | `ADR-0004`, `0005`, `0013` |
| `EP-09` | POS Ritel, Sesi Kas, Sub-Buku Besar Keuangan, QRIS Statis/Dinamis, Transfer & Refund | `M5` | `P1` | `XL` (48 SP) | MVP | `ADR-0006`, `0009`, `0013` |
| `EP-10` | Promo/Voucher Diskon & Program Loyalitas Buku Besar Poin | `M5` | `P1` | `M` (18 SP) | MVP | `ADR-0006`, `0012`, `0013`, `0014` |
| `EP-11` | Layanan Hewan: Grooming & Penitipan Komersial Boarding | `M6` | `P1` | `M` (21 SP) | MVP | `ADR-0003`, `0007`, `0012`, `0014` |
| `EP-12` | Rawat Inap (Hospital), IGD Triage & Bedah 8-Langkah + Anestesi | `M6` | `P1` | `XL` (42 SP) | MVP | `ADR-0005`, `0012`, `0013`, `0014` |
| `EP-13` | Tata Kelola, Audit Log, Integrasi Kredensial & WA Gateway, Webhook, Dasbor 9 Peran & Fase 9 | `M7` | `P1` | `XL` (40 SP) | MVP | `ADR-0008`, `0010`, `0011`, `0013`, `0014` |
| `EP-14` | Ekosistem B2C: Direktori Lokasi, Klinik Darurat 24 Jam, Ecommerce/Kurir, Portal Pet Parent & OAuth | `Wave 2` | `P2` | `XL` (65 SP) | Pasca-MVP | `ADR-0019*` |
| `EP-15` | Pelaporan BI & Ekspor Excel Multi-Cabang, Laboratorium Dasar & Reservasi Stok | `Wave 2` | `P2` | `L` (38 SP) | Pasca-MVP | `ADR-0016*`, `ADR-0018*` |
| `EP-16` | Enterprise Lanjutan: Buku Besar Umum Penuh, Bank Darah/ICU, DICOM, AI Asistif & Mobile Natif | `Wave 3` | `P3` | `XL` (80+ SP) | Enterprise | `ADR-0006`, `ADR-0021*` |

---

## Rincian Epics & Features (MVP Fase 1: `EP-01` s.d. `EP-13`)

### `EP-01` — Fondasi Repositori, Prisma 7, RLS, Guard 8-Tahap & Shell Frontend (`P0` | `M0` | `XL`)
- **Pemilik Domain:** Platform Architecture & Infrastructure
- **Dependensi:** Tidak ada (akar seluruh backlog)
- **Daftar Features:**
  - `FT-01`: Monorepo TypeScript Strict (NestJS Modular Monolith + Next.js App Router, Node.js 24 LTS) & Docker Compose (PG 16, Redis `AOF + noeviction`, MinIO, Mailpit).
  - `FT-02`: Setup Prisma 7 (`prisma.config.ts`, `@prisma/adapter-pg`, `prisma-client`) + Migrasi Raw SQL `M00`–`M08` (ekstensi `btree_gist`/`pg_trgm`, `MATCH SIMPLE` FKs, `UNIQUE NULLS NOT DISTINCT`, `CHECK`, `REVOKE` append-only, RLS `petcare_app NOBYPASSRLS`).
  - `FT-03`: Pipeline Guard Backend 8-Tahap Default-Deny (`AuthenticationGuard` → `TenantDbContext` `SET LOCAL`), `ValidationPipe` ketat (`forbidNonWhitelisted`), serialisasi `Decimal`-as-string & `snake_case`, serta global exception filter (`46` `error.sub_code`).
  - `FT-04`: CI Pipeline & OpenAPI 3.1 Codegen Drift Gate (`@redocly/cli` + generator klien TS + ESLint module boundaries).
  - `FT-05`: Fondasi Frontend: URL-Bound Multi-Tab Isolation (`/org/[orgSlug]/branch/[branchCode]/*`), TanStack Query dengan `tenantQueryKey`, TanStack Table *headless* (`manualPagination`/`manualSorting`), Zustand client stores, `AppShell`, dan `PrintTemplateShell`.
- **Persyaratan Keamanan & Isolasi Tenant:** Seluruh tabel tenant/hybrid dilindungi RLS `FORCE ROW LEVEL SECURITY`; peran DB `petcare_app` wajib `NOBYPASSRLS`; klien tidak pernah mengirim `organization_id` di body; nol cache lintas-tab.

### `EP-02` — Autentikasi Ganda, Onboarding 7 Tipe Bisnis, Multi-Cabang, Jam Operasional, RBAC & Langganan (`P0` | `M1` | `XL`)
- **Pemilik Domain:** Platform Core, Identity & SaaS Billing
- **Dependensi:** `EP-01`
- **Halaman UI:** `PG-01`–`PG-14`, `PG-69`, `PG-70`
- **Daftar Features:**
  - `FT-06`: Autentikasi Dual-Transport (`HttpOnly Cookie + X-CSRF-Token` web & `Bearer` API), Argon2id, Progressive Lockout (`429 ACCOUNT_LOCKED`), Refresh Token Family Rotation (+ `Origin` + CSRF pada `POST /auth/refresh`), dan TOTP MFA (`PG-01`–`PG-04`, `PG-07`).
  - `FT-07`: Pemilih Organisasi & Wizard Onboarding 7 Tipe Bisnis (`POST /organizations` atomik membuat Org, Localization, Cabang Default, 9 System Roles, Membership Owner, & Trial Subscription — `PG-05`, `PG-06`).
  - `FT-08`: Manajemen Organisasi, Cabang, Departemen, **Jam Operasional 7 Hari (`BranchOperatingHour`), Hari Libur (`BranchHoliday`), Atribut Lokasi/Darurat (`latitude`/`longitude`/`is_24_hours`/`is_emergency_ready`), & QRIS Statis Cabang** (`PG-10`, `PG-11`, `PG-70`).
  - `FT-09`: Manajemen Staf (`Membership`), Matriks Peran Per-Cabang (`MembershipRole` dengan `branch_id` opsional + penyederhanaan otomatis cabang tunggal), Katalog Role & Clone Custom Role (`422 SYSTEM_ROLE_IMMUTABLE`), serta Anti-Eskalasi (`403 PRIVILEGE_ESCALATION_DENIED`) (`PG-12`, `PG-13`).
  - `FT-10`: Langganan SaaS, 14 Entitlement Feature Codes (`OrganizationEntitlement`), Kuota `limit.max_branches`/`limit.max_staff`, & Kebijakan Baca-Saja Pasca-Berakhir `ADR-0014` (`PG-14`).
  - `FT-11`: Permukaan Break-Glass `PLATFORM_ADMIN` Terisolasi (`PlatformAdminAccessGrant` wajib MFA, default `METADATA_ONLY`, blokir SOAP/berkas — `PG-69`).

### `EP-03` — Object Storage Privat (S3/R2), Outbox/BullMQ Worker & Katalog Master (`P0` | `M1` | `L`)
- **Pemilik Domain:** File Storage, Integration Infra & Master Catalogs
- **Dependensi:** `EP-01`, `EP-02`
- **Halaman UI:** `PG-15`, `PG-16`, `PG-22`
- **Daftar Features:**
  - `FT-12`: Adapter Penyimpanan Objek Privat Kompatibel-S3 (`MINIO_LOCAL | CLOUDFLARE_R2 | AWS_S3_JAKARTA`), alur 3-langkah (`upload-url` → S3 PUT → `confirm` → scan `QUARANTINED` → `READY`/`REJECTED`), `download-url` TTL 60–300d, kunci file pasca-finalisasi (`422 FINALIZED_FILE_LOCKED`), & blokir upload baru ke `ENCOUNTER` final.
  - `FT-13`: Transactional Outbox Relay (`FOR UPDATE SKIP LOCKED`), Worker BullMQ terpisah (`petcare.critical`/`default`/`bulk`), Redis `AOF + noeviction`, propagasi `organization_id` & `correlation_id` dengan `SET LOCAL` di worker, dan pembersihan berkas yatim >24 jam.
  - `FT-14`: Katalog Master Global & Tenant (`Species`, `Breed`, `Currency`, `DiagnosisCatalog`, `ObservationType`, `ProcedureCatalog`, `Service`, `Resource` + `ResourceAvailability`, `UnitOfMeasure`, `ProductCategory`, `TaxRate` bertanggal efektif — `PG-15`, `PG-16`).

### `EP-04` — Manajemen Pelanggan & Pasien 360 (`P1` | `M2` | `L`)
- **Pemilik Domain:** Customer & Patient
- **Dependensi:** `EP-02`, `EP-03`
- **Halaman UI:** `PG-18`–`PG-22`
- **Daftar Features:**
  - `FT-15`: Direktori Pelanggan Tingkat Organisasi (`pg_trgm`), Kontak/Alamat, & Pseudonimisasi PII (`POST /customers/:id/pseudonymize` mempertahankan FK klinis/keuangan + `AuditLog` — `PG-18`, `PG-19`).
  - `FT-16`: Registrasi Hewan + Pemilik Primer Atomik, Transfer Kepemilikan Bertanggal Efektif (`PetOwner` partial unique active primary), Identifikasi/Mikrocip, Berat Badan (`Decimal`), Alergi & Kondisi Kronis dengan `DataProvenance`, serta Foto Hewan Privat (`PG-20`, `PG-21`).
  - `FT-17`: Pasien 360 & Lini Masa Kontinuitas Lintas Cabang (`GET /pets/:id/timeline` — `ORG_READ_BRANCH_WRITE` + pencatatan otomatis `MedicalAccessLog`, `PatientHeader` persisten — `PG-21`).

### `EP-05` — Penjadwalan Multi-Resource, Check-In & Antrean Walk-In (`P1` | `M2` | `M`)
- **Pemilik Domain:** Scheduling & Queue
- **Dependensi:** `EP-03`, `EP-04`
- **Halaman UI:** `PG-23`–`PG-25`
- **Daftar Features:**
  - `FT-18`: Kalender Janji Temu Multi-Resource (Dokter/Ruang/Stasiun) dengan validasi `BranchOperatingHour`, `ResourceAvailability`, & PostgreSQL `btree_gist` anti-konflik (`409 BOOKING_CONFLICT`), plus status deposit & `BookingChange` (`PG-23`, `PG-24`).
  - `FT-19`: Siklus Hidup Janji Temu Berversi (`confirm`, `check-in`, `reschedule`, `cancel` + alasan wajib, `no-show`, `complete`) + Papan Antrean Walk-In lokal cabang (`WAITING → CALLED → IN_SERVICE → COMPLETED` — `PG-25`).

### `EP-06` — Klinis Veteriner: SOAP, Finalisasi Atomik, Amandemen, Vaksin & Persetujuan (`P1` | `M3` | `XL`)
- **Pemilik Domain:** Veterinary Clinical (`module.clinical`)
- **Dependensi:** `EP-03`, `EP-04`, `EP-05`
- **Halaman UI:** `PG-26`–`PG-31`
- **Daftar Features:**
  - `FT-20`: Kunjungan & Editor SOAP + Observasi, Diagnosis, Rencana Perawatan, & Prosedur dengan autosave `version`, `clinicalDraftStore` per tab, serta modal resolusi konflik `409 STALE_VERSION` berdampingan (`PG-26`, `PG-27`).
  - `FT-21`: Alur `submit-review`, `void` (khusus pra-finalisasi), dan **Finalisasi Atomik** (`Idempotency-Key` + `version` + `attestation: true` → membekukan SOAP/anak/FileAsset + `AuditLog` + `OutboxEvent(encounter.finalized)`).
  - `FT-22`: **Amandemen Medis Append-Only** (`POST /encounters/:id/amendments` wajib `Idempotency-Key`, tipe `ADDENDUM|CORRECTION|ENTERED_IN_ERROR`, lampiran susulan via `MEDICAL_AMENDMENT`, penampil berdampingan `AmendmentDiffDrawer`).
  - `FT-23`: Pencatatan Vaksinasi (+ tautan `ProductBatch` + cetak sertifikat A4), Informed Consent + Tanda Tangan (`ConsentSignature`), Rujukan, & Ringkasan Pulang + Cetak A4 (`PG-28`–`PG-31`).

### `EP-07` — Inventaris Buku Besar, Blind Stock Opname, Transfer & Pengadaan (`P1` | `M4` | `XL`)
- **Pemilik Domain:** Inventory (`module.inventory`) & Procurement (`module.procurement`)
- **Dependensi:** `EP-02`, `EP-03`
- **Halaman UI:** `PG-38`–`PG-47`
- **Daftar Features:**
  - `FT-24`: Katalog Produk/Varian, Gudang Cabang & Pusat (`CENTRAL_INVENTORY`), Buku Besar `StockMovement` Append-Only + Proyeksi `StockBalance` Sinkron (penguncian terurut `(warehouse_id, product_variant_id, batch_id NULLS FIRST)` anti-deadlock) + Penyesuaian Stok idempoten (`PG-38`–`PG-41`).
  - `FT-25`: **Blind Stock Opname** (`StockCount` menyembunyikan `system_quantity`/`variance_quantity` di DTO server & kolom TanStack Table selama `DRAFT`/`IN_PROGRESS`; persetujuan idempoten memposting kompensasi `ADJUSTMENT` — `PG-42`).
  - `FT-26`: Transfer Stok Antar-Cabang (`DRAFT → SUBMITTED → APPROVED → SHIPPED [TRANSFER_OUT] → RECEIVED [TRANSFER_IN + catatan selisih]` — `PG-43`).
  - `FT-27`: Pengadaan End-to-End: Pemasok, Purchase Order (`submit`/`approve`/`send`/`cancel`), Goods Receipt (`receive` idempoten + upsert `ProductBatch` lot/expiry + `PURCHASE_RECEIPT`), & Retur Pemasok (`ship` idempoten — `PG-44`–`PG-47`).

### `EP-08` — Farmasi 3-Konsep: Resep, Penyerahan FEFO, MAR, Obat Terkendali & Recall (`P1` | `M4` | `L`)
- **Pemilik Domain:** Pharmacy (`module.pharmacy`)
- **Dependensi:** `EP-06`, `EP-07`
- **Halaman UI:** `PG-32`–`PG-37`
- **Daftar Features:**
  - `FT-28`: Profil Obat (`DrugProfile`) & Aturan Interaksi Obat (`DrugInteractionRule`) (`PG-35`).
  - `FT-29`: Pembuatan Resep (`DRAFT`, tanpa potong stok), Tinjauan & Otorisasi (`review` dengan peringatan `PetAllergy` + interaksi), & Pembatalan (`PG-32`).
  - `FT-30`: **Workbench Penyerahan Obat FEFO** (`Dispensing` parsial/penuh, blokir `BATCH_EXPIRED`/`BATCH_RECALLED`/`PRESCRIPTION_OVER_DISPENSE`, `confirm` idempoten + cetak **Etiket Obat**, & prosedur retur kompensasi pasca-konfirmasi — `PG-33`).
  - `FT-31`: Pencatatan Pemberian Obat (`MAR` dengan `Idempotency-Key` bersyarat untuk stok bangsal), Laporan Kedaluwarsa, Penarikan Batch (`MedicationRecall`), & Buku Besar Obat Terkendali Append-Only (`PG-34`, `PG-36`, `PG-37`).

### `EP-09` — POS Ritel, Sesi Kas, Sub-Buku Besar Keuangan, QRIS Statis/Dinamis, Transfer & Refund (`P1` | `M5` | `XL`)
- **Pemilik Domain:** Retail POS (`module.pos`) & Finance (`ADR-0006`)
- **Dependensi:** `EP-02`, `EP-03`, `EP-06`, `EP-07`, `EP-08`
- **Halaman UI:** `PG-54`–`PG-59`
- **Daftar Features:**
  - `FT-32`: Sesi Kas (`CashSession` 1 sesi `OPEN`/kasir, `CASH_IN`/`CASH_OUT`, rekonsiliasi selisih tutup shift + `AuditLog` — `PG-55`).
  - `FT-33`: **Kasir POS Barcode & Keyboard** (`posCartStore` Zustand per cabang, harga/pajak hitung server, `complete` idempoten atomik memotong stok + terbit faktur + bayar + `CashMovement`, cetak struk termal 58/80mm — `PG-54`, `PG-56`).
  - `FT-34`: Pembuat Klaim Faktur Anti-Double-Billing (`InvoiceLine.isActiveClaim`), Penerbitan (`DocumentSequence` idempoten), & Pembatalan `void` (khusus `amount_paid == 0`, melepas `isActiveClaim`) (`PG-57`, `PG-58`).
  - `FT-35`: **Pembayaran Terpisah, QRIS Statis & Dinamis, Verifikasi Bukti Transfer Manual, & Webhook Payment** (`CASH`/`CARD` sinkron vs `ONLINE_GATEWAY`/QRIS Dinamis `qr_string` + `payment_expires_at` → `POST /webhooks/payments/:provider` HMAC + deduplikasi `PaymentWebhookEvent`; QRIS Statis Cabang & Transfer Manual via `proof_file_asset_id` + `POST /payments/:id/verify-manual` idempoten — `PG-58`).
  - `FT-36`: Nota Kredit (`CreditNote`), Pengembalian Dana (`Refund` dengan `CashSession(OPEN)` + `CashMovement(REFUND_PAYOUT)` untuk refund tunai & siklus persetujuan `RefundStatus`), serta Pengeluaran Cabang (`PG-58`, `PG-59`).

### `EP-10` — Promo/Voucher Diskon & Program Loyalitas Poin (`P1` | `M5` | `M`)
- **Pemilik Domain:** Retail POS / CRM (`module.loyalty`)
- **Dependensi:** `EP-04`, `EP-09`
- **Halaman UI:** `PG-72`, `PG-73` (+ integrasi `PG-54`)
- **Daftar Features:**
  - `FT-37`: Manajemen Promo & Voucher Diskon (`PromoVoucher`, `VoucherRedemption`, validasi server-side `VOUCHER_INVALID_OR_EXPIRED`/`VOUCHER_USAGE_LIMIT_REACHED`, versi optimistik `version` — `PG-72`).
  - `FT-38`: Pengaturan Program Loyalitas & Tier Member (`LoyaltyProgram`) + Buku Besar Poin Pelanggan Append-Only (`LoyaltyPointLedger` + proyeksi `Customer.loyalty_points_balance`, penyesuaian idempoten, guard `INSUFFICIENT_LOYALTY_POINTS` — `PG-73`).

### `EP-11` — Layanan Hewan: Grooming & Penitipan Komersial Boarding (`P1` | `M6` | `M`)
- **Pemilik Domain:** Pet Services (`module.grooming`, `module.boarding`)
- **Dependensi:** `EP-03`, `EP-04`, `EP-05`, `EP-09`
- **Halaman UI:** `PG-60`–`PG-63`
- **Daftar Features:**
  - `FT-39`: Jadwal Grooming, Ceklis `INTAKE`/`COMPLETION`, Unggah Foto Sebelum/Sesudah Privat S3, & Serah Terima ke Tagihan (`PG-60`, `PG-61`).
  - `FT-40`: Papan Kamar Penitipan Komersial (`BoardingFacilityRoom` terisolasi ketat dari `Ward`/`Bed` RS), Reservasi, Check-In anti-bentrok (`409 BOARDING_ROOM_OCCUPIED`, `422 INACTIVE_FACILITY_RESOURCE`), Log Perawatan Harian, & Check-Out → Tagihan (`PG-62`, `PG-63`).

### `EP-12` — Rawat Inap (Hospital), IGD Triage & Bedah 8-Langkah (`P1` | `M6` | `XL`)
- **Pemilik Domain:** Hospital (`module.hospital`) & Surgery (`module.surgery`)
- **Dependensi:** `EP-06`, `EP-07`, `EP-08`
- **Halaman UI:** `PG-48`–`PG-53`
- **Daftar Features:**
  - `FT-41`: Manajemen Fasilitas Klinis (`Ward → Room → Bed`), Papan Okupansi Bangsal, & Transfer Tempat Tidur Atomik (`409 BED_ALREADY_OCCUPIED`, `409 PATIENT_ALREADY_ASSIGNED_BED`, `422 INACTIVE_FACILITY_RESOURCE` — `PG-48`, `PG-50`).
  - `FT-42`: Grafik Perawatan Rawat Inap Ramah Tablet (Vitals/Monitoring, Catatan Keperawatan, Visite Dokter, Serah Terima Shift, Jadwal Pakan, Terapi Cairan, IGD Triage) & **Pemulangan Terminal** (`outcome_status: DISCHARGED | TRANSFERRED | DECEASED` melepas tempat tidur & meneruskan status ke event — `PG-49`, `PG-51`).
  - `FT-43`: **Stepper Bedah 8-Langkah** (Jadwal, Tim Bedah, Consent, Ceklis, Gerbang Pra-Operasi `422 SURGERY_PREOP_GATE_UNMET`, Anestesi + Observasi Time-Series, Catatan Bedah, Konsumsi Material idempoten, Pemulihan, & **Pembekuan Atomik Pasca-Operasi** `AnesthesiaRecord`/`SurgicalNote`/`FileAsset` — `PG-52`, `PG-53`).

### `EP-13` — Tata Kelola, Audit, Integrasi Kredensial & WA Gateway, Webhook, Dasbor 9 Peran & Verifikasi Fase 9 (`P1` | `M7` | `XL`)
- **Pemilik Domain:** Governance, Notification, Integration & QA Release
- **Dependensi:** `EP-02`–`EP-12`
- **Halaman UI:** `PG-08`, `PG-09`, `PG-17`, `PG-64`–`PG-68`, `PG-71`
- **Daftar Features:**
  - `FT-44`: Kotak Masuk Persetujuan & Konfigurator Alur Kerja (`PG-64`), Pustaka Protokol Klinis Berversi (`PG-65`), Insiden Klinis & Tindakan Korektif (`PG-66`), serta Penampil `AuditLog` & `MedicalAccessLog` Append-Only (`PG-67`, `PG-68`).
  - `FT-45`: **Pusat Integrasi Tenant:** Manajemen `IntegrationCredential` Terenkripsi AES-256-GCM (Midtrans/Xendit/SMTP/WA), **WA Gateway per Tenant/Cabang** (`TenantWhatsappChannel` dengan `WHATSAPP_CLOUD_OFFICIAL` default + *opt-in* + uji kirim), Templat Notifikasi Bebas SOAP (`PG-71`), & Outbound Webhooks HMAC + Blokir IP SSRF + Circuit Breaker (`PG-17`).
  - `FT-46`: **Dasbor 9 Peran & Preset 7 Tipe Bisnis** + Ringkasan Multi-Cabang (`PG-08`, `PG-09`) dengan formula KPI v1 terstandar.
  - `FT-47`: Suite Verifikasi Fase 9 Lengkap (Uji Beban, Uji Keamanan/SSRF/CSRF/RLS, Uji Backup-Recovery, Audit Aksesibilitas WCAG 2.1 AA, & Checklist Penutupan 4 Gerbang Ahli Pra-Produksi).

---

## Ringkasan Epics Pasca-MVP (`P2`) & Enterprise (`P3`)

### `EP-14` — Ekosistem B2C: Direktori Lokasi, Klinik Darurat 24 Jam, Ecommerce/Kurir, Portal Pet Parent & OAuth (`P2` | `Wave 2` | `XL`)
- `FT-48`: Direktori Publik `Tenant by Location` (`/discover` — GPS, radius, wilayah Indonesia) & Pencari `Klinik Darurat 24 Jam` (`/emergency`).
- `FT-49`: Belanja Toko Online (`Ecommerce`) per Cabang + Dukungan Kurir (`PICKUP`, `BRANCH_COURIER`, `THIRD_PARTY_COURIER` GoSend/GrabExpress/JNE/J&T).
- `FT-50`: Portal Pet Parent (`ADR-0019`), Booking Online Publik, Health Passport, Ulasan Terverifikasi, Chat Real-Time/Tele-Triage, Login Google OAuth/Passkey/Email OTP, & Penghapusan Akun Mandiri (`/hapus-akun`).

### `EP-15` — Pelaporan BI, Ekspor Excel, Laboratorium Dasar & Reservasi Stok (`P2` | `Wave 2` | `L`)
- `FT-51`: Modul BI & Ekspor Excel Multi-Cabang (`/reports/*`), Modul Laboratorium Dasar (`ADR-0018`), & Reservasi Stok + Valuasi FIFO/WAC (`ADR-0016`).

### `EP-16` — Enterprise Masa Depan (`P3` | `Wave 3` | `XL`)
- `FT-52`: Akuntansi Buku Besar Umum Penuh (`Full GL`), Bank Darah & ICU Lanjutan, Radiologi DICOM/PACS, AI Asistif (`ADR-0021`), & Aplikasi Seluler Natif iOS/Android.
