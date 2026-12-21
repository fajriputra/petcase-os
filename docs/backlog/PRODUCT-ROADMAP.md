# PetCare OS — Peta Jalan Produk & Urutan Implementasi Milestone (Fase 6)

- **Versi:** `1.0.0` (Disinkronkan dengan 14 ADR `ACCEPTED`, `schema.prisma` [161 model, 59 enum], `03-API-CONTRACT.md` & `OPENAPI.yaml` [306 operasi, `snake_case`, 21 rute idempoten, 46 `error.sub_code`], serta `04-UI-UX-WIREFRAMES.md` & `PAGE-INVENTORY.md` [73 halaman v1, Next.js + TanStack Query + TanStack Table + Zustand]).
- **Strategi Eksekusi:** Implementasi *Vertical-Slice* dari fondasi aman-tenant hingga operasional klinis, inventaris, farmasi, POS, rawat inap, bedah, dan tata kelola — sehingga setiap milestone menghasilkan kapabilitas *end-to-end* yang dapat diuji (DB + API + UI + Tes Isolasi Tenant).

---

## 1. Visualisasi Peta Jalan Milestone (Fase 1 MVP → Fase 2 Pasca-MVP → Fase 3 Enterprise)

```mermaid
flowchart LR
  M0["M0: Fondasi Repo, Prisma 7, RLS & CI (P0)"] --> M1["M1: Auth, Org/Cabang, RBAC, Langganan & S3/Outbox (P0)"]
  M1 --> GATE1{"Gerbang Uji Isolasi Lintas-Tenant Wajib"}
  GATE1 --> M2["M2: CRM Pelanggan, Pasien 360, Jadwal & Antrean (P1)"]
  M2 --> M3["M3: Klinis Veteriner, SOAP, Finalisasi & Amandemen (P1)"]
  M1 --> M4["M4: Inventaris, Opname Buta, Pengadaan & Farmasi FEFO (P1)"]
  M3 --> M4
  M3 --> M5["M5: POS, Sesi Kas, Keuangan, QRIS, Promo & Loyalitas (P1)"]
  M4 --> M5
  M3 --> M6["M6: Grooming, Boarding, Rawat Inap & Bedah 8-Langkah (P1)"]
  M4 --> M6
  M5 --> M7["M7: Tata Kelola, Audit, WA Gateway, Webhook & Verifikasi Fase 9 (P1)"]
  M6 --> M7
  M7 --> EXP{"Gerbang Ahli Pra-Produksi (ADR-0005/0006/0007/0014)"}
  EXP --> W2["Gelombang 2 / Pasca-MVP: Direktori Lokasi, Klinik Darurat, Ecommerce/Kurir, Portal Pet Parent, BI & Lab Dasar (P2)"]
  W2 --> W3["Gelombang 3 / Enterprise: Full GL, Bank Darah/ICU, DICOM, AI Asistif, Reservasi Stok & Mobile Natif (P3)"]
```

---

## 2. Urutan Implementasi Milestone yang Direkomendasikan (Fase 1 MVP)

> *Estimasi durasi di bawah merupakan indikator ukuran relatif untuk tim inti 1–2 Backend Engineer + 1–2 Frontend Engineer + 1 QA/Product (bukan janji kalender kaku).*

