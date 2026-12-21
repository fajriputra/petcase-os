# PetCare OS --- Konteks Proyek Kanonis

## 1. Visi produk

PetCare OS adalah sistem operasi digital terpadu untuk bisnis hewan
peliharaan dan penyedia layanan kesehatan veteriner. Platform ini
melayani petshop, bisnis grooming dan boarding, praktik dokter hewan,
klinik hewan, rumah sakit hewan, serta grup usaha multi-cabang melalui
satu platform SaaS modular.

**Visi:** Menjadi sistem operasi digital terpadu bagi bisnis hewan
peliharaan dan penyedia layanan kesehatan veteriner di seluruh dunia.

## 2. Pilar produk

1.  **Platform Core:** tenant, organisasi, cabang, pengguna, kontrol akses,
    langganan (subscriptions), hak akses fitur (entitlements),
    lokalisasi, dan audit.
2.  **Pet Business:** pelanggan, hewan peliharaan, ritel, POS, ecommerce,
    inventaris, pengadaan (procurement), grooming, boarding, dan CRM.
3.  **Veterinary Clinical:** janji temu (appointments), kunjungan klinis
    (encounters), catatan SOAP, diagnosis, observasi, perawatan
    (treatment), vaksinasi, peresepan (prescription), bedah (surgery),
    dan persetujuan tindakan (consent).
4.  **Hospital Operations:** rawat inap (admissions), bangsal (wards),
    tempat tidur/kandang (beds/cages), pemantauan (monitoring),
    keperawatan (nursing), ICU, gawat darurat (emergency), laboratorium,
    radiologi, dan peralatan medis.
5.  **Business Operations:** keuangan, pembayaran, pemasok (suppliers),
    stok, pelaporan, staf, dan persetujuan (approvals).
6.  **Ecosystem:** portal pelanggan, notifikasi, otomasi, API publik,
    integrasi, dan administrasi berbantuan AI.

## 3. Segmen target

-   Petshop kecil: POS, produk, stok, dan pelanggan.
-   Petshop dengan layanan: ritel, grooming, boarding, dan pemesanan
    (booking).
-   Praktik dokter hewan: janji temu, rekam pasien, dan kunjungan klinis
    (encounters).
-   Klinik hewan: alur kerja klinis, farmasi, perawatan, dan penagihan
    (billing).
-   Rumah sakit hewan: bedah, rawat inap, ICU, laboratorium, dan gawat
    darurat.
-   Grup multi-cabang: identitas terpusat, kesinambungan data pasien
    bersama, operasional bercakupan cabang, dan pelaporan terkonsolidasi.

## 4. Strategi produk

Gunakan satu platform dengan hak akses fitur (feature entitlements) yang
modular. Setiap tenant hanya melihat dan menggunakan modul yang
diaktifkan sesuai paket langganan dan konfigurasi bisnisnya. Antar-modul
berbagi entitas fondasional tetapi mempertahankan batas domain yang
jelas.

Jangan memaksa petshop kecil menggunakan alur kerja rumah sakit. Jangan
memaksa rumah sakit beroperasi dengan struktur data khusus ritel saja.

## 5. Keputusan terkunci

| Topik | Keputusan |
| :--- | :--- |
| Produk | PetCare OS |
| Model produk | SaaS modular terpadu |
| Pasar | Indonesia terlebih dahulu, siap global |
| Ecommerce | Termasuk dalam cakupan utama; rilis bertahap |
| Klien | Web responsif terlebih dahulu; aplikasi mobile menyusul kemudian |
| Backend | Modular monolith NestJS |
| Frontend | Next.js App Router + TypeScript + TanStack Query (React Query) + TanStack Table + Zustand |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache/antrean | Redis + BullMQ |
| Object storage | Cloudflare R2 atau API S3 yang kompatibel |
| API | REST `/api/v1`, OpenAPI |
| Otorisasi | RBAC + cakupan organisasi/cabang/resource |
| Model medis | Pasien + encounter + rekam klinis terstruktur |
| Inventaris | Immutable movement ledger + proyeksi saldo |
| Keuangan | Invoice/pembayaran/ledger dengan semantik pembalikan (reversal) |
| Deployment | Docker; CI/CD bertahap |

## 6. Prinsip rekayasa yang tidak dapat ditawar

