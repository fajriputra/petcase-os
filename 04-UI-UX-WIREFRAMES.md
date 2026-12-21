# PetCare OS — Arsitektur UI/UX Kanonis, Tata Letak & Wireframe (v2.0.0 — Finalisasi Fase 5)

- **Versi:** `2.1.0` (Finalisasi Fase 5 + Paket Pelengkap Fase 1 — Disinkronkan dengan `schema.prisma` [161 model, 59 enum], `03-API-CONTRACT.md` & `docs/api/OPENAPI.yaml` [306 endpoint, simetri wire `snake_case` penuh, 21 rute idempoten, 46 `error.sub_code`], serta seluruh 14 ADR berstatus `ACCEPTED` `0001`–`0014`).
- **Target & Tech Stack Frontend:** Next.js App Router + TypeScript + **TanStack Query (React Query)** untuk *server-state fetching & caching* + **TanStack Table (`@tanstack/react-table`)** untuk seluruh *DataTable* & grid operasional + **Zustand** untuk *client/UI state* — *Responsive Web First* (Desktop `>=1280px`, Tablet Lanskap `1024–1279px` sebagai perangkat utama klinis, Tablet Potret `768–1023px`, Seluler `<768px`).
- **7 Tipe Bisnis yang Didukung:** `PETSHOP`, `GROOMING`, `BOARDING`, `VET_PRACTICE`, `VET_CLINIC`, `ANIMAL_HOSPITAL`, serta Grup Enterprise Multi-Cabang (`MIXED` / multi-cabang lintas tipe bisnis apa pun).
- **Penutupan Audit UI/UX Fase 1:** Menutup `AR-36` (isolasi Org/Cabang multi-tab berbasis URL & navigasi modular), `AR-37` (wireframe lengkap untuk seluruh alur klinis/farmasi/keuangan/pengadaan/tata kelola/onboarding berisiko tinggi), `AR-38` (seluruh 9 dasbor peran + rumus KPI yang diturunkan secara ketat dari endpoint v1 yang disetujui), dan `AR-39` (templat cetak termal/label/A4, fokus *barcode wedge*, pemulihan konflik SOAP `409` & penyangga draf per tab, WCAG 2.1 AA).
- **Spesifikasi Pendamping Fase 5:**
  - `docs/ui/INFORMATION-ARCHITECTURE.md` — Pohon IA, perutean URL & isolasi multi-tab, *shell* navigasi 4 tingkat, matriks visibilitas 7 tipe bisnis, serta kontinuitas baca-saja (*read-only*) saat masa tenggang/kedaluwarsa `ADR-0014`.
  - `docs/ui/ROLE-NAVIGATION-MATRIX.md` — Izin menu untuk 9 peran sistem, resolusi peran dinamis per cabang, spesifikasi 9 dasbor peran, serta rumus KPI operasional v1 terstandar.
  - `docs/ui/PAGE-INVENTORY.md` — Inventaris lengkap 73 halaman v1 (`PG-01`–`PG-73`, termasuk Jam Operasional/QRIS Statis, Pusat Integrasi Payment & WA Gateway, Promo/Voucher, dan Program Loyalitas) yang dipetakan 1-ke-1 ke 306 endpoint `/api/v1` (+ peta resmi Fase 2+).
  - `docs/ui/COMPONENT-SPECIFICATION.md` — Token visual, katalog komponen pakai ulang, formulir/validasi `snake_case` OpenAPI, tabel *cursor*/filter, dialog konfirmasi ireversibel, *state* error/kosong/memuat/izin/offline, matriks responsif, dan aksesibilitas WCAG 2.1 AA.
  - `docs/ui/USER-FLOWS.md` — Diagram Mermaid *end-to-end* untuk seluruh 13 alur kerja operasional prioritas.

---

## 1. Filosofi Desain & Batasan Visual

1. **Tenang & Terpercaya Berstandar Klinis:** Permukaan dasar terang netral, satu warna merek utama (*single primary brand hue*), grid spasi 8-poin, dan angka tabular (`tabular-nums`) untuk mata uang (`DECIMAL(20,4)`), kuantitas (`DECIMAL(20,6)`), tanda vital, dan cap waktu.
2. **Semantik Utamakan Keselamatan (Jangan Pernah Hanya Warna):** Setiap tingkat kegawatan klinis, alergi, kedaluwarsa/penarikan *batch*, dan status faktur memadukan **Warna + Ikon + Label Teks Terlokalisasi** (`ID` / `EN`).
3. **Pengungkapan Modular Progresif (*Progressive Modular Disclosure*):** Petshop kecil hanya melihat Ritel, POS, Inventaris, Pengadaan, dan Pelanggan; Rumah Sakit Hewan melihat Bangsal Rawat Inap, Darurat/UGD, Bedah, Farmasi, dan SOAP. Organisasi cabang tunggal secara otomatis menciutkan kontrol pengalih cabang (*branch-switcher*).
4. **Isolasi Multi-Tab Berbasis URL (`AR-36`):** `X-Organization-Id` & `X-Branch-Id` aktif diselesaikan secara eksklusif dari `/org/[orgSlug]/branch/[branchCode]/...` — tidak pernah dari penyimpanan global bersama lintas tab.
5. **Disiplin Cakupan v1 yang Ketat:** Nol tautan sidebar atau layar v1 untuk modul Fase 2+ yang ditangguhkan (**Laboratorium/Radiologi**, **Bank Darah/ICU Lanjutan**, **Ecommerce**, **Buku Besar Umum Penuh**, **Portal Pelanggan**, **BI `/reports/*`**, **AI Asistif**, **Reservasi Stok**).