| Milestone | Prioritas | Epics Tercakup | Target Luaran Vertical-Slice yang Dapat Diuji | Segmen Bisnis yang Mulai Bisa Dilayani | Gerbang Keluar (*Exit Gate*) Wajib |
|---|---|---|---|---|---|
| **M0 — Fondasi Repositori & Keamanan DB** *(Fase 7)* | `P0` | `EP-01` | Monorepo NestJS + Next.js App Router (Node 24 LTS), Docker Compose (PG 16, Redis `AOF + noeviction`, MinIO), Prisma 7 (`prisma.config.ts` + `@prisma/adapter-pg`), migrasi SQL `M00`–`M08` (RLS `NOBYPASSRLS`, `MATCH SIMPLE`, `btree_gist`, `pg_trgm`, `REVOKE`), Guard 8-tahap, OpenAPI Codegen CI Drift Gate, AppShell + URL isolation + TanStack Query/Table + Zustand. | Internal engineering | `lint`, `typecheck`, `build`, migrasi `M00`–`M08` bersih di PG 16 nyata, tes RLS gagal-tertutup lulus. |
| **M1 — Identitas, Multi-Cabang, RBAC, Langganan & Infra File/Outbox** *(Slice 1)* | `P0` | `EP-02`, `EP-03` | Auth ganda (Cookie+CSRF / Bearer), MFA TOTP, Onboarding 7 Tipe Bisnis (`PG-06`), Cabang + Jam Operasional 7 Hari + Libur + Lokasi/Darurat + QRIS Statis (`PG-11`, `PG-70`), Staf & Matriks Peran Per-Cabang (`PG-12`, `PG-13`), Entitlement & Langganan (`PG-14`), Platform Break-Glass (`PG-69`), S3 Privat 3-Langkah + Worker Outbox/BullMQ, Katalog Master (`PG-15`, `PG-16`). | Fondasi seluruh 7 tipe bisnis | **Wajib 100% lulus suite uji isolasi lintas-tenant (`404` anti-enumerasi), uji anti-eskalasi RBAC, uji revokasi sesi Redis, dan uji isolasi konteks multi-tab URL (`AR-36`).** |
| **M2 — CRM Pelanggan, Pasien 360, Penjadwalan & Antrean** *(Slice 2 & 3A)* | `P1` | `EP-04`, `EP-05` | Pelanggan + Pseudonimisasi PII (`PG-18`, `PG-19`), Hewan + Pemilik Bertanggal Efektif + Alergi `DataProvenance` + Pasien 360 & Lini Masa Lintas Cabang (`PG-20`–`PG-22`), Kalender Multi-Resource (`409 BOOKING_CONFLICT`) + Check-In & Antrean Walk-In (`PG-23`–`PG-25`), Dasbor Resepsionis. | Front Desk seluruh klinik, grooming & petshop | Uji `btree_gist` booking konkuren, uji `MedicalAccessLog` lintas cabang, uji transfer pemilik tanpa menghapus riwayat. |
| **M3 — Klinis Veteriner (SOAP, Finalisasi & Amandemen)** *(Slice 3B & 4A)* | `P1` | `EP-06` | Kunjungan & Editor SOAP + autosave `version` + tab draft buffer + modal konflik `409 STALE_VERSION`, Finalisasi Atomik (`Idempotency-Key` + atestasi + kunci file), Amandemen Berdampingan (`MedicalAmendment` + lampiran baru ke `MEDICAL_AMENDMENT`), Vaksinasi, Informed Consent, Rujukan, Ringkasan Pulang + Cetak A4 (`PG-26`–`PG-31`), Dasbor Dokter Hewan. | **Praktik Dokter Hewan** siap pilot klinis internal | Uji imutabilitas pasca-finalisasi (`422 ENCOUNTER_FINALIZED`, `422 FINALIZED_FILE_LOCKED`), uji idempotensi `finalize`/`amendments`, uji blokir `void` pasca-finalisasi. |
| **M4 — Inventaris, Pengadaan & Farmasi FEFO** *(Slice 5 & 6)* | `P1` | `EP-07`, `EP-08` | Produk/Varian, Gudang Cabang & Pusat, Buku Besar `StockMovement` + `StockBalance` sinkron anti-deadlock, Blind Stock Opname (`PG-42`), Transfer Antar-Cabang (`PG-43`), Supplier/PO/GRN+Batch/Retur (`PG-38`–`PG-47`), Farmasi 3-Konsep (`Prescription` → `Dispensing` FEFO → `MAR`), Blokir `BATCH_EXPIRED`/`RECALLED`, Log Obat Terkendali, Cetak Etiket Obat (`PG-32`–`PG-37`), Dasbor Inventaris & Apoteker. | **Klinik Hewan** & operasional gudang/farmasi | Uji beban pengurangan stok konkuren (0 stok negatif, 0 deadlock), uji penyembunyian `system_quantity` di wire *blind opname*, uji over-dispense & batch recall. |
| **M5 — POS, Sesi Kas, Keuangan, QRIS, Promo & Loyalitas** *(Slice 4B & 7A)* | `P1` | `EP-09`, `EP-10` | Sesi Kas Buka/Mutasi/Tutup Selisih (`PG-55`), POS Barcode & Keyboard (`PG-54`) + Struk Termal 58/80mm, Klaim Faktur Anti-Double-Billing (`InvoiceLine.isActiveClaim`), Penerbitan/Void, Split Payment (Tunai/Kartu Sinkron, QRIS Statis Cabang, QRIS Dinamis `qr_string`, Bukti Transfer Manual `verify-manual`), Inbound Webhook HMAC + Deduplikasi, Nota Kredit & Refund Tunai (`REFUND_PAYOUT`), Pengeluaran (`PG-56`–`PG-59`), Promo/Voucher (`PG-72`) & Loyalitas Poin (`PG-73`), Dasbor Kasir. | **Petshop** & **Klinik Hewan** siap komersial penuh *(pasca Gerbang Pajak/Payment)* | Uji anti-double-billing & pelepasan klaim saat `void`, uji replay webhook duplikat (`PaymentWebhookEvent`), uji selisih tutup shift & cash refund `REFUND_PAYOUT`, uji idempotensi 100% rute keuangan. |
| **M6 — Grooming, Boarding, Rawat Inap & Bedah 8-Langkah** *(Slice 7B)* | `P1` | `EP-11`, `EP-12` | Grooming + Ceklis + Foto Sebelum/Sesudah (`PG-60`, `PG-61`), Penitipan Komersial Boarding terisolasi ketat dari RS (`PG-62`, `PG-63`), Bangsal/Kamar/Tempat Tidur Klinis, Transfer Tempat Tidur Atomik (`409 BED_ALREADY_OCCUPIED`, `422 INACTIVE_FACILITY_RESOURCE`), Grafik Perawatan & IGD Triage, Pemulangan Terminal (`DISCHARGED \| TRANSFERRED \| DECEASED`), Bedah 8-Langkah + Pre-Op Gate + Material Konsumsi + Pembekuan Pasca-Operasi (`PG-48`–`PG-53`), Dasbor Perawat & Groomer. | **Bisnis Grooming**, **Bisnis Boarding**, & **Rumah Sakit Hewan** penuh | Uji partial unique bed/boarding konkuren, uji pembekuan `AnesthesiaRecord`/`SurgicalNote` pasca `complete`, uji payload `outcome_status` pada `patient.discharged`. |
| **M7 — Tata Kelola, Integrasi WA/Payment, Webhook, Dasbor Grup & Verifikasi Fase 9** | `P1` | `EP-13` | Kotak Masuk Persetujuan (`PG-64`), Protokol Klinis (`PG-65`), Insiden Klinis (`PG-66`), Penampil Audit & Medical Access Log (`PG-67`, `PG-68`), Pusat Integrasi Kredensial AES-256-GCM + WA Gateway per Tenant + Templat Notifikasi (`PG-71`), Outbound Webhook HMAC + SSRF Blocklist (`PG-17`), Dasbor Multi-Cabang & Manajer (`PG-08`, `PG-09`), serta **Full Verification Suite Fase 9** (E2E, Load Test, Backup/Recovery, Security Audit, WCAG 2.1 AA). | **Organisasi Multi-Cabang** & Seluruh 7 Tipe Bisnis | Lulus seluruh uji Fase 9 + **Penutupan 4 Gerbang Ahli Pra-Produksi** (`ADR-0005`, `0006`, `0007`, `0014`) sebelum *go-live* komersial & pasien nyata. |

