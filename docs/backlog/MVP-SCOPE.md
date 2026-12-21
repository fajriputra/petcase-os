# PetCare OS — Batasan Ruang Lingkup MVP, Pasca-MVP & Enterprise (Fase 6)

- **Tujuan Dokumen:** Mengunci batas yang tegas dan dapat diaudit antara **Ruang Lingkup MVP (Fase 1: `P0` + `P1`)**, **Ruang Lingkup Pasca-MVP (Fase 2: `P2`)**, dan **Ruang Lingkup Enterprise Masa Depan (Fase 3: `P3`)**, lengkap dengan kriteria *Definition of Ready (DoR)*, *Definition of Done (DoD)*, serta **Gerbang Rilis Ahli Pra-Produksi**.

---

## 1. Perbandingan Ruang Lingkup Tiga Gelombang

| Dimensi / Modul | Ruang Lingkup MVP — Fase 1 (`P0` & `P1`) | Ruang Lingkup Pasca-MVP — Fase 2 (`P2`) | Ruang Lingkup Enterprise — Fase 3 (`P3`) |
|---|---|---|---|
| **Platform Core & Multi-Cabang** | Organisasi, Onboarding 7 Tipe Bisnis, Multi-Cabang, Departemen, **Jam Operasional 7 Hari & Hari Libur Cabang**, Atribut Lokasi & Darurat Cabang (`latitude`/`longitude`, `is_24_hours`, `is_emergency_ready`), QRIS Statis Cabang, RBAC Org-Level + Assignment Per-Cabang, Langganan & 14 Entitlement, Break-Glass Platform Admin. | Direktori Publik Berbasis Lokasi (`/discover` — GPS, radius, wilayah Indonesia), Pencari Publik Klinik Darurat 24 Jam (`/emergency`). | Multi-Entitas Hukum / Holding Multi-Negara, SSO Enterprise (SAML/OIDC), Dedicated DB per Tenant (bila dibutuhkan regulasi). |
| **Autentikasi & Privasi** | Email + Password (Argon2id), Auto-Session Register + Verifikasi Email Tautan Sekali Pakai + Email Reset & Aktivasi Undangan Staf (SMTP/Mailpit), Dual Transport (`Cookie+CSRF` & `Bearer`), Refresh Token Family Rotation, TOTP MFA, Pembatasan Pembuatan Bisnis Khusus Pemilik, Pseudonimisasi PII oleh Admin Tenant (`POST /customers/:id/pseudonymize`). | Login Google OAuth, Passkey, Email OTP (login tanpa sandi), Halaman Permintaan Penghapusan Akun Mandiri (`/hapus-akun`, UU PDP). | Manajemen Kebijakan Retensi Otomatis Lintas Negara & Enkripsi Kolom Tingkat KMS Khusus Tenant. |
| **CRM & Pasien** | Pelanggan & Hewan Tingkat Organisasi, Pemilik Bertanggal Efektif, Alergi & Kondisi Kronis (`DataProvenance`), Berat Badan, Mikrocip, Foto S3 Privat, Pasien 360 & Lini Masa Lintas Cabang (`MedicalAccessLog`). | Portal & Aplikasi Web Pet Parent (`ADR-0019`), Health Passport, Booking Online Publik 24/7, Ulasan Terverifikasi, Chat Real-Time / Tele-Triage. | Berbagi Rekam Pasien Lintas Organisasi (*Cross-Org Patient Passport* — `ADR-0019` lanjutan). |
| **Penjadwalan & Antrean** | Kalender Multi-Resource (`btree_gist` anti-konflik), Ketersediaan Resource, Check-In, Antrean Walk-In, Reschedule/Cancel/No-Show. | Booking Online Mandiri oleh Pemilik Hewan + Pengingat WA Otomatis Lanjutan (*re-engagement* >30 hari). | Optimasi Penjadwalan Multi-Cabang & Call-Center Terpusat. |
| **Klinis Veteriner** | Kunjungan & Editor SOAP + Autosave `version` + Pemulihan Konflik `409`, Finalisasi Atomik (`Idempotency-Key` + atestasi + kunci file), Amandemen Berdampingan (`MedicalAmendment`), Vaksinasi, Informed Consent, Rujukan, Ringkasan Pulang + Cetak A4. | Integrasi Laboratorium Dasar (`LabOrder`, `Sample`, `LabResult` — `ADR-0018`). | Radiologi PACS/DICOM penuh, Integrasi Perangkat Lab Otomatis, AI Asistif Penyusunan Draf (`ADR-0021`). |
| **Farmasi** | Pemisahan 3-Konsep (`Prescription` → `Dispensing` FEFO → `MAR`), Peringatan Alergi/Interaksi, Blokir Batch Kedaluwarsa/Recall, Retur Kompensasi Pasca-Konfirmasi, Log Obat Terkendali Append-Only, Cetak Etiket Obat. | Manajemen Obat Racikan (*Compounding*) & Kepatuhan Pelaporan Farmasi Khusus Negara (`ADR-0015`). | Integrasi e-Resep Eksternal & Sistem Pengawasan Narkotika Regulasi Nasional. |
| **Inventaris & Pengadaan** | Produk/Varian, Gudang Cabang & Pusat, Buku Besar `StockMovement` + Proyeksi `StockBalance` Sinkron, Blind Stock Opname, Transfer Antar-Cabang, Pemasok, PO → Approval → GRN + Batch/Expiry → Retur Pemasok. | Reservasi Stok (`StockReservation`) & Lapisan Valuasi Biaya FIFO/WAC (`InventoryCostLayer` — `ADR-0016`). | Peramalan Kebutuhan Stok Otomatis (*Demand Forecasting*) & EDI Pemasok. |
| **POS, Keuangan, Promo & Loyalitas** | Sesi Kas Buka/Mutasi/Tutup Selisih, POS Barcode & Keyboard + Struk Termal 58/80mm, Sub-Buku Besar Faktur Anti-Double-Billing, Void/Nota Kredit/Refund Tunai (`REFUND_PAYOUT`), Split Payment (Tunai/Kartu/Transfer Manual + Verifikasi Bukti + **QRIS Statis & Dinamis** + Webhook Payment HMAC), Pengeluaran, **Promo/Voucher Diskon & Program Loyalitas Poin**. | Belanja Toko Online (`Ecommerce`) per Cabang + Dukungan Kurir (`PICKUP`, `BRANCH_COURIER`, `THIRD_PARTY_COURIER`), Ekspor Laporan Excel & BI (`/reports/*`), Mode POS Offline (`ADR-0020` bila disetujui). | Akuntansi Buku Besar Umum Penuh (`Full GL`, Jurnal Otomatis, Neraca, Laba Rugi Multi-Cabang — `ADR-0006` pasca-MVP), e-Faktur Pajak Otomatis. |
| **Rawat Inap, Bedah & Layanan Hewan** | Grooming (Ceklis + Foto Sebelum/Sesudah), Penitipan Komersial Boarding (terisolasi dari RS), Bangsal/Tempat Tidur Klinis, Transfer Tempat Tidur Atomik, Grafik Vitals/Keperawatan/Visite/Cairan/Handover, IGD Triage, Pemulangan Terminal (`DISCHARGED\|TRANSFERRED\|DECEASED`), Bedah 8-Langkah + Pre-Op Gate + Pembekuan Pasca-Operasi. | Pembaruan Progres Grooming & Boarding *Live* ke Portal Pelanggan. | Bank Darah Veteriner, Pemantauan ICU Lanjutan / Ventilator, Manajemen Aset & Kalibrasi Peralatan Medis. |
| **Tata Kelola, Integrasi & Client** | Kotak Masuk Persetujuan, Protokol Klinis, Insiden Klinis, Audit & Medical Access Log Append-Only, **Kredensial Integrasi AES-256-GCM**, **WA Gateway per Tenant + Templat Notifikasi**, Outbound Webhook HMAC + SSRF Blocklist, Web Responsif (Next.js + TanStack Query + TanStack Table + Zustand). | Aplikasi Web Pelanggan & Ekspansi Integrasi Pihak Ketiga. | Aplikasi Seluler Natif iOS & Android (`Pet Parent` & `Clinician Companion`), Marketplace Plugin/API Publik. |