---

## 2. Wireframe Shell Aplikasi (Desktop, Tablet & Seluler)

### 2.1 Desktop (`>=1280px`) & Tablet Lanskap (`1024–1279px` — Sidebar otomatis menciut menjadi Rel Ikon 64px)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ [PetCare OS]  Org: PawCare Group ▼  [● Cabang: Kemang (KMG) ▼]  [Cmd+K ...]  │
│                                      [Shift: OPEN] [Notif (3)] [drh. Andi ▼] │
├──────────────────┬───────────────────────────────────────────────────────────┤
│ [Banner Opsional: GRACE_PERIOD / SUBSCRIPTION_SUSPENDED (Baca-Saja)/OFFLINE] │
├──────────────────┼───────────────────────────────────────────────────────────┤
│ RUANG KERJA      │ PawCare / Kemang / Klinis / Pemeriksaan                   │
│  ● Dasbor        │ Pemeriksaan                        [+ Pemeriksaan Baru]   │
│  ○ Persetujuan(2)│                                                           │
│                  │ ┌───────────────────────────────────────────────────────┐ │
│ RESEPSI & CRM    │ │ [FilterBar: Cari | Status ▼ | Dokter ▼ | Tanggal ▼]   │ │
│  ○ Janji Temu    │ ├───────────────────────────────────────────────────────┤ │
│  ○ Antrean       │ │                                                       │ │
│  ○ Pelanggan     │ │            Ruang Kerja Operasional Utama              │ │
│  ○ Pasien        │ │        (DataTable / Workbench / Tampilan Detail)      │ │
│                  │ │                                                       │ │
│ KLINIS & RAWAT*  │ └───────────────────────────────────────────────────────┘ │
│  ○ Pemeriksaan   │                                                           │
│  ○ Farmasi       │                                                           │
│  ○ Rawat Inap    │                                                           │
│  ○ Bedah         │                                                           │
│                  │                                                           │
│ LAYANAN HEWAN*   │                                                           │
│  ○ Grooming      │                                                           │
│  ○ Penitipan     │                                                           │
│                  │                                                           │
│ KOMERSIAL*       │                                                           │
│  ○ POS & Shift   │                                                           │
│  ○ Faktur        │                                                           │
│  ○ Inventaris    │                                                           │
│  ○ Pengadaan     │                                                           │
│                  │                                                           │
│ ADMIN*           │                                                           │
│  ○ Katalog       │                                                           │
│  ○ Staf & Peran  │                                                           │
│  ○ Audit & Kelola│                                                           │
│  ○ Pengaturan    │                                                           │
└──────────────────┴───────────────────────────────────────────────────────────┘
* Bagian difilter secara dinamis oleh OrganizationEntitlement + RBAC cabang aktif.
```

### 2.2 Shell Operasi Cepat Seluler (`<768px`)

```text
┌──────────────────────────────────┐
│ [≡] Kemang (KMG) ▼   [🔍] [🔔 3] │
├──────────────────────────────────┤
│ Daftar Kartu Pasien / Bangsal    │
│ ┌──────────────────────────────┐ │
│ │ Mochi (Kucing · 4,2 kg)      │ │
│ │ [⚠ Alergi: Penicillin]       │ │
│ │ Bed A02 · Vital jadwal 10:00 │ │
│ │ [Catat Vital]  [Buka Rekam]  │ │
│ └──────────────────────────────┘ │
├──────────────────────────────────┤
│ [Beranda][Hewan][Bangsal*][Info] │
└──────────────────────────────────┘
* Tab tengah menyesuaikan peran utama (Antrean / Bangsal / Grooming / Janji).
```

---

## 3. Onboarding, Pengaturan Cabang & Matriks Peran Staf Per Cabang (Penutupan `AR-37`)

### 3.1 Wizard Onboarding Organisasi (`PG-06` — 7 Tipe Bisnis)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Selamat Datang di PetCare OS       Langkah 1 dari 4: Pilih Tipe Bisnis Anda  │
│ [● Tipe Bisnis] ─ [○ Profil Org] ─ [○ Lokal & Pajak] ─ [○ Cabang Pertama]    │
├──────────────────────────────────────────────────────────────────────────────┤
│ Pilih prasetel terdekat dengan bisnis Anda (modul tetap dapat dikonfigurasi):│
│                                                                              │
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐               │
│ │ [Toko] Petshop   │ │ [Gunt] Grooming  │ │ [Rumah] Boarding │               │
│ │ POS & Inventaris │ │ Booking & Foto   │ │ Kamar Komersial  │               │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘               │
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐               │
│ │ [Stet] Praktik   │ │ [Klnk] Klinik    │ │ [RSH] RS Hewan   │               │
│ │ SOAP & Janji     │ │ Klinis + Farmasi │ │ Bangsal + Bedah  │               │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘               │
│ ┌────────────────────────────────────────────────────────────┐               │
│ │ [Jaringan] Grup Multi-Cabang / Campuran (Kombinasi Modul)  │               │
│ └────────────────────────────────────────────────────────────┘               │
│                                                              [Lanjutkan ->]  │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Laci Keanggotaan Staf & Penugasan Peran Per Cabang (`PG-12` — `ADR-0008`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Ubah Akses Staf: drh. Andi Pratama (andi@pawcare.id)     Status: [ACTIVE ▼]  │
├──────────────────────────────────────────────────────────────────────────────┤
│ Mode Akses Cabang:   (●) Cabang Eksplisit    ( ) Semua Cabang (Org-Wide)     │
│                                                                              │
│ Matriks Peran Per Cabang (Katalog peran level org ditetapkan per cabang):    │
│ ┌────────────────────┬─────────────────────────────────────────────────────┐ │
│ │ Cakupan / Cabang   │ Peran Ditugaskan (Tidak boleh melebihi izin pembuat)│ │
│ ├────────────────────┼─────────────────────────────────────────────────────┤ │
│ │ Org-Wide (Semua)   │ [Belum dipilih + Tambah peran]                      │ │
│ │ ☑ Kemang (KMG)     │ [BRANCH_MANAGER ×] [VETERINARIAN ×] [+ Tambah]      │ │
│ │ ☑ BSD City (BSD)   │ [VETERINARIAN ×]                    [+ Tambah]      │ │
│ │ ☐ Senopati (SNP)   │ (Tidak ada akses cabang yang diberikan)             │ │
│ └────────────────────┴─────────────────────────────────────────────────────┘ │
│ Catatan: Org cabang tunggal otomatis menyederhanakan jadi daftar cek datar.  │
│ ℹ Mengubah status ke SUSPENDED/REVOKED langsung memutus sesi yang aktif.     │
│                                                 [Batal]  [Simpan Penugasan]  │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Wireframe Dasbor Peran (Seluruh 9 Peran Sistem — Penutupan `AR-38`)

### 4.1 Pemilik Organisasi (Org Owner) — Ringkasan Multi-Cabang (`PG-08`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ PawCare Group — Ringkasan Organisasi                Periode: [Bulan Ini ▼]   │
├─────────────────┬─────────────────┬─────────────────┬────────────────────────┤
│ Kas Terkumpul   │ Piutang Berjalan│ Pengeluaran     │ Kunjungan / Order Aktif│
│ Rp 248.500.000  │ Rp 19.200.000   │ Rp 64.100.000   │ 142 Janji · 18 Bangsal │
│ (Tunai/Selesai) │ (Terbit blm lns)│ (Tercatat)      │ (Hari ini lokal cabang)│
├─────────────────┴─────────────────┴─────────────────┴────────────────────────┤
│ Ringkasan Operasional Cabang (Klik cabang untuk masuk ke ruang kerjanya)     │
│ Cabang         | Shift  | Terkumpul Hr Ini| Janji/Antre | Rawat Inap | Buka  │
│ Kemang (KMG)   | OPEN   | Rp 14.200.000   | 28 / 4 tggu | 10/16 bed  | [Go→] │
│ BSD City (BSD) | OPEN   | Rp  9.850.000   | 19 / 2 tggu |  8/12 bed  | [Go→] │
├──────────────────────────────────────┬───────────────────────────────────────┤
│ Menunggu Persetujuan (3)             │ Utilisasi Paket & Entitlement         │
│ • PO-2026-041 (Kemang · Rp 8,5 jt)   │ Cabang: 2 / 5     Staf: 18 / 30       │
│ • Stock Count SC-019 (BSD · 4 selish)│ SKU Stok Rendah: 7 | Exp 30h: 4       │
└──────────────────────────────────────┴───────────────────────────────────────┘
```