---

## 3. Peta Jalan Pasca-MVP (Gelombang 2 `P2`) & Enterprise (Gelombang 3 `P3`)

### Gelombang 2 — Pasca-MVP / Ekosistem B2C & Pertumbuhan (`P2`)
1. **`EP-14` Ekosistem B2C, Direktori Publik, Ecommerce & Portal Pelanggan:**
   - Direktori Publik Berbasis Lokasi (`/discover` — GPS, radius, wilayah Indonesia, peta) & Pencari Klinik Darurat 24 Jam (`/emergency`) memanfaatkan kolom `Branch` & `BranchOperatingHour` yang sudah siap dari `M1`.
   - Belanja Toko Online (`Ecommerce`) per cabang + Dukungan Kurir (`PICKUP`, `BRANCH_COURIER`, & `THIRD_PARTY_COURIER` seperti GoSend/GrabExpress/JNE/J&T).
   - Portal & Aplikasi Pet Parent (`ADR-0019`): Booking Online Publik 24/7, Health Passport, Progres Grooming *Live*, Ulasan Pelanggan Terverifikasi, & Chat Real-Time / Tele-Triage Dokter Hewan.
   - Autentikasi Sosial (Google OAuth, Passkey, Email OTP) & Halaman Penghapusan Akun Mandiri (`/hapus-akun`, UU PDP).
