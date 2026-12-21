# PetCare OS — Arsitektur Informasi & Hierarki Navigasi (v1)

- **Versi:** `2.0.0` (Finalisasi Fase 5 — Disinkronkan dengan `schema.prisma` Fase 3, `03-API-CONTRACT.md` / `OPENAPI.yaml` Fase 4 [280 endpoint, `snake_case`], dan 14 ADR berstatus `ACCEPTED` `0001`–`0014`)
- **Target & Tech Stack Frontend:** Next.js App Router + TypeScript + **TanStack Query (React Query)** (*data fetching & server cache*) + **TanStack Table** (`@tanstack/react-table`) + **Zustand** (*client/UI state*), *Responsive Web First* (Desktop `>=1280px`, Tablet Lanskap `1024–1279px`, Tablet Potret `768–1023px`, Seluler `<768px`).
- **Penutupan Audit:** Menyelesaikan `AR-36` (Isolasi URL Organisasi/Cabang multi-tab & navigasi modular), `AR-38` (Pembingkaian ruang kerja berbasis peran & tipe bisnis), serta kontrak konteks UI `ADR-0003` / `ADR-0008` / `ADR-0014`.

---

## 1. Prinsip Inti Arsitektur

1. **Satu Platform, Pengungkapan Modular Bertahap (`00-PROJECT-CONTEXT.md` §4):**
   - Sebuah petshop kecil tidak pernah melihat Bangsal Rawat Inap, Stepper Operasi, atau Catatan SOAP; sebaliknya, Rumah Sakit Hewan tidak pernah beroperasi pada layar datar khusus ritel.
   - `Organization.businessType` menentukan **pengaturan bawaan onboarding awal, preset dasbor, dan gaya terminologi**, sementara **`OrganizationEntitlement` (`module.*`)** + **`Permission` RBAC pada cabang aktif** secara ketat mengatur item navigasi dan tindakan apa saja yang diaktifkan.
2. **Navigasi UI Adalah Kenyamanan — Bukan Batas Otorisasi (`ADR-0008`):**
   - Setiap rute dan tombol aksi disaring di UI demi kejelasan, sementara pipeline guard backend NestJS 8-tahap dengan prinsip default-deny tetap menjadi satu-satunya batas keamanan otoritatif.
3. **Isolasi Tenant & Cabang Multi-Tab Berbasis URL (`Penutupan AR-36`):**
   - **JANGAN PERNAH** menyimpan `X-Organization-Id` atau `X-Branch-Id` aktif pada cookie global atau kunci `localStorage` yang dibagi antar-tab browser.
   - Setiap rute terautentikasi menyandikan organisasi aktif (`[orgSlug]`) dan—untuk area cakupan cabang—cabang aktifnya (`[branchCode]`) **secara langsung di jalur URL**.
   - Klien API frontend memetakan `(orgSlug → organization_id)` dan `(branchCode → branch_id)` per tab dari peta `/me/organizations` dalam memori dan menyuntikkan `X-Organization-Id` serta `X-Branch-Id` secara deterministik pada setiap permintaan. Membuka Tab 1 di *Cabang Kemang* dan Tab 2 di *Cabang BSD* menjamin **nol kebocoran permintaan lintas cabang**.
   - **Batas Tegas Manajemen State (`TanStack Query` vs `Zustand` vs `URL`):** Konteks tenant/cabang aktif hidup **100% di URL route** (dilarang disimpan di `localStorage` global Zustand lintas tab); seluruh *server state* dikelola oleh **TanStack Query** dengan `queryKey` berawalan `['org', organizationId, 'branch', branchId, ...]` (wajib `queryClient.clear()` saat logout, `SESSION_REVOKED`, atau pindah organisasi); **Zustand** hanya mengelola *ephemeral client/UI state* (sidebar, modal, keranjang POS aktif per cabang, penyangga draf SOAP per tab).
4. **Kesederhanaan Progresif untuk Cabang Tunggal:**
   - Ketika organisasi memiliki `branches.length === 1` (misalnya, Petshop tunggal atau Praktik Dokter Hewan mandiri), URL tetap menyertakan `/branch/[branchCode]` demi konsistensi arsitektur, **namun Pemilih Cabang (Branch Switcher) di bilah atas menyusut menjadi lencana statis yang ringkas** dan penetapan peran staf otomatis mengarah ke cabang tunggal tersebut tanpa memaksakan pemilih multi-cabang.
   - Ketika `branches.length > 1`, bilah atas menampilkan **Pil Konteks Cabang berkontras tinggi** (ditambah label warna/kode cabang) sehingga staf multi-cabang selalu menyadari di cabang mana mereka sedang bertransaksi.