-   Jangan pernah memercayai `organizationId`, `branchId`, peran (role),
    harga, total, izin (permission), atau kepemilikan yang dikirim oleh
    browser tanpa validasi di sisi server.
-   Turunkan keanggotaan tenant dari principal yang terautentikasi dan
    organisasi terotorisasi yang dipilih.
-   Setiap query atas data milik tenant wajib dibatasi cakupannya pada
    tenant terkait (tenant-scoped).
-   Akses lintas-tenant (cross-tenant access) wajib menerapkan fail-closed.
-   Akses cabang diotorisasi secara terpisah.
-   Riwayat medis dan keuangan yang kritis tidak boleh ditimpa atau
    dihapus secara diam-diam.
-   Gunakan transaksi database untuk proses multi-langkah pada
    inventaris, dispensing, pembayaran, dan posting keuangan.
-   Gunakan idempotensi untuk callback pembayaran dan operasi eksternal
    lain yang dapat dicoba ulang (retryable).
-   Gunakan tipe data database desimal (`Decimal`) untuk uang; jangan
    pernah menggunakan floating point.
-   Simpan timestamp dalam UTC (`timestamptz`); tampilkan dalam zona
    waktu organisasi/cabang.
-   Gunakan kode negara, locale, dan mata uang ISO secara eksplisit.
-   Gunakan object storage privat dan signed URL berumur pendek untuk
    file yang dilindungi.
-   AI boleh menyusun draf atau meringkas; AI tidak boleh mendiagnosis,
    meresepkan obat, menyetujui operasi, atau mengambil keputusan klinis
    secara otonom.
-   Alur kerja klinis dan aturan keselamatan obat memerlukan tinjauan
    dokter hewan sebelum masuk ke produksi.

## 7. Ringkasan cakupan produk

### Inti (Core)

Organisasi, cabang (termasuk jam operasional 7 hari, hari libur cabang, atribut lokasi/darurat, & QRIS statis cabang), departemen, pengguna, keanggotaan (memberships), peran (roles), izin (permissions), langganan (subscription), paket (plans), entitlements, audit.

### Pelanggan dan pasien

Pelanggan, kontak, alamat, hewan peliharaan (pet), spesies, ras (breed),
relasi pemilik/pengasuh (owner/caregiver), microchip, alergi, kondisi
medis, vaksinasi, linimasa pasien (patient timeline).

### Klinis

Janji temu (appointment), antrean (queue), encounter, SOAP, observasi,
diagnosis, rencana perawatan (treatment plans), prosedur, peresepan
(prescription), penyerahan obat (dispensing), pemberian obat (medication
administration), persetujuan tindakan (consent), amandemen (amendment),
rujukan (referral), dan pemulangan pasien (discharge).

### Rumah sakit

Bangsal (ward), ruang (room), kandang/tempat tidur (cage/bed), rawat
inap (admission), penugasan (assignment), pemantauan (monitoring),
catatan keperawatan (nursing notes), visite (rounds), serah terima jaga
(handover), gawat darurat (emergency), triase (triage), ICU.

### Ritel dan operasional

Produk, varian, gudang (warehouse), batch, pergerakan stok (stock movement), penghitungan stok (stock count), transfer, pemasok (supplier), pesanan pembelian (purchase order), penerimaan barang (goods receipt), penjualan (sale), invoice, pembayaran (tunai, kartu, transfer manual dengan verifikasi bukti, QRIS statis & dinamis, e-wallet, VA), pengembalian dana (refund), sesi kasir (cash session), promo/voucher diskon, serta program loyalitas & buku besar poin pelanggan.

### Layanan

Grooming, boarding, ecommerce, laboratorium, radiologi, peralatan medis,
dan bank darah (lanjutan).

### Tata kelola dan ekosistem

Alur persetujuan (approval workflows), protokol klinis, insiden, indikator mutu, lokalisasi, konfigurasi pajak, notifikasi, manajemen kredensial integrasi & WA Gateway per tenant (beserta template notifikasi), otomasi, portal pelanggan (Fase 2), direktori publik berbasis lokasi & klinik darurat 24 jam (Fase 2), ecommerce & dukungan kurir (Fase 2), webhook, bantuan AI (Fase 2), dan integrasi.

## 8. Pembagian Cakupan Fase 1 (MVP) vs Non-Tujuan / Roadmap Fase 2+

