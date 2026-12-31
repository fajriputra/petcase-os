import type { LegalSectionItem } from './legal-pages.types';

export const PRIVACY_POLICY_UPDATED_LABEL = 'Diperbarui Desember 2026';

export const PRIVACY_POLICY_SECTIONS: readonly LegalSectionItem[] = [
  {
    id: 'ruang-lingkup',
    title: '1. Jenis Data yang Kami Proses (dan Data yang Tidak Kami Kumpulkan)',
    paragraphs: [
      'Pawsnora memproses Data Pribadi Umum yang diperlukan untuk mengoperasikan layanan direktori, pemesanan layanan, toko online cabang, Portal Anabul, dan aplikasi operasional bisnis perawatan hewan sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).',
      'Pawsnora TIDAK mengumpulkan NIK/foto KTP, data biometrik/liveness wajah, nomor kartu kredit/debit atau PIN perbankan (seluruh pemrosesan pembayaran ditangani langsung oleh penyedia gerbang pembayaran berizin), maupun rekam medis manusia.',
    ],
    bullets: [
      'Data akun & kontak umum: nama lengkap, alamat email, nomor telepon/WhatsApp, dan alamat pengiriman pesanan.',
      'Data lokasi opsional: koordinat GPS atau wilayah pilihan saat Anda mencari cabang terdekat atau menghitung ongkos kirim (hanya digunakan saat Anda memberi izin).',
      'Data hewan peliharaan & layanan: nama hewan, spesies/ras, riwayat vaksinasi, kunjungan perawatan/klinis hewan, catatan grooming/pet hotel, dan transaksi operasional.',
      'Konten Komunitas Anabul & Panduan Edukasi: nama pengguna (@handle), bio publik, postingan foto/video pendek, komentar, reaksi, polling, artikel panduan yang Anda tulis, serta catatan pelaporan/moderasi konten.',
      'Data teknis & keamanan: alamat IP untuk perlindungan anti-spam/rate-limit, log sesi perangkat, serta kredensial integrasi bisnis yang disimpan terenkripsi.',
    ],
  },
  {
    id: 'tujuan-dasar',
    title: '2. Tujuan & Dasar Pemrosesan Data',
    paragraphs: [
      'Data Anda diproses berdasarkan persetujuan eksplisit Anda, pemenuhan perjanjian layanan/transaksi yang Anda minta, serta kepatuhan terhadap ketentuan perundang-undangan yang berlaku di Indonesia:',
    ],
    bullets: [
      'Menyediakan autentikasi akun, Portal Anabul, pelacakan pesanan toko online, dan pengingat jadwal/vaksinasi anabul.',
      'Menghubungkan permintaan booking dan pesanan toko online Anda dengan cabang petshop, grooming, pet hotel, atau klinik hewan yang Anda pilih.',
      'Menjaga keamanan platform, mencegah penyalahgunaan/penipuan, dan menyediakan jejak audit operasional bagi bisnis mitra.',
    ],
  },
  {
    id: 'keamanan-isolasi',
    title: '3. Isolasi Data Bisnis & Perlindungan Keamanan',
    paragraphs: [
      'Kami menerapkan perlindungan keamanan berlapis untuk menjaga kerahasiaan dan integritas data Anda:',
    ],
    bullets: [
      'Isolasi data yang ketat antar organisasi bisnis serta pembatasan hak akses staf berbasis peran per cabang.',
      'Enkripsi kata sandi dan kredensial berstandar industri, dukungan verifikasi dua langkah (MFA) & Passkey, serta koneksi penuh melalui HTTPS.',
      'Penyimpanan berkas privat dan arsip cadangan (backup) terenkripsi, penyamaran data kontak pada halaman pelacakan publik, serta pencatatan log audit akses.',
    ],
  },
  {
    id: 'pihak-ketiga',
    title: '4. Infrastruktur Cloud, Mitra Layanan & Pemrosesan Lintas Negara',
    paragraphs: [
      'Untuk menghadirkan layanan pembayaran, pengiriman, email notifikasi, dan keandalan sistem, Pawsnora bekerja sama dengan mitra penyedia layanan tepercaya sesuai fitur yang Anda gunakan:',
      'Sebagian infrastruktur server dan penyimpanan terenkripsi Pawsnora beroperasi pada pusat data cloud bereputasi internasional di wilayah Asia-Pasifik yang menerapkan standar keamanan dan pelindungan data setara sesuai prinsip Pasal 56 UU PDP. Dengan menggunakan layanan Pawsnora, Anda menyetujui pemrosesan data pada infrastruktur tersebut.',
    ],
    bullets: [
      'Pembayaran: penyedia gerbang pembayaran resmi berizin (CoolPay — hanya memproses data yang diperlukan untuk menerbitkan QRIS Dinamis, Virtual Account, atau kode Gerai Ritel) serta QRIS Statis resmi cabang.',
      'Pengiriman kurir: penyedia agregator logistik beserta mitra kurir pengiriman yang Anda pilih saat checkout.',
      'Komunikasi & akses akun: penyedia layanan email transaksional, layanan akun Google (bila Anda memilih masuk atau sinkronisasi kalender dengan Google), serta kanal WhatsApp yang diaktifkan cabang.',
    ],
  },
  {
    id: 'retensi',
    title: '5. Jangka Waktu Penyimpanan (Retensi) Data',
    paragraphs: [
      'Data akun disimpan selama akun Anda aktif atau selama diperlukan untuk menyediakan layanan. Sesi login yang kedaluwarsa dibersihkan secara otomatis berkala.',
      'Data transaksi keuangan, faktur pajak, dan riwayat rekam medis hewan yang tunduk pada kewajiban pencatatan bisnis atau peraturan profesi dapat dipertahankan dalam bentuk teranonimisasi/terpseudonimisasi sesuai jangka waktu retensi yang berlaku.',
    ],
  },
  {
    id: 'hak-subjek',
    title: '6. Hak Subjek Data, Pseudonimisasi & Penghapusan Akun',
    paragraphs: [
      'Sesuai UU PDP, Anda memiliki hak untuk mengakses, memperbarui, mencabut persetujuan pemrosesan tertentu, meminta pseudonimisasi data kontak di cabang mitra, serta mengajukan penghapusan akun secara mandiri.',
      'Permintaan penghapusan akun memiliki masa tenggang 14 hari agar Anda masih dapat membatalkannya jika diajukan secara tidak sengaja. Untuk data pelanggan yang dikelola langsung oleh suatu klinik/petshop mitra, Anda juga dapat menghubungi cabang tersebut sebagai Pengendali Data.',
    ],
  },
  {
    id: 'insiden-kontak',
    title: '7. Pemberitahuan Insiden & Kontak Privasi',
    paragraphs: [
      'Apabila terjadi insiden kegagalan pelindungan data pribadi yang berdampak pada data Anda, Pawsnora berkomitmen melakukan penanganan segera dan menyampaikan pemberitahuan tertulis sesuai ketentuan batas waktu yang diatur dalam UU PDP.',
    ],
  },
  {
    id: 'google-calendar-api',
    title: '8. Penggunaan Layanan Google & Sinkronisasi Kalender (Google Limited Use)',
    paragraphs: [
      'Apabila Anda secara sukarela menghubungkan akun Google Calendar dengan Pawsnora, akses tersebut hanya digunakan untuk membuat, memperbarui, atau menghapus jadwal layanan hewan Anda (janji temu klinik, grooming, pet hotel, booster vaksin, dan operasi) beserta pengingat otomatis.',
      'Penggunaan dan pengalihan informasi yang diterima Pawsnora dari Google API sepenuhnya mematuhi Google API Services User Data Policy, termasuk persyaratan Limited Use. Pawsnora tidak pernah membaca jadwal pribadi Anda di luar jadwal yang dibuat oleh Pawsnora, tidak menjual data kalender, dan tidak menggunakannya untuk iklan atau pelatihan model AI. Anda dapat memutus koneksi Google Calendar kapan saja dari menu Pengaturan Akun atau Portal Anabul.',
    ],
  },
];