### 4.2 Dasbor Resepsionis / Front Desk (`PG-09`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Front Desk — Kemang (KMG)    [+ Daftar Pelanggan/Hewan]    [+ Janji Baru]    │
├──────────────────┬──────────────────┬──────────────────┬─────────────────────┤
│ Terjadwal Hr Ini │ Antre Walk-In    │ Check-In / Layani│ Menunggu Konfirmasi │
│       32         │        5         │        7         │         4           │
├──────────────────┴──────────────────┴──────────────────┴─────────────────────┤
│ Antrean Check-In & Walk-In Langsung                  [+ Tiket Walk-In]       │
│ Waktu/No| Pasien  | Pemilik | Layanan      | Status      | Aksi Cepat        │
│ Q-014   | Mochi   | Fajri   | Konsul (Drh) | WAITING     | [Panggil] [Mulai] │
│ 09:30   | Milo    | Sari    | Vaksinasi    | CONFIRMED   | [Check In]        │
│ 10:00   | Coco    | Budi    | Grooming     | CHECKED_IN  | [Buka Intake]     │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 4.3 Dokter Hewan (`Hari Klinis Saya`), Perawat Hewan (`Daftar Tugas Keperawatan`), Apoteker (`Meja Farmasi`), Kasir (`Shift POS`), Manajer Inventaris & Groomer