---

## 2. Ukuran Baseline MVP Fase 1 (`P0` + `P1`)

- **Total Epics MVP:** `13` Epic (`EP-01` s.d. `EP-13`: `3` Epic `P0`, `10` Epic `P1`)
- **Total Model Database:** `161` model & `59` enum (`schema.prisma`, 100% `snake_case` DB, `167` composite tenant FK)
- **Total Kontrak API:** `306` operasi REST di `245` path (`OPENAPI.yaml` 3.1.0, `21` rute idempoten, `15` agregat berversi, `91` izin RBAC, `14` entitlement, `46` `error.sub_code`)
- **Total Layar Web Responsif:** `73` halaman (`PG-01` s.d. `PG-73`, mendukung seluruh `7` tipe bisnis & `9` peran sistem + `PLATFORM_ADMIN`)

---

## 3. Definition of Ready (DoR) & Definition of Done (DoD)

### Definition of Ready (Sebelum Story Dikerjakan di Fase 8)
1. Story terhubung jelas ke Epic, model `schema.prisma`, endpoint `OPENAPI.yaml`, halaman `PG-xx`, dan ADR terkait.
2. Seluruh kriteria penerimaan, `error.sub_code`, hak akses RBAC, entitlement, dan batas isolasi tenant telah terdefinisi.
3. Dependensi migrasi DB (`M00`–`M08`) dan dependensi modul hulu telah selesai atau memiliki kontrak mock/facade jelas.