5. **Disiplin Cakupan v1 yang Ketat (Area yang Ditunda Dikecualikan):**
   - Arsitektur Informasi (IA) v1 secara sengaja mengecualikan modul Fase 2+ yang belum disetujui/ditunda: **Laboratorium & Radiologi/DICOM**, **Bank Darah & ICU Lanjutan**, **Etalase E-commerce**, **Akuntansi Buku Besar (General Ledger) Penuh**, **Aplikasi Portal Pelanggan** (`ADR-0019`), **Laporan BI Lanjutan (`/reports/*`)**, **Workbench AI Asistif** (`ADR-0021`), dan **Reservasi Inventaris** (`ADR-0016`).

---

## 2. Peta Arsitektur Informasi Tingkat Atas

```mermaid
flowchart TD
  ROOT["Aplikasi Web PetCare OS"]

  ROOT --> AUTH["Area Autentikasi Publik (/auth/*)"]
  ROOT --> ONBOARD["Onboarding & Pemilih Organisasi (/select-org, /onboarding)"]
  ROOT --> TENANT["Area Aplikasi Tenant (/org/:orgSlug/*)"]
  ROOT --> PLATFORM["Area Admin Platform Terisolasi (/platform/*)"]

  AUTH --> A1["Masuk & Verifikasi MFA"]
  AUTH --> A2["Registrasi"]
  AUTH --> A3["Lupa / Atur Ulang Kata Sandi"]

  TENANT --> ORGWIDE["Area Tingkat Organisasi (/org/:orgSlug/*)"]
  TENANT --> BRSCOPED["Area Tingkat Cabang (/org/:orgSlug/branch/:branchCode/*)"]

  ORGWIDE --> O1["Ringkasan Organisasi & Ikhtisar Multi-Cabang"]
  ORGWIDE --> O2["Pelanggan & Hewan (CRM Tingkat Organisasi + Lini Masa Lintas Cabang)"]
  ORGWIDE --> O3["Katalog Master (Produk, Layanan, Prosedur, Diagnosis, Pajak, Obat)"]
  ORGWIDE --> O4["Inventaris Pusat & Pemasok"]
  ORGWIDE --> O5["Pengaturan Organisasi, Cabang, Staf & Peran Per-Cabang"]
  ORGWIDE --> O6["Langganan, Entitlement & Penggunaan"]
  ORGWIDE --> O7["Tata Kelola: Persetujuan, Protokol, Log Audit & Log Akses Medis"]
  ORGWIDE --> O8["Webhook Keluar & Notifikasi Pengguna"]

  BRSCOPED --> B1["Dasbor Peran & Cabang"]
  BRSCOPED --> B2["Front Desk: Janji Temu & Antrean Walk-In"]
  BRSCOPED --> B3["Klinis: Kunjungan (SOAP), Vaksinasi, Persetujuan Medis, Rujukan"]
  BRSCOPED --> B4["Farmasi: Resep, Workbench Penyerahan Obat, Batch, Log Obat Terkendali, Penarikan"]
  BRSCOPED --> B5["Rumah Sakit: Papan Bangsal/Tempat Tidur, Rawat Inap, Pencatatan Perawatan, Triase Darurat"]
  BRSCOPED --> B6["Bedah: Jadwal & Stepper Operatif 8-Langkah"]
  BRSCOPED --> B7["Layanan Hewan: Pemesanan Grooming & Papan Penitipan Komersial"]
  BRSCOPED --> B8["Inventaris & Pengadaan Cabang: Saldo, Buku Besar, Stock Opname, Transfer, PO, GRN"]
  BRSCOPED --> B9["POS & Keuangan: Sesi Kas, POS Ritel, Faktur, Pembayaran, Nota Kredit, Refund, Pengeluaran"]
  BRSCOPED --> B10["Tata Kelola Cabang: Insiden Klinis & Sumber Daya Cabang"]

  PLATFORM --> P1["Izin Akses Darurat / Break-Glass (Wajib MFA)"]
  PLATFORM --> P2["Diagnostik Tenant Khusus Metadata (SOAP/Berkas Disensor)"]
```

---

## 3. Hierarki Rute URL & Pengikatan Cakupan

