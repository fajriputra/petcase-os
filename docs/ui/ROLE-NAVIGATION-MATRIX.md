# PetCare OS — Matriks Navigasi Peran & Variasi Dasbor (v1)

- **Spesifikasi Terselaraskan:** `docs/api/API-PERMISSION-MATRIX.md` (87 izin, 12 entitlement, 9 peran sistem), `03-API-CONTRACT.md` (280 endpoint), `ADR-0003`, `ADR-0008`, `ADR-0011`, `ADR-0014`.
- **Resolusi Peran Dinamis Per-Cabang (`ADR-0008`):** Item navigasi dan bawaan dasbor dihitung dari gabungan **peran tingkat organisasi (`branch_id = null`)** dan **peran tingkat cabang (`branch_id = active_branch_id`)** anggota staf tersebut, yang diiriskan dengan **`OrganizationEntitlement`**. Berpindah cabang melalui bilah atas akan langsung mengevaluasi ulang bilah samping dan dasbor beranda untuk cabang tersebut.

---

## 1. Matriks Visibilitas Menu Berdasarkan Peran Sistem (9 Peran Tenant + Admin Platform)

*Legenda: **Penuh** = Baca + Buat/Kelola; **Lihat** = Hanya-baca / tampilan kesinambungan; **Terbatas** = Subhimpunan khusus tugas; **—** = Tersembunyi (dan backend mengembalikan `403 FORBIDDEN`).*

