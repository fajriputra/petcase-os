# Panduan Operasional Bisnis & Konsol Platform — Pawsnora

Selamat datang di **Pawsnora**, platform manajemen operasional terpadu untuk bisnis perawatan hewan di Indonesia — mulai dari *petshop* mandiri, salon *grooming*, *pet hotel*, praktik dokter hewan, klinik hewan multi-cabang, hingga rumah sakit hewan 24 jam.

Dokumen ini disusun sebagai **buku pegangan operasional harian** bagi pemilik bisnis, manajer cabang, tim medis, apoteker, staf kasir/resepsionis, *groomer*, pengelola gudang, serta administrator pemilik SaaS (`/platform`). Seluruh nama menu, sub-menu, tombol aksi, dan alur kerja di bawah ini mengikuti tampilan aktual aplikasi Pawsnora.

---

## Daftar Isi

- [Bagian 1 — Pendahuluan, Paket Langganan, Peran (RBAC) & Standar Input Global](#bagian-1--pendahuluan-paket-langganan-peran-rbac--standar-input-global)
- [Bagian 2 — Setup Awal Bisnis & Perangkat Cabang (Wajib Sebelum Operasional Harian)](#bagian-2--setup-awal-bisnis--perangkat-cabang-wajib-sebelum-operasional-harian)
- [Bagian 3 — Alur Operasional Resepsionis, CRM & Penjadwalan](#bagian-3--alur-operasional-resepsionis-crm--penjadwalan)
- [Bagian 4 — Alur Pelayanan Klinis, Laboratorium, Rawat Inap, IGD, RS Lanjutan & Pembedahan](#bagian-4--alur-pelayanan-klinis-laboratorium-rawat-inap-igd-rs-lanjutan--pembedahan)
- [Bagian 5 — Alur Farmasi & Inventaris FEFO + Pengadaan](#bagian-5--alur-farmasi--inventaris-fefo--pengadaan)
- [Bagian 6 — Grooming & Pet Hotel (Boarding)](#bagian-6--grooming--pet-hotel-boarding)
- [Bagian 7 — Kasir (POS), Keuangan 1-Pintu, Promo/Loyalitas & Akuntansi](#bagian-7--kasir-pos-keuangan-1-pintu-promoloyalitas--akuntansi)
- [Bagian 8 — Toko Online, Artikel Edukasi, Komunitas Mitra, AI, Integrasi, Tata Kelola & Laporan BI](#bagian-8--toko-online-artikel-edukasi-komunitas-mitra-ai-integrasi-tata-kelola--laporan-bi)
- [Bagian 9 — Panduan Konsol Pemilik SaaS (`/platform`)](#bagian-9--panduan-konsol-pemilik-saas-platform)
- [Bagian 10 — Pemecahan Masalah Cepat (FAQ Operasional)](#bagian-10--pemecahan-masalah-cepat-faq-operasional)

---

## Bagian 1 — Pendahuluan, Paket Langganan, Peran (RBAC) & Standar Input Global

### 1.1 Mengenal 3 Paket Langganan SaaS Pawsnora

Pawsnora menyediakan 3 paket langganan bisnis yang dapat dipilih sesuai skala usaha Anda. Setiap paket tersedia dalam siklus **Bulanan** maupun **Tahunan** (lebih hemat setara 2 bulan gratis). Harga dan kuota mengikuti pengaturan terbaru yang tampil di Beranda (`/`) dan menu **Penagihan → Langganan & Modul**.

| Paket Langganan | Sasaran Usaha | Kuota Bawaan | Cakupan Modul Utama |
|---|---|---|---|
| **Petshop & Grooming Starter** | Petshop mandiri, salon *grooming*, & *pet hotel* cabang tunggal | **1 Cabang**, hingga **5 Staf** | Kasir (POS) + Mode Offline, Antrean Grooming, Pet Hotel (*Boarding*), Inventaris FEFO & Opname Buta, Keuangan & Promo/Loyalitas, Toko Online & Booking 24/7, WhatsApp Bisnis, Laporan BI & Valuasi |
| **Klinik Hewan Pro** | Praktik & klinik dokter hewan berkembang hingga multi-cabang | **3 Cabang**, hingga **25 Staf** | Seluruh fitur *Starter* **ditambah** Klinis & Rekam Medis (SOAP, Vaksinasi, Rujukan, Ringkasan Pulang), Laboratorium, Farmasi & Racikan FEFO/Narkotika, Pengadaan Pemasok (PO, GRN, Retur), Transfer Antar Gudang, & Notifikasi Webhook |
| **Rumah Sakit & Jaringan Enterprise** *(tampil sebagai "Rumah Sakit & Jaringan")* | Rumah sakit hewan 24 jam & grup multi-cabang skala besar | **25 Cabang**, hingga **200 Staf** *(atau tanpa batas sesuai kesepakatan)* | Seluruh fitur *Klinik Pro* **ditambah** Rawat Inap & IGD, RS Lanjutan (Bank Darah, ICU & Ventilator, Kalibrasi Alat Medis, Radiologi DICOM, Integrasi Lab HL7), Pembedahan 8-Langkah, Akuntansi Double-Entry & e-Faktur Pajak DJP, serta AI, Peramalan Stok & EDI Pemasok |

> **Catatan Isolasi Data & Modul:** Setiap organisasi bisnis di Pawsnora memiliki ruang kerja terisolasi penuh (`/org/[slug-bisnis]/...`). Menu di bilah samping (*sidebar*) otomatis menyesuaikan **paket langganan aktif** sekaligus **izin peran staf** yang sedang masuk.

---

### 1.2 Kebijakan 1 Akun Pemilik = 1 Bisnis, Registrasi & Onboarding 14 Hari Uji Coba

Pawsnora menerapkan kebijakan **1 Akun Pemilik = 1 Bisnis** agar tata kelola kepemilikan, penagihan langganan, dan audit internal tetap bersih:
- Satu akun **Pemilik Bisnis** memiliki 1 entitas bisnis utama. Jika Anda ingin memperluas jaringan lokasi atau menambah lini layanan (misalnya petshop membuka klinik atau cabang kota baru), cukup **tambahkan cabang baru** di menu **Cabang** atau lakukan **Upgrade Paket** di **Langganan & Modul**.
- Satu akun yang sama tetap dapat **diundang sebagai staf/dokter** di bisnis lain oleh pemilik bisnis tersebut, lalu berpindah ruang kerja melalui halaman `/select-org`.

#### Langkah Registrasi hingga Onboarding 14 Hari Uji Coba
1. Buka halaman **Daftar** (`/auth/register`) atau klik langsung tombol pilihan paket di Beranda (`/`).
2. Pilih jenis akun **Pemilik Bisnis**, isi nama lengkap, alamat email aktif, dan kata sandi yang kuat, lalu centang persetujuan **Kebijakan Privasi** & **Syarat & Ketentuan**.
3. **Verifikasi Email Wajib:** Setelah mendaftar, layar **Cek Email Anda** akan muncul. Buka kotak masuk email Anda dan klik tautan verifikasi (`/auth/verify-email?token=...`).
   - *Belum menerima email?* Tunggu hitung mundur 60 detik lalu klik **Kirim Ulang Email Verifikasi**. Akun tidak dapat masuk sebelum email diverifikasi.
4. Begitu tautan diklik, Anda otomatis masuk dan diarahkan ke halaman **Onboarding** (`/onboarding`):
   - Pilih **Tipe Bisnis** (*Petshop & Grooming*, *Praktik Dokter Hewan*, *Klinik Hewan*, *Rumah Sakit Hewan*, atau *Grup Multi-Layanan*).
   - Pilih **Paket Uji Coba** (*Starter*, *Klinik Pro*, atau *Rumah Sakit & Jaringan* — tetap bisa diubah di tahap ini meski sebelumnya memilih dari Beranda).
   - Isi **Nama Bisnis** dan pilih **Kota Operasional** melalui kolom pencarian wilayah Indonesia.
   - *(Opsional)* Klik **Ubah otomatis** jika ingin menyesuaikan *slug* URL bisnis, nama cabang pertama, zona waktu (`WIB`/`WITA`/`WIT`), atau mata uang.
   - Centang persetujuan lalu klik **Buat bisnis & mulai uji coba 14 hari**.
5. Ruang kerja bisnis Anda langsung aktif selama **14 hari uji coba gratis tanpa kartu kredit**, lengkap dengan cabang pertama, jam operasional standar 7 hari, dan **9 Peran Sistem** siap pakai.

---

### 1.3 Matriks Tanggung Jawab 9 Peran Sistem & Peran Kustom (RBAC)

Setiap akun staf di Pawsnora memiliki **Peran** dan **Cakupan Cabang** (*Semua Cabang* atau *Cabang Tertentu*). Berikut ringkasan 9 peran bawaan sistem:

| No | Peran Sistem | Fokus Operasional Harian | Menu Utama yang Diakses |
|---|---|---|---|
| 1 | **Pemilik Bisnis** *(terlindungi permanen)* | Kendali penuh lintas cabang, pengaturan legal/pajak, perangkat cabang, manajemen staf & peran, langganan SaaS, artikel edukasi & komunitas resmi bisnis, akuntansi, laporan BI, & tata kelola | Seluruh menu yang termasuk dalam paket langganan aktif (termasuk `Ringkasan Multi-Cabang`, `Perangkat & Alat Cabang`, `Artikel & Edukasi`, `Staf`, `Peran & Izin`, `Langganan & Modul`, `Akuntansi & e-Faktur`, serta posting **Akun Resmi Bisnis** di `/community`) |
| 2 | **Manajer Cabang** | Pengawasan operasional harian cabang, persetujuan opname/PO, konfigurasi perangkat cabang, kelola toko online, artikel edukasi & akun resmi bisnis di komunitas, booking masuk, chat, & evaluasi performa cabang | `Dashboard`, `Pelanggan`, `Pasien Hewan`, `Janji Temu`, `Antrean Cabang`, `Chat & Tele-Triage`, `Grooming & Boarding`, `Keuangan & Promo`, `Inventaris & Pengadaan`, `Toko Online & Booking`, `Artikel & Edukasi`, `Perangkat & Alat Cabang`, `Laporan BI & Valuasi`, `Tata Kelola & SOP`, serta posting **Akun Resmi Bisnis** di `/community` |
| 3 | **Dokter Hewan** | Pemeriksaan klinis, penulisan & finalisasi SOAP, vaksinasi, order & verifikasi lab, resep obat, rawat inap, IGD, RS lanjutan, pembedahan, penulisan artikel edukasi klinis, & partisipasi ahli di komunitas | `Pasien Hewan`, `Janji Temu`, `Antrean Cabang`, `Chat & Tele-Triage`, `Klinis & Rekam Medis`, `Laboratorium`, `Rawat Inap & IGD`, `RS Lanjutan (ICU/Darah)`, `Pembedahan`, `Farmasi & Racikan` (resep), `Artikel & Edukasi`, `Protokol & SOP`, serta **Identitas Ganda Bisnis** & **`🩺 Jawaban Dokter`** di `/community` |
| 4 | **Perawat Hewan** *(tampil juga "Perawat Veteriner")* | Pencatatan tanda vital, observasi bangsal rawat inap, dukungan IGD/ICU, persiapan daftar periksa pra-operasi, pelaksanaan MAR obat, & kartu vaksin | `Pasien Hewan`, `Antrean Cabang`, `Klinis & Rekam Medis` (vaksinasi/observasi), `Rawat Inap & IGD`, `RS Lanjutan (ICU/Darah)`, `Pembedahan`, `Farmasi & Racikan` (`MAR Pemberian Obat`) |
| 5 | **Apoteker** | Otorisasi resep dokter, *dispensing* stok berbasis FEFO, racikan obat (*compounding* & BUD), pengelolaan interaksi obat, recall batch, & buku besar narkotika | `Farmasi & Racikan` (seluruh 8 sub-menu), `Inventaris & Pengadaan` (pemantauan stok, batch, & pengadaan terkait) |
| 6 | **Resepsionis** | Pendaftaran pelanggan & pasien hewan baru, penjadwalan janji temu, pengelolaan papan antrean *walk-in*, konversi booking online, & layanan chat awal | `Pelanggan`, `Pasien Hewan`, `Janji Temu`, `Antrean Cabang`, `Chat & Tele-Triage`, `Toko Online & Booking` (`Booking Online Masuk`, `Ulasan Pelanggan`) |
| 7 | **Kasir** | Buka/tutup shift kasir, transaksi penjualan POS (tunai, QRIS, EDC, member QR, voucher), pencatatan pembayaran faktur, & cetak struk | `Kasir (POS)` (`Kasir Penjualan`, `Riwayat Penjualan POS`), `Keuangan & Promo` (`Faktur & Tagihan`, `Biaya Operasional`), `Toko Online & Booking` (`Pesanan & Kurir` untuk penyelesaian bayar di toko) |
| 8 | **Groomer** | Pelaksanaan antrean *grooming*, pencatatan kondisi bulu/kulit & foto progres, serta operasional kamar & laporan harian *Pet Hotel* | `Grooming & Boarding` (`Antrean Grooming`, `Reservasi Penitipan`, `Kamar & Zona Penitipan`, `Hewan Sedang Menginap`), `Chat & Tele-Triage` |
| 9 | **Manajer Inventaris** | Manajemen gudang & rak, katalog produk/varian, pengadaan pemasok (PO, GRN, retur), transfer antar cabang, *stock opname*, valuasi FIFO/WAC, & peramalan stok | `Inventaris & Pengadaan` (seluruh 11 sub-menu), `Laporan BI & Valuasi`, `AI, Peramalan & EDI` (`Peramalan Stok`, `EDI Pemasok`) |

#### Cara Membuat Peran Kustom & Mengatur Cakupan Cabang
1. Buka menu **Peran & Izin** (`/org/[slug]/settings/roles`) → klik **Tambah Peran** (`/settings/roles/new`).
2. Isi nama dan deskripsi peran (misalnya: *Admin Kasir & Stok Cabang* atau *Koordinator Grooming Senior*).
3. Pilih hak akses melalui **Matriks Peran & Izin** yang dikelompokkan rapi per bagian (*Operasional*, *Klinis & Medis*, *Bisnis & Pengaturan*, *Tata Kelola & Lainnya*) hingga tingkat sub-menu dan aksi spesifik — termasuk hak akses **Menulis Artikel Edukasi** (di menu `Artikel & Edukasi`) dan **Posting Komunitas sebagai Bisnis** (berpublikasi atas nama **Akun Resmi Bisnis/Cabang** di `/community`), yang secara bawaan aktif pada peran `Pemilik Bisnis`, `Manajer Cabang`, & `Dokter Hewan`.
   - **Perlindungan Anti-Eskalasi:** Peran sistem **Pemilik Bisnis** terkunci permanen agar tidak dapat dirusak. Staf non-pemilik tidak dapat memberikan izin yang lebih tinggi daripada izin yang dimilikinya sendiri.
4. Setelah peran dibuat, tetapkan peran tersebut ke staf di menu **Staf** (`/org/[slug]/settings/staff`), lalu pilih **Cakupan Cabang**:
   - **Semua Cabang:** Staf dapat berpindah dan bekerja di seluruh cabang bisnis (termasuk cabang baru yang ditambahkan di kemudian hari).
   - **Cabang Tertentu:** Staf hanya dapat melihat dan mengoperasikan data pada cabang yang dicentang (tidak dapat melompat ke cabang lain bahkan dengan mengubah URL).

---

### 1.4 Tips Navigasi Harian & Keamanan Akun (`/me/security`)

Agar pekerjaan tim sehari-hari cepat dan minim kesalahan, kenali 6 elemen utama antarmuka Pawsnora:

1. **Pemilih Cabang Aktif (Bilah Atas / *Topbar*):**
   - Seluruh data operasional harian (antrean, janji temu, kasir POS, stok gudang cabang, pesanan toko online, rawat inap) otomatis mengikuti **Cabang Aktif** yang dipilih di pojok kanan atas.
   - Jika Anda mengelola lebih dari 1 cabang, pastikan cabang aktif sudah benar sebelum membuka shift kasir atau menerima barang.
   - Untuk melihat perbandingan performa semua cabang sekaligus, buka **Ringkasan Multi-Cabang** (`/org/[slug]/overview`).
2. **Drawer Formulir dengan Tombol Simpan Tetap di Bawah:**
   - Sebagian besar formulir tambah/ubah data dibuka dalam panel geser kanan (*Drawer*) agar Anda tidak kehilangan konteks tabel di belakangnya.
   - Bagian isi formulir dapat digulir (*scroll*) secara bebas, sementara tombol **Batal** dan **Simpan** selalu menempel rapi di bagian bawah drawer.
3. **Pencarian Otomatis, Infinite Scroll & Tampilan Mobile:**
   - Kotak pencarian akan memfilter data otomatis sesaat setelah Anda berhenti mengetik (tidak perlu menekan Enter berulang kali).
   - Daftar pilihan panjang (pelanggan, pasien, wilayah Indonesia 91.599 data, produk) mendukung ketik-cari sekaligus *infinite scroll* (gulir ke bawah untuk memuat data berikutnya).
   - Di layar HP/tablet, tabel otomatis berubah menjadi **Kartu 3-Lapis** yang mudah diketuk tanpa geser samping, dan teks panjang berikon info dapat diketuk untuk membuka pratinjau penuh + tombol **Salin**.
4. **Pusat Notifikasi (`/org/[slug]/notifications`):**
   - Klik menu **Pusat Notifikasi** (atau ikon lonceng di bilah atas) untuk melihat pesan masuk, booking online baru, pesanan baru, bukti bayar QRIS Statis, stok kritis, hingga pengingat langganan.
   - Anda dapat menandai notifikasi sudah dibaca sekaligus mengatur **12 kategori preferensi notifikasi** pribadi Anda.
   - Pemilik Bisnis & Manajer Cabang memiliki tombol **Kirim Uji Coba** untuk memastikan jalur notifikasi cabang berjalan lancar.
5. **Keamanan Akun & Sinkronisasi Kalender (`/me/security`):**
   - Akses melalui menu profil/ikon kunci di bagian bawah bilah samping menuju `/me/security`.
   - **MFA TOTP (Autentikator 2 Langkah):** Klik **Aktifkan MFA TOTP** → pindai QR Code dengan *Google Authenticator* atau *Authy* → simpan daftar **Kode Pemulihan Darurat** di tempat aman → masukkan 6 digit kode untuk konfirmasi. *(Wajib bagi Pemilik SaaS, sangat dianjurkan bagi Pemilik Bisnis & Dokter Hewan).*
   - **Passkey (Sidik Jari / Face ID / PIN Perangkat):** Klik **Tambah Passkey** agar Anda dapat masuk 1-klik di perangkat tepercaya tanpa mengetik kata sandi setiap kali.
   - **Sinkronisasi Kalender (`.ics` & Google Calendar):** Salin tautan *feed* kalender privat Anda (`webcal://` / `.ics`) untuk melihat jadwal praktik/janji temu langsung di Google Calendar atau Apple Calendar. Jika perangkat hilang atau tautan perlu diganti, klik **Buat Ulang / Rotasi Tautan Feed** agar tautan lama langsung nonaktif. Apabila integrasi OAuth Google Calendar aktif, Anda juga dapat menautkan akun Google untuk sinkronisasi otomatis dua arah.
6. **Format Input Otomatis yang Rapi & Konsisten di Seluruh Formulir:**
   Seluruh formulir Pawsnora menerapkan pemformatan baca otomatis saat Anda mengetik agar staf tidak salah ketik angka nol atau kode pajak, sementara data tetap tersimpan bersih dan akurat:
   - **Mata Uang Rupiah (`Rp`):** Pemisah ribuan titik (`.`) tampil otomatis saat mengetik (mis. `150.000`) di Kasir POS, Keuangan, Akuntansi, Inventaris/Pengadaan, Grooming & Pet Hotel, Katalog Master, hingga CMS Platform. Menempel teks seperti `Rp 150.000,00` juga dirapikan otomatis tanpa merusak angka.
   - **NPWP 15 Digit & NIK/NPWP Baru 16 Digit:** Otomatis terformat menjadi `XX.XXX.XXX.X-XXX.XXX` (15 digit) dan beralih otomatis ke `XXXX.XXXX.XXXX.XXXX` saat mencapai 16 digit (format NIK sesuai ketentuan pajak terbaru).
   - **Nomor Seri Faktur Pajak (16 Digit):** Otomatis terformat `XXX.XXX-XX.XXXXXXXX` pada menu **Akuntansi → e-Faktur Pajak DJP**.
   - **Nomor Telepon / WhatsApp:** Memberi tanda hubung baca otomatis (`0812-8411-2233`, `+62 812-8411-2233`, atau `021-719-1234`) sambil menyimpan nomor bersih.
   - **Persentase (`0–100%`) & Satuan Pengukuran:** Kolom persentase (tarif pajak, diskon, margin) otomatis dibatasi `0–100%` (maks. 2 desimal), sedangkan kolom satuan pengukuran (`kg`, `°C`, `bpm`, `mL`, `km`, `hari`, `mnt`) menerima ketikan koma maupun titik secara mulus.
   - **Kode Terstandar:** Kode SKU, cabang, gudang, rak, dan formula otomatis menjadi huruf besar; kode akun pembukuan khusus angka dan titik; tautan halaman menjadi huruf kecil berhubung; kode verifikasi OTP/MFA khusus 6 digit angka; serta **khusus Kode Promo menjaga huruf besar dan huruf kecil persis apa adanya** sesuai aturan kasir & toko online.

---

## Bagian 2 — Setup Awal Bisnis & Perangkat Cabang (Wajib Sebelum Operasional Harian)

Sebelum membuka kasir atau menerima pasien pertama, lakukan **4 langkah persiapan awal** berikut secara berurutan agar seluruh faktur, struk, pajak, dan etalase publik berjalan akurat, lalu lengkapi **Setup Perangkat & Alat Cabang** (langkah 2.5) bila cabang Anda menggunakan perangkat fisik atau alat medis.

### 2.1 Profil & Lokalisasi (`/org/[slug]/settings/general`)

Buka bagian pengaturan bisnis di bilah samping → klik **Profil & Lokalisasi**:
1. **Identitas & Logo Bisnis:**
   - Periksa nama resmi bisnis Anda.
   - Klik **Unggah Logo** (format PNG, JPG, atau WebP berlatar bersih). Logo ini otomatis dicetak di **header Struk Termal POS** dan **Faktur A4**.
2. **Lokalisasi Wilayah & Zona Waktu:**
   - Pastikan **Zona Waktu** sesuai lokasi kantor pusat (`WIB / Asia/Jakarta`, `WITA / Asia/Makassar`, atau `WIT / Asia/Jayapura`), bahasa `id-ID`, dan mata uang `IDR`.
3. **Status Pajak & NPWP PKP:**
   - Jika bisnis Anda berstatus Pengusaha Kena Pajak (PKP), aktifkan opsi **Terdaftar Pajak (PKP)** lalu isi nomor **NPWP** (15 digit format lama atau 16 digit format baru). Data ini digunakan pada cetak faktur dan menu **e-Faktur Pajak DJP**.
4. **Kebijakan Blind Stock Opname:**
   - Centang **Aktifkan Mode Blind Stock Opname** (sangat disarankan). Saat aktif, staf penghitung gudang tidak dapat melihat angka saldo stok sistem saat menghitung fisik di rak sehingga hasil opname benar-benar jujur dan objektif.
5. Klik **Simpan Pengaturan**. *(Sistem akan memperingatkan Anda apabila keluar halaman sebelum perubahan disimpan).*

---

### 2.2 Pengaturan Cabang (`/org/[slug]/settings/branches`)

Buka menu **Cabang** → klik **Ubah** pada cabang pertama Anda, atau klik **Tambah Cabang** (`/settings/branches/new`) bila kuota paket mengizinkan:

1. **Identitas & Kode Cabang:**
   - **Kode Cabang (Opsional):** Boleh diisi manual (misalnya `MAIN`, `JKT-PIK`, `BDG-01`) atau **biarkan kosong** agar sistem membuat kode unik otomatis (mis. `CBG-MNT-001`).
   - Isi **Nama Cabang**, **Alamat Lengkap**, **Nomor Telepon Cabang**, **Nomor Telepon IGD** *(jika melayani darurat)*, **Zona Waktu Cabang** *(cabang di Bali/Makassar dapat diatur WITA terpisah dari pusat WIB)*, serta **Kuota Maksimal Grooming Harian** *(opsional, 1–500)*.
2. **6 Field Wilayah Indonesia Berjenjang (91.599 Data Lengkap):**
   - Anda dapat mencari cepat via kotak **Cari Cepat**, atau memilih berurutan: **Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan → Kode Pos** (menggunakan combobox untuk kelurahan yang memiliki lebih dari satu kode pos).
   - Pemilihan wilayah ini otomatis mengikat area pengiriman kurir dan memastikan cabang muncul tepat pada filter direktori publik.
3. **Map Pin Picker (Koordinat Peta):**
   - Tentukan titik lokasi cabang persis di peta dengan salah satu cara: ketik di **Cari Alamat**, klik **Cocokkan Alamat** (berdasarkan alamat yang sudah diisi), klik **GPS Saya**, atau geser langsung pin peta.
   - Koordinat ini dipakai untuk menampilkan pin di peta direktori `/discover`, menghitung jarak `(±x,x km)` dari pemilik anabul, dan menghitung tarif kurir instan.
4. **Jam Operasional 7 Hari & Hari Libur:**
   - Pada halaman **Ubah Cabang**, atur jam buka dan jam tutup setiap hari Senin–Minggu (atau centang tutup pada hari libur rutin). Anda juga dapat menandai **Buka 24 Jam** dan **Siaga IGD 24 Jam**.
   - Tambahkan tanggal cuti bersama atau tutup khusus di bagian **Hari Libur Cabang**.
5. **Status Operasional, QRIS Statis & Cabang Utama:**
   - **Status Operasional (Aktif / Tutup):** Nonaktifkan cabang sementara jika sedang renovasi/tutup permanen (khusus cabang non-utama).
   - **Cabang Utama:** Setiap bisnis memiliki 1 **Cabang Utama** yang tidak dapat dinonaktifkan dan menjadi prioritas tetap aktif apabila suatu saat bisnis melakukan downgrade paket.
   - **QRIS Statis Cabang:** Unggah gambar kode QRIS Statis milik cabang agar dapat dipakai di **Kasir POS**, **Checkout Toko Online**, dan **DP Booking Online**.

---

### 2.3 Katalog Master (`/org/[slug]/settings/catalogs`)

Buka menu **Katalog Master** yang terdiri dari **8 sub-menu**. Siapkan data master sebelum staf mulai bertransaksi:

| Sub-Menu Katalog Master | Rute | Kegunaan Utama |
|---|---|---|
| **Layanan** | `settings/catalogs/services` | Daftar jasa klinik (konsultasi, vaksin, rawat jalan), *grooming* (mandi sehat, potong kuku, spa), *boarding*, dll. lengkap dengan durasi, tarif dasar, & pajak |
| **Kategori Produk** | `settings/catalogs/categories` | Pengelompokan produk ritel & farmasi (Pakan Kucing, Vitamin, Obat Antibiotik, Aksesoris) |
| **Satuan Ukuran** | `settings/catalogs/units` | Satuan jual/stok (Pcs, Sak, Botol, Tablet, Strip, mL, Vial) |
| **Tarif Pajak** | `settings/catalogs/tax-rates` | Definisi PPN (mis. PPN 11% Eksklusif atau Inklusif, atau Bebas Pajak 0%) yang dihubungkan ke produk & layanan |
| **Sumber Daya Cabang** | `settings/catalogs/resources` | Daftar ruang periksa, meja *grooming*, atau jadwal dokter/groomer cabang beserta ketersediaan jam kerja untuk validasi **anti-bentrok** |
| **Katalog Diagnosis** *(Klinik Pro+)* | `settings/catalogs/diagnoses` | Daftar kode & nama diagnosis veteriner standar untuk mempercepat pengisian SOAP |
| **Katalog Prosedur** *(Klinik Pro+)* | `settings/catalogs/procedures` | Daftar tindakan medis (pasang infus, jahit luka, scaling gigi) lengkap dengan tarif acuan penagihan |
| **Spesies & Ras** | `settings/catalogs/species` | Referensi spesies hewan (Kucing, Anjing, Kelinci, Burung, Eksotis, dll.) beserta daftar rasnya |

> **Penting — Kebijakan Snapshot Historis:**
> Setiap kali layanan, produk, atau tarif pajak digunakan pada **Faktur**, **Struk POS**, **Booking**, atau **Rekam Medis**, Pawsnora menyimpan **salinan (*snapshot*) nama, harga, dan tarif pajak saat transaksi terjadi**. Artinya, apabila di kemudian hari Anda menaikkan harga jasa atau mengubah persentase PPN di **Katalog Master**, **seluruh faktur dan rekam medis lama tetap utuh dan tidak berubah**.

---

### 2.4 Staf, Peran & Izin, serta Langganan & Modul

1. **Mengundang Tim (`settings/staff`):**
   - Buka menu **Staf** → klik **Undang Staf** (`/settings/staff/new`).
   - Masukkan nama, email, pilih **Peran** (salah satu dari 9 peran sistem atau peran kustom), dan pilih **Cakupan Cabang** (*Semua Cabang* atau centang cabang tertentu).
   - Untuk mengubah peran/cabang atau menonaktifkan staf yang *resign*, klik **Atur Akses** pada baris staf lalu pilih **Tangguhkan** atau **Aktifkan** (selama kuota staf paket masih tersedia).
2. **Mengelola Langganan & Modul (`Penagihan → Langganan & Modul` / `settings/subscription`):**
   - Pantau sisa hari uji coba atau masa aktif paket, serta indikator pemakaian kuota **Cabang** dan **Staf**.
   - **Checkout Pembayaran Langganan (via CoolPay):** Pilih paket, pilih siklus **Bulanan** atau **Tahunan**, lalu pilih salah satu dari **13 metode pembayaran CoolPay aktif**:
     - **QRIS Dinamis** *(batas waktu bayar bawaan **30 menit**)* — pindai langsung dari aplikasi bank atau dompet digital mana pun.
     - **7 Virtual Account Bank** *(batas waktu bayar bawaan **2 jam**)* — **BCA**, **Mandiri**, **BNI**, **BRI**, **CIMB Niaga**, **Bank Sahabat Sampoerna**, dan **Sinarmas**.
     - **5 Gerai Ritel** *(batas waktu bayar bawaan **3 jam**, khusus tagihan maksimal **Rp 2.500.000**)* — **Alfamart**, **Alfamidi**, **Pos Indonesia**, **Pegadaian**, dan **Dan+Dan**.
     - Jika Anda berubah pikiran saat tagihan masih *Menunggu Pembayaran*, klik **Batalkan Tagihan Lama & Terbitkan Baru**.
     - **Proteksi Pembayaran Terlambat:** Apabila pembayaran baru masuk setelah batas waktu tagihan berakhir, sistem menjaga status langganan Anda tetap aman tanpa tertimpa; dana yang terlanjur masuk akan ditangani melalui proses **pengembalian dana (*refund*) manual** oleh tim dukungan Pawsnora.
   - **Upgrade Paket (Kredit Prorata Otomatis):** Saat menaikkan paket di tengah periode aktif (misalnya *Starter* → *Klinik Pro*), sistem otomatis menghitung **potongan kredit prorata** dari sisa hari paket lama Anda. Begitu lunas, kuota cabang/staf dan modul baru langsung terbuka secara realtime.
   - **Downgrade Paket (2 Pilihan Waktu):**
     - **Jadwalkan di Akhir Periode:** Paket baru baru berlaku saat masa berbayar berjalan berakhir (Anda tetap bisa klik **Batalkan Jadwal Downgrade** sebelum hari pergantian).
     - **Terapkan Sekarang:** Paket langsung turun saat ini juga; sistem menampilkan pratinjau cabang non-utama yang akan dinonaktifkan otomatis (sementara **Cabang Utama** tetap aktif) serta modul yang akan ditutup.
   - **Kuitansi & Invoice PDF:** Di panel **Riwayat Tagihan & Kuitansi**, klik **Kuitansi PDF** untuk tagihan yang sudah lunas (`Settlement`) atau **Invoice PDF** untuk arsip penagihan.
   - **Perlindungan Data saat Langganan Berakhir:** Sistem mengirim pengingat H-3 dan H-1. Jika terlewat, bisnis masuk **Masa Tenggang 7 hari** (`PAST_DUE`/`GRACE_PERIOD`), lalu **Ditangguhkan** (`SUSPENDED`). Saat ditangguhkan, transaksi baru dihentikan, namun Anda **tetap bisa membuka, membaca, dan mengekspor arsip medis/faktur** serta melakukan pembayaran ulang untuk aktif kembali kapan saja.

---

### 2.5 Perangkat & Alat Cabang serta Bridge Lokal (`/org/[slug]/settings/devices`)

Buka menu **Pengaturan → Perangkat & Alat Cabang** (`/org/[slug]/settings/devices`) untuk mendaftarkan, menguji, dan memantau perangkat fisik maupun alat medis pada **Cabang Aktif** Anda *(staf dengan izin lihat cabang dapat melihat daftar dan riwayat aktivitas perangkat; sedangkan Pemilik Bisnis dan Manajer Cabang dapat menambah, mengubah, menguji perangkat, serta mengelola token Bridge Lokal)*.

#### 1. Mengenal 7 Kategori Perangkat yang Didukung
| No | Kategori Perangkat | Pilihan Mode Koneksi | Kegunaan Operasional Harian |
|---|---|---|---|
| 1 | **Scanner Barcode / QR** *(Kasir & Gudang)* | **USB / Bluetooth HID (Mode Keyboard)**, koneksi USB langsung peramban, atau port serial | Memindai SKU produk & Kartu Member QR secara instan di Kasir POS maupun opname stok gudang *(Mode Keyboard langsung jalan tanpa memasang driver tambahan)* |
| 2 | **Printer Struk Thermal 58/80mm & Laci Kasir** | **Cetak Langsung Browser**, koneksi USB langsung peramban, atau **Jaringan LAN via Bridge Lokal** | Mencetak struk kasir ukuran 58mm/80mm sekaligus membuka **Laci Kasir** secara otomatis pada transaksi tunai |
| 3 | **Printer Label Etiket Obat & Tabung Lab** | **Cetak Langsung Browser**, koneksi USB langsung peramban, atau **Jaringan LAN via Bridge Lokal** | Mencetak stiker etiket aturan pakai obat Farmasi & label barcode tabung sampel Lab secara presisi |
| 4 | **Timbangan Hewan Digital** | **Koneksi Serial Langsung di Chrome / Edge** atau **Jaringan LAN via Bridge Lokal** | Mengaktifkan tombol **"Ambil dari Timbangan"** di halaman **Pasien Hewan** agar berat badan (`kg`) langsung terisi otomatis tanpa salah ketik |
| 5 | **Analyzer Laboratorium** | **Jaringan Alat Lab (HL7)** atau **Jaringan LAN via Bridge Lokal** | Menerima hasil pemeriksaan hematologi dan kimia darah otomatis dari mesin lab (seperti Mindray, IDEXX, Fujifilm) melalui jaringan lokal klinik |
| 6 | **USG / X-Ray Radiologi** | **Jaringan Radiologi (DICOM)** atau **Jaringan LAN via Bridge Lokal** | Menautkan hasil gambar USG & X-Ray dari mesin atau server radiologi lokal cabang langsung ke rekam kunjungan SOAP |
| 7 | **Monitor Tanda Vital ICU** | **Jaringan Alat Medis (HL7)**, **Jaringan LAN via Bridge Lokal**, atau koneksi serial | Mendukung pemantauan detak jantung, saturasi oksigen, & suhu berkala pasien kritis di ruang ICU |

#### 2. Mendaftarkan, Menguji & Memantau Riwayat Perangkat
1. Klik **Tambah Perangkat** → pilih salah satu dari 7 kategori (kode perangkat otomatis terbentuk seperti `SCN-...`, `PRT-...`, `LBL-...`, `SCL-...`, `LAB-...`, `RAD-...`, `ICU-...` atau dapat diisi manual), pilih **Mode Koneksi** *(sistem otomatis hanya menampilkan mode koneksi yang cocok untuk kategori tersebut)*, isi lokasi meja/ruangan (mis. *Meja Kasir 1*, *Poli Periksa A*), merek/tipe, serta pengaturan alat (lebar kertas 58/80mm, buka laci kasir otomatis, jenis label, **kecepatan baca / `baud rate` timbangan digital**, atau alamat IP jaringan lokal cabang / nama penerima radiologi), lalu centang **Jadikan Perangkat Utama (Default)** bila perlu → **Simpan**.
   - **Pengaturan Jaringan Lokal Aman:** Untuk perangkat jaringan cabang (printer LAN, mesin lab, atau server radiologi lokal), sistem hanya menerima **alamat IP jaringan internal (LAN) cabang** serta **nomor port perangkat yang valid** agar tidak terjadi salah arah ke komputer luar atau layanan lain di jaringan Anda.
   - **Kecepatan Baca (`baud rate`) Timbangan Digital:** Pastikan nilai `baud rate` diisi sesuai buku panduan timbangan cabang (mis. `9600` atau `19200`). Halaman **Berat Badan** pada profil Pasien Hewan akan **otomatis membaca pengaturan kecepatan cabang ini** saat tombol *"Ambil dari Timbangan"* ditekan.
2. **Uji Koneksi / Uji Cetak:** Klik tombol **Uji Koneksi / Uji Cetak** pada kartu perangkat untuk memeriksa kesiapan alat lengkap dengan **pratinjau hasil langsung** di panel geser (contoh tampilan struk 58/80mm beserta sinyal buka laci, contoh stiker label obat, sampel pembacaan timbangan `kg`, atau info koneksi penerima lab/radiologi).
3. **Riwayat Aktivitas Perangkat:** Klik ikon **Riwayat** pada kartu perangkat untuk melihat catatan kronologis seluruh pengujian, pencetakan, pembacaan berat, maupun penerimaan data alat medis.
4. **Tab `Pratinjau Alur Live (POV)`:** Sebelum perangkat dipakai melayani antrean sungguhan, buka tab kedua **Pratinjau Alur Live (POV)** untuk melatih staf dan menguji **4 alur operasional nyata** tanpa mengganggu data transaksi asli:
   - **POV Kasir POS:** Pindai/ketik barcode SKU masuk keranjang simulasi + uji cetak struk 58/80mm & buka laci kasir.
   - **POV Ruang Periksa:** Uji tombol baca **Timbangan Hewan Digital** langsung dari peramban **Google Chrome / Microsoft Edge** di komputer poli (atau klik tombol simulasi berat bila alat belum terpasang) sekaligus melihat estimasi dosis obat.
   - **POV Farmasi & Lab:** Beralih antara pratinjau **Etiket Obat** dan **Label Tabung Sampel Lab**, lalu lakukan uji cetak ke printer stiker cabang.
   - **POV Lab Analyzer & Radiologi:** Memastikan pengaturan penerima hasil laboratorium dan radiologi cabang sudah siap beroperasi.

#### 3. Memasang Pawsnora Local Device Bridge di PC Kasir / Klinik
Untuk kebutuhan cetak struk kasir & buka laci **otomatis sekali klik tanpa jendela dialog cetak peramban** (*silent print*), cetak stiker label ke printer jaringan lokal, atau menerima hasil otomatis dari mesin **Lab Analyzer** dan **USG/X-Ray**, pasang layanan pendamping ringan **Pawsnora Local Device Bridge** pada **1 komputer kasir atau komputer klinik** yang berada di jaringan Wi-Fi/LAN yang sama dengan alat-alat cabang:
1. Di halaman **Perangkat & Alat Cabang**, klik **Kelola Bridge LAN** → klik **Buat Token Bridge LAN**, beri nama komputer (mis. *PC Kasir Utama Kemang*).
2. Salin **Token Bridge** dan **cuplikan konfigurasi** yang muncul. **Penting:** Kode token utuh hanya ditampilkan **satu kali** saat dibuat demi keamanan cabang — simpan di tempat aman.
3. Pasang dan jalankan aplikasi pendamping **Pawsnora Local Device Bridge** di PC kasir/klinik tersebut menggunakan cuplikan konfigurasi yang baru Anda salin.
4. Begitu berjalan, Bridge otomatis melapor berkala ke Pawsnora sehingga lampu indikator **Bridge LAN Aktif** dan status perangkat jaringan cabang di dashboard langsung berubah menjadi **Online** (hijau).
5. **Perlindungan Keamanan LAN & Pencabutan Token:**
   - Bridge Lokal hanya berjalan di komputer kasir tersebut, **hanya menerima perintah dari alamat resmi Pawsnora** (terlindungi dari akses situs luar maupun pengalihan alamat jaringan), dan **hanya meneruskan perintah cetak ke alamat IP LAN lokal serta nomor port printer standar** (seperti port printer thermal/label standar, bukan port aplikasi lain).
   - Setiap token terikat ketat pada bisnis dan cabang pembuatnya. Apabila PC kasir diganti atau token diduga bocor, segera klik **Cabut Token** di panel Bridge agar akses komputer lama langsung terhenti seketika.

---

## Bagian 3 — Alur Operasional Resepsionis, CRM & Penjadwalan

Seluruh pekerjaan front-office berada di grup menu **Resepsionis & Pendaftaran**.

### 3.1 Pelanggan (`/org/[slug]/customers`)

1. **Tambah Pelanggan Baru & Sinkronisasi Otomatis Akun Pawrent:** Klik **Pelanggan baru** → isi nama lengkap, nomor HP/WhatsApp (format `08...`, `62...`, atau `+62...` otomatis dinormalisasi seragam), email, alamat, dan **Wilayah Indonesia Berjenjang** → klik **Simpan**. Jika email atau nomor HP yang diisi sudah dimiliki oleh akun Pemilik Anabul Pawsnora yang terverifikasi, profil pelanggan ini **otomatis terhubung permanen** ke Portal Anabul mereka (tanpa membuat akun baru secara sepihak).
2. **Pendaftaran *Walk-In* 5 Detik lewat `Pindai QR Pawrent`:** Di bagian atas halaman **Pelanggan**, **Pasien Hewan**, maupun **Antrean Cabang**, tersedia tombol **`Pindai QR Pawrent`**:
   - Minta pemilik anabul menunjukkan **QR Check-In Klinik (`PCO-CHK-...`)** dari HP-nya (berlaku 10 menit demi privasi).
   - Pindai langsung memakai **Scanner Barcode/QR USB** cabang, kamera perangkat, atau ketik kodenya secara manual → data pemilik & daftar anabulnya langsung tampil otomatis tanpa mengetik ulang!
   - Jika pemilik menyalakan opsi persetujuan privasi (*opt-in*) di HP-nya, dokter/staf juga dapat melihat **ringkasan alergi & vaksin lintas klinik** (hanya baca; catatan SOAP, diagnosis, resep, dan tagihan klinik lain tetap rahasia terisolasi).
   - Centang anabul yang berkunjung (dan centang **Langsung masukkan ke Antrean Cabang hari ini** bila perlu) → klik **Daftarkan & Check-In**. Pelanggan, pasien hewan, tautan akun Portal (nol duplikasi), serta tiket antrean langsung terbuat dalam 1 klik!
3. **Ubah Data Pelanggan:** Cari pelanggan lewat kotak pencarian (nama/telepon/email) → klik **Ubah** untuk memperbarui kontak atau alamat.
4. **Anonimisasi UU PDP:** Apabila pemilik hewan meminta hak penghapusan data pribadi sesuai UU Pelindungan Data Pribadi, buka detail/edit pelanggan (memerlukan izin privasi) → klik **Anonimisasi UU PDP**. Data identitas pribadi (nama, telepon, email, alamat) disamarkan permanen, sementara catatan keuangan, pajak, dan arsip rekam medis tetap utuh sesuai kewajiban hukum.

### 3.2 Pasien Hewan 360 (`/org/[slug]/patients`)

1. **Daftarkan Anabul Baru:** Buka **Pasien Hewan** → klik **Pasien baru** → pilih **Pemilik** (ketik nama/HP pelanggan), pilih **Spesies** dan **Ras**, isi nama hewan, jenis kelamin, tanggal lahir, warna, serta nomor mikrochip *(bila ada)* → **Simpan**.
2. **Profil Pasien 360 (`/patients/[petId]`):** Klik nama pasien untuk membuka riwayat medis dan perawatan menyeluruh dalam 4 tab:
   - **Ringkasan (Alergi & Kondisi Kronis):** Catat alergi obat/pakan (mis. *Alergi Penisilin*, *Alergi Ayam*) dan kondisi kronis agar dokter, apoteker, dan *groomer* selalu mendapat peringatan visual.
   - **Berat Badan:** Catat dan pantau tren berat badan dari setiap kunjungan. Jika cabang sudah menghubungkan **Timbangan Hewan Digital** di `Pengaturan → Perangkat & Alat Cabang`, cukup klik tombol **"Ambil dari Timbangan"** untuk menarik angka berat (`kg`) secara otomatis mengikuti pengaturan kecepatan baca (`baud rate`) timbangan cabang tanpa mengetik manual.
   - **Kepemilikan:** Tambahkan **Co-Owner** (misalnya pasangan atau anggota keluarga lain yang berhak membawa anabul) atau lakukan **Transfer Pemilik** saat adopsi/pindah tangan.
   - **Linimasa Lintas Cabang:** Melihat seluruh riwayat kunjungan klinis, vaksin, lab, grooming, dan boarding anabul tersebut di seluruh cabang dalam organisasi Anda.

### 3.3 Janji Temu (`/org/[slug]/appointments`)

1. Klik **Buat Janji Temu** → pilih **Pasien**, **Layanan**, **Sumber Daya (Dokter/Ruangan/Meja)**, serta **Tanggal & Jam Mulai–Selesai**.
2. **Proteksi Anti-Bentrok Otomatis:** Jika dokter atau ruangan yang dipilih sudah terisi pada jam yang bersinggungan, sistem otomatis menolak jadwal agar tidak terjadi *double booking*.
3. **Alur Status Janji Temu:**
   - **Konfirmasi:** Mengonfirmasi kehadiran ke pemilik hewan.
   - **Check-In:** Begitu pemilik dan anabul tiba di lokasi, klik **Check-In** → sistem **otomatis menerbitkan tiket ke Antrean Cabang**.
   - **Jadwalkan Ulang (*Reschedule*):** Pindahkan tanggal/jam atau ganti dokter dengan mudah.
   - **Selesai / Batalkan:** Tutup janji temu setelah layanan selesai atau jika dibatalkan.
4. **Undangan Kalender `.ics` Otomatis:** Setiap pembuatan, perubahan jadwal, pergantian dokter, atau pembatalan janji temu otomatis mengirimkan email undangan kalender (`.ics`) dengan pengingat H-1 hari & H-1 jam ke pelanggan dan dokter terkait (dokter lama otomatis menerima pembatalan `.ics` bila jadwal dialihkan ke dokter lain). Tersedia juga tombol 1-klik **Tambah ke Google Calendar** dan **Unduh `.ics`**.

### 3.4 Antrean Cabang (`/org/[slug]/queues`) & Mode Layar TV Ruang Tunggu (`/org/[slug]/queues/tv`)

1. **Tambah Antrean *Walk-In*:** Klik **Tiket Walk-In** → pilih pasien, jenis layanan cabang, dan **Tingkat Triase / Prioritas**:
   - **Kontrol / Standar (`0`)** atau **Reguler (`3`)** untuk kunjungan rutin.
   - **Prioritas Tinggi (`7`)** atau **Darurat / Kritis (`10`)** untuk kasus mendesak — tiket otomatis melonjak ke urutan teratas papan antrean.
2. **Alur Layanan Antrean (Monitor 1 — Meja Resepsionis):** Klik **Panggil Berikutnya** atau tombol **Panggil** pada tiket → klik **Mulai Layani** saat pemeriksaan dimulai → klik **Selesai** setelah tuntas (tersedia pula **Panggil Ulang**, **Lewati**, & **Batalkan**). Seluruh cap waktu tampil jelas dengan format **AM/PM** (mis. `09:30 AM` / `02:15 PM`).
3. **Mode Layar TV Terpisah + Pengumuman Audio Real-Time (Monitor 2 / Smart TV):**
   - Klik **`Buka Layar TV (Monitor 2)`** di toolbar `/org/[slug]/queues` untuk membuka halaman khusus `/org/[slug]/queues/tv` di **tab/jendela terpisah** tanpa mengganggu monitor aksi resepsionis. Geser tab tersebut ke layar kedua / Smart TV ruang tunggu lalu klik **`Layar Penuh`**.
   - **100% *View-Only* (Tanpa Tombol Aksi Antrean):** Layar TV hanya menampilkan nomor yang sedang dipanggil, layanan aktif di ruang lain, jam real-time **AM/PM** sesuai zona waktu cabang (`WIB`/`WITA`/`WIT`), serta daftar **Antrean Berikutnya (Harap Bersiap)**.
   - **Audio Bel & Pengumuman Suara Otomatis:** Klik **`Aktifkan Suara`** sekali pada layar TV (untuk membuka izin autoplay browser). Setelah aktif, layar TV tersinkronisasi **real-time (SSE)** dengan meja resepsionis:
     - Saat resepsionis klik **Panggil** / **Panggil Ulang** → layar TV membunyikan bel 3-nada + pengumuman suara Bahasa Indonesia (*"Nomor antrean..., silakan menuju loket..."*).
     - Saat antrean aktif ditandai **Selesai** dan masih ada pasien menunggu → layar TV membunyikan bel 2-nada lembut + menyorot antrean urutan teratas dengan lencana **Harap Bersiap** dan pengumuman suara persiapan.
   - **Filter per Loket (Opsional):** Jika cabang memiliki lebih dari 1 TV (mis. ruang tunggu Klinik vs ruang tunggu Grooming), pilih filter loket di pojok kanan atas Layar TV.
4. **Dukungan Multi-Perangkat (Desktop, Tablet iPad Portrait/Landscape, & Mobile):** Seluruh papan antrean, kasir POS (termasuk bilah keranjang sticky), rekam medis, hingga Konsol CMS otomatis menyesuaikan tata letak secara responsif untuk layar **Desktop**, **Tablet (`768px–1024px`)**, dan **Ponsel (`390px`)**.

### 3.5 Chat & Tele-Triage (`/org/[slug]/chat`)

1. Buka menu **Chat & Tele-Triage** untuk melihat seluruh percakapan masuk dari pemilik anabul yang mengirim pesan melalui Portal Anabul atau Aplikasi Mobile (baik jalur *Tanya Cabang / Grooming* maupun *Tele-Triage Dokter Hewan*).
2. Pesan baru muncul secara **realtime** tanpa perlu menyegarkan halaman.
3. Pilih percakapan di sisi kiri → ketik balasan teks atau klik **ikon kamera** untuk mengunggah foto lampiran (maks. 5 MB, JPG/PNG/WebP).
4. Setelah konsultasi awal atau pertanyaan terjawab, tandai percakapan sebagai **Selesai** (atau buka kembali bila pelanggan menghubungi lagi).

---

## Bagian 4 — Alur Pelayanan Klinis, Laboratorium, Rawat Inap, IGD, RS Lanjutan & Pembedahan

Seluruh modul medis berada pada grup **Pelayanan Klinis & RS** (tersedia mulai paket **Klinik Hewan Pro** untuk Klinis & Lab, serta **Rumah Sakit & Jaringan Enterprise** untuk Rawat Inap, IGD, RS Lanjutan, dan Pembedahan).

### 4.1 Klinis & Rekam Medis (`clinical`)

Memiliki **4 sub-menu** yang saling terhubung:

1. **Kunjungan Klinis (SOAP) (`clinical/encounters`):**
   - Klik **Kunjungan Baru** → pilih pasien & isi keluhan utama → klik **Buka catatan pemeriksaan**.
   - Di lembar pemeriksaan, lengkapi catatan **SOAP** (*Subjective*, *Objective*, *Assessment*, *Plan*), tambahkan **Observasi Tanda Vital** (suhu, nadi, respirasi, berat badan), pilih **Diagnosis** dan **Prosedur/Tindakan** dari katalog, serta buat resep atau order lab bila diperlukan.
   - Klik **Simpan draf** selama pemeriksaan masih berlangsung.
   - **Persetujuan Medis (*Informed Consent*) & Kanvas Tanda Tangan Digital:** Untuk tindakan berisiko (seperti anestesi, rawat inap, atau operasi), buat dan buka lembar **Persetujuan Medis** agar pemilik hewan dapat membaca ringkasan tindakan lalu membubuhkan **goresan tanda tangan penuh secara mulus di kanvas digital** (menggunakan layar sentuh tablet/HP maupun mouse; bisa dibersihkan dan diulang bila perlu sebelum menekan **Simpan Tanda Tangan**). Tanda tangan digital tersimpan utuh dan langsung terlampir pada rekam kunjungan.
   - **Finalisasi Terkunci Permanen:** Setelah pemeriksaan selesai, klik **Finalisasi** → centang kotak **Atestasi Klinis** → klik **Kunci & finalisasi sekarang**. Catatan SOAP kini **terkunci permanen** (tidak dapat diubah atau dihapus) demi keabsahan medikolegal.
   - **Amandemen Medis:** Jika ada tambahan informasi setelah finalisasi, gunakan panel **Catatan Amandemen Medis** → klik **Tambah amandemen**. Setiap amandemen dicatat kronologis beserta waktu dan nama dokter tanpa menghapus catatan asli.
   - **Penagihan & Cetak:** Gunakan tombol **Penagihan Cepat (*Quick-Bill*)** untuk menerbitkan tagihan kunjungan ke menu Faktur, dan klik **Cetak ringkasan** untuk mencetak ringkasan medis rapi.
2. **Vaksinasi & Kartu Vaksin (`clinical/vaccinations`):**
   - Catat pemberian vaksin (pasien, jenis/nama vaksin, nomor batch/lot, dosis, dan **tanggal booster berikutnya**).
   - Klik **Simpan Catatan Vaksinasi** → sistem otomatis menyinkronkannya ke **Buku Vaksin Digital** pemilik anabul di Portal dan mengirimkan pengingat kalender `.ics` untuk jadwal *booster* berikutnya.
   - Klik **Cetak Sertifikat A4** untuk mencetak kartu/sertifikat vaksin resmi cabang.
3. **Rujukan Klinis (`clinical/referrals`):**
   - Terbitkan surat rujukan bagi pasien yang perlu dirujuk ke dokter spesialis atau rumah sakit hewan lain (isi tujuan rujukan, alasan, dan ringkasan klinis). Pasien wajib memiliki minimal 1 kunjungan klinis terlebih dahulu. Klik **Cetak Surat Rujukan A4**.
4. **Ringkasan Pulang (`clinical/discharges`):**
   - Buat ringkasan instruksi perawatan di rumah (diagnosis akhir, obat pulang, pantangan makan, tanda bahaya, jadwal kontrol) dan klik **Cetak A4** untuk diserahkan ke pemilik.

---

### 4.2 Laboratorium (`laboratory`)

1. Klik **Order Lab Baru** → pilih pasien, nama panel pemeriksaan (mis. *Hematologi Lengkap*, *Kimia Darah*), dan tingkat prioritas: **Rutin** (`ROUTINE`) atau **Cito/Darurat** (`STAT` — bertanda merah kontras).
2. Di halaman detail order (`/laboratory/[orderId]`):
   - **Catat Sampel:** Masukkan jenis spesimen (mis. *Darah EDTA 2 mL*, *Urin*) dan waktu pengambilan.
   - **Input Hasil Parameter:** Masukkan kode parameter (mis. `WBC`, `RBC`, `ALT`), nilai hasil, satuan, rentang rujukan, dan penanda **Normal / High / Low / Critical**.
3. **Verifikasi & Kunci Hasil:** Dokter atau analis berizin klik **Verifikasi & Kunci Hasil** → konfirmasi dialog. Setelah berstatus **Terverifikasi**, seluruh hasil terkunci permanen.
4. **Penagihan Cepat & Cetak:** Klik **Tagih Cepat (*Quick-Bill*)** untuk mengirim biaya lab langsung ke Faktur, dan klik **Cetak Hasil Lab** untuk dicetak atau dibagikan ke pemilik.

---

### 4.3 Rawat Inap & IGD (`hospital`) — Paket Enterprise

Terdiri dari **3 sub-menu terpisah** agar pengelolaan fasilitas, pasien rawat inap, dan kasus darurat tidak bercampur:

1. **Bangsal & Tempat Tidur (`hospital/wards`):**
   - Buat **Bangsal** (kode otomatis mis. `BGS-ISOLASI-01`, tentukan apakah termasuk **Bangsal Isolasi** penyakit menular, dan batas maksimal ruang bila perlu) → tambahkan **Ruangan** → tambahkan **Tempat Tidur / Kandang (*Bed*)** beserta tarif harian.
   - **Validasi Kapasitas & Anti-Bentrok:** Sistem otomatis memblokir penempatan 2 pasien di *bed* yang sama, memblokir 1 pasien aktif di 2 *bed* bersamaan, serta mencegah penonaktifan *bed* yang sedang terisi.
2. **Pasien Rawat Inap (`hospital/admissions`):**
   - Klik **Rawat Inap Baru** → pilih pasien, kondisi awal (*Stabil*/*Kritis*), pilih **Tempat Tidur** yang tersedia, dan alasan rawat inap.
   - Di halaman **Rekam Rawat** (`/hospital/admissions/[admissionId]`): perawat & dokter mencatat **Pemantauan Tanda Vital** berkala (suhu, nadi, respirasi), catatan visite, dan pemberian obat rawat inap.
   - Klik **Penagihan Cepat** kapan saja (atau menjelang pulang) untuk menarik biaya kamar, tindakan, dan obat rawat inap ke Faktur.
   - Saat pasien diizinkan pulang atau dirujuk, pilih hasil akhir (*Pulang*/*Dirujuk*) → klik **Selesaikan Rawat Inap**. Tempat tidur otomatis berubah kembali menjadi **Kosong** dan siap dipakai pasien berikutnya.
3. **Gawat Darurat (IGD) (`hospital/emergency`):**
   - Klik **Catat Kasus IGD** → pilih pasien, tentukan **Tingkat Prioritas Triase** (*Kritis*, *Serius*, *Waspada*, *Stabil*), dan keluhan darurat.
   - Papan IGD otomatis mengurutkan pasien paling gawat di posisi paling atas. Gunakan **Penagihan Cepat (*Quick-Bill*)** untuk menagihkan tindakan IGD ke menu Faktur.

---

### 4.4 RS Lanjutan (ICU/Darah) (`hospital-advanced`) — Paket Enterprise

Menyediakan **5 sub-menu khusus rumah sakit hewan**:

| Sub-Menu | Rute | Fungsi Operasional |
|---|---|---|
| **Bank Darah Veteriner** | `hospital-advanced/blood` | Kelola stok kantong darah donor (golongan darah, tanggal ambil, kedaluwarsa) dan catat transfusi pasien *(sistem menolak kantong darah kedaluwarsa, terpakai, atau tidak kompatibel)* |
| **ICU & Ventilator** | `hospital-advanced/icu` | Catat pemantauan intensif berkala (SpO2, tekanan darah, laju infus, parameter ventilator, kesadaran) untuk pasien kritis |
| **Kalibrasi Alat Medis** | `hospital-advanced/equipment` | Inventarisasi alat medis (mesin anestesi, USG, hematology analyzer, infus pump) beserta jadwal & log riwayat kalibrasi berkala |
| **Radiologi (DICOM)** | `hospital-advanced/imaging` | Buat order studi pencitraan (X-Ray, USG, CT-Scan), unggah/tautkan studi DICOM, dan catat laporan pembacaan radiologi |
| **Integrasi Lab (HL7)** | `hospital-advanced/hl7` | Terima dan pantau aliran hasil otomatis dari mesin penganalisis laboratorium eksternal berformat HL7 |

---

### 4.5 Pembedahan (`surgery`) — Alur 8 Langkah (Paket Enterprise)

Buka menu **Pembedahan** → klik **Jadwalkan Pembedahan** (`/surgery/new`), lalu ikuti **8 langkah wajib** di ruang kerja detail operasi (`/surgery/[surgeryId]`):

1. **1. Penjadwalan:** Menetapkan pasien, jenis operasi, ruang bedah, dan jadwal.
2. **2. Tim Bedah:** Menetapkan dokter bedah utama, asisten, dan penanggung jawab anestesi.
3. **3. Daftar Periksa Pra-Op *(Gerbang Wajib Pra-Op)*:** Melengkapi verifikasi puasa pasien, identitas, kesiapan alat/darah, dan persetujuan tindakan (*informed consent*).
   > **Gerbang Wajib Pra-Op:** Tombol **Mulai Pembedahan** akan **ditolak keras oleh sistem** apabila Daftar Periksa Pra-Op belum lengkap.
4. **4. Mulai Tindakan:** Mengubah status operasi menjadi *Sedang Berlangsung* setelah seluruh syarat pra-op terpenuhi.
5. **5. Anestesi:** Mencatat protokol agen anestesi, dosis, dan observasi pemantauan tanda vital selama pembiusan.
6. **6. Catatan Bedah:** Mencatat detail prosedur operasi, temuan intra-operatif, dan material/consumables bedah yang terpakai (dapat ditarik ke penagihan).
7. **7. Pemulihan:** Mencatat fase pemulihan pasca-operasi (*recovery*) hingga pasien stabil sadar kembali.
8. **8. Kunci Catatan:** Klik **Selesaikan & Kunci Catatan** → status menjadi **Selesai & Terkunci** (seluruh catatan bedah dan anestesi terkunci permanen) dan siap dicetak melalui tombol **Cetak**.

---

## Bagian 5 — Alur Farmasi & Inventaris FEFO + Pengadaan

Seluruh kendali obat, resep, gudang, stok, dan pembelian ke pemasok berada di grup menu **Farmasi & Inventaris**.

### 5.1 Farmasi & Racikan (`pharmacy`) — 8 Sub-Menu (Paket Klinik Pro+)

1. **Profil Obat & Narkotika (`pharmacy/profiles`):** Tentukan parameter farmakologi produk obat (zat aktif, golongan obat bebas/keras/narkotika-psikotropika, aturan dosis, dan tanda wajib buku besar terkontrol).
2. **Aturan Interaksi Obat (`pharmacy/interactions`):** Definisikan pasangan zat aktif yang saling berinteraksi (ringan, sedang, hingga kontraindikasi berat) agar apoteker mendapat peringatan dini saat meninjau resep.
3. **Resep & Label Obat (`pharmacy/prescriptions`):**
   - **Langkah 1 — Otorisasi Resep:** Apoteker memeriksa resep dari dokter (dosis, alergi pasien, interaksi obat) lalu klik **Otorisasi Resep**. *(Tahap otorisasi belum memotong stok gudang).*
   - **Langkah 2 — Dispensing FEFO:** Setelah diotorisasi, klik **Serahkan Obat (*Dispensing*)**. Sistem otomatis memilih batch dengan tanggal kedaluwarsa paling dekat (**FEFO — *First Expired, First Out***) serta memblokir batch kedaluwarsa, batch ter-*recall*, atau penyerahan melebihi jumlah resep.
   - **Langkah 3 — Cetak Etiket:** Klik **Cetak Etiket** untuk mencetak label aturan pakai obat (nama pasien, pemilik, dosis, frekuensi, peringatan).
4. **Formula Obat Racikan (`pharmacy/formulas`):** Simpan resep master formula puyer/kapsul/salep racikan beserta komposisi bahan bakunya agar siap dipakai berulang.
5. **Batch Racikan & BUD (`pharmacy/compounding`):** Catat pembuatan batch obat racikan aktual, pemotongan bahan baku, serta tanggal **BUD (*Beyond-Use Date*)** agar racikan tidak diberikan melewati batas stabilitasnya.
6. **MAR Pemberian Obat (`pharmacy/mar`):** *Medication Administration Record* untuk mencatat jadwal dan eksekusi pemberian obat pasien rawat inap oleh perawat/dokter, lengkap dengan **validasi batch aktif** (menolak batch kedaluwarsa atau ter-*recall*).
7. **Antrean Batch (FEFO) (`pharmacy/fefo`):** Pantau daftar obat yang mendekati tanggal kedaluwarsa dan jalankan aksi **Batch Recall** bila ada penarikan obat dari produsen/BPOM agar batch tersebut langsung diblokir dari seluruh transaksi dan dispensing.
8. **Mutasi Obat Terkontrol (`pharmacy/controlled`):** Buku besar khusus pencatatan masuk-keluar obat golongan narkotika/psikotropika yang bersifat *append-only* guna keperluan audit BPOM/dinas terkait.

---

### 5.2 Inventaris & Pengadaan (`inventory`) — 11 Sub-Menu

| No | Sub-Menu | Rute | Alur Penggunaan Praktis |
|---|---|---|---|
| 1 | **Daftar Gudang** | `inventory/warehouses` | Buat gudang penyimpanan per cabang (mis. *Gudang Utama Kemang*, *Chiller Vaksin*, *Etalase Ritel*). |
| 2 | **Lokasi Rak & Bin** | `inventory/locations` | Buat kode rak, lemari, atau *chiller* di dalam gudang agar pencarian barang cepat dan rapi. |
| 3 | **Produk & Varian** | `inventory/products` | Tambah produk ritel/obat/consumable. **SKU** dapat diisi manual atau dibiarkan otomatis. Hubungkan ke Kategori, Satuan Ukuran, Tarif Pajak, gambar produk, serta aktifkan opsi **Lacak Batch & Kedaluwarsa** untuk obat/vaksin/pakan. |
| 4 | **Pemasok (Supplier)** *(Pro+)* | `inventory/suppliers` | Simpan data distributor pakan, alat medis, dan PBF (nama, kontak, alamat, termin pembayaran). |
| 5 | **Purchase Order (PO)** *(Pro+)* | `inventory/purchase-orders` | Alur 3 tahap: **Buat Draf PO** → **Setujui PO** *(manajer/berizin)* → **Terima Barang (GRN)** dengan mengisi nomor batch, tanggal kedaluwarsa, dan harga beli per unit (mendukung penerimaan parsial bertahap). Saldo stok otomatis bertambah saat GRN disimpan. |
| 6 | **Retur Pemasok** *(Pro+)* | `inventory/supplier-returns` | Buat dokumen **RTV (*Return to Vendor*)** untuk barang rusak/salah kirim/mendekati kedaluwarsa; stok batch terkait langsung berkurang tercatat. |
| 7 | **Saldo Stok** | `inventory/stock` | Lihat saldo stok real-time per gudang & batch. Gunakan tombol **Penyesuaian Stok** untuk mencatat stok awal, barang rusak (*write-off*), atau pemakaian internal (sistem **anti-stok-negatif**). |
| 8 | **Kartu Mutasi Stok** | `inventory/movements` | Riwayat kronologis seluruh pergerakan masuk/keluar stok (*append-only*, tidak bisa dihapus) untuk melacak asal-usul setiap selisih. |
| 9 | **Reservasi Stok** | `inventory/reservations` | Pantau stok yang sedang terkunci sementara oleh pesanan Toko Online menunggu pembayaran; dilepas otomatis bila pesanan dibatalkan atau melewati batas waktu pembayaran (30 menit untuk QRIS Dinamis). |
| 10 | **Transfer Antar Gudang** | `inventory/transfers` | Pindahkan stok antar rak atau antar cabang: buat dokumen Transfer → klik **Kirim (*Transfer Out*)** → klik **Terima (*Transfer In*)**. Nilai **HPP FIFO** otomatis terbawa akurat ke gudang tujuan. |
| 11 | **Stock Opname** | `inventory/stock-count` | Klik **Buat Opname** → pilih gudang cabang → staf penghitung memasukkan angka fisik aktual. Pada **Mode Blind Opname**, angka saldo sistem disembunyikan hingga status **Diajukan**. Pejabat penyetuju (dengan izin berbeda — **pemisahan tugas penghitung vs penyetuju**) meninjau selisih lalu klik **Setujui & Posting** untuk menyesuaikan saldo secara resmi. |

> **Tip Praktis Transfer Lintas Cabang:** Pemilik Bisnis atau staf yang memiliki akses **Semua Cabang** (maupun akses ke kedua cabang asal & tujuan) dapat langsung menekan tombol **`Kirim (Transfer Out)`** dan **`Terima (Transfer In)`** langsung dari satu layar **Transfer Antar Gudang** tanpa harus berpindah pemilih cabang aktif di bilah atas terlebih dahulu. Sementara itu, staf dengan cakupan khusus 1 cabang tetap terjaga isolasinya dan hanya dapat memproses transfer yang berkaitan dengan cabang miliknya.

---

## Bagian 6 — Grooming & Pet Hotel (Boarding)

Seluruh operasional salon dan penitipan berada di menu **Layanan, Kasir & Keuangan → Grooming & Boarding** (`pet-services`).

### 6.1 Antrean Grooming (`pet-services/grooming`)

1. Klik **Jadwalkan Grooming** → pilih **Pelanggan** *(hanya menampilkan pelanggan yang sudah memiliki pasien hewan)*, pilih **Pasien Hewan**, pilih **Paket Layanan Grooming** dari katalog, tentukan jadwal & *groomer*/meja (terlindungi anti-bentrok), serta catatan kondisi bulu/kulit atau alergi.
2. **Alur Status Progres (Tampil Live ke Portal Pemilik Anabul):**
   - **Terjadwal → Check-In:** Saat hewan tiba di salon.
   - **Mulai Grooming:** Saat proses mandi/gunting dimulai.
   - **Selesai:** Saat anabul selesai dirapikan dan siap dijemput.
3. **Foto Progres Opsional:** Pada setiap tahap (penerimaan, proses, hasil akhir), *groomer* dapat mengunggah foto kondisi anabul melalui tombol foto — pemilik anabul dapat langsung melihatnya di Portal Anabul.
4. **Tagih Cepat ke Faktur:** Setelah sesi selesai, klik **Tagih Cepat (*Quick-Bill*)** untuk menerbitkan faktur (bisa digabung dengan tambahan produk sampo/aksesoris bila ada).

---

### 6.2 Kamar & Zona Penitipan (`pet-services/boarding-rooms`)

Penitipan hewan (*Pet Hotel*) dipisahkan secara ketat dari bangsal rawat inap klinis demi kebersihan dan biosekuriti. Pengelolaannya memakai **2 jenjang**:
1. **Zona Penitipan:** Buat zona area terlebih dahulu (mis. *Zona Kucing Lantai 2*, *Zona Anjing Kecil*, *Zona Anjing Besar*).
2. **Unit Kamar:** Tambahkan unit kamar di dalam zona tersebut, tentukan tarif per malam, dan pilih **Tipe Kamar** bawaan (*Standar*, *VIP Suite*, *Cat Condo*, *Anjing Besar*) atau klik **Tambah Tipe Kamar Kustom** (mis. *Private Villa*) jika memiliki kategori sendiri.
3. Status kamar otomatis menampilkan **Kosong** atau **Terisi (Nama Hewan)** secara real-time.

---

### 6.3 Reservasi Penitipan & Hewan Sedang Menginap (`pet-services/reservations` & `pet-services/boarding-stays`)

#### Langkah Reservasi & Skema Pembayaran (DP / Bayar Penuh Awal / Bayar Akhir)
1. Buka **Reservasi Penitipan** → klik **Buat Reservasi** → pilih pelanggan & hewan, tentukan tanggal **Rencana Check-In** & **Rencana Check-Out**, serta isi **Instruksi Makan**, **Instruksi Obat/Vitamin**, dan **Catatan Khusus**.
2. Pawsnora mendukung **3 pola pembayaran Pet Hotel** yang fleksibel:
   - **Skema Wajib DP (Uang Muka):** Centang **Wajib DP (Uang Muka) sebelum Check-In Pet Hotel** lalu masukkan nominal DP. Sebelum Check-In, staf wajib membuka tombol **Konfirmasi DP** untuk mencatat pembayaran DP (Tunai/QRIS/Transfer/EDC/E-Wallet). Selama DP belum lunas, tombol Check-In terkunci otomatis.
   - **Skema Bayar Penuh di Awal:** Centang **Wajib DP** lalu isi nominal sebesar **100% estimasi total menginap** dan konfirmasi pelunasannya. Saat *Check-Out*, sistem otomatis memotong pembayaran awal tersebut sehingga sisa tagihan Rp 0 dan faktur langsung berstatus **Lunas**.
   - **Skema Bayar Akhir saat Check-Out:** Biarkan opsi Wajib DP tidak dicentang. Hewan dapat langsung *Check-In*, lalu seluruh biaya dihitung berdasarkan lama malam menginap (minimal 1 malam) dan ditagihkan/dilunasi saat *Check-Out*.

#### Langkah Check-In, Laporan Harian & Check-Out
1. **Check-In:** Di **Reservasi Penitipan**, klik **Check-In** → pilih **Zona** → pilih **Unit Kamar** yang kosong → isi asesmen singkat kondisi masuk → simpan. Anabul kini berpindah ke menu **Hewan Sedang Menginap**.
2. **Laporan Harian + Foto Live ke Portal Anabul:** Di **Hewan Sedang Menginap**, klik **Catat Laporan** setiap hari untuk mencatat porsi makan, minum, buang air, aktivitas/mood, pemberian vitamin/obat, serta **unggah foto harian**. Foto dan catatan langsung muncul di Portal Anabul pemilik hewan.
3. **Check-Out & Penerbitan Faktur Otomatis:** Klik **Check-Out** untuk membuka *Drawer Ringkasan Check-Out*:
   - Periksa lama menginap (malam), total biaya kamar, potongan DP terbayar, dan sisa tagihan.
   - Isi **Catatan Kondisi Pulang** *(opsional)*.
   - Centang **Terbitkan Faktur Tagihan Otomatis ke Menu Faktur** (dan bila pelanggan langsung melunasi sisa di meja resepsionis, centang juga **Terima Pelunasan Sisa Sekarang** beserta metode pembayarannya).
   - Klik **Selesaikan Check-Out** (atau **Check-Out & Lunasi Tagihan**). Kamar otomatis dilepas kembali menjadi **Kosong** dan riwayat sesi berpindah ke tab **Riwayat Check-Out Penitipan**.

---

## Bagian 7 — Kasir (POS), Keuangan 1-Pintu, Promo/Loyalitas & Akuntansi

### 7.1 Kasir (POS) & Riwayat Penjualan POS (`pos` & `pos/history`)

1. **Buka & Tutup Shift Kasir (Wajib untuk Transaksi Tunai):**
   - Sebelum melayani pembayaran tunai, klik **Buka Shift Kasir** di bilah sesi kas bagian atas dan isi **Saldo Modal Awal Laci** (mis. Rp 500.000). Satu cabang hanya boleh memiliki 1 shift aktif per kasir pada saat bersamaan.
   - Selama shift berjalan, catat **Kas Masuk / Kas Keluar** bila ada pengambilan uang kecil atau tambahan kembalian.
   - Di akhir jam kerja, klik **Tutup Shift** lalu masukkan jumlah uang tunai fisik hasil hitung di laci. Sistem otomatis menghitung **Selisih Kas (*Variance*)** secara transparan.
2. **Menjalankan Transaksi di Kasir Penjualan (`pos`):**
   - Pilih **Gudang Cabang** (otomatis terfilter sesuai cabang aktif).
   - Cari produk atau klik langsung kartu produk untuk menambahkan ke keranjang. Anda dapat langsung mengubah jumlah (`−`, `+`, atau **ketik angka jumlah langsung**) baik di **kartu produk** maupun di dalam **Drawer Keranjang**.
   - **Perhitungan PPN Real-Time & Tombol Uang Pas:** Sistem otomatis menghitung pajak (Eksklusif maupun Inklusif) secara real-time di **Keranjang** dan **Pembayaran Kasir POS** berdasarkan **Tarif Pajak** aktif yang terpasang pada tiap produk, sehingga tombol **Uang Pas** selalu menampilkan nominal akhir yang presisi inklusif pajak.
   - **Kartu Member QR (`PCO-MBR-...`):** Pindai atau ketik kode kartu member pelanggan (`PCO-MBR-...`) atau pilih pelanggan dari daftar untuk memasang **diskon otomatis sesuai tier loyalitas**, mengumpulkan poin, atau menukarkan poin belanja.
   - **Voucher Promo:** Masukkan kode voucher promo lalu terapkan. **Perhatikan huruf besar dan huruf kecil** karena validasi voucher bersifat peka huruf (*strict case-sensitive*, mis. `PROMO15` berbeda dengan `promo15`).
   - **Metode Pembayaran:** Pilih metode yang tersedia di cabang: **Tunai**, **QRIS Statis Cabang** *(tersedia standar cukup dengan mengunggah gambar QRIS cabang)*, **QRIS Dinamis** *(opsional bagi cabang yang menghubungkan **CoolPay** di menu Kunci Integrasi untuk verifikasi lunas otomatis, batas bayar 30 menit)*, **Kartu Debit/Kredit EDC**, **Transfer Bank**, atau **E-Wallet**.
   - **Cetak Struk Termal 58mm / 80mm:** Setelah pembayaran berhasil, klik **Cetak Struk 58mm** atau **Cetak Struk 80mm**. Struk otomatis mencantumkan logo bisnis, nama & alamat cabang, rincian item, diskon, PPN, dan poin member.
3. **Mode Siaga Offline POS:**
   - Jika koneksi internet cabang terputus mendadak, indikator **Mode Offline** aktif otomatis. Kasir tetap dapat mencatat transaksi tunai (non-gateway) ke **penyimpanan lokal peramban yang terisolasi per cabang** sehingga antrean offline antar-cabang atau antar-bisnis tidak pernah tercampur (sedangkan pembayaran **QRIS Dinamis** tetap memerlukan jaringan aktif).
   - Begitu jaringan kembali pulih, klik **`Sinkronkan Sekarang`** — seluruh transaksi antrean offline terkirim aman ke server tanpa risiko penjualan atau pemotongan stok ganda.
4. **Riwayat Penjualan POS (`pos/history`):**
   - Cari nota berdasarkan nomor struk atau nama pelanggan, cetak ulang struk, atau lakukan retur/pembatalan sesuai hak akses.

---

### 7.2 Keuangan & Promo (`finance`) — Pusat Penagihan 1-Pintu

Terdiri dari **4 sub-menu**:

1. **Faktur & Tagihan (`finance/invoices`) — Penagihan 1-Pintu:**
   - Semua penagihan dari **Kunjungan Klinis, Laboratorium (termasuk order lab berstatus Terverifikasi), Rawat Inap, IGD, Bedah, Grooming, Boarding, dan Booking Online** bermuara rapi di satu menu ini.
   - Alur status: **Draf (`DRAFT`)** → klik **Terbitkan** menjadi **Diterbitkan (`ISSUED`)** (mendapat nomor faktur resmi & nominal terkunci) → terima pembayaran **Parsial (`PARTIALLY_PAID`)** hingga **Lunas (`PAID`)**.
   - **Nota Kredit & Pengembalian Dana (*Refund*):** Jika ada penyesuaian/pengurangan biaya pasca-terbit, gunakan aksi **Terbitkan Nota Kredit** untuk mencatat pengurangan resmi tanpa mengubah angka faktur asli. Jika pelanggan memerlukan pengembalian dana yang sudah dibayarkan, gunakan aksi **Refund** (sistem memastikan nominal refund tidak pernah melebihi jumlah yang telah dibayarkan).
   - **Void (Batalkan Faktur):** Hanya berlaku pada faktur `Draf` atau `Diterbitkan` yang **belum memiliki pembayaran aktif**.
   - **Cetak Faktur A4:** Klik tombol cetak untuk menghasilkan faktur formal A4 lengkap dengan logo bisnis, identitas cabang, dan rincian pajak.
2. **Biaya Operasional (`finance/expenses`):**
   - Catat seluruh pengeluaran cabang (listrik, sewa, beli perlengkapan, gaji harian) dengan memilih **Kategori Beban yang terhubung langsung ke Bagan Akun (COA)** sehingga langsung siap di-posting ke pembukuan.
3. **Voucher Promo (`finance/vouchers`):**
   - Buat voucher diskon **Persentase (%)** atau **Nominal Tetap (Rp)**, atur batas diskon maksimal, minimal belanja, kuota total, kuota per pelanggan, periode aktif, serta cakupan (**Semua Cabang** atau **Cabang Tertentu**).
   - Simpan kode persis sesuai format huruf yang diinginkan (voucher langsung tampil di strip promo publik cabang dan etalase Beranda jika aktif).
4. **Program Loyalitas (`finance/loyalty`):**
   - Atur rasio perolehan poin belanja, proses **Tukar Poin (*Redeem*)**, dan kelola konfigurasi **4 Tingkatan Member** yang terhubung langsung ke **Kartu Member QR (`PCO-MBR-...`)** di Kasir POS & Portal Anabul:
     - **Bronze** (bawaan: 0 poin, member reguler)
     - **Silver** (bawaan: 100 poin, mis. diskon 5% POS)
     - **Gold** (bawaan: 300 poin, mis. diskon 10% POS)
     - **Platinum** (bawaan: 750 poin, mis. diskon 15% POS)

---

### 7.3 Akuntansi & e-Faktur (`accounting`) — Paket Enterprise

Terdiri dari **4 sub-menu** pembukuan *double-entry*:

1. **Bagan Akun (COA) (`accounting/coa`):**
   - Klik **Muat COA Standar Indonesia** untuk langsung mengisi struktur akun Aset, Kewajiban, Ekuitas, Pendapatan, HPP, dan Beban sesuai standar pembukuan Indonesia, lalu tambahkan akun kustom bila perlu.
2. **Jurnal Umum (`accounting/journals`):**
   - **Auto-Post Faktur & Biaya:** Klik tombol **Auto-Post** agar seluruh faktur lunas dan biaya operasional otomatis membentuk draf/jurnal seimbang sesuai akun COA.
   - **Jurnal Manual:** Buat draf jurnal penyesuaian dengan syarat **Total Debit = Total Kredit** (jurnal tidak seimbang otomatis ditolak), lalu klik **Posting**.
   - **Balik Jurnal (*Reverse*):** Jurnal yang sudah berstatus **Terposting** bersifat permanen (*immutable*). Apabila terdapat kesalahan catat, gunakan aksi **Balik Jurnal** untuk membuat jurnal pembalik resmi.
   - **Tutup Periode Akuntansi:** Di akhir bulan atau tutup buku tahunan, jalankan **Tutup Periode Akuntansi** agar periode terkunci resmi — seluruh percobaan posting jurnal baru pada tanggal di dalam periode tertutup akan otomatis ditolak demi menjaga integritas laporan keuangan.
3. **Laporan Keuangan (`accounting/reports`):**
   - Tampilkan laporan real-time per periode: **Laba Rugi**, **Neraca** (lengkap dengan lencana validasi **Seimbang**), dan **Neraca Saldo**, serta unduh salinan arsip melalui tombol **Ekspor CSV**.
4. **e-Faktur Pajak DJP (`accounting/efaktur`):**
   - Catat dan rekap faktur pajak keluaran PPN (khusus bisnis PKP ber-NPWP), klik **Ekspor CSV DJP** untuk memudahkan pelaporan pajak, lalu gunakan aksi **Tandai Sudah Diekspor** agar tim keuangan mudah melacak faktur pajak yang sudah dilaporkan dan mencegah ekspor ganda.

---

## Bagian 8 — Toko Online, Artikel Edukasi, Komunitas Mitra, AI, Integrasi, Tata Kelola & Laporan BI

### 8.1 Toko Online & Booking (`ecommerce`) — 5 Sub-Menu

1. **Profil Toko & Galeri (`ecommerce/profile`):**
   - Aktifkan toggle **Tampil di Direktori Publik**, **Terima Booking Online 24/7**, dan **Aktifkan Toko Online**.
   - Pilih kurir pengiriman yang didukung cabang (Ambil di Toko, Kurir Internal Cabang, serta kurir pihak ketiga dari katalog kurir) dan atur ketentuan **Uang Muka (DP) Booking Online** bila diperlukan.
   - **Galeri Foto & Video:** Unggah hingga **maksimal 12 foto** per cabang (pilih 1 foto sebagai sampul utama) dan tambahkan tautan **Video Profil Cabang**.
   - Status lencana **Mitra Unggulan** ditampilkan di halaman ini (pengaktifannya dikelola oleh Pemilik SaaS).
2. **Kit Promosi & QR (`ecommerce/promo-kit`):**
   - Cetak **Poster QR Cabang (ukuran A5/A4)** untuk dipajang di meja kasir/kaca toko agar pengunjung langsung memindai etalase & booking cabang.
   - Salin **Kode Widget Embed** untuk dipasang di situs web pribadi klinik/petshop Anda.
3. **Booking Online Masuk (`ecommerce/bookings`):**
   - Kelola seluruh permintaan jadwal dari halaman publik cabang (`BKG-...`).
   - **Alur Hybrid DP:** Apabila cabang mewajibkan DP booking, periksa foto bukti transfer QRIS Statis yang diunggah pelanggan → klik **Verifikasi DP** (status DP langsung lunas & booking terkonfirmasi).
   - Untuk booking non-DP, klik **Konfirmasi** atau **Tolak** (wajib isi alasan penolakan yang ramah).
   - Klik **Konversi ke Janji Temu** untuk otomatis mendaftarkan pelanggan/hewan (bila baru) dan memasukkan jadwal ke kalender **Janji Temu** cabang.
4. **Pesanan & Kurir (`ecommerce/orders`):**
   - Pantau pesanan masuk (`ORD-...`).
   - Untuk metode **QRIS Statis**, buka panel **Bukti Pembayaran**, periksa transfer masuk di mutasi rekening cabang, lalu klik **Konfirmasi Lunas** *(layar pelanggan otomatis berubah menjadi Lunas secara realtime)*.
   - Untuk pesanan **Bayar di Lokasi** (ambil di toko), selesaikan pelunasan melalui *Drawer Penyelesaian Pembayaran* (Tunai/QRIS/EDC/Transfer/E-Wallet).
   - Jalankan tahapan: **Sedang Dikemas** → **Siap Diambil** *(pickup)* atau **Pesan Kurir & Terbitkan Resi / Dikirim** *(pengiriman kurir)* → **Selesai**. Jika dibatalkan, reservasi stok otomatis kembali ke gudang.
5. **Ulasan Pelanggan (`ecommerce/reviews`):**
   - Baca ulasan terverifikasi dari pembeli/pasien dan ulasan pengunjung, lalu tulis **Balasan Resmi Cabang** yang langsung tayang di etalase publik. Tersedia juga panel sinkronisasi **Google Reviews**.

---

### 8.2 AI, Peramalan & EDI (`intelligence`) — Paket Enterprise

1. **Asisten AI Terkendali (`intelligence/ai`):**
   - Membantu menyusun draf catatan SOAP, ringkasan pulang, ikhtisar kasus, atau draf balasan admin secara cepat.
   - Menerapkan prinsip **Human-in-the-Loop**: seluruh draf AI bertanda air dan **tidak pernah otomatis mengubah rekam medis final** — dokter/staf wajib meninjau, menyunting, dan menyetujui secara manual.
2. **Peramalan Stok (`intelligence/forecast`):**
   - Klik **Hitung / Jalankan Prediksi** untuk mendapatkan estimasi kebutuhan stok berdasarkan pola penjualan & pemakaian historis serta rekomendasi jumlah *restock* per SKU.
3. **EDI Pemasok (`intelligence/edi`):**
   - Ekspor dokumen Purchase Order (PO) dan terima notifikasi pengiriman (*Advance Shipping Notice* / ASN) dalam format pertukaran data elektronik (EDI) dengan distributor besar.

---

### 8.3 Integrasi & Otomasi (`settings/integrations`) — 4 Sub-Menu

1. **Kunci Integrasi (`settings/integrations/credentials`):**
   - Simpan kunci kredensial pihak ketiga milik bisnis/cabang (seperti **CoolPay** *(opsional)* untuk mengaktifkan **QRIS Dinamis** lunas otomatis & **Biteship** untuk ongkir/booking kurir otomatis). Seluruh kunci disimpan terenkripsi dan tidak pernah ditampilkan kembali secara terbuka di layar.
   - **Catatan untuk Cabang:** **QRIS Statis Cabang** dan **Bayar di Lokasi** tetap tersedia sebagai standar tanpa perlu menghubungkan CoolPay. Bagi cabang yang ingin mengaktifkan QRIS Dinamis lunas otomatis, atur kunci dan tautan callback melalui **Dashboard CoolPay › Integrasi › Callback**.
2. **WhatsApp Bisnis (`settings/integrations/whatsapp`):**
   - Hubungkan nomor WhatsApp cabang sendiri melalui **Evolution API** (pindai QR Code WhatsApp di menu ini).
   - Atur **Kebijakan Anti-Blokir** (termasuk **Jam Tenang 21.00–08.00 WIB** dan pembatasan jeda pengiriman), kelola **Template Pesan**, pantau riwayat pengiriman, dan gunakan fitur **Uji Kirim Pesan**.
3. **Notifikasi Webhook (`settings/integrations/webhooks`) *(Klinik Pro+)*:**
   - Daftarkan alamat HTTPS eksternal Anda untuk menerima notifikasi peristiwa bisnis secara otomatis (pilih event dari daftar resmi). Demi keamanan, URL wajib memakai HTTPS publik (alamat lokal/privat diblokir sistem). Simpan *secret key* yang muncul satu kali saat pembuatan.
4. **Kampanye Re-engagement (`settings/integrations/reengagement`):**
   - Otomatiskan sapaan ramah via WhatsApp bagi pelanggan yang sudah lama tidak berkunjung (misalnya >30 hari belum *grooming* atau mendekati jadwal vaksin), lengkap dengan pratinjau audiens sasaran sebelum dijalankan.

---

### 8.4 Laporan BI & Valuasi (`reports`) — 3 Sub-Menu

1. **Ringkasan BI & Ekspor (`reports/overview`):**
   - Analisis grafik omzet, tren transaksi, performa layanan/produk terlaris, serta tingkat kunjungan berulang dengan filter **Rentang Periode** dan **Cabang**.
   - Klik **Ekspor CSV** atau **Ekspor Excel (`.xlsx`)** *(memerlukan izin ekspor laporan)*.
2. **Valuasi Stok Ritel (`reports/valuation`):**
   - Menghitung nilai seluruh persediaan gudang berdasarkan potensi harga jual ritel.
3. **Valuasi HPP (FIFO/WAC) (`reports/fifo-wac`):**
   - Menghitung nilai modal persediaan secara presisi menggunakan metode **FIFO** (*First In, First Out*) maupun **WAC** (*Weighted Average Cost*) untuk analisis margin kotor dan pelaporan akuntansi.

---

### 8.5 Tata Kelola & SOP (`governance`) — 4 Sub-Menu

1. **Persetujuan (`governance/approvals`):**
   - Kelola pengajuan persetujuan berjenjang (misalnya diskon besar, *void* transaksi, atau PO bernilai tinggi) dan konfigurasikan alurnya di sub-tab **Alur Persetujuan (Workflow)**.
   - **Aturan Anti-Self-Approval:** Pengaju tidak dapat menyetujui pengajuannya sendiri; persetujuan wajib dilakukan oleh atasan/pejabat berwenang lainnya.
2. **Protokol & SOP (`governance/protocols`) *(Klinik Pro+)*:**
   - Dokumentasikan standar operasional prosedur klinis maupun operasional cabang (beserta riwayat versi) agar mudah diakses seluruh tim.
3. **Laporan Insiden (`governance/incidents`):**
   - Catat kejadian tidak diharapkan (kesalahan dosis, cedera ringan saat grooming, kendala alat, keluhan kritis) beserta tindak lanjut perbaikan (*CAPA*) demi peningkatan mutu berkelanjutan.
4. **Riwayat Akses Medis (`governance/medical-access`) *(Klinik Pro+)*:**
   - Pantau jejak siapa saja yang membuka, mencetak, atau mengamandemen rekam medis pasien demi transparansi privasi klinis.

---

### 8.6 Artikel & Edukasi Bisnis (`/org/[slug]/articles`)

Menu **Artikel & Edukasi** memungkinkan tim klinik, rumah sakit hewan, maupun petshop/grooming Anda mempublikasikan artikel edukasi profesional yang tayang di halaman publik **`/guides`** (Web & Aplikasi Mobile) sekaligus menjadi kanal promosi organik yang langsung mengarah ke etalase cabang Anda.

1. **Peran & Hak Akses per Cabang:**
   - Tersedia otomatis bagi **Pemilik Bisnis**, **Manajer Cabang**, dan **Dokter Hewan**. Pemilik bisnis juga dapat menambahkan hak **Menulis & Mengelola Artikel Edukasi** ke peran kustom lain melalui menu **Peran & Izin**.
   - **Pembatasan Ketat per Cabang:** Daftar artikel bisnis dapat dilihat sebagai referensi lintas cabang dalam organisasi yang sama, namun **pembuatan, penyuntingan, penggantian cabang atribusi, maupun penghapusan artikel terikat ketat pada cakupan cabang staf**. Staf dengan akses khusus Cabang A tidak dapat mengubah, memindahkan, atau menghapus artikel milik Cabang B. Di dalam cabang yang sama, penulis dapat mengelola artikelnya sendiri, sementara Pemilik Bisnis & Manajer Cabang dapat mengelola seluruh artikel pada cabang cakupannya.
2. **Menulis dengan Editor Visual Lengkap:**
   - Klik **Tulis Artikel Baru** untuk membuka panel formulir geser (*Drawer*).
   - Lengkapi **Judul**, **Ringkasan**, **Kategori** (mitra bisnis & dokter hewan dapat memilih seluruh 9 kategori termasuk kategori medis: *Kesehatan & Vaksin*, *Darurat IGD*, *Penyakit & Medis*, *Nutrisi*, *Grooming*, *Pet Hotel*, *Tips Harian*, *Cerita & Pengalaman*, *Review & Rekomendasi*), **Spesies Hewan**, **Gambar Sampul**, **Kata Kunci**, serta **Tanya-Jawab (FAQ)**.
   - Susun isi artikel memakai toolbar lengkap: Subjudul (H2/H3 agar **Daftar Isi Otomatis** terbentuk), Tebal/Miring/Garis Bawah/Coret, Daftar Poin/Nomor, **Checklist Perawatan**, **Tabel**, Kutipan, Sisip Tautan, dan **Unggah Gambar langsung di dalam isi artikel**. Estimasi **waktu baca (menit)** dihitung otomatis dari panjang tulisan Anda.
3. **Memilih Cabang Atribusi & Pratinjau Langsung:**
   - Pilih **Cabang Atribusi** (secara bawaan mengikuti cabang aktif Anda dan dibatasi sesuai cabang yang diizinkan untuk akun Anda) lalu periksa panel **Pratinjau Atribusi Langsung** untuk melihat tampilan identitas penulis persis seperti yang dilihat pembaca.
   - Begitu terbit di `/guides/[slug]`, artikel menampilkan **Nama Penulis + Jabatan** (mis. *Dokter Hewan*, *Pemilik Bisnis*, *Manajer Cabang*) + **`Nama Bisnis · Nama Cabang (Kota)`**. Jika cabang aktif tampil di direktori publik, nama cabang dan **Kartu Profil Cabang** di bagian bawah artikel langsung tertaut ke etalase cabang beserta tombol **`Booking Online Sekarang`**.
4. **Alur Moderasi vs Auto-Publish:**
   - **Simpan Draf:** Disimpan internal dan belum tampil ke publik.
   - **Ajukan Publikasi:**
     - Secara bawaan, artikel masuk status **Menunggu Moderasi** untuk ditinjau Admin Platform. Jika perlu perbaikan, status menjadi **Perlu Revisi** lengkap dengan catatan alasan dari moderator agar bisa disunting dan diajukan ulang.
     - Jika Admin Platform telah mengaktifkan **Auto-Publish Artikel** untuk bisnis Anda (mitra terpercaya), status di bagian atas halaman menampilkan lencana **Auto-Publish Aktif** dan artikel baru langsung berstatus **Terbit** di `/guides`.
   - **Aturan Wajib Tinjau Ulang untuk Artikel Ditolak (*Perlu Revisi*):** Apabila suatu artikel pernah ditolak moderator (**Perlu Revisi**), saat penulis memperbaiki dan mengajukannya kembali, **artikel tersebut tetap masuk antrean Menunggu Moderasi terlebih dahulu — meskipun bisnis Anda sudah berstatus `Auto-Publish Aktif`**. Langkah ini memastikan setiap catatan perbaikan dari moderator benar-benar sudah ditindaklanjuti sebelum tayang kembali.
   - **Keamanan Revisi Artikel Tayang:** Bagi bisnis yang belum mengaktifkan *Auto-Publish*, menyunting artikel yang sudah berstatus **Terbit** otomatis mengembalikan artikel ke status **Menunggu Moderasi** sampai disetujui ulang demi menjaga keakuratan informasi publik.
   - **Notifikasi Otomatis Siklus Artikel:** Setiap kali artikel diajukan moderasi, Admin Platform langsung menerima pemberitahuan di lonceng konsol `/platform`. Begitu artikel **Disetujui** atau diminta **Revisi** (lengkap dengan catatan moderator), penulis menerima notifikasi langsung di lonceng, notifikasi push HP, **email pemberitahuan**, serta catatan pada **Pusat Notifikasi (`/notifications`)** cabang. Saat artikel cabang resmi terbit, seluruh pengikut cabang di Komunitas otomatis mendapat kabar artikel baru.
5. **Tips Menulis Artikel agar Menarik Pasien & Pelanggan Baru:**
   - Angkat pertanyaan nyata yang paling sering ditanyakan klien di ruang periksa atau kasir (contoh: *"Jadwal Vaksin Pertama Anak Kucing"* atau *"5 Tanda Darurat Anjing Wajib ke IGD"*).
   - Gunakan minimal **2–3 subjudul** agar **Daftar Isi Otomatis** muncul di sisi pembaca sehingga nyaman dibaca di HP maupun komputer.
   - Lengkapi dengan foto ilustratif yang jernih (hindari foto luka ekstrem sebagai sampul), daftar cek langkah praktis, serta pastikan jadwal **Booking Online 24/7** cabang atribusi sudah aktif agar pembaca yang tertarik bisa langsung memesan kunjungan.

---

### 8.7 Berpartisipasi di Komunitas Anabul sebagai Mitra Resmi & Dokter Hewan (`/community`)

Selain artikel panjang di `/guides`, mitra bisnis dan dokter hewan juga dapat aktif menyapa pemilik anabul setiap hari melalui **Komunitas Hewan Pawsnora** (`/community`).

1. **Mengelola Akun Resmi Cabang lewat Web Dashboard / Peramban (Browser):**
   - Staf dengan peran **Pemilik Bisnis**, **Manajer Cabang**, **Dokter Hewan**, atau peran kustom yang diberi hak **Posting Komunitas sebagai Bisnis** di **Peran & Izin** dapat beralih identitas 1-klik saat membuat postingan atau menulis komentar melalui **Dashboard Web / Peramban (Browser)** di komputer maupun ponsel:
     - **Akun Pribadi (dengan Afiliasi Klinik/Dokter):** Tampil memakai nama pribadi disertai keterangan afiliasi klinik/dokter Anda — cocok untuk diskusi hangat sehari-hari.
     - **Akun Resmi Bisnis / Cabang (`✓ Mitra Resmi`):** Tampil menggunakan nama resmi cabang, logo, halaman profil resmi **`@handle` cabang** yang dapat diikuti langsung oleh pemilik anabul (bila cabang tampil di direktori publik), serta tautan ke etalase cabang — ideal untuk kategori **Info Mitra** (jadwal vaksinasi massal, informasi jam buka libur, promo grooming, tips kilat, atau kolaborasi adopsi).
   - **Perlindungan Nama `@handle` Cabang & Notifikasi Cabang Otomatis:** Setiap `@handle` cabang maupun pengguna bersifat unik secara menyeluruh sehingga tidak dapat diambil alih oleh akun lain, dan perubahan nama/handle akan tersinkron otomatis pada profil komunitas. Setiap kali pemilik anabul menyebut **`@handle` resmi cabang** atau mulai **mengikuti profil cabang**, pemberitahuan otomatis masuk ke **Pusat Notifikasi Dashboard Bisnis (`/notifications`)** secara *real-time*. Saat cabang menerbitkan postingan baru, pengikut cabang turut menerima pemberitahuan (dilengkapi jeda anti-spam otomatis 30 menit agar tidak membanjiri kotak masuk pengikut, kecuali postingan darurat **Hewan Hilang**).
   - **Catatan Khusus Aplikasi Mobile:** **Aplikasi Mobile Pawsnora** dirancang khusus sebagai ruang nyaman 100% bagi Pemilik Anabul sehingga tombol beralih ke *Akun Resmi Bisnis* sengaja tidak ditampilkan di sana. Meski demikian, **Dokter Hewan** yang berdiskusi atau menjawab pertanyaan lewat Aplikasi Mobile menggunakan akun pribadinya **tetap otomatis menyandang lencana `Dokter Hewan` dan sorotan hijau `🩺 Jawaban Dokter`** sehingga tetap dipercaya pembaca.
2. **Menjawab Pertanyaan di Kategori `Tanya Dokter`:**
   - Buka tab **Tanya Dokter** (baik lewat peramban Web maupun Aplikasi Mobile) untuk membantu menjawab kekhawatiran awal pemilik anabul.
   - Setiap komentar dari **Dokter Hewan** terverifikasi otomatis memperoleh lencana **`Dokter Hewan`** dan sorotan hijau **`🩺 Jawaban Dokter Hewan Terverifikasi`** serta ditempatkan di urutan atas agar mudah ditemukan seluruh pembaca.
   - Anda juga dapat memanfaatkan **hingga 6 foto** dan **1 video pendek (< 30 detik)**, **`#hashtag`** tren, **`@mention`** dengan notifikasi otomatis, **Polling Interaktif** (2–4 pilihan, 1–7 hari), **Repost / Kutip Postingan**, **5 Reaksi Cepat**, komentar 2 tingkat dengan **24 Stiker Hewan (4 Pack)**, serta **Pin Komentar**.
3. **Etika Komunitas bagi Mitra & Dokter Hewan:**
   - Fokus pada edukasi, pertolongan pertama aman, dan tanda bahaya kapan anabul harus segera dibawa ke klinik/IGD — **hindari memberikan diagnosis pasti atau resep dosis obat keras di kolom komentar tanpa pemeriksaan fisik**.
   - Aktifkan selalu opsi **Sensor / Blur Foto Medis** bila membagikan foto luka, tindakan bedah, atau kondisi klinis tertentu agar nyaman bagi semua pengunjung.
   - **Jaga Kerahasiaan Klien:** Jangan pernah mempublikasikan nomor HP, alamat, atau catatan rekam medis pribadi pasien tanpa izin pemiliknya.
   - Hindari promosi berulang (*spam*) di kolom komentar postingan pemilik anabul lain; gunakan kategori **Info Mitra** secara informatif dan wajar.

---

## Bagian 9 — Panduan Konsol Pemilik SaaS (`/platform`)

Konsol `/platform` hanya dapat diakses oleh akun dengan peran **Administrator Pemilik SaaS (`PLATFORM_ADMIN`)**. Seluruh pemilik bisnis atau pengguna umum yang mencoba membuka `/platform` akan otomatis ditolak.

### 9.1 Syarat Wajib MFA TOTP
Sebelum dapat membuka menu apa pun di `/platform`, akun Admin SaaS **wajib mengaktifkan MFA TOTP** di `/me/security` dan masuk menggunakan kode 6 digit autentikator. Jika belum aktif, layar akan menampilkan kartu pengarah wajib aktivasi MFA.

### 9.2 Struktur 6 Menu Utama Konsol Platform

1. **Ringkasan Platform (`/platform`):**
   - Memantau 4 KPI utama ekosistem: **Organisasi Bisnis**, **Cabang & Direktori**, **Estimasi MRR Aktif**, dan **Pengguna & Artikel CMS**, ditambah sebaran status langganan (*Aktif Berbayar*, *Uji Coba 14 Hari*, *Jatuh Tempo*, *Masa Tenggang*, *Ditangguhkan*, *Dibatalkan*) serta kesehatan antrean Outbox.
   - **Jalankan Siklus Worker:** Klik tombol **Jalankan Siklus Worker** di pojok kanan atas untuk mengeksekusi pemeliharaan manual (penerbitan outbox, pengiriman webhook/WA tertunda, pengingat langganan, pembatalan otomatis pesanan yang melewati batas waktu pembayaran, dan pembersihan berkas yatim) lengkap dengan laporan ringkas hasilnya.

2. **Tenant & Mitra Unggulan (`/platform/tenants`):**
   - Cari dan filter seluruh organisasi bisnis beserta cabang-cabangnya (berdasarkan tipe bisnis, kota, atau status langganan).
   - **Atur Mitra Unggulan:** Klik **Jadikan Unggulan / Ubah Unggulan** pada cabang pilihan → masukkan *tagline* promosi dan tanggal berakhir (`featured_until`) → simpan. Cabang langsung mendapat lencana **Mitra Unggulan** dan posisi prioritas di Beranda & Direktori `/discover` (otomatis berakhir begitu tanggal lewat).
   - **Toggle Auto-Publish Artikel per Bisnis:** Klik **Aktifkan Auto-Publish Artikel** (atau **Nonaktifkan Auto-Publish**) pada kartu organisasi mitra yang terpercaya. Saat aktif, artikel yang diterbitkan tim bisnis tersebut di `/org/[slug]/articles` langsung tayang ke `/guides` tanpa masuk antrean moderasi terlebih dahulu.

3. **CMS & Pembayaran (`/platform/cms`) — 8 Sub-Menu Dinamis (Web Publik & Aplikasi Mobile):**
   Seluruh konten halaman publik situs web maupun layar informasi/legal Aplikasi Mobile kini terkelola terpusat di CMS. Perubahan yang disimpan langsung tayang secara *real-time* di **Web Publik** maupun **Aplikasi Mobile** tanpa perlu *deploy* atau merilis ulang aplikasi:
   - **Artikel Panduan (`/platform/cms/articles`):**
     - **Tulis Artikel Resmi Pawsnora** memakai **Editor Visual Penuh** (Heading, Tebal/Miring/Garis Bawah, Checklist, Tabel, Kutipan, Sisip Tautan, Unggah Gambar, Gambar Sampul, Spesies, & FAQ) dilengkapi opsi centang **"Kirim notifikasi artikel pilihan ke pengguna aktif"** saat menerbitkan agar hanya artikel penting/pilihan yang dikirimkan ke lonceng & push pengguna tanpa mengganggu.
     - **Lonceng Moderasi & Antrean 3-Tingkat:** Lonceng di bilah atas Konsol `/platform` otomatis memberi tahu saat ada artikel baru masuk status `Menunggu Moderasi`. Filter artikel berdasarkan **Jenis Penulis** (*Resmi Pawsnora*, *Dokter & Mitra Bisnis*, *Pemilik Anabul*), **Status Moderasi** (*Terbit*, *Menunggu Moderasi*, *Draf*, *Perlu Revisi*), dan **Kategori**. Pada artikel berstatus `Menunggu Moderasi`, klik **Setujui & Terbitkan** atau **Tolak / Minta Revisi** (disertai catatan moderasi yang otomatis dikirimkan ke penulis lewat notifikasi aplikasi & email).
     - **Tab Laporan Pembaca:** Tinjau seluruh laporan pembaca terhadap artikel (Misinformasi Medis, Spam/Promosi, Konten Tidak Pantas, Plagiarisme, Lainnya) lengkap dengan penanda jumlah laporan terbuka, lalu selesaikan (termasuk menarik artikel dari penayangan bila terbukti melanggar) atau abaikan dengan catatan resolusi.
   - **Hero, Profil & Pengumuman (`/platform/cms/profile`):**
     - **Banner Pengumuman Global (Web & Mobile):** Aktifkan/nonaktifkan pengumuman musiman, info pemeliharaan, atau kampanye promo di bagian atas Beranda Web dan Aplikasi Mobile (bisa dipilih tampil di Web saja, Mobile saja, atau keduanya), lengkap dengan pilihan nuansa warna (*Hijau*, *Kuning Peringatan*, *Biru Info*), editor teks kaya ringkas, tombol tautan CTA, dan pratinjau langsung.
     - **Hero Beranda, Profil & Footer, serta Halaman Tentang (`/about`):** Kelola teks utama Hero Beranda, kontak dukungan resmi (email, WhatsApp, jam layanan), serta paragraf halaman Tentang memakai editor teks kaya ringkas.
   - **Konten Beranda B2B (`/platform/cms/landing`):**
     - Kelola seluruh isi halaman Beranda B2B dalam 4 tab rapi: **6 Tab Modul Showcase** (judul, ringkasan berformat teks kaya, daftar poin, & kartu metrik pratinjau), **12 Kartu Keunggulan**, **4 Kartu Kepercayaan & 3 Langkah Onboarding**, serta **Banner CTA Bawah** — semuanya dilengkapi pilihan ikon, pengaturan urutan, panel geser (*Drawer*) seragam, & konfirmasi hapus.
   - **Pawrents & Mobile App (`/platform/cms/pawrents`):**
     - Kelola konten khusus pemilik anabul di 4 tab terpisah: **Seksi Beranda (`/#pet-parent`)** (beserta daftar manfaat), **Halaman `/app`** (**10 Fitur Utama & 3 Langkah Mulai**), **Tentang & Banner Komunitas Aplikasi Mobile** (pilar keunggulan di layar Tentang Mobile & teks kartu ajakan Komunitas di Beranda Mobile), serta **Penjelasan Hapus Akun UU PDP** (`/account-deletion` di Web & Mobile).
   - **FAQ & Pusat Bantuan (`/platform/cms/faqs`):** Kelola daftar pertanyaan umum (FAQ) Beranda serta panduan Pusat Bantuan untuk Pemilik Bisnis & Pemilik Hewan (`/help` Web & Mobile) melalui panel geser (*Drawer*) dengan editor teks kaya (mendukung tebal, daftar poin/bernomor, & tautan).
   - **Dokumen Legal UU PDP (`/platform/cms/legal`):**
     - Satu sumber resmi untuk menyunting naskah **Kebijakan Privasi (`/privacy`)** dan **Syarat & Ketentuan (`/terms`)** memakai **Editor Visual Penuh** (judul pasal, daftar bernomor/poin, kutipan penting, tabel, & tautan) lengkap dengan tombol **Pratinjau Dokumen**. Setiap pembaruan langsung tersinkron ke situs web maupun layar dokumen legal Aplikasi Mobile.
   - **Channel Pembayaran (`/platform/cms/payments`):** Aktifkan atau nonaktifkan **13 metode pembayaran langganan CoolPay** (**QRIS Dinamis**, **7 Virtual Account Bank** [BCA, Mandiri, BNI, BRI, CIMB Niaga, Bank Sahabat Sampoerna, Sinarmas], dan **5 Gerai Ritel** [Alfamart, Alfamidi, Pos Indonesia, Pegadaian, Dan+Dan] maksimal Rp 2.500.000). *(Minimal 1 metode wajib tetap aktif agar checkout langganan tidak terputus).*
   - **Harga, Kuota & Fitur Paket (`/platform/cms/plans`):** Ubah nama, deskripsi, harga bulanan (harga tahunan & hemat 2 bulan dihitung otomatis), kuota maksimal cabang & staf, **serta Presentasi Kartu Paket** (penanda *Paling Populer*, label dukungan perangkat cabang pada tabel perbandingan, dan daftar poin fitur tiap paket).
     - **Auto-Sync Kuota:** Perubahan kuota cabang/staf otomatis disinkronkan ke seluruh organisasi aktif pada paket tersebut tanpa menimpa pengaturan khusus (*override* kustom).

4. **Moderasi Komunitas (`/platform/community`):**
   - Konsol khusus meninjau laporan postingan dan komentar dari **Komunitas Hewan Pawsnora (`/community`)**.
   - Filter antrean berdasarkan status (**Menunggu Tinjauan**, **Ditindaklanjuti**, **Diabaikan**) untuk alasan laporan seperti *Spam / Judi / Penipuan*, *Konten Tidak Pantas*, *Kekerasan Hewan*, *Misinformasi Medis*, *Pelecehan*, dan *Lainnya*.
   - Setiap laporan menampilkan cuplikan konten dan nama penulis terlapor. Moderator dapat menekan **Sembunyikan Konten & Selesaikan** (postingan/komentar langsung disembunyikan dari feed publik dan profil pengguna) atau **Abaikan Laporan** disertai catatan resolusi.

5. **Log Audit Global (`/platform/audit-logs`):**
   - Audit menyeluruh seluruh aktivitas sensitif lintas organisasi (filter per organisasi, hasil *Berhasil*/*Ditolak*/*Gagal*, dan pencarian kata kunci).
   - Ketuk kolom detail pelaku untuk melihat info lengkap dan klik **Ekspor CSV** untuk keperluan arsip keamanan.

6. **Diagnostik Break-Glass (`/platform/diagnostics`):**
   - Digunakan hanya saat mendampingi tenant menyelesaikan kendala operasional yang memerlukan izin khusus (*break-glass*).
   - Klik **Buat Grant Break-Glass** (`/platform/diagnostics/new`) → masukkan ID organisasi tujuan, cakupan (`METADATA_ONLY`), durasi terbatas (mis. 2 jam), **nomor tiket dukungan**, dan **alasan jelas (minimal 10 karakter)**.
   - Setiap akses dicatat permanen di log audit tenant target, **konten medis klinis pasien selalu teredaksi otomatis**, dan Admin wajib klik **Cabut Grant** segera setelah penanganan selesai.

### 9.3 Panduan Moderasi Konten (Untuk Admin Platform)

Agar ekosistem artikel (`/guides`) dan komunitas (`/community`) Pawsnora tetap akurat, aman, dan nyaman bagi semua pengguna, terapkan alur kerja moderasi berikut:

1. **Moderasi Artikel Baru & Revisi (`/platform/cms/articles`):**
   - Pilih filter status **Menunggu Moderasi** (bisa disaring khusus *Dokter & Mitra Bisnis* atau *Pemilik Anabul*).
   - Periksa judul, keakuratan isi, kelayakan gambar, serta pastikan tulisan pemilik anabul tidak memuat klaim diagnosis medis atau dosis obat keras.
   - Klik **Setujui & Terbitkan** bila layak (artikel langsung tampil di `/guides`), atau klik **Tolak / Minta Revisi** dengan **catatan alasan yang jelas dan sopan** agar penulis tahu bagian mana yang harus diperbaiki.
2. **Mengaktifkan / Mencabut `Auto-Publish Artikel` untuk Mitra Terpercaya (`/platform/tenants`):**
   - Secara bawaan, seluruh organisasi mitra berada dalam mode moderasi manual.
   - Untuk mitra klinik/rumah sakit yang telah terbukti rutin menerbitkan artikel edukatif bermutu dan patuh pedoman, buka `/platform/tenants` lalu aktifkan tombol **Auto-Publish Artikel** pada organisasi tersebut.
   - **Pengaman Otomatis:** Meskipun `Auto-Publish Artikel` aktif, artikel yang pernah ditolak moderator (**Perlu Revisi**) akan **tetap kembali ke antrean tinjauan moderator** saat diajukan ulang agar perbaikan dapat diverifikasi. Apabila di kemudian hari ditemukan pelanggaran berulang, segera nonaktifkan kembali tombol tersebut.
3. **Menangani Laporan Pembaca Artikel (`/platform/cms/articles` → Tab `Laporan Pembaca`):**
   - Tinjau laporan berstatus **Menunggu Tinjauan** (misinformasi medis, spam/promosi, konten tidak pantas, plagiarisme).
   - Pilih **Tindaklanjuti & Turunkan Artikel** bila laporan terbukti (artikel langsung ditarik dari `/guides`), **Tindaklanjuti** jika sudah diperbaiki, atau **Abaikan Laporan** jika artikel dinyatakan aman — selalu sertakan catatan resolusi singkat.
4. **Menangani Laporan Komunitas (`/platform/community`):**
   - Pantau laporan berstatus **Menunggu Tinjauan** untuk kategori *Spam / Judi / Penipuan*, *Konten Tidak Pantas*, *Kekerasan Hewan*, *Misinformasi Medis*, maupun *Pelecehan*.
   - Periksa cuplikan postingan/komentar terlapor, lalu pilih **Sembunyikan Konten & Selesaikan** (konten langsung lenyap dari linimasa publik dan profil pengguna) atau **Abaikan Laporan** dengan catatan resolusi yang jelas.

---

## Bagian 10 — Pemecahan Masalah Cepat (FAQ Operasional)

| No | Kendala yang Ditemui | Penyebab Umum | Solusi Cepat |
|---|---|---|---|
| 1 | **Cabang tidak tampil di Direktori Publik (`/discover`) atau Peta** | Toggle tampilan publik belum aktif, koordinat peta belum dipasang, atau status cabang sedang tutup/nonaktif. | 1. Buka **Toko Online & Booking → Profil Toko & Galeri**, pastikan **Tampil di Direktori Publik** aktif.<br>2. Buka **Cabang → Ubah**, pastikan **Status Operasional = Aktif**, wilayah 6 field terisi, **Pin Peta** terpasang, dan jam operasional hari ini tidak dicentang tutup. |
| 2 | **Tombol Check-In Pet Hotel (Boarding) terkunci / gagal** | Reservasi dibuat dengan syarat **Wajib DP**, namun pembayaran DP belum dikonfirmasi lunas; atau seluruh kamar di zona tersebut sedang terisi. | 1. Di **Grooming & Boarding → Reservasi Penitipan**, klik **Konfirmasi DP** dan catat pelunasan uang muka terlebih dahulu.<br>2. Pastikan minimal ada 1 kamar berstatus **Kosong** di **Kamar & Zona Penitipan**. |
| 3 | **Resep obat di Farmasi belum bisa di-dispense** | Resep belum melalui tahap **Otorisasi Resep**, stok gudang habis, atau seluruh batch obat yang tersisa sudah kedaluwarsa / terkena *recall*. | 1. Klik **Otorisasi Resep** terlebih dahulu di **Farmasi & Racikan → Resep & Label Obat**.<br>2. Cek saldo & tanggal kedaluwarsa batch di **Antrean Batch (FEFO)** atau terima stok baru via GRN / Penyesuaian Stok. |
| 4 | **Internet cabang mati saat melayani pembeli di Kasir (POS)** | Gangguan jaringan lokal atau ISP cabang. | Tetap gunakan **Kasir (POS)** dalam **Mode Siaga Offline** untuk transaksi tunai — antrean tersimpan aman di penyimpanan lokal peramban yang terisolasi per cabang. Jangan hapus data peramban (*clear cache*). Setelah jaringan pulih kembali, klik **`Sinkronkan Sekarang`** — seluruh transaksi otomatis masuk server tanpa duplikasi. |
| 5 | **Salah input pada Jurnal Umum yang sudah berstatus Terposting** | Jurnal yang sudah `POSTED` terkunci permanen demi integritas pembukuan *double-entry*. | Buka **Akuntansi & e-Faktur → Jurnal Umum**, buka detail jurnal terkait, lalu klik **Balik Jurnal (*Reverse*)** untuk menerbitkan jurnal pembalik otomatis, kemudian buat jurnal perbaikan yang benar. *(Pastikan periode akuntansi bulan terkait belum ditutup).* |
| 6 | **Kode Voucher Promo ditolak di Kasir POS padahal sudah dibuat** | Penulisan huruf besar/kecil berbeda (*case-sensitive*), voucher khusus cabang lain, minimal belanja belum tercapai, kuota habis, atau tanggal promo belum/sudah lewat. | Periksa kembali kode persis di **Keuangan & Promo → Voucher Promo** (mis. `DISKON10` harus diketik `DISKON10`, bukan `diskon10`), cek cakupan cabang, dan pastikan statusnya **Aktif**. |
| 7 | **Faktur yang sudah terbit perlu dikoreksi nominalnya** | Faktur berstatus **Diterbitkan (`ISSUED`)** terkunci agar tidak dimanipulasi sepihak. | Jika belum ada pembayaran, klik **Void (Batalkan)** lalu buat faktur baru. Jika sudah ada pembayaran, gunakan fitur **Nota Kredit** atau **Refund** di **Keuangan & Promo → Faktur & Tagihan**. |
| 8 | **Tombol Mulai Pembedahan tidak bisa diklik / ditolak** | **Gerbang Wajib Pra-Op** belum dipenuhi (daftar periksa pra-operasi belum diselesaikan). | Buka tab **3. Daftar Periksa Pra-Op** di halaman detail pembedahan, lengkapi seluruh poin verifikasi wajib dan simpan, lalu klik **Mulai Pembedahan** kembali. |
| 9 | **Staf tidak melihat menu tertentu di bilah samping** | Izin peran staf belum mencakup menu tersebut, staf masuk di cabang di luar cakupannya, atau modul belum termasuk dalam paket langganan aktif. | 1. Periksa peran & cakupan cabang staf di **Staf → Atur Akses** dan **Peran & Izin**.<br>2. Periksa cakupan paket aktif di **Penagihan → Langganan & Modul**. |
| 10 | **Transaksi Kasir Tunai atau Pelunasan Tunai Boarding ditolak** | Belum ada **Shift Kasir** yang berstatus **Terbuka (`OPEN`)** pada cabang aktif tersebut. | Buka menu **Kasir (POS)** pada cabang terkait → klik **Buka Shift Kasir** dengan mengisi saldo awal laci, lalu ulangi pencatatan pembayaran tunai. |
| 11 | **Artikel bisnis kembali ke *Menunggu Moderasi* setelah diedit atau diajukan ulang** | Bisnis belum memiliki status *Auto-Publish Artikel* (saat mengedit artikel terbit), **atau** artikel tersebut sebelumnya pernah ditolak moderator (*Perlu Revisi*) sehingga tetap wajib tinjau ulang meski *Auto-Publish* aktif. | Tunggu peninjauan ulang oleh tim Pawsnora di `/platform/cms/articles`. Untuk artikel *Perlu Revisi*, pastikan seluruh catatan moderator sudah diperbaiki sebelum mengajukan ulang; untuk bisnis yang belum *Auto-Publish*, Anda dapat mengajukan aktivasi ke Admin Platform. |
| 12 | **Staf tidak melihat opsi beralih ke *Akun Resmi Bisnis* di `/community` atau tidak bisa mengubah artikel cabang lain** | Membuka Komunitas lewat **Aplikasi Mobile** (yang khusus untuk Pemilik Anabul), peran staf belum memiliki hak akses terkait, atau artikel berada di luar cakupan cabang staf. | 1. Untuk mengelola/posting atas nama **Akun Resmi Cabang**, buka `/community` melalui **Dashboard Web / Peramban (Browser)** *(dokter hewan yang berkomentar di Aplikasi Mobile tetap otomatis mendapat lencana `Dokter Hewan` & `🩺 Jawaban Dokter`)*.<br>2. Pemilik Bisnis dapat memeriksa hak **Menulis Artikel Edukasi**, **Posting Komunitas sebagai Bisnis**, dan **Cakupan Cabang** staf di menu **Staf** dan **Peran & Izin**. |
| 13 | **Tombol *"Ambil dari Timbangan"* gagal membaca berat, cetak LAN ditolak, atau Bridge LAN berstatus *Offline*** | Peramban belum mendukung koneksi serial langsung (bukan Chrome/Edge desktop), pengaturan `baud rate` timbangan belum cocok, alamat IP/port printer bukan IP LAN lokal & port printer standar, atau aplikasi pendamping Bridge Lokal di PC kasir tidak berjalan / token dicabut. | 1. Untuk timbangan USB/Serial, buka Pawsnora di **Google Chrome / Microsoft Edge** desktop lalu samakan pengaturan **`baud rate`** pada **Pengaturan → Perangkat & Alat Cabang** (uji terlebih dahulu di tab **`Pratinjau Alur Live (POV)`**).<br>2. Untuk cetak jaringan LAN via Bridge, pastikan alamat tujuan adalah **IP jaringan lokal cabang** dengan **port printer standar**, PC kasir menyala, aplikasi **Pawsnora Local Device Bridge** aktif berjalan, dan Token Bridge belum dicabut. |

---

*Panduan ini disusun untuk seluruh mitra bisnis dan tim operasional **Pawsnora**. Untuk bantuan tambahan terkait kendala akun atau langganan, hubungi tim dukungan resmi melalui halaman **Pusat Bantuan (`/help`)**.*