2. **`EP-15` Analitik/BI, Laboratorium Dasar & Reservasi Stok:**
   - Modul Pelaporan BI Khusus & Ekspor Excel Multi-Cabang (`/reports/*`).
   - Modul Laboratorium Veteriner Dasar (`LabOrder`, `Sample`, `LabResult` — menunggu `ADR-0018`).
   - Reservasi Stok Inventaris & Lapisan Valuasi Biaya (`StockReservation`, `InventoryCostLayer` — menunggu `ADR-0016`).

### Gelombang 3 — Enterprise Masa Depan (`P3`)
3. **`EP-16` Kapabilitas Enterprise & Skala Besar:**
   - Akuntansi Buku Besar Umum Penuh (`Account`, `JournalEntry`, `FinancialPeriod`, neraca saldo — `ADR-0006` pasca-MVP).
   - Bank Darah & ICU Lanjutan, Radiologi DICOM/PACS, dan integrasi perangkat laboratorium otomatis.
   - Asisten AI Klinis/Admin Terkendali (hanya draf/ringkasan dengan jejak audit — menunggu `ADR-0021`).
   - Aplikasi Seluler Natif iOS & Android (setelah alur web responsif tervalidasi penuh).

---

## 4. Ketergantungan Integrasi Eksternal

| Integrasi Eksternal | Milestone Dibutuhkan | Sifat Ketergantungan | Strategi Mitigasi / Adapter |
|---|---|---|---|
| **S3-Compatible Object Storage** (MinIO lokal → Cloudflare R2 / AWS S3 Jakarta) | `M0` / `M1` | Kritis (`ADR-0007`) | *Thin storage adapter* berdasarkan env `STORAGE_PROVIDER`; gerbang hukum residensi data (`OQ-25`) menentukan R2 vs S3 Jakarta sebelum produksi. |
| **Payment Gateway Indonesia** (Midtrans / Xendit untuk QRIS Dinamis, VA, e-Wallet, Langganan SaaS) | `M5` | Kritis komersial (`OQ-11`) | `PaymentProviderAdapter` abstrak + mode `MANUAL` (Tunai/Kartu/Transfer Manual/QRIS Statis Cabang) memastikan POS & Faktur tetap berfungsi 100% di sandbox maupun sebelum akun merchant aktif. |
| **WhatsApp Business Cloud API (Meta)** (+ opsi adapter webhook kustom tenant) | `M7` | Penting (`module.whatsapp`) | `WhatsappChannelAdapter` dengan *dry-run/mock adapter* untuk dev/staging; persetujuan *opt-in* wajib dicatat pada `TenantWhatsappChannel`. |
| **Email Transaksional (SMTP / SES / Resend)** | `M1` / `M7` | Tinggi (Reset password, undangan staf, kuitansi) | Adapter email modular via BullMQ `petcare.default`; Mailpit lokal di Docker Compose. |
| **Antivirus / Pemindai Berkas** (ClamAV container atau layanan scan S3) | `M1` | Keamanan (`ADR-0007`) | Worker `petcare.default` memindai `FileAsset(QUARANTINED)` + verifikasi *magic-byte* & strip EXIF sebelum transisi ke `READY`. |
| **KMS / Envelope Encryption Key Management** | `M5` / `M7` | Keamanan (`IntegrationCredential`) | Envelope AES-256-GCM dengan rotasi `key_version`; env master key di dev, Cloud KMS/Vault di produksi. |
| **Observability (OpenTelemetry + Sentry / Grafana)** | `M0` / `M7` | Operasional | Logging JSON terstruktur dengan `correlation_id` sejak `M0` tanpa pernah mencatat teks SOAP atau PII pelanggan. |
| **Kurir Pihak Ketiga & Peta (GoSend/GrabExpress/JNE/Google Maps)** | `Wave 2` (`P2`) | Hanya Fase 2 | Tidak memblokir satu pun milestone MVP Fase 1. |