| Item Bilah Samping | Entitlement Wajib | Izin (`Permission`) Wajib | Cakupan | `ORG_OWNER` | `BRANCH_MANAGER` | `VETERINARIAN` | `VET_NURSE` | `PHARMACIST` | `CASHIER` | `RECEPTIONIST` | `INVENTORY_MANAGER` | `GROOMER` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Dasbor (Beranda Peran)** | Inti | Terautentikasi + cabang aktif | Cabang / Org | Org + Cabang | Ops Cabang | Hari Klinis | Daftar Kerja Perawat | Meja Farmasi | Shift POS | Front Desk | Pusat Inventaris | Papan Grooming |
| **Kotak Masuk Persetujuan** | Inti | `governance.approval.read` / `act` | `ORG_WIDE` | Penuh | Terbatas (Tindak) | — | — | — | — | — | Lihat | — |
| **Janji Temu & Antrean** | Inti | `scheduling.appointment.*` | `BRANCH_SCOPED` | Penuh | Penuh | Lihat / Terbatas | Lihat | — | Lihat | **Penuh** | — | Lihat (Grooming) |
| **Pelanggan** | Inti | `customer.read` / `manage` | `ORG_WIDE` | Penuh (+ Pseudonimisasi) | Penuh | Lihat | Lihat | Lihat | Lihat / Tambah Cepat | **Penuh** | — | Lihat |
| **Hewan / Pasien** | Inti | `patient.read` / `manage` / `timeline.read` | `ORG_WIDE` / `ORG_READ` | Penuh | Penuh | **Penuh** (+ Lini Masa) | Penuh (+ Lini Masa) | Lihat | Lihat | **Penuh** | — | Lihat (Non-SOAP) |
| **Kunjungan (SOAP)** | `module.clinical` | `clinical.encounter.*` | `ORG_READ_BRANCH_WRITE` | Lihat *(Finalisasi hanya jika berkredensial dokter hewan)* | Lihat (Ops) | **Penuh (Finalisasi & Amandemen)** | Draf & Kirim Tinjauan | Lihat (Konteks Resep) | — | — | — | — |
| **Vaksinasi, Persetujuan Medis, Rujukan, Ringkasan Pulang** | `module.clinical` | `clinical.vaccination/consent/document.manage` | `BRANCH_SCOPED` | Penuh | Lihat | **Penuh** | Terbatas (Persetujuan/Persiapan) | — | — | Terbatas (Tanda tangan persetujuan) | — | — |
| **Farmasi & Penyerahan Obat** | `module.pharmacy` | `pharmacy.*`, `clinical.medication.administer` | `BRANCH_SCOPED` / `ORG_READ` | Penuh | Lihat / Penarikan | Resepkan & Otorisasi | Pemberian Obat (`MAR`) | **Penuh (Penyerahan, FEFO, Obat Terkendali)** | — | — | Lihat (Batch/Kedaluwarsa) | — |
| **Bangsal Rawat Inap & Gawat Darurat** | `module.hospital` | `hospital.*` | `BRANCH_SCOPED` (ringkasan `ORG_READ`) | Penuh | Penuh (Fasilitas) | **Penuh (Masuk Inap, Visite, Pulang)** | **Penuh (Pantau, Catatan, Cairan, Serah Terima)** | Lihat (Resep Rawat Inap) | — | Terbatas (Penerimaan Darurat) | — | — |
| **Bedah** | `module.surgery` | `surgery.*` | `BRANCH_SCOPED` | Penuh | Lihat / Jadwal | **Penuh (Pimpin & Operasi)** | **Penuh (Daftar Periksa, Anestesi, Pemulihan)** | — | — | — | — | — |
| **Grooming** | `module.grooming` | `grooming.manage` | `BRANCH_SCOPED` | Penuh | Penuh | — | — | — | Lihat (Dapat Ditagih) | Penuh (Pesan/Check-in) | — | **Penuh (Daftar Periksa, Foto)** |
| **Penitipan Komersial (Boarding)** | `module.boarding` | `boarding.manage` | `BRANCH_SCOPED` | Penuh | Penuh | Lihat (Peringatan kesehatan) | Terbatas (Obat harian) | — | Lihat (Tagihan check-out) | Penuh (Reservasi/Check-in) | — | **Terbatas (Catatan Harian)** |
| **POS & Sesi Kas** | `module.pos` | `pos.session.manage`, `pos.sale.execute` | `BRANCH_SCOPED` | Penuh | Penuh (Tutup/Audit) | — | — | — | **Penuh** | Terbatas (POS opsional) | — | — |
| **Faktur, Pembayaran, Nota Kredit, Refund** | Inti | `finance.invoice.*`, `finance.payment.record`, `finance.refund.manage` | `BRANCH_SCOPED` | Penuh | Penuh (+ Batal/Refund) | Lihat (Status tagihan) | — | — | **Penuh (Terbit/Bayar; tanpa bypass pembatalan)** | Lihat / Buat Draf | — | — |
| **Pengeluaran** | Inti | `finance.payment.record` | `BRANCH_SCOPED` | Penuh | Penuh | — | — | — | Terbatas | — | — | — |
| **Inventaris (Stok, Opname, Transfer)** | `module.inventory` | `inventory.*` | `BRANCH_SCOPED` / `CENTRAL` | Penuh | Penuh (Setujui Opname) | — | — | Terbatas (Tampilan stok farmasi) | Lihat (Stok POS) | — | **Penuh** | — |
| **Pengadaan (Pemasok, PO, GRN, Retur)** | `module.procurement` | `procurement.*` | `ORG_WIDE` / `BRANCH_SCOPED` | Penuh | Penuh (Setujui PO) | — | — | Terbatas (Terima PO obat) | — | — | **Penuh** | — |
| **Katalog Master** | Inti / Modul | `*.catalog.manage`, `finance.tax.*`, `scheduling.resource.*` | `ORG_WIDE` / `BRANCH_SCOPED` | **Penuh** | Sumber Daya Cabang | Katalog Klinis (Lihat) | — | Profil Obat & Interaksi | — | Layanan (Lihat) | Produk & Satuan (UoM) | — |
| **Cabang, Departemen, Staf & Peran** | Inti | `org.branch.*`, `org.membership.*`, `org.role.*` | `ORG_WIDE` | **Penuh** | Dept Cabang & Lihat Staf | — | — | — | — | — | — | — |
| **Tata Kelola: Protokol, Insiden, Log Audit** | Inti / `module.clinical` | `governance.audit.read`, `governance.medical_audit.read`, `governance.incident.*`, `clinical.protocol.manage` | `ORG_WIDE` / `BRANCH_SCOPED` | **Penuh** | Insiden + Audit Cabang | Protokol & Insiden | Laporkan Insiden | Laporkan Insiden | — | — | — | Laporkan Insiden |
| **Langganan, Pengaturan Org & Webhook** | Inti / `module.webhooks` | `org.settings.*`, `org.billing.*`, `integration.webhook.manage` | `ORG_WIDE` | **Penuh** | Lihat Pengaturan | — | — | — | — | — | — | — |

### Area Operator Platform Terisolasi (`/platform/*` — khusus `PLATFORM_ADMIN`)
- Tata letak & shell navigasi yang sepenuhnya terpisah (`ADR-0011`). Nol akses ke bilah samping operasional tenant.
- Hanya mengekspos: **Izin Akses Darurat / Break-Glass Access Grants** (`POST /platform/access-grants`, `POST /platform/access-grants/:id/revoke`) dan **Diagnostik Tenant Khusus Metadata** (`GET /platform/organizations/:orgId/diagnostics`). Teks SOAP klinis dan isi `FileAsset` privat **disensor keras oleh backend (`403 CLINICAL_CONTENT_REDACTED`)**.