-   **Termasuk Fase 1 (MVP v1):** Seluruh operasional B2B inti (15 modul + 4 paket pelengkap Fase 1: Jam Operasional & Atribut Lokasi/Darurat Cabang, QRIS Statis & Dinamis + Verifikasi Bukti Transfer Manual + Manajemen `IntegrationCredential`, WA Gateway per Tenant + Template Notifikasi, serta Promo/Voucher Diskon & Loyalty Points).
-   **Ditunda ke Fase 2+ (Ekosistem B2C, Marketplace & Lanjutan):**
    -   Direktori publik **Tenant by Location (`/discover`)** berbasis GPS/radius/wilayah Indonesia & peta Google Maps/OSM (memanfaatkan atribut `Branch` yang sudah siap di Fase 1).
    -   Direktori publik **Klinik Darurat 24 Jam (`/emergency`)** (terpisah dari IGD internal RS di Fase 1).
    -   **Belanja Toko Online (`Ecommerce`) & Dukungan Kurir** (`PICKUP` / `BRANCH_COURIER` / `THIRD_PARTY_COURIER` seperti GoSend, GrabExpress, JNE, J&T).
    -   **Portal & Aplikasi Pet Parent (`ADR-0019`)**, Booking Online Publik 24/7, Health Passport, Ulasan Terverifikasi (*Verified Reviews*), dan Chat Real-Time / Tele-Triage Dokter Hewan.
    -   **Login Sosial (Google OAuth), Passkey, Email OTP**, serta **Halaman Penghapusan Akun Mandiri** (`/hapus-akun`, UU PDP).
    -   **Ekspor Laporan Excel Multi-Cabang & BI (`/reports/*`)**.
    -   Diagnosis atau peresepan otonom oleh AI (AI Asistif ditunda ke `ADR-0021`).
    -   Implementasi PACS/DICOM penuh & integrasi perangkat laboratorium (`ADR-0018`).
    -   Akuntansi buku besar (general-ledger) penuh pada MVP pertama (`ADR-0006`).
    -   Bank darah dan ICU lanjutan pada rilis komersial pertama.
    -   Reservasi stok & lapisan valuasi biaya (`ADR-0016`).
    -   Aplikasi iOS/Android native sebelum alur kerja web responsif tervalidasi.

## 9. Glosarium

| Istilah | Definisi |
| :--- | :--- |
| Organization / Tenant | Akun bisnis pelanggan dan batas isolasi data utama |
| Branch | Lokasi fisik atau operasional di bawah suatu organisasi |
| Customer | Individu atau badan hukum yang memiliki, merawat, atau membayar layanan untuk hewan peliharaan |
| Pet / Patient | Hewan yang menerima layanan atau perawatan veteriner |
| Encounter | Kunjungan klinis atau episode perawatan |
| Observation | Pengukuran terstruktur atau temuan klinis |
| Prescription | Instruksi obat yang telah diotorisasi |
| Dispensing | Pemenuhan sebagian/seluruh item resep oleh farmasi |
| Administration | Obat yang benar-benar diberikan kepada pasien |
| Admission | Episode rawat inap |
| Stock movement | Perubahan kuantitas inventaris yang dapat diaudit |
| Entitlement | Fitur/batasan yang diberikan oleh paket langganan |
| Amendment | Koreksi yang dapat ditelusuri terhadap dokumentasi klinis yang telah difinalisasi |
| Reversal | Transaksi keuangan atau inventaris yang bersifat mengompensasi |

## 10. Keputusan terbuka untuk divalidasi sebelum produksi

1.  Penyedia identitas (identity provider) dan strategi sesi secara
    spesifik.
2.  Apakah satu akun individu dapat tergabung dalam beberapa organisasi
    (direkomendasikan: ya).
3.  Tata kelola katalog dan terminologi klinis secara rinci.
4.  Persyaratan pajak dan faktur khusus negara.
5.  Penyedia pembayaran (payment providers) serta aturan
    settlement/rekonsiliasi.
6.  Retensi data dan lokasi penyimpanan data (data residency) per pasar.
7.  Apakah pilot pertama membutuhkan POS offline atau cukup mode
    kontingensi yang terdokumentasi.
8.  Persyaratan tanda tangan/persetujuan klinis (clinical sign-off) per
    jenis dokumen.