---

## 5. Register Risiko Technical Debt & Strategi Pencegahan

| ID | Risiko Technical Debt | Dampak Jika Dibiarkan | Mitigasi Wajib Sejak Fase 7/8 |
|---|---|---|---|
| `TD-01` | **Bypass batas modul NestJS** (modul memanggil `PrismaService` ke tabel modul lain secara langsung) | Memecah *modular monolith* (`ADR-0001`), merusak sinkronisasi ledger stok/keuangan | Aturan ESLint *module boundary* + hanya akses tulis melalui facade publik (`InventoryService.postMovements()`, dll.). |
| `TD-02` | **Drift antara DTO NestJS, `OPENAPI.yaml`, dan tipe TypeScript Frontend** | Bug *runtime* `snake_case` vs `camelCase` atau field ditolak `forbidNonWhitelisted` | CI Drift Gate wajib sejak `M0` (`validate OpenAPI` + `generate TS client` + gagal build jika ada diff tak terkomit). |
| `TD-03` | **Kebocoran cache TanStack Query atau Zustand lintas cabang/tab** | Data pasien/faktur Cabang A tampil di layar Cabang B (`AR-36`) | Helper wajib `tenantQueryKey(orgId, branchId, ...)` + `queryClient.clear()` saat logout/pindah org + larangan `persist` `X-Branch-Id` di Zustand. |
| `TD-04` | **Akumulasi beban query dasbor v1 tanpa tabel agregat BI** | Dasbor melambat saat data faktur/stok mencapai ratusan ribu baris | Gunakan indeks komposit `organization_id, branch_id, status, created_at` & batas rentang tanggal wajar; siapkan read-model terpisah di `EP-15` (Fase 2). |
| `TD-05` | **Ketidakkonsistenan migrasi raw SQL (`M00`–`M08`) vs `schema.prisma`** | Constraint RLS / `MATCH SIMPLE` / `btree_gist` hilang di environment baru | Setiap migrasi raw SQL diuji ulang di CI dari database kosong (`migrate deploy` + suite uji RLS + uji constraint PG 16). |
| `TD-06` | **Utang logika konversi satuan obat racikan & pajak kompleks Indonesia** | Salah hitung dosis/PPN saat ekspansi klinik besar | Tahan aturan kompleks di belakang konfigurasi `TaxRate`/`UnitOfMeasure` dan selesaikan Gerbang Ahli (`OQ-21`, `OQ-24`) sebelum peluncuran komersial. |