```text
┌─── DOKTER HEWAN (PG-09) ────────────┐ ┌─── PERAWAT HEWAN (PG-09) ────────────┐
│ [Janji: 9] [Draf Blm Final: 2!]     │ │ [Bed: 12/16] [⚠ Kritis: 2]           │
│ [Bedah: 2] [Pasien Inap Saya: 4]    │ │ [Jadwal Vital: 3] [Cek Pra-Op: 1]    │
│ 09:00 Mochi · Konsul  [Lanjut SOAP] │ │ A02 Milo [CRITICAL] [Vital] [MAR]    │
│ 09:30 Milo  · Vaksin  [Mulai SOAP]  │ │ A01 Mochi [STABLE]  [Catatan Rawat]  │
│ 11:00 Bella · Steril  [Buka Stepper]│ │ Serah Terima Shift: 1 belum dibaca   │
└─────────────────────────────────────┘ └──────────────────────────────────────┘

┌─── APOTEKER (PG-09) ────────────────┐ ┌─── KASIR (PG-09) ────────────────────┐
│ [Tunggu Review: 3] [Authorized: 5]  │ │ [Shift: OPEN 08:00] [Penjualan: 14]  │
│ [Exp <=30h: 4]     [Ditarik: 0]     │ │ [Faktur Blm Lunas: 6] [QRIS Tggu: 1] │
│ RX-108 Mochi [⚠ Alergi]   [Review]  │ │ [Buka POS (F2)] [Kas In/Out] [Tutup] │
│ RX-105 Milo  [sisa 2/3]   [Serah]   │ │ INV-402 Mochi Rp 420.000 [Tagih]     │
│ Exp: Amox B-22 (12h)   [Lihat FEFO] │ │ INV-399 Milo  [QRIS PENDING ⏳]      │
└─────────────────────────────────────┘ └──────────────────────────────────────┘

┌─── MANAJER INVENTARIS (PG-09) ──────┐ ┌─── GROOMER (PG-09) ──────────────────┐
│ [Bawah Reorder: 7] [PO Terbuka: 3]  │ │ [Booking Hr Ini: 8] [Berjalan: 2]    │
│ [Transfer Jalan: 2] [Opname: 1]     │ │ [Selesai: 3] [Log Penitipan Tggu: 4] │
│ Rendah: Royal Canin 2kg (2/10)[+ PO]│ │ 09:00 Coco · Full Groom [Ceklis]     │
│ GRN Tggu: PO-041 Pemasok A [Terima] │ │ 10:30 Luna · Med Bath   [Foto]       │
│ Transfer TR-09 dr Pusat    [Terima] │ │ Penitipan R-03 Max      [Log Harian] │
└─────────────────────────────────────┘ └──────────────────────────────────────┘
```

*(Catatan: `BRANCH_MANAGER` menampilkan ringkasan operasional cabang yang ringkas, menggabungkan Status Shift, Persetujuan Tertunda, Insiden Klinis Terbuka, Janji Temu/Okupansi, serta Stok Kedaluwarsa/Rendah.)*

---

## 5. Ruang Kerja Inti Klinis, Farmasi, Rawat Inap & Bedah