---

## 2. Variasi Dasbor (9 Dasbor Peran & 7 Preset Tipe Bisnis)

> **Aturan Cakupan API v1 (`Penutupan AR-38`):** Karena endpoint Analitik/BI khusus (`/reports/*`) ditunda ke pasca-MVP, setiap kartu KPI dan daftar kerja pada dasbor v1 dihitung secara ketat dari **endpoint `/api/v1` Fase 4 yang disetujui** (disaring berdasarkan rentang tanggal lokal cabang aktif `from`/`to` dalam `Branch.timezone ?? Organization.timezone`). Tidak ada dasbor yang memanggil endpoint yang belum disetujui.

### 2.1 Definisi Rumus KPI Operasional Terstandar (Nol Ambiguitas Akuntansi)

| Metrik KPI | Endpoint Fase 4 Pendukung | Rumus Eksak v1 & Label Tampilan |
|---|---|---|
| **Penerimaan Bersih Hari Ini / Periode** | `GET /invoices` & `GET /cash-sessions` (pembayaran selesai) | Jumlah `Payment(status = SUCCEEDED)` dikurangi `Refund(status = SUCCEEDED)` pada jendela tanggal lokal cabang; berlabel *"Penerimaan Pembayaran Bersih (Basis Kas/Penyelesaian)"* dalam `currency_code` organisasi. |
| **Tertagih / Difakturkan (Terbit)** | `GET /invoices?status=ISSUED,PARTIALLY_PAID,PAID` | Jumlah `grand_total - amount_credited` untuk faktur terbit yang tidak dibatalkan (`status != DRAFT, VOIDED`). Berlabel eksplisit *"Total Difakturkan (Kecuali Dibatalkan)"*. |
| **Piutang Belum Terbayar** | `GET /invoices?status=ISSUED,PARTIALLY_PAID,OVERDUE` | Jumlah `grand_total - amount_credited - amount_paid` untuk faktur terbit yang belum lunas / terbayar sebagian. |
| **Pengeluaran Cabang Tercatat** | `GET /expenses?from=&to=` | Jumlah `Expense.amount` dalam rentang tanggal terpilih. |
| **SKU Stok Rendah** | `GET /inventory/balances?below_reorder_only=true` | Jumlah `(warehouse_id, product_variant_id)` di mana `quantity_on_hand <= reorder_level`. |
| **Batch Mendekati Kedaluwarsa (30h)** | `GET /pharmacy/expiry-report?days=30` | Jumlah item `ProductBatch` aktif yang tidak ditarik dan kedaluwarsa dalam 30 hari waktu lokal cabang dengan `quantity_on_hand > 0`. |

### 2.2 Cetak Biru Dasbor Khusus Peran (Seluruh 9 Peran Sistem)