### Definition of Done (Sebelum Story / Slice Dinyatakan Selesai)
1. **Kode & Kontrak:** Lolos `lint`, `typecheck` strict, `build`, dan CI OpenAPI Drift Check (nol selisih antara DTO NestJS, `OPENAPI.yaml`, dan klien TypeScript Frontend).
2. **Keamanan & Isolasi Tenant:** Tes integrasi membuktikan (a) permintaan lintas-organisasi mengembalikan `404 RESOURCE_NOT_FOUND` + `AuditLog(DENIED)`, (b) permintaan salah-cabang mengembalikan `403`, (c) query PostgreSQL berjalan di dalam `SET LOCAL app.current_organization_id` dengan `petcare_app (NOBYPASSRLS)`, dan (d) `queryKey` TanStack Query ter-scope per `[orgId, branchId]`.
3. **Konkurensi & Idempotensi:** Seluruh rute wajib `Idempotency-Key` diuji *duplicate replay* & *payload mismatch* (`409`); agregat berversi diuji konflik `version` (`409 STALE_VERSION`).
4. **UI/UX & Aksesibilitas:** Seluruh status (*loading, empty, 401/403/404/409/422/429, offline*) berfungsi, target sentuh tablet `>=44px`, dan memenuhi WCAG 2.1 AA (tanpa mengandalkan warna saja).
5. **Dokumentasi:** Migrasi ditinjau dan `SESSION-HANDOFF.md` diperbarui.

---

## 4. Gerbang Rilis Ahli Pra-Produksi (Wajib Sebelum Go-Live Komersial/Pasien)

Tidak satu pun modul berikut boleh dilabeli **"Siap Produksi Komersial/Klinis"** sebelum gerbang tinjauan ahli yang melekat pada ADR `ACCEPTED` lulus secara eksplisit:
1. **Gerbang Klinis & Farmasi (`ADR-0005`, `OQ-15`, `OQ-16`, `OQ-21`–`OQ-23`, `OQ-26`):** Tinjauan dokter hewan & apoteker berlisensi atas batas pembekuan SOAP, alur amandemen `ENTERED_IN_ERROR`, protokol bedah/rawat inap, validasi interaksi obat, serta format buku besar obat terkendali.
2. **Gerbang Pajak & Pembayaran Indonesia (`ADR-0006`, `OQ-11`, `OQ-24`):** Tinjauan konsultan pajak/akuntansi atas PPN campuran jasa veteriner vs barang ritel, format penomoran faktur/nota kredit, dan kontrak rekonsiliasi payment gateway (Midtrans/Xendit) + QRIS Dinamis.
3. **Gerbang Residensi Data & Privasi UU PDP (`ADR-0007`, `ADR-0014`, `OQ-25`, `OQ-27`):** Tinjauan hukum untuk menetapkan penyedia storage produksi (`CLOUDFLARE_R2` vs `AWS_S3_JAKARTA`), batas minimum retensi arsip pasca-langganan (`>=365` hari), keabsahan tanda tangan elektronik persetujuan tindakan, serta klausul *opt-in* WhatsApp per tenant.