### 5.1 Profil Pasien 360 & Lini Masa Klinis Lintas Cabang (`PG-21`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Foto] MOCHI   Kucing · Domestik · Betina · 2 th 4 bln      Berat: 4,20 kg   │
│ Pemilik Utama: Fajri Putra (+62 812...) [Pindah Pemilik]  Chip: 90011800...  │
│ PERINGATAN: [⚠ Alergi BERAT: Penicillin (✓ Terverifikasi Klinisi)]           │
│             [ℹ Kronis: Asma Feline (Dilaporkan Pemilik — Verifikasi)]        │
├──────────────────────────────────────────────────────────────────────────────┤
│ Ringkasan | [Lini Masa*] | Periksa | Vaksin | Resep | Layanan | Dok | Pemlk  │
├──────────────────────────────────────────────────────────────────────────────┤
│ Filter: [Semua Tipe ▼] [Semua Cabang ▼]           [+ Pemeriksaan Baru (KMG)] │
│ ℹ Pembacaan klinis lintas cabang diaudit otomatis (MedicalAccessLog).        │
│                                                                              │
│ ● 16 Des 2026 · [Cabang: Kemang] · Konsultasi · [FINALIZED]  drh. Andi       │
│   DX: Dermatitis Alergi · Resep: 2 item · [Lihat Pemeriksaan]                │
│ ● 14 Nov 2026 · [Cabang: BSD]    · Konsultasi · [AMENDED]    drh. Sinta      │
│   DX: Infeksi Sal. Napas · 1 Adendum · [Lihat Baca-Saja (BSD)]               │
│ ● 05 Okt 2026 · [Cabang: Kemang] · Vaksinasi  · Rabies Lot #RB-992 [Cetak]   │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Workbench SOAP Pemeriksaan + Finalisasi + Tampilan Amendemen Berdampingan (`PG-27` — `ADR-0005` & `AR-37`/`AR-39`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ [PatientHeader: MOCHI · 4,20 kg · ⚠ Alergi Penicillin (Terverifikasi)]       │
├──────────────────────────────────────────────────────────────────────────────┤
│ Pemeriksaan #ENC-2026-0881 (Kemang)  Status: [IN_PROGRESS] v3 · Tsimpn 14:22 │
│ [S-Subjektif] [O-Objektif] [A-Asesmen] [P-Rencana & Resep] [Lampiran (2)]    │
├────────────────────────────────────────┬─────────────────────────────────────┤
│ S — Subjektif                          │ Panel Samping Klinis Cepat          │
│ ┌────────────────────────────────────┐ │ • Tanda Vital Tercatat (O):         │
│ │ Pemilik lapor garuk telinga 3 hr...│ │   Suhu: 38,6 °C · HR: 140 bpm       │
│ └────────────────────────────────────┘ │ • Diagnosis (A):                    │
│ O — Objektif & Pemeriksaan Fisik       │   + Otitis Eksterna (Utama)         │
│ ┌────────────────────────────────────┐ │ • Resep (P):                        │
│ │ Eritema telinga kiri, eksudat rgn..│ │   RX-109 [DRAFT — 0 stok dipotong]  │
│ └────────────────────────────────────┘ │ • Berkas (2 READY):                 │
│ A — Asesmen | P — Rencana & Kontrol    │   ear_swab.jpg (S3 Privat)          │
├────────────────────────────────────────┴─────────────────────────────────────┤
│ [Simpan Draf (Ctrl+S)] [Kirim Review] [Batalkan Draf...] [Finalisasi & TTD ✓]│
└──────────────────────────────────────────────────────────────────────────────┘

--- STATUS PASCA-FINALISASI (FINALIZED / AMENDED) ---
┌──────────────────────────────────────────────────────────────────────────────┐
│ 🔒 FINALIZED drh. Andi · 16 Des 14:40 · SOAP & 2 berkas terkunci permanen    │
│    Unggah baru ke ENCOUNTER diblokir — lampirkan berkas melalui Amendemen.   │
├──────────────────────────────────────┬───────────────────────────────────────┤
│ REKAM ASLI TERFINALISASI (Baca-Saja) │ LOG AMENDEMEN (Append-Only)           │
│ S: Pemilik lapor garuk telinga...    │ ┌───────────────────────────────────┐ │
│ O: Suhu 38,6 °C · Eritema telinga    │ │ #1 ADDENDUM · 16 Des 16:05        │ │
│ A: Otitis Eksterna                   │ │ Penulis: drh. Andi                │ │
│ P: Tetes telinga 2x/hari 7 hari      │ │ Alasan: Hasil kultur lab keluar   │ │
│                                      │ │ Isi: Swab lanjutan mengonfirmasi..│ │
│                                      │ │ Berkas: culture_pdf [Lihat Signed]│ │
│                                      │ └───────────────────────────────────┘ │
│                                      │ [+ Tambah Amendemen (Idempoten)]      │
└──────────────────────────────────────┴───────────────────────────────────────┘