export const TERMS_OF_SERVICE_UPDATED_LABEL = 'Berlaku efektif Desember 2026';

export const TERMS_OF_SERVICE_SECTIONS: readonly LegalSectionItem[] = [
  {
    id: 'ruang-lingkup',
    title: '1. Ruang Lingkup Layanan',
    paragraphs: [
      'Pawsnora menyediakan platform perangkat lunak operasional berbasis cloud (SaaS) bagi bisnis perawatan hewan — mencakup Kasir POS, inventaris, grooming, pet hotel, rekam medis hewan, laboratorium, farmasi, rawat inap, pembedahan, integrasi perangkat cabang, serta akuntansi — sekaligus layanan publik berupa direktori cabang terdekat, booking online, toko online cabang, Portal Anabul, Panduan Perawatan (/guides), dan Komunitas Anabul (/community) bagi pemilik hewan.',
    ],
  },
  {
    id: 'akun-keamanan',
    title: '2. Pendaftaran Akun & Keamanan Akses',
    paragraphs: [
      'Pengguna bertanggung jawab menjaga kerahasiaan kata sandi, perangkat terautentikasi, dan pembagian peran staf di organisasinya. Pemilik bisnis dianjurkan mengaktifkan verifikasi dua langkah (MFA) atau Passkey serta hanya memberikan akses cabang sesuai tugas masing-masing staf.',
    ],
  },
  {
    id: 'langganan-billing',
    title: '3. Langganan, Uji Coba Gratis & Perubahan Paket',
    paragraphs: [
      'Akun bisnis baru berhak atas fasilitas uji coba gratis 14 hari (berlaku 1 kali per akun bisnis) tanpa kartu kredit. Perpanjangan dan pembayaran paket diproses melalui metode pembayaran resmi yang tersedia di halaman Langganan.',
    ],
    bullets: [
      'Upgrade paket langsung membuka modul dan kuota cabang/staf baru setelah pembayaran terverifikasi.',
      'Downgrade paket menyesuaikan modul dan kuota cabang aktif sesuai batas paket tujuan (cabang di luar kuota dinonaktifkan sementara tanpa menghapus data historis).',
      'Apabila masa langganan berakhir dan melewati masa tenggang, akses operasional dibatasi ke mode baca (read-only) untuk arsip dan penagihan hingga langganan diaktifkan kembali.',
    ],
  },
  {
    id: 'tanggung-jawab',
    title: '4. Tanggung Jawab Klinis, Produk & Transaksi Cabang',
    paragraphs: [
      'Seluruh keputusan medis veteriner, dosis obat, diagnosis, dan tindakan perawatan sepenuhnya menjadi tanggung jawab dokter hewan atau tenaga kompeten di masing-masing cabang mitra.',
      'Ketersediaan stok produk ritel, harga, pengiriman kurir, serta penyelesaian pesanan toko online merupakan perikatan langsung antara pelanggan dan mitra cabang yang dipilih.',
      'Pengguna bertanggung jawab penuh atas foto, video, komentar, maupun artikel panduan yang diunggah ke Komunitas Anabul (/community) dan Panduan (/guides). Pawsnora berhak meninjau, menyembunyikan, atau menurunkan konten yang melanggar hukum, spam, ujaran kebencian, maupun klaim medis hewan yang membahayakan.',
    ],
  },
  {
    id: 'dpa-uu-pdp',
    title: '5. Perjanjian Pemrosesan Data Ringkas (DPA — UU PDP)',
    paragraphs: [
      'Khusus untuk mitra bisnis (klinik, petshop, grooming, dan pet hotel) yang menginput data pelanggannya ke Pawsnora, berlaku pembagian peran sesuai UU No. 27 Tahun 2022:',
    ],
    bullets: [
      'Mitra Bisnis bertindak sebagai Pengendali Data atas data pelanggan dan hewan yang dikelola di ruang kerjanya, serta bertanggung jawab memperoleh dasar pemrosesan/persetujuan yang sah dari pelanggannya.',
      'Pawsnora bertindak sebagai Prosesor Data yang memproses data tersebut semata-mata untuk menyediakan layanan, menjaga isolasi multi-tenant, menerapkan pengamanan teknis berlapis, dan tidak memperjualbelikan data pelanggan mitra kepada pihak mana pun.',
      'Akses dukungan teknis oleh tim pengelola platform hanya dimungkinkan melalui izin resmi berbatas waktu yang tercatat di log audit dan tanpa menampilkan isi catatan klinis sensitif.',
    ],
  },
  {
    id: 'integritas-rekam',
    title: '6. Integritas Rekam Medis & Jurnal Keuangan',
    paragraphs: [
      'Rekam medis hewan yang telah difinalisasi dan jurnal akuntansi yang telah diposting bersifat permanen demi menjaga integritas klinis dan kepatuhan pembukuan. Koreksi hanya dilakukan melalui fitur amandemen medis, nota kredit, atau jurnal pembalik yang berjejak audit.',
    ],
  },
  {
    id: 'larangan',
    title: '7. Penggunaan yang Dilarang',
    paragraphs: [
      'Pengguna dilarang mengunggah berkas berbahaya/malware, mencoba mengakses data organisasi lain tanpa izin, menyalahgunakan endpoint webhook/notifikasi untuk spam atau serangan jaringan, maupun memalsukan ulasan transaksi. Pawsnora berhak membatasi atau menangguhkan akun yang melanggar ketentuan ini.',
    ],
  },
];