| Peran | Rute Beranda Bawaan | Deretan KPI Atas (Maks. 4 Kartu) | Daftar Kerja Utama / Panel Tengah | Panel Sekunder / Kanan |
|---|---|---|---|---|
| **1. `ORG_OWNER`** | `/org/[orgSlug]/overview` *(multi-cabang)* atau `/org/[orgSlug]/branch/[code]/dashboard` *(cabang tunggal)* | 1) Penerimaan Bersih (Periode)<br>2) Piutang Belum Terbayar<br>3) Pengeluaran Tercatat<br>4) Kunjungan / Pesanan Aktif *(menyesuaikan BusinessType)* | **Tabel Ringkasan Operasional Cabang** (dapat berpindah per cabang: status shift aktif, janji temu/penjualan hari ini, rawat inap aktif, persetujuan tertunda) | **Antrean Perhatian:** `ApprovalRequest` tertunda, peringatan Stok Rendah, Batch Kedaluwarsa, meteran penggunaan Langganan / Entitlement (`limit.max_branches`, `limit.max_staff`). |
| **2. `BRANCH_MANAGER`** | `/branch/[code]/dashboard` | 1) Penerimaan Bersih Hari Ini<br>2) Sesi Kas Aktif & Peringatan Selisih<br>3) Persetujuan Tertunda (PO / Stock Opname / Refund)<br>4) Insiden Klinis Terbuka | **Umpan Operasi Cabang Hari Ini:** Laju Janji Temu/Antrean, Okupansi Rawat Inap/Penitipan Aktif, Faktur Draf Terbuka | **Tugas Manajer yang Dapat Ditindaklanjuti:** Persetujuan PO/Stock Count tertunda, item stok rendah, batch obat mendekati kedaluwarsa. |
| **3. `VETERINARIAN`** | `/branch/[code]/dashboard` | 1) Janji Temu Saya Hari Ini<br>2) Kunjungan Draf Belum Final (`DRAFT`/`IN_PROGRESS`/`PENDING_REVIEW`)<br>3) Jadwal Operasi Hari Ini<br>4) Pasien Rawat Inap Aktif yang Ditugaskan | **Jadwal Klinis & Antrean Check-In Saya** (`GET /appointments`, `GET /queues`, `GET /encounters?author_user_id=me`) dengan tombol 1-klik **"Buka Kunjungan"** / **"Lanjutkan Draf"** | **Peringatan Rawat Inap Kritis** (rawat inap berakuitas tinggi & visite tertunda) + **Operasi Hari Ini** dengan lencana kelengkapan daftar periksa pra-operasi. |
| **4. `VET_NURSE`** | `/branch/[code]/dashboard` | 1) Tempat Tidur Terisi / Total Tempat Tidur Aktif<br>2) Pasien Rawat Inap Kritis/Akuitas Tinggi<br>3) Rawat Inap Aktif Butuh Tanda Vital/Visite<br>4) Operasi dalam Persiapan / Pemulihan | **Daftar Kerja Bangsal Keperawatan** (`GET /admissions?status=ADMITTED,IN_TREATMENT,RECOVERING`) diurutkan menurut akuitas & stempel waktu pemantauan terakhir, dengan tombol 1-klik **"Catat Vital"**, **"Berikan Obat"**, **"Catatan Perawat"** | **Catatan Serah Terima Shift** + **Daftar Periksa Pra-Operasi Tertunda**. |
| **5. `PHARMACIST`** | `/branch/[code]/dashboard` | 1) Resep Menunggu Tinjauan<br>2) Antrean Terotorisasi / Diserahkan Sebagian<br>3) Batch Kedaluwarsa <= 30 Hari<br>4) Batch Ditarik (Recalled) Aktif | **Antrean Penyerahan Obat Farmasi** (`GET /prescriptions?status=DRAFT,PENDING_REVIEW,AUTHORIZED,PARTIALLY_DISPENSED`) dengan lencana peringatan alergi/interaksi & tombol 1-klik **"Tinjau"** atau **"Serahkan (FEFO)"** | **Daftar Pantau Kedaluwarsa** (`GET /pharmacy/expiry-report?days=30`) + tautan **Log Obat Terkendali Terbaru**. |
| **6. `CASHIER`** | `/branch/[code]/dashboard` *(atau langsung `/pos`)* | 1) Status Shift Kas (`OPEN` modal awal / durasi berjalan)<br>2) Penjualan Selesai Shift Ini<br>3) Faktur Menunggu Pembayaran (`ISSUED`/`PARTIALLY_PAID`)<br>4) Pembayaran Gateway/QRIS Asinkron Tertunda | **Bilah Peluncuran Cepat** (**Buka Kasir POS**, **Buka/Tutup Shift Kas**, **Kas Masuk/Keluar**) + **Faktur Klinis/Layanan Belum Lunas Siap Bayar** (`GET /invoices?status=ISSUED,PARTIALLY_PAID`) | **Struk Shift Terbaru** (cetak ulang 58/80mm 1-klik) + **Pantauan Rekonsiliasi Pembayaran Asinkron**. |
| **7. `RECEPTIONIST`** | `/branch/[code]/dashboard` | 1) Janji Temu Terjadwal Hari Ini<br>2) Jumlah Antrean Walk-In Menunggu<br>3) Sedang Check-In / Dalam Layanan Saat Ini<br>4) Kedatangan Grooming/Penitipan Hari Ini *(jika memiliki entitlement)* | **Papan Check-In Front-Desk & Antrean Walk-In Langsung** (`GET /appointments?from=today`, `GET /queues`) dengan tombol 1-klik **"Check-In"**, **"Panggil Berikutnya"**, **"Daftarkan Pelanggan & Hewan"** | **Pemesanan Menunggu Konfirmasi** & **Persetujuan Medis Belum Ditandatangani** untuk pasien hari ini. |
| **8. `INVENTORY_MANAGER`** | `/branch/[code]/dashboard` | 1) SKU di Bawah Batas Pesan Ulang<br>2) Pesanan Pembelian Terbuka (`SUBMITTED`/`APPROVED`/`SENT`)<br>3) Transfer Stok Dalam Pengiriman (`SHIPPED`)<br>4) Stock Count Draf / Diajukan | **Daftar Pengisian Ulang Stok Rendah** (`GET /inventory/balances?below_reorder_only=true`) dengan tombol 1-klik **"Buat Draf Pesanan Pembelian"** | **Pengiriman Masuk** (PO menunggu Penerimaan Barang & Transfer masuk menunggu Diterima) + **Batch Mendekati Kedaluwarsa**. |
| **9. `GROOMER`** | `/branch/[code]/dashboard` | 1) Pemesanan Grooming Saya Hari Ini<br>2) Hewan Check-In / Sedang Dikerjakan<br>3) Selesai Hari Ini<br>4) Penitipan Aktif Butuh Catatan Harian *(jika `module.boarding`)* | **Antrean Stasiun Grooming Hari Ini** (`GET /grooming-bookings`) dengan tag peringatan alergi/penanganan hewan & tombol 1-klik **"Mulai Daftar Periksa Masuk"** / **"Unggah Foto"** | **Daftar Periksa Catatan Harian Penitipan Aktif** (jika `module.boarding` diaktifkan). |