--- MODAL 409 OPTIMISTIC_LOCK_CONFLICT (PEMULIHAN SIMPAN OTOMATIS SOAP) ---
┌──────────────────────────────────────────────────────────────────────────────┐
│ ⚠ Konflik Terdeteksi (Harapan v3, Server saat ini v4)                        │
│ Sesi lain telah memperbarui draf ini. Teks lokal Anda tersimpan aman:        │
│ [Versi Server (v4)]                | [Teks Lokal Belum Tersimpan Anda]       │
│ "...eksudat ringan, dibersihkan."  | "...eksudat ringan, ambil sitologi."    │
│                   [Salin Lokal & Muat v4]   [Simpan Penyangga Lokal Offline] │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 5.3 Workbench Penyerahan Obat Farmasi (FEFO) (`PG-33` — Penutupan `AR-37`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Workbench Penyerahan Obat — RX-108 (Mochi)   Status: [AUTHORIZED]            │
│ ⚠ PERINGATAN ALERGI: Penicillin (Terverifikasi Klinisi) — Cek keamanan obat! │
├──────────────────────────────────────────────────────────────────────────────┤
│ Gudang Pemenuhan: [Farmasi Utama Kemang (KMG) ▼]                             │
│                                                                              │
│ Obat              | Resep   | Serah | Sisa | Batch FEFO (Exp ASC)    | Qty   │
│ Tetes Telinga 15ml| 2.000   | 0.000 | 2.0  | [B-401 · Exp 2027-03 ▼] | 1.0   │
│ Antihistamin Tab  | 10.000  | 4.000 | 6.0  | [B-112 · Exp 2027-01 ▼] | 6.0   │
│                                              ⛔ B-099 RECALLED (Nonaktif)    │
│                                              ⛔ B-088 EXPIRED  (Nonaktif)    │
├──────────────────────────────────────────────────────────────────────────────┤
│ Bendera Obat Terkontrol: Tidak         [Batalkan Draf] [Konfirmasi Serah ✓]  │
│ *(Konfirmasi kirim Idempotency-Key + version; pasca-konfirmasi immutable:    │
│   retur pakai StockMovement(RETURN) + Nota Kredit. Cetak Etiket Obat.)       │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 5.4 Papan Bangsal Rawat Inap & Modal Hasil Pemulangan (`PG-48`, `PG-49`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Bangsal Rawat Inap Klinis — Kemang   Bangsal: [Semua ▼]   [+ Rawat Pasien]   │
│ Okupansi: 12/16  |  [🔴 Kritis: 2]   |  [🟠 Serius: 3]   |  [🟢 Stabil: 7]   │
├──────────────────────────────────────────────────────────────────────────────┤
│ BANGSAL A — RAWAT INAP UMUM (Khusus Klinis — Terisolasi dari Penitipan)      │
│ ┌─────────────────────────┐ ┌─────────────────────────┐ ┌──────────────────┐ │
│ │ BED A01 · [🟢 STABLE]   │ │ BED A02 · [🔴 CRITICAL] │ │ BED A03 · KOSONG │ │
│ │ Mochi (Kucing · 4,2 kg) │ │ Milo (Anjing · 12,5 kg) │ │ Bed Aktif        │ │
│ │ Vital Akhir: 09:30      │ │ Vital Akhir: 09:15 (!)  │ │ Rp 250.000/hari  │ │
│ │ [Rekam] [Pindah Bed]    │ │ [Catat Vital] [Pindah]  │ │ [Tempatkan]      │ │
│ └─────────────────────────┘ └─────────────────────────┘ └──────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘

--- MODAL PEMULANGAN RAWAT INAP (POST /admissions/:id/discharge) ---
┌──────────────────────────────────────────────────────────────────────────────┐
│ Selesaikan Rawat Inap — Mochi (Bed A01)                                      │
│ Status Hasil: (●) DISCHARGED   ( ) TRANSFERRED   ( ) DECEASED                │
│ Ringkasan Pulang: [DS-2026-044 (Terkait) ▼]  (Opsional)                      │
│ ℹ Bed A01 akan dilepas secara atomik; event patient.discharged membawa       │
│   outcome_status terpilih agar pesan ke pelanggan selalu sesuai dan aman.    │
│                                            [Batal]  [Konfirmasi & Lepas Bed] │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 5.5 Stepper Operatif Bedah 8 Langkah (`PG-53`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Bedah #SRG-044: Ovariohisterektomi — Bella (Anjing · 14,0 kg)  [IN_PROGRESS] │
├────────────────────┬─────────────────────────────────────────────────────────┤
│ PROGRES STEPPER    │ Langkah 5: Anestesi & Tanda Vital Intra-Operatif        │
│ [✓] 1. Tim (3)     │ Protokol: Rumatan Isofluran · Induksi: 10:15            │
│ [✓] 2. Persetujuan │ ┌─────────────────────────────────────────────────────┐ │
│ [✓] 3. Ceklis      │ │ Waktu | HR (bpm) | RR | SpO2 (%) | Suhu  | Pencatat │ │
│ [✓] 4. Gerbang Mul │ │ 10:20 | 112      | 18 | 99       | 38,1  | Prwt R   │ │
│ [●] 5. Anestesi    │ │ 10:35 | 108      | 16 | 99       | 37,9  | Prwt R   │ │
│ [○] 6. Catatan Op  │ └─────────────────────────────────────────────────────┘ │
│ [○] 7. Material*   │ [+ Tambah Pembacaan Vital]                              │
│ [○] 8. Pemulihan & │                                                         │
│        Selesai 🔒  │ *Langkah 7 memotong stok gudang (Idempotency-Key).      │
│                    │ *Langkah 8 Selesai mengunci Anestesi, Catatan & Berkas. │
└────────────────────┴─────────────────────────────────────────────────────────┘
```

---

## 6. Wireframe Inventaris, Pengadaan, POS, Keuangan, Layanan Hewan & Tata Kelola

### 6.1 Stock Opname Buta (`PG-42`) & Penerimaan Barang Pengadaan (`PG-46`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Stock Opname #SC-2026-019 (Kemang)   Status: [IN_PROGRESS] [🔒 HITUNG BUTA]  │
│ ℹ Stock Opname Buta aktif: system_quantity & selisih disembunyikan sd kirim  │
│ [Fokus Pindai Barcode (F2): __________________________________]              │
├──────────────────────────────────────────────────────────────────────────────┤
│ SKU       | Varian Produk              | Batch  | Hitung Fisik   | Alasan    │
│ RC-2KG    | Royal Canin Adult 2kg      | —      | [  14.000000 ] | [       ] │
│ AMX-500   | Amoxicillin 500mg Box      | B-204  | [   8.000000 ] | [       ] │
├──────────────────────────────────────────────────────────────────────────────┤
│                                [Simpan Hitung (v2)]  [Ajukan Persetujuan ->] │
└──────────────────────────────────────────────────────────────────────────────┘
*(Tampilan Manajer pasca-pengajuan membuka Qty Sistem, Selisih, dan CTA Setujui idempoten.)*

┌──────────────────────────────────────────────────────────────────────────────┐
│ Terima Barang atas PO-2026-041 (Pemasok: PT VetMedika)                       │
│ Gudang Tujuan: [Farmasi Utama Kemang ▼]                                      │
│ Varian Produk        | Dipesan | Sdh Trma  | Trma Skrg| No Batch | Kedaluwrs │
│ Amoxicillin 500mg    | 50.000  | 0.000     | [50.000] | [B-510 ] | 2028-06-30│
│ Vaksin Rabies 1ml    | 20.000  | 0.000     | [20.000] | [RB-88 ] | 2027-11-15│
│                                    [Batal]  [Posting Penerimaan (Idempoten)] │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Kasir POS (`PG-54`), Pembayaran Terpisah Faktur, Pengembalian Dana Tunai & Tutup Shift (`PG-55`, `PG-58`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Kasir POS — Kemang        [Shift: OPEN · Kasir: Rina]   [F4 Pelanggan: Umum] │
├────────────────────────────────────────┬─────────────────────────────────────┤
│ [🔍 Barcode / Cari Produk/Layanan(F2)] │ KERANJANG (3 item)    [Esc Kosong]  │
│ ┌────────────┐ ┌────────────┐          │ Royal Canin 2kg × 1     Rp 245.000  │
│ │ Royal Can. │ │ Pasir Kuc. │          │ Grooming Full   × 1     Rp 150.000  │
│ │ Rp 245.000 │ │ Rp  85.000 │          │ Pasir Kucing 10L× 1     Rp  85.000  │
│ │ Stok: 14   │ │ Stok: 22   │          ├─────────────────────────────────────┤
│ └────────────┘ └────────────┘          │ Subtotal (Server)       Rp 480.000  │
│ ┌────────────┐ ┌────────────┐          │ Diskon                  Rp       0  │
│ │ Groom Full │ │ Tetes Tlg  │          │ Pajak (PPN 11%)         Rp  52.800  │
│ │ Rp 150.000 │ │ Rp  95.000 │          │ TOTAL AKHIR             Rp 532.800  │
│ └────────────┘ └────────────┘          │ [Selesaikan & Bayar (F8 · Idemp.)]  │
└────────────────────────────────────────┴─────────────────────────────────────┘

--- KONTROL PEMBAYARAN TERPISAH & REFUND TUNAI (PG-58 Detail Faktur) ---
┌──────────────────────────────────────────────────────────────────────────────┐
│ Faktur #INV-2026-0402    Status: [PARTIALLY_PAID]      Sisa: Rp 200.000      │
│ Aksi: [Catat Bayar] [Terbit Nota Kredit] [Ajukan Refund*] [Cetak A4]         │
│ *(Void dinonaktifkan karena amount_paid > 0 — gunakan alur Nota Kredit/Rfnd.)│
├──────────────────────────────────────────────────────────────────────────────┤
│ Modal Alokasi Pembayaran Terpisah:                                           │
│ Metode: [CASH (Sink) | CARD (Sink) | BANK_TRANSFER | QRIS/GATEWAY (Asink ⏳)]│
│ Jumlah: [Rp 200.000,00]   Sesi Kas: [SHIFT-081 (OPEN) ✓]                     │
│ *Pembayaran Gateway/QRIS mulai PENDING & lunas atomik melalui webhook.       │
│ *Refund tunai wajib CashSession OPEN & catat CashMovement(REFUND_PAYOUT).    │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 6.3 Pelaksanaan Grooming (`PG-61`) & Papan Kamar Penitipan Komersial (`PG-62`)

```text
┌─── PELAKSANAAN GROOMING (PG-61) ─────┐ ┌─── PENITIPAN KOMERSIAL (PG-62) ─────┐
│ Coco (Poodle) · Full Groom [IN_PROG] │ │ 🏨 HOTEL HEWAN / BOARDING (Non-Kln) │
│ ⚠ Penanganan: Kaki sensitif (Pemilik)│ │ Kamar R-01 (VIP)  · OCCUPIED (Max)  │
│ [✓] Ceklis Intake (bulu/kulit/telng) │ │   Inap: 15–18 Des · [Log Harian ✓]  │
│ [●] Ceklis Penyelesaian              │ │   [Check-Out & Tagih]               │
│ Foto: [Sebelum.jpg ✓] [+ Foto Hasil] │ │ Kamar R-02 (Std)  · AVAILABLE       │
│       [Tandai Selesai & Tagih ->]    │ │   Rp 120.000/malam · [Check-In]     │
└──────────────────────────────────────┘ └─────────────────────────────────────┘
```

### 6.4 Penampil Tata Kelola & Audit Append-Only (`PG-67`, `PG-68`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Log Audit Keamanan (Org-Wide)             [🔒 BUKU BESAR APPEND-ONLY TETAP]  │
│ Filter: [Aktor ▼] [Aksi ▼] [Sumber Daya ▼] [Hasil: ALL|SUCCESS|DENIED ▼]     │
│         [Correlation ID: _____________] [Rentang Tanggal ▼]                  │
├──────────────────────────────────────────────────────────────────────────────┤
│ Waktu (WIB)       | Aktor      | Aksi               | Sumber Daya  | Hasil   │
│ 16 Des 14:40:12   | drh. Andi  | encounter.finalize | ENC-0881     | SUCCESS │
│ 16 Des 14:38:04   | Staf B     | invoice.read       | INV-0991     | DENIED  │
│ *(Nol kontrol ubah/hapus; metadata secara ketat menyensor PII/SOAP.)         │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 7. Spesifikasi Templat Cetak (`@media print` — Penutupan `AR-39`)

Seluruh dokumen cetak operasional dirender melalui *stylesheet* cetak Next.js yang bersih (`PrintTemplateShell`) tanpa memerlukan endpoint pelaporan backend yang belum disetujui:
1. **Struk POS Termal (lebar `58mm` & `80mm`):** Header/alamat/NPWP cabang, nomor struk/faktur, cap waktu lokal, nama kasir, rincian baris item `Decimal`, rincian pajak, baris pembayaran terpisah, kembalian, dan catatan kaki.
2. **Label Obat Farmasi / Etiket Obat (`60mm × 40mm` / `70mm × 50mm`):** Nama & telepon klinik, nama Hewan & nama Pemilik, nama generik/produk obat & kekuatan sediaan, `dosage_notes` / `instructions`, kuantitas diserahkan, nomor *batch* & `expires_at`, tanggal penyerahan, serta keterangan *"Hanya Untuk Penggunaan Veteriner"* (*"For Veterinary Use Only"*).
3. **Faktur & Kuitansi Keuangan A4 / A5:** Header legal/pajak organisasi, info penagihan pelanggan, rincian baris yang dapat ditagih (tindakan/penyerahan obat/layanan/produk), `subtotal`, `tax_total`, `amount_credited`, `amount_paid`, sisa tagihan, serta *watermark* `VOIDED` jika dibatalkan.
4. **Dokumen Klinis A4 (Sertifikat Vaksinasi, Surat Rujukan, Ringkasan Pemulangan):** Kop surat organisasi/cabang, identifikasi/mikrocip hewan, nama klinisi terverifikasi & cap waktu, instruksi terstruktur/lot+kedaluwarsa vaksin, dan blok tanda tangan.

---

## 8. Antarmuka Fase 2+ yang Ditempatkan di Roadmap Pasca-MVP (Dikecualikan Secara Eksplisit dari UI v1)

Agar tetap 100% sinkron dengan `schema.prisma` (161 model) dan `03-API-CONTRACT.md` (306 endpoint) v1, layar-layar berikut **resmi masuk Roadmap Fase 2+** dan tidak disertakan di v1:
- **Direktori Publik Berbasis Lokasi (`/discover` — Tenant by Location)** & **Pencari Publik Klinik Darurat 24 Jam (`/emergency`)** — memanfaatkan atribut lokasi, `is_24_hours`, `is_emergency_ready`, dan `BranchOperatingHour` yang sudah siap sejak Fase 1.
- **Etalase Belanja Toko Online (`Ecommerce`) & Dukungan Kurir** (*Pickup*, *Kurir Cabang*, serta *Kurir Pihak Ketiga* seperti GoSend/GrabExpress/JNE/J&T).
- **Aplikasi Web & Seluler Portal Pelanggan (`/portal/*` — `ADR-0019`)** — Booking online publik 24/7, Health Passport, progres grooming *live*, **Ulasan Pelanggan Terverifikasi**, dan **Chat Real-Time / Tele-Triage Dokter Hewan**.
- **Login Sosial (Google OAuth, Passkey, Email OTP) & Penghapusan Akun Mandiri (`/hapus-akun`, UU PDP).**
- **Laporan BI Khusus, Analitik Kustom & Ekspor Excel Multi-Cabang (`/reports/*`).**
- **Laboratorium / Radiologi / Penampil DICOM** (`ADR-0018`), **Bank Darah & ICU Lanjutan**, **UI Akuntansi Buku Besar Umum Penuh (`ADR-0006`)**, **Sidebar AI Asistif (`ADR-0021`)**, **Reservasi Stok (`ADR-0016`)**, serta **Aplikasi Seluler Natif iOS/Android**.