| Namespace URL | Pola Cakupan | Header Konteks yang Disuntikkan | Contoh Umum |
|---|---|---|---|
| `/auth/*` | `PUBLIC` | Tidak ada (`Origin` + `X-CSRF-Token` pada login/refresh berbasis cookie) | `/auth/login`, `/auth/mfa`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password` |
| `/select-org`, `/onboarding`, `/me/*` | `AUTH_ONLY` | Cookie + `X-CSRF-Token` | `/select-org`, `/onboarding`, `/me/security` (pendaftaran/konfirmasi MFA) |
| `/org/[orgSlug]/*` | `ORG_WIDE` / `ORG_READ_BRANCH_WRITE` | `X-Organization-Id` *(opsional `X-Branch-Id` jika pengguna memiliki konteks cabang aktif untuk aksi pembuatan cepat)* | `/org/pawcare/customers`, `/org/pawcare/pets/[petId]`, `/org/pawcare/catalogs/products`, `/org/pawcare/settings/staff`, `/org/pawcare/governance/audit-logs` |
| `/org/[orgSlug]/branch/[branchCode]/*` | `BRANCH_SCOPED` | `X-Organization-Id` **DAN** `X-Branch-Id` (wajib) | `/org/pawcare/branch/kmg/dashboard`, `.../appointments`, `.../encounters/[id]`, `.../pharmacy/dispensing`, `.../hospital/ward-board`, `.../pos`, `.../invoices` |
| `/platform/*` | `PLATFORM_ADMIN` | Area terpisah (`User.principalType = PLATFORM_ADMIN` + MFA) | `/platform/access-grants`, `/platform/organizations/[orgId]/diagnostics` |

### Aturan Navigasi Kesinambungan Klinis Lintas Cabang (`ADR-0003`)
- Mengklik hewan mana pun dari layar mana pun akan menavigasi ke rute **Pasien 360 Tingkat Organisasi** (`/org/[orgSlug]/pets/[petId]`), sambil mempertahankan `branchCode` aktif terakhir pemanggil dalam query/state navigasi (`?from_branch=kmg`) sehingga staf klinis dapat membaca lini masa lengkap lintas cabang hewan tersebut (`ORG_READ_BRANCH_WRITE`, diaudit melalui `MedicalAccessLog`) dan langsung mengklik **"Kunjungan Baru di Kemang"** (mengarah langsung ke `/org/[orgSlug]/branch/kmg/encounters/new?pet_id=...`).
- Membuka kunjungan historis yang dibuat di *Cabang BSD* saat sedang aktif di *Cabang Kemang* akan membuka kunjungan tersebut dalam **Tampilan Lintas Cabang Hanya-Baca** dengan banner informasi eksplisit: *"Tercatat di Cabang BSD — hanya-baca dari Cabang Kemang. Beralih ke Cabang BSD untuk membuat amandemen (jika berwenang)."*

---

## 4. Hierarki Navigasi (Arsitektur Shell 4-Tingkat)

### Tingkat 1 — Bilah Atas Aplikasi Global (tinggi tetap `56px`)
- **Kiri:** Tanda merek PetCare OS + **Pemilih Organisasi** (hanya ditampilkan jika pengguna memiliki keanggotaan `> 1` organisasi; jika tidak, berupa nama organisasi statis) + **Pemilih Konteks Cabang** (pil berkontras tinggi ketika `branches.length > 1`; label cabang statis ringkas saat cabang tunggal; mengklik akan membuka pemilih cabang dengan penjaga draf belum tersimpan).
- **Tengah:** **Perintah Global & Pencarian Pasien/Pelanggan (`Cmd/Ctrl + K`)** — memicu pencarian `pg_trgm` dengan debounce melintasi Pelanggan, Hewan (nama/mikrocip), Produk (SKU/barkode), serta pintasan navigasi cepat yang disaring berdasarkan entitlement & izin aktif.
- **Kanan:**
  - **Indikator Sesi Kas Aktif** *(terlihat bagi peran POS/Kasir: tombol cepat `Shift Terbuka` hijau atau `Belum Ada Shift` kuning amber)*.
  - **Pil Status Langganan / Luring** *(hanya ditampilkan saat status `TRIAL`, `GRACE_PERIOD`, mode hanya-baca `SUBSCRIPTION_SUSPENDED`, atau browser sedang luring)*.
  - **Lonceng Notifikasi** (`GET /notifications`, lencana jumlah belum dibaca, kotak masuk geser-keluar + `PATCH /notifications/:id/read`).
  - **Menu Pengguna** (Profil, ringkasan Peran Cabang Aktif, Keamanan MFA `/me/security`, Preferensi Notifikasi, Bahasa `ID / EN`, Keluar `POST /auth/logout`).

### Tingkat 2 — Bilah Samping Kiri yang Dapat Dilipat (`240px` terbuka / `64px` rel ikon pada Tablet Lanskap)
Dikelompokkan ke dalam **6 zona operasional yang tenang dan mudah dipindai** (zona kosong disembunyikan otomatis apabila tipe bisnis atau peran tidak memiliki akses):

| Zona | Item Navigasi (Disaring Entitlement & Izin) |
|---|---|
| **1. Ruang Kerja** | `Dasbor` (beranda khusus peran), `Persetujuan` (jika memiliki `governance.approval.read`) |
| **2. Front Desk & CRM** | `Janji Temu & Antrean`, `Pelanggan`, `Hewan / Pasien` |
| **3. Klinis & Perawatan** | `Kunjungan (SOAP)`, `Farmasi & Penyerahan Obat`, `Rawat Inap & Gawat Darurat`, `Bedah` |
| **4. Layanan Hewan** | `Grooming`, `Penitipan (Boarding)` *(dipisahkan secara ketat dari Rawat Inap)* |
| **5. Niaga & Pasokan** | `POS & Shift Kas`, `Faktur & Pembayaran`, `Pengeluaran`, `Inventaris`, `Pengadaan` |
| **6. Administrasi** | `Katalog Master`, `Cabang & Staf`, `Tata Kelola & Audit`, `Langganan & Integrasi`, `Pengaturan Organisasi` |

### Tingkat 3 — Tab Kontekstual Dalam Halaman & Header Aksi
- Breadcrumb (`Organisasi / Cabang / Modul / Kode Rekaman`), Judul Halaman + Lencana Status, CTA Aksi Utama (rata kanan, disaring izin), serta sub-tab horizontal (misalnya, di dalam Pasien 360: `Ringkasan | Lini Masa | Klinis | Vaksin | Resep | Grooming & Penitipan | Dokumen | Pemilik`; di dalam Inventaris: `Saldo | Buku Besar | Penyesuaian | Stock Opname | Transfer | Gudang`).

### Tingkat 4 — Navigasi Bawah Seluler (khusus `<768px`, maks. 4–5 item)
- Bilah tab bawah yang dioptimalkan per peran (`Beranda`, `Cari/Pasien`, `Tugas Utama` [mis. `Antrean` untuk Resepsionis, `Bangsal` untuk Perawat, `Grooming` untuk Groomer, `Janji Temu` untuk Dokter Hewan], `Notifikasi`, `Laci Lainnya`). Kisi desktop berat (katalog penuh POS, kisi massal Stock Opname, grafik Anestesi Bedah, matriks Log Audit) tetap dapat diakses pada tablet/desktop dengan panduan responsif yang jelas.

---

## 5. Matriks Visibilitas Modular di Seluruh 7 Tipe Bisnis

*Legenda: **Aktif Bawaan** = diaktifkan oleh preset onboarding tipe bisnis (`OrganizationEntitlement = true`); **Opsional** = entitlement tambahan yang dapat diaktifkan melalui paket langganan; **Tersembunyi** = dihilangkan dari navigasi kecuali diberikan entitlement secara eksplisit.*

| Zona Navigasi / Modul | Kode Entitlement | 1. Petshop (`PETSHOP`) | 2. Grooming (`GROOMING`) | 3. Boarding (`BOARDING`) | 4. Praktik Dokter Hewan (`VET_PRACTICE`) | 5. Klinik Hewan (`VET_CLINIC`) | 6. Rumah Sakit Hewan (`ANIMAL_HOSPITAL`) | 7. Grup Multi-Cabang (`MIXED`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Dasbor** | Inti | Aktif Bawaan (Ritel) | Aktif Bawaan (Layanan) | Aktif Bawaan (Penitipan) | Aktif Bawaan (Klinis) | Aktif Bawaan (Klinik) | Aktif Bawaan (Rumah Sakit) | Aktif Bawaan (Konsolidasi + Cabang) |
| **Pelanggan & Hewan** | Inti | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan (Tingkat Organisasi) |
| **Janji Temu & Antrean** | Inti | Tersembunyi | Aktif Bawaan | Opsional | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan |
| **Kunjungan (SOAP), Vaksin, Persetujuan Medis** | `module.clinical` | Tersembunyi | Tersembunyi | Tersembunyi | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Per Paket / Cabang |
| **Farmasi & Penyerahan Obat** | `module.pharmacy` | Tersembunyi | Tersembunyi | Tersembunyi | Opsional | Aktif Bawaan | Aktif Bawaan | Per Paket / Cabang |
| **Bangsal Rawat Inap & Gawat Darurat** | `module.hospital` | Tersembunyi | Tersembunyi | Tersembunyi | Tersembunyi | Opsional | Aktif Bawaan | Per Paket / Cabang |
| **Bedah & Anestesi** | `module.surgery` | Tersembunyi | Tersembunyi | Tersembunyi | Tersembunyi | Opsional | Aktif Bawaan | Per Paket / Cabang |
| **Pemesanan Grooming** | `module.grooming` | Opsional | Aktif Bawaan | Opsional | Tersembunyi | Opsional | Opsional | Per Paket / Cabang |
| **Penitipan Komersial (Boarding)** | `module.boarding` | Opsional | Opsional | Aktif Bawaan | Tersembunyi | Opsional | Opsional | Per Paket / Cabang |
| **POS & Sesi Kas** | `module.pos` | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Opsional | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan |
| **Faktur, Pembayaran, Nota Kredit, Refund, Pengeluaran** | Inti | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan |
| **Inventaris (Produk, Gudang, Buku Besar, Opname, Transfer)** | `module.inventory` | Aktif Bawaan | Opsional | Opsional | Opsional | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan (+ Gudang Pusat) |
| **Pengadaan (Pemasok, PO, GRN, Retur)** | `module.procurement` | Aktif Bawaan | Opsional | Opsional | Opsional | Aktif Bawaan | Aktif Bawaan | Aktif Bawaan |
| **Tata Kelola (Persetujuan, Protokol, Insiden, Audit)** | Inti / `module.clinical` | Audit/Persetujuan | Audit/Persetujuan | Audit/Persetujuan | Tata Kelola Klinis Penuh | Tata Kelola Klinis Penuh | Tata Kelola Klinis Penuh | Tata Kelola Org + Cabang Penuh |
| **Webhook Keluar** | `module.webhooks` | Opsional | Opsional | Opsional | Opsional | Opsional | Opsional | Opsional (Enterprise) |
| **WA Gateway per Tenant & Templat** | `module.whatsapp` | Opsional | Opsional | Opsional | Opsional | Opsional | Opsional | Opsional (Pro/Enterprise) |
| **Promo, Voucher & Loyalitas Poin** | `module.loyalty` | Aktif Bawaan | Aktif Bawaan | Opsional | Opsional | Opsional | Opsional | Aktif Bawaan |
| **Pemilih Multi-Cabang & Ringkasan Organisasi** | `limit.max_branches > 1` | Diciutkan jika 1 | Diciutkan jika 1 | Diciutkan jika 1 | Diciutkan jika 1 | Diciutkan jika 1 | Diperluas jika >1 | **Diperluas Menonjol** |

---

## 6. UX Kedaluwarsa Langganan & Kesinambungan Hanya-Baca (`ADR-0014`)

Ketika `Subscription.status` memasuki `GRACE_PERIOD` atau `SUSPENDED` / `EXPIRED`:
- **`GRACE_PERIOD` (bawaan 14 hari):** Banner kuning amber non-pemblokir ditampilkan kepada `ORG_OWNER` / `BRANCH_MANAGER` lengkap dengan tautan perpanjangan; alur kerja klinis dan operasional tetap berjalan tanpa hambatan.
- **`SUSPENDED` / `POST_LAPSE_READ_ONLY` (bawaan 365+ hari):**
  - Banner atas persisten di seluruh shell aplikasi menjelaskan mode kesinambungan arsip hanya-baca.
  - Seluruh CTA tulis (`Kunjungan Baru`, `Penjualan Baru`, `Pemesanan Baru`, `Finalisasi`, `Serahkan Obat`, `Terbitkan Faktur`) dinonaktifkan dengan tooltip yang merujuk pada `SUBSCRIPTION_SUSPENDED`.
  - **Layar Klinis Historis (`Hewan`, `Lini Masa`, `Kunjungan`, `Resep`, `Rawat Inap`, `Bedah`) dan Keuangan (`Faktur`, `Pembayaran`, `Log Audit`) tetap 100% dapat dijelajahi dan dicetak** demi keselamatan pasien serta retensi pajak/hukum (`ADR-0014`).