### 2.3 Preset Adaptasi Dasbor Berdasarkan Tipe Bisnis (7 Tipe Bisnis)

Ketika `ORG_OWNER` atau `BRANCH_MANAGER` masuk, dasbor secara otomatis menyembunyikan kartu yang tidak relevan dan menonjolkan metrik inti sesuai `BusinessType` mereka:
1. **`PETSHOP`:** Menekankan *Penjualan Shift POS*, *SKU Stok Rendah*, *Pesanan Pembelian Terbuka*, dan *Faktur Belum Lunas Teratas*. Widget Klinis/Rumah Sakit/Grooming/Penitipan dihilangkan sepenuhnya.
2. **`GROOMING`:** Menekankan *Pemesanan Grooming Hari Ini*, *Utilisasi Stasiun*, *Antrean Check-In*, dan *Penerimaan POS/Faktur*.
3. **`BOARDING`:** Menekankan *Okupansi Kamar Penitipan Komersial*, *Check-In & Check-Out Hari Ini*, *Catatan Harian yang Belum Diisi*, dan *Faktur Menginap*.
4. **`VET_PRACTICE`:** Menekankan *Konsultasi Hari Ini*, *Antrean Walk-In*, *Draf SOAP Belum Final*, dan *Faktur Terkumpul* (tampilan klinik dokter tunggal yang ringkas; tanpa kerumitan Rumah Sakit/Bedah).
5. **`VET_CLINIC`:** Menggabungkan *Janji Temu & Antrean*, *Kunjungan Belum Final*, *Antrean Penyerahan Obat Farmasi*, *Batch Mendekati Kedaluwarsa*, dan *Penerimaan Faktur*.
6. **`ANIMAL_HOSPITAL`:** Menggabungkan *Okupansi Tempat Tidur Bangsal & Akuitas Kritis*, *Antrean Triase Darurat*, *Jadwal Operasi*, *Workbench Farmasi*, *Kunjungan Belum Final*, serta *Pendapatan/Piutang Cabang*.
7. **`MIXED` / Grup Multi-Cabang:** Menampilkan **Halaman Beranda Perbandingan Cabang Tingkat Organisasi** (`/org/[orgSlug]/overview`) yang memuat setiap cabang berwenang sebagai kartu interaktif (dengan penelusuran cepat ke dasbor operasional masing-masing cabang), ditambah **Persetujuan Tertunda** terpusat, **Transfer Gudang Pusat**, dan **Utilisasi Batas Langganan**.

---

## 3. Aturan Resolusi Multi-Peran & Peran Kustom

- Jika seorang pengguna memegang **beberapa peran di cabang yang sama** (misalnya, `BRANCH_MANAGER` + `VETERINARIAN` di Cabang Kemang):
  - Bilah samping menampilkan **gabungan (union)** dari item menu yang diizinkan di kedua peran tersebut.
  - Dasbor menampilkan **pil Pemilih Perspektif Peran** di kanan atas (`Hari Klinis | Manajer Cabang`) yang secara bawaan memilih peran operasional berfrekuensi tertinggi (dapat disesuaikan per pengguna pada preferensi UI lokal — non-keamanan).
- Jika seorang pengguna memegang **Peran Kustom** (`Role.isSystem = false`):
  - Visibilitas navigasi dan widget dasbor diselesaikan murni dari **kode `Permission` efektif** (misalnya, memiliki `clinical.encounter.draft` mengaktifkan bagian Klinis; memiliki `pos.sale.execute` mengaktifkan POS), tidak pernah mengandalkan nama peran yang ditulis permanen (*hardcoded*)!
