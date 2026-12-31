/**
 * Data bawaan awal untuk konten dinamis CMS Web Publik & Mobile App (M31):
 * - Dokumen Legal UU PDP (Kebijakan Privasi & Syarat Ketentuan dalam format WYSIWYG Tiptap)
 * - Presentasi Kartu 3 Paket Harga (daftar bullet fitur & label perangkat cabang)
 * - Konten Aplikasi Pawrents & Mobile App (/app, /#pet-parent, pilar /about mobile, banner komunitas, info hapus akun)
 * - Konten Landing Page Beranda B2B (6 Tab Showcase Modul, 12 Kartu Keunggulan, 4 Kartu Trust, 3 Langkah Onboarding, CTA Bawah)
 * - Banner Pengumuman / Campaign Dinamis Web & Mobile (nonaktif secara default)
 */

export interface SeedRichTextBlock {
  readonly html: string;
  readonly json: Record<string, unknown>;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildParagraphRichBlock(text: string): SeedRichTextBlock {
  const clean = text.trim();
  return {
    html: `<p>${escapeHtmlText(clean)}</p>`,
    json: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: clean ? [{ type: 'text', text: clean }] : [],
        },
      ],
    },
  };
}

interface LegalSectionSeed {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
}

function buildLegalDocumentRichBlock(sections: readonly LegalSectionSeed[]): SeedRichTextBlock {
  const htmlParts: string[] = [];
  const docContent: Record<string, unknown>[] = [];

  for (const sec of sections) {
    htmlParts.push(`<h2>${escapeHtmlText(sec.heading)}</h2>`);
    docContent.push({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: sec.heading }],
    });

    for (const p of sec.paragraphs) {
      htmlParts.push(`<p>${escapeHtmlText(p)}</p>`);
      docContent.push({
        type: 'paragraph',
        content: [{ type: 'text', text: p }],
      });
    }

    if (sec.bullets && sec.bullets.length > 0) {
      const liHtml = sec.bullets.map((b) => `<li><p>${escapeHtmlText(b)}</p></li>`).join('');
      htmlParts.push(`<ul>${liHtml}</ul>`);
      docContent.push({
        type: 'bulletList',
        content: sec.bullets.map((b) => ({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: b }],
            },
          ],
        })),
      });
    }
  }

  return {
    html: htmlParts.join(''),
    json: { type: 'doc', content: docContent },
  };
}

const DEFAULT_PRIVACY_SECTIONS: readonly LegalSectionSeed[] = [
  {
    heading: '1. Jenis Data yang Kami Proses (dan Data yang Tidak Kami Kumpulkan)',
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
    heading: '2. Tujuan & Dasar Pemrosesan Data',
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
    heading: '3. Isolasi Data Bisnis & Perlindungan Keamanan',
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
    heading: '4. Infrastruktur Cloud, Mitra Layanan & Pemrosesan Lintas Negara',
    paragraphs: [
      'Untuk menghadirkan layanan pembayaran, pengiriman, email notifikasi, dan keandalan sistem, Pawsnora bekerja sama dengan mitra penyedia layanan tepercaya sesuai fitur yang Anda gunakan:',
      'Sebagian infrastruktur server dan penyimpanan terenkripsi Pawsnora beroperasi pada pusat data cloud bereputasi internasional di wilayah Asia-Pasifik yang menerapkan standar keamanan dan pelindungan data setara sesuai prinsip Pasal 56 UU PDP. Dengan menggunakan layanan Pawsnora, Anda menyetujui pemrosesan data pada infrastruktur tersebut.',
    ],
    bullets: [
      'Pembayaran: penyedia gerbang pembayaran resmi berizin yang hanya memproses data yang diperlukan untuk menerbitkan QRIS Dinamis, Virtual Account, atau kode Gerai Ritel, serta QRIS Statis resmi cabang.',
      'Pengiriman kurir: penyedia agregator logistik beserta mitra kurir pengiriman yang Anda pilih saat checkout.',
      'Komunikasi & akses akun: penyedia layanan email transaksional, layanan akun Google (bila Anda memilih masuk atau sinkronisasi kalender dengan Google), serta kanal WhatsApp yang diaktifkan cabang.',
    ],
  },
  {
    heading: '5. Jangka Waktu Penyimpanan (Retensi) Data',
    paragraphs: [
      'Data akun disimpan selama akun Anda aktif atau selama diperlukan untuk menyediakan layanan. Sesi login yang kedaluwarsa dibersihkan secara otomatis berkala.',
      'Data transaksi keuangan, faktur pajak, dan riwayat rekam medis hewan yang tunduk pada kewajiban pencatatan bisnis atau peraturan profesi dapat dipertahankan dalam bentuk teranonimisasi/terpseudonimisasi sesuai jangka waktu retensi yang berlaku.',
    ],
  },
  {
    heading: '6. Hak Subjek Data, Pseudonimisasi & Penghapusan Akun',
    paragraphs: [
      'Sesuai UU PDP, Anda memiliki hak untuk mengakses, memperbarui, mencabut persetujuan pemrosesan tertentu, meminta pseudonimisasi data kontak di cabang mitra, serta mengajukan penghapusan akun secara mandiri.',
      'Permintaan penghapusan akun memiliki masa tenggang 14 hari agar Anda masih dapat membatalkannya jika diajukan secara tidak sengaja. Untuk data pelanggan yang dikelola langsung oleh suatu klinik/petshop mitra, Anda juga dapat menghubungi cabang tersebut sebagai Pengendali Data.',
    ],
  },
  {
    heading: '7. Pemberitahuan Insiden & Kontak Privasi',
    paragraphs: [
      'Apabila terjadi insiden kegagalan pelindungan data pribadi yang berdampak pada data Anda, Pawsnora berkomitmen melakukan penanganan segera dan menyampaikan pemberitahuan tertulis sesuai ketentuan batas waktu yang diatur dalam UU PDP.',
    ],
  },
  {
    heading: '8. Penggunaan Layanan Google & Sinkronisasi Kalender (Google Limited Use)',
    paragraphs: [
      'Apabila Anda secara sukarela menghubungkan akun Google Calendar dengan Pawsnora, akses tersebut hanya digunakan untuk membuat, memperbarui, atau menghapus jadwal layanan hewan Anda (janji temu klinik, grooming, pet hotel, booster vaksin, dan operasi) beserta pengingat otomatis.',
      'Penggunaan dan pengalihan informasi yang diterima Pawsnora dari Google API sepenuhnya mematuhi Google API Services User Data Policy, termasuk persyaratan Limited Use. Pawsnora tidak pernah membaca jadwal pribadi Anda di luar jadwal yang dibuat oleh Pawsnora, tidak menjual data kalender, dan tidak menggunakannya untuk iklan atau pelatihan model AI. Anda dapat memutus koneksi Google Calendar kapan saja dari menu Pengaturan Akun atau Portal Anabul.',
    ],
  },
];

const DEFAULT_TERMS_SECTIONS: readonly LegalSectionSeed[] = [
  {
    heading: '1. Ruang Lingkup Layanan',
    paragraphs: [
      'Pawsnora menyediakan platform perangkat lunak operasional berbasis cloud (SaaS) bagi bisnis perawatan hewan — mencakup Kasir POS, inventaris, grooming, pet hotel, rekam medis hewan, laboratorium, farmasi, rawat inap, pembedahan, integrasi perangkat cabang, serta akuntansi — sekaligus layanan publik berupa direktori cabang terdekat, booking online, toko online cabang, Portal Anabul, Panduan Perawatan (/guides), dan Komunitas Anabul (/community) bagi pemilik hewan.',
    ],
  },
  {
    heading: '2. Pendaftaran Akun & Keamanan Akses',
    paragraphs: [
      'Pengguna bertanggung jawab menjaga kerahasiaan kata sandi, perangkat terautentikasi, dan pembagian peran staf di organisasinya. Pemilik bisnis dianjurkan mengaktifkan verifikasi dua langkah (MFA) atau Passkey serta hanya memberikan akses cabang sesuai tugas masing-masing staf.',
    ],
  },
  {
    heading: '3. Langganan, Uji Coba Gratis & Perubahan Paket',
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
    heading: '4. Tanggung Jawab Klinis, Produk, Transaksi & Konten Komunitas',
    paragraphs: [
      'Seluruh keputusan medis veteriner, dosis obat, diagnosis, dan tindakan perawatan sepenuhnya menjadi tanggung jawab dokter hewan atau tenaga kompeten di masing-masing cabang mitra.',
      'Ketersediaan stok produk ritel, harga, pengiriman kurir, serta penyelesaian pesanan toko online merupakan perikatan langsung antara pelanggan dan mitra cabang yang dipilih.',
      'Pengguna bertanggung jawab penuh atas foto, video, komentar, maupun artikel panduan yang diunggah ke Komunitas Anabul (/community) dan Panduan (/guides). Pawsnora berhak meninjau, menyembunyikan, atau menurunkan konten yang melanggar hukum, spam, ujaran kebencian, maupun klaim medis hewan yang membahayakan.',
    ],
  },
  {
    heading: '5. Perjanjian Pemrosesan Data Ringkas (DPA — UU PDP)',
    paragraphs: [
      'Untuk data pelanggan dan pasien hewan yang dimasukkan oleh mitra bisnis ke dalam ruang kerjanya, mitra bisnis bertindak sebagai Pengendali Data dan Pawsnora bertindak sebagai Pemroses Data yang hanya memproses data sesuai instruksi operasional di dalam sistem serta menerapkan isolasi data dan keamanan sesuai UU No. 27 Tahun 2022.',
    ],
  },
  {
    heading: '6. Hukum yang Berlaku & Penyelesaian Sengketa',
    paragraphs: [
      'Syarat & Ketentuan ini tunduk pada hukum Republik Indonesia. Setiap perselisihan yang timbul akan diupayakan terlebih dahulu melalui musyawarah untuk mufakat sebelum menempuh jalur penyelesaian hukum sesuai peraturan perundang-undangan di Indonesia.',
    ],
  },
];

export const DEFAULT_ANNOUNCEMENT_BANNER = {
  is_active: false,
  badge: 'Info Terbaru',
  title: 'Selamat datang di Pawsnora',
  message:
    'Nikmati fitur Komunitas Anabul, Panduan Perawatan interaktif, serta pembayaran QRIS dan Virtual Account otomatis.',
  message_rich: buildParagraphRichBlock(
    'Nikmati fitur Komunitas Anabul, Panduan Perawatan interaktif, serta pembayaran QRIS dan Virtual Account otomatis.',
  ),
  cta_label: 'Jelajahi Komunitas',
  cta_href: '/community',
  tone: 'forest' as const,
  show_on_web: true,
  show_on_mobile: true,
};

export const DEFAULT_LEGAL_DOCUMENTS = {
  privacy: {
    eyebrow: 'Kepatuhan UU No. 27 Tahun 2022 (UU PDP)',
    title: 'Kebijakan Privasi Pawsnora',
    updated_label: 'Diperbarui Desember 2026',
    content_rich: buildLegalDocumentRichBlock(DEFAULT_PRIVACY_SECTIONS),
  },
  terms: {
    eyebrow: 'Dokumen Legal & Perjanjian Layanan',
    title: 'Syarat & Ketentuan Layanan Pawsnora',
    updated_label: 'Berlaku efektif Desember 2026',
    content_rich: buildLegalDocumentRichBlock(DEFAULT_TERMS_SECTIONS),
  },
};

export const DEFAULT_PLAN_PRESENTATIONS = {
  items: [
    {
      code: 'PETSHOP_STARTER',
      popular: false,
      features: [
        'Kasir POS ritel/jasa lengkap dengan shift kasir, mode siaga offline & printer thermal/label',
        'Salon grooming anti-bentrok, Pet Hotel (kamar live & foto harian) & buku besar stok FEFO',
        'Booking online 24/7, toko online + kurir, QRIS cabang & chat pelanggan realtime',
        'WhatsApp nomor bisnis sendiri, poin loyalitas member, voucher promo & akun resmi komunitas',
      ],
      hardware_tier_label: 'Thermal, Barcode & Label',
    },
    {
      code: 'CLINIC_PRO',
      popular: true,
      features: [
        'Seluruh fitur Starter + Rekam Medis SOAP terkunci, Buku Vaksin & Order Laboratorium',
        'Farmasi FEFO, obat racikan, kontrol kedaluwarsa & buku besar narkotika',
        'Pengadaan pemasok (PO, GRN, retur), transfer antar-cabang & webhook API',
        'Integrasi Timbangan Digital & Lab Analyzer (HL7), laporan BI serta valuasi stok FIFO/WAC',
      ],
      hardware_tier_label: '+ Timbangan & Lab HL7',
    },
    {
      code: 'HOSPITAL_ENTERPRISE',
      popular: false,
      features: [
        'Seluruh fitur Klinik Pro + Rawat Inap Bangsal/ICU, IGD 24 Jam & Bedah 8-Langkah',
        'Bank darah, monitor ICU lanjutan, lampiran radiologi & peralatan medis',
        'Akuntansi Buku Besar Double-Entry, Neraca, Laba Rugi & e-Faktur DJP',
        'Asisten AI terkendali, Demand Forecasting & EDI Pemasok multi-cabang',
      ],
      hardware_tier_label: 'Lengkap + DICOM & ICU',
    },
  ],
};

export const DEFAULT_PAWRENT_APP_CONTENT = {
  home_badge: 'Aplikasi & Portal Pemilik Anabul · Gratis 100%',
  home_headline: 'Satu Tempat Andalan untuk Semua Kebutuhan Anabulmu',
  home_description:
    'Dari booking grooming, belanja pakan kurir instan, memantau foto harian pet hotel, membuka buku vaksin digital, berbagi momen di Komunitas Anabul, hingga mencari klinik darurat IGD 24 jam.',
  home_description_rich: buildParagraphRichBlock(
    'Dari booking grooming, belanja pakan kurir instan, memantau foto harian pet hotel, membuka buku vaksin digital, berbagi momen di Komunitas Anabul, hingga mencari klinik darurat IGD 24 jam.',
  ),
  home_benefits: [
    'Booking grooming, pet hotel & kunjungan dokter hewan 24/7 tanpa antre telepon',
    'Belanja pakan & kebutuhan anabul lintas cabang dengan QRIS & pilihan kurir cepat',
    'Buku Vaksin Digital (Health Passport), progres grooming live, foto harian pet hotel & riwayat nota cabang terpadu',
    'Sinkronisasi Kalender Privat (.ics & Google Calendar) untuk pengingat booster vaksin & jadwal kunjungan otomatis',
    'Pencari Klinik Darurat IGD 24 Jam + Chat cabang & Tele-Triage dokter hewan',
    'Komunitas Anabul — berbagi momen foto/video, tanya dokter hewan, info hewan hilang & adopsi',
    'Panduan & Artikel Komunitas — baca, simpan favorit & tulis pengalaman merawat anabul di /guides',
  ],
  home_portal_eyebrow: 'Portal Anabul Web & HP',
  home_portal_title: 'Masuk atau Daftar Akun Pemilik Hewan',
  home_portal_description:
    'Tautkan nomor telepon Anda untuk langsung melihat buku vaksin, jadwal kunjungan, foto pet hotel harian, menulis panduan, serta berinteraksi di komunitas dan chat dua arah dengan cabang langganan.',
  app_hero_badge: '100% Gratis untuk Pemilik Hewan di Indonesia',
  app_hero_headline:
    'Portal & Aplikasi Pemilik Anabul — Semua Kebutuhan Perawatan dalam Genggaman.',
  app_hero_description:
    'Cari klinik hewan & petshop terdekat, booking online 24/7, belanja pakan dengan kurir, pantau buku vaksin digital, foto harian pet hotel, berbagi momen di Komunitas Anabul, hingga chat langsung dengan cabang.',
  app_features_title: 'Fitur Utama untuk Pemilik Anabul',
  app_features: [
    {
      id: 'booking',
      badge: 'Booking 24/7',
      title: 'Cari & Pesan Layanan Terdekat',
      description:
        'Temukan salon grooming, pet hotel, dan klinik hewan di sekitar lokasi GPS Anda lalu pesan slot kunjungan tanpa antre telepon.',
      icon_key: 'CalendarCheck2',
    },
    {
      id: 'ecommerce',
      badge: 'E-Commerce',
      title: 'Belanja Produk Cabang & QRIS',
      description:
        'Beli pakan, vitamin, dan perlengkapan langsung dari stok resmi petshop cabang dengan Ambil di Toko maupun kurir instan & ekspedisi.',
      icon_key: 'ShoppingBag',
    },
    {
      id: 'emergency',
      badge: 'IGD 24 Jam',
      title: 'Pencari Klinik Darurat Siaga',
      description:
        'Prioritaskan klinik dan rumah sakit hewan berstatus IGD Siaga 24 Jam lengkap dengan tombol panggilan langsung dan rute peta.',
      icon_key: 'Siren',
    },
    {
      id: 'chat',
      badge: 'Chat Realtime',
      title: 'Chat Cabang & Tele-Triage Dokter',
      description:
        'Tanya ketersediaan slot, konsultasi awal gejala anabul bersama dokter hewan, dan terima pengingat langsung di Portal Anabul.',
      icon_key: 'MessageSquare',
    },
    {
      id: 'pet-hotel',
      badge: 'Pet Hotel',
      title: 'Progres Grooming & Foto Harian',
      description:
        'Pantau status pengerjaan grooming secara berkala serta laporan pakan, mood, dan foto harian anabul saat menginap di pet hotel.',
      icon_key: 'Camera',
    },
    {
      id: 'health-passport',
      badge: 'Health Passport',
      title: 'Buku Vaksin & Riwayat Medis Digital',
      description:
        'Akses kartu vaksinasi resmi, grafik berat badan, alergi, dan ringkasan kunjungan klinik anabul kapan saja dibutuhkan.',
      icon_key: 'FileCheck2',
    },
    {
      id: 'loyalty',
      badge: 'Loyalitas',
      title: 'Poin Member, Promo & Riwayat Nota Cabang',
      description:
        'Kumpulkan poin setiap transaksi, tukarkan voucher cabang, dan pantau gabungan riwayat booking, pesanan online, serta transaksi langsung di kasir cabang.',
      icon_key: 'QrCode',
    },
    {
      id: 'calendar',
      badge: 'Kalender',
      title: 'Kalender Anabul, Pengingat Vaksin & Ulasan',
      description:
        'Sinkronkan jadwal vaksin & kunjungan ke Kalender Privat (.ics) atau Google Calendar otomatis, serta bantu pemilik lain lewat ulasan terverifikasi.',
      icon_key: 'BellRing',
    },
    {
      id: 'community',
      badge: 'Komunitas',
      title: 'Komunitas Khusus Pecinta Hewan',
      description:
        'Berbagi momen foto & video pendek, tanya jawab ber-lencana Dokter Hewan, polling, serta info hewan hilang & adopsi.',
      icon_key: 'MessagesSquare',
    },
    {
      id: 'guides',
      badge: 'Panduan',
      title: 'Panduan Kesehatan & Tulis Artikel',
      description:
        'Baca panduan dokter terkurasi, simpan bookmark favorit, serta tulis pengalaman merawat anabul Anda sendiri.',
      icon_key: 'BookOpen',
    },
  ],
  app_steps_title: 'Mulai dalam 3 Langkah Singkat',
  app_steps: [
    {
      step: '01',
      title: 'Daftar Gratis dalam 1 Menit',
      description:
        'Pilih akun Pemilik Hewan, masuk cepat dengan Google, Passkey, atau Email OTP, lalu tautkan nomor telepon Anda.',
      icon_key: 'HeartHandshake',
    },
    {
      step: '02',
      title: 'Pilih Klinik, Petshop atau Produk',
      description:
        'Gunakan direktori lokasi, peta interaktif, dan katalog belanja global untuk memilih layanan atau produk terbaik.',
      icon_key: 'ShoppingBag',
    },
    {
      step: '03',
      title: 'Pantau Semua dari Portal Anabul',
      description:
        'Lihat buku vaksin digital, foto harian pet hotel, chat cabang, dan lacak resi kurir secara transparan.',
      icon_key: 'QrCode',
    },
  ],
  mobile_about_pillars: [
    {
      id: 'community-guides',
      title: 'Komunitas & Panduan Terkurasi',
      description:
        'Berbagi momen hangat anabul, tanya jawab ber-lencana Dokter Hewan, bantu sebarkan info hewan hilang & adopsi, serta baca, simpan, dan tulis panduan perawatan anabul terkurasi dalam satu ruang yang suportif.',
      description_rich: buildParagraphRichBlock(
        'Berbagi momen hangat anabul, tanya jawab ber-lencana Dokter Hewan, bantu sebarkan info hewan hilang & adopsi, serta baca, simpan, dan tulis panduan perawatan anabul terkurasi dalam satu ruang yang suportif.',
      ),
      icon_key: 'Sparkles',
    },
    {
      id: 'privacy-security',
      title: 'Privasi & Keamanan Terjaga',
      description:
        'Data akun dan riwayat kesehatan anabul Anda dikelola secara bertanggung jawab sesuai ketentuan Pelindungan Data Pribadi (UU PDP No. 27/2022), dengan kendali penuh atas data pribadi di tangan Anda.',
      description_rich: buildParagraphRichBlock(
        'Data akun dan riwayat kesehatan anabul Anda dikelola secara bertanggung jawab sesuai ketentuan Pelindungan Data Pribadi (UU PDP No. 27/2022), dengan kendali penuh atas data pribadi di tangan Anda.',
      ),
      icon_key: 'ShieldCheck',
    },
  ],
  mobile_home_community_badge: 'BARU · KOMUNITAS ANABUL',
  mobile_home_community_title: 'Bagikan Momen & Tanya Dokter Hewan',
  mobile_home_community_subtitle:
    'Cerita foto/video anabul, info hewan hilang, adopsi & ruang diskusi terverifikasi.',
  account_deletion_title: 'Hak Penghapusan Akun Mandiri (UU PDP)',
  account_deletion_info:
    'Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak mengajukan penghapusan akun beserta data pribadi secara mandiri. Permintaan memiliki masa tenggang 14 hari sehingga Anda masih dapat membatalkannya sebelum pemrosesan permanen berjalan.',
  account_deletion_info_rich: buildParagraphRichBlock(
    'Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak mengajukan penghapusan akun beserta data pribadi secara mandiri. Permintaan memiliki masa tenggang 14 hari sehingga Anda masih dapat membatalkannya sebelum pemrosesan permanen berjalan.',
  ),
};

export const DEFAULT_HOME_LANDING_SECTIONS = {
  modules_eyebrow: 'Satu Sistem, Semua Lini Usaha Pet Care',
  modules_headline: 'Pilih modul sesuai layanan Anda hari ini — kembangkan kapan saja',
  modules_subheadline:
    'Dari salon grooming & petshop ritel, pet hotel, klinik dokter hewan, hingga rumah sakit hewan 24 jam multi-cabang.',
  modules: [
    {
      id: 'grooming',
      label: 'Salon Grooming',
      icon_key: 'Scissors',
      headline: 'Antrean grooming tertata, bebas bentrok meja & groomer',
      summary:
        'Atur paket mandi sehat, potong bulu, catatan alergi anabul, checklist pra-grooming, hingga foto hasil sebelum & sesudah yang langsung masuk tagihan kasir.',
      summary_rich: buildParagraphRichBlock(
        'Atur paket mandi sehat, potong bulu, catatan alergi anabul, checklist pra-grooming, hingga foto hasil sebelum & sesudah yang langsung masuk tagihan kasir.',
      ),
      bullets: [
        'Slot anti-bentrok berdasarkan meja grooming & jadwal groomer',
        'Catatan karakter, alergi kulit, & gaya potong tersimpan per anabul',
        'Pengingat WA otomatis H-1 & 2 jam sebelum jadwal kunjungan',
        'Kirim progres live & tagihan otomatis langsung ke layar kasir POS',
      ],
      preview_title: 'Antrean Grooming · Cabang Kemang',
      preview_badge: 'Kapasitas 85%',
      preview_metrics: [
        { label: 'Jadwal Hari Ini', value: '14 Anabul' },
        { label: 'Sedang Mandi', value: '3 Meja Aktif' },
        { label: 'Siap Dijemput', value: '5 Selesai' },
      ],
      preview_rows: [
        {
          title: 'Milo · Pomeranian',
          detail: 'Full Spa + Potong Kuku · 10:00 WIB',
          status: 'Siap Jemput',
        },
        {
          title: 'Mochi · British Shorthair',
          detail: 'Mandi Jamur + Blower · 11:30 WIB',
          status: 'Dikerjakan',
        },
        {
          title: 'Boba · Golden Retriever',
          detail: 'Grooming Medis · 13:00 WIB',
          status: 'Terjadwal',
        },
      ],
    },
    {
      id: 'pos',
      label: 'Kasir, Stok & Toko Online',
      icon_key: 'Store',
      headline: 'Kasir POS cepat + etalase toko online cabang dalam satu stok',
      summary:
        'Satu stok gudang melayani kasir toko fisik (bahkan saat internet offline) sekaligus pesanan online pelanggan dengan QRIS & pilihan kurir.',
      summary_rich: buildParagraphRichBlock(
        'Satu stok gudang melayani kasir toko fisik (bahkan saat internet offline) sekaligus pesanan online pelanggan dengan QRIS & pilihan kurir.',
      ),
      bullets: [
        'Kasir gabungan produk ritel & jasa (Tunai, QRIS statis/dinamis, Transfer, EDC)',
        'Mode POS tangguh offline — antrean transaksi otomatis sinkron saat online',
        'Toko online cabang mendukung Pickup, Kurir Cabang, GoSend, Grab, JNE & J&T',
        'Kontrol batch FEFO, blind stock opname, PO pemasok & transfer antar cabang',
        'Pengaturan Perangkat Cabang: Printer Thermal 58/80mm + Laci Kasir, Label Barcode ZPL/TSPL & Barcode Scanner',
      ],
      preview_title: 'Kasir Shift Pagi · POS & Toko Online',
      preview_badge: 'Stok Sinkron',
      preview_metrics: [
        { label: 'Omzet Shift', value: 'Rp 6.420.000' },
        { label: 'Order Online', value: '8 Dikemas' },
        { label: 'Stok Kritis', value: '2 SKU FEFO' },
      ],
      preview_rows: [
        {
          title: 'ORD-2612-8841 · GoSend Instant',
          detail: 'Royal Canin Hair & Skin 2kg · QRIS Lunas',
          status: 'Siap Pickup',
        },
        {
          title: 'INV-KMG-0412 · Kasir Fisik',
          detail: 'Grooming + Vitamin Bulu · Member Gold',
          status: 'Lunas',
        },
        {
          title: 'PO-2612-0019 · PT Pakan Nusantara',
          detail: 'Restok 40 sak · Valuasi FIFO',
          status: 'Diterima',
        },
      ],
    },
    {
      id: 'hotel',
      label: 'Pet Hotel & Boarding',
      icon_key: 'BedDouble',
      headline: 'Papan okupansi kamar live, anti-dobel booking & update foto harian',
      summary:
        'Pisahkan kamar boarding sehat dari bangsal rawat inap klinis. Kelola aturan DP, jadwal makan/vitamin, dan kirim foto harian ke portal pemilik.',
      summary_rich: buildParagraphRichBlock(
        'Pisahkan kamar boarding sehat dari bangsal rawat inap klinis. Kelola aturan DP, jadwal makan/vitamin, dan kirim foto harian ke portal pemilik.',
      ),
      bullets: [
        'Papan okupansi kamar live per tipe suite (VIP Cat, Dog Kennel, Deluxe)',
        'Kunci tanggal otomatis anti-dobel booking + aturan DP & batas batal',
        'Log harian pakan, nafsu makan, obat/vitamin, dan foto kondisi anabul',
        'Notifikasi pengingat check-in H-1 & update langsung ke Portal Anabul',
      ],
      preview_title: 'Papan Kamar Pet Hotel · Live',
      preview_badge: '12 / 15 Terisi',
      preview_metrics: [
        { label: 'Check-In Hari Ini', value: '4 Kamar' },
        { label: 'Check-Out Hari Ini', value: '2 Kamar' },
        { label: 'Update Foto Harian', value: '100% Terkirim' },
      ],
      preview_rows: [
        {
          title: 'VIP Cat Suite 02 · Luna',
          detail: 'Makan siang habis · Mood ceria · Foto terkirim',
          status: 'Aktif',
        },
        {
          title: 'Deluxe Kennel 05 · Bruno',
          detail: 'Jalan sore 16:00 WIB · Vitamin diberikan',
          status: 'Aktif',
        },
        {
          title: 'Standard Cat 07 · Oyen',
          detail: 'Check-out besok 14:00 WIB · DP Lunas',
          status: 'Check-Out H-1',
        },
      ],
    },
    {
      id: 'clinic',
      label: 'Klinik & RS Hewan',
      icon_key: 'Stethoscope',
      headline: 'Rekam medis SOAP terkunci, farmasi FEFO, lab, ICU & bedah',
      summary:
        'Dirancang untuk praktik dokter hewan hingga RS hewan penuh: triase IGD, rekam medis immutable, racikan obat, order laboratorium, lampiran radiologi, bank darah & bedah.',
      summary_rich: buildParagraphRichBlock(
        'Dirancang untuk praktik dokter hewan hingga RS hewan penuh: triase IGD, rekam medis immutable, racikan obat, order laboratorium, lampiran radiologi, bank darah & bedah.',
      ),
      bullets: [
        'Rekam medis SOAP terstruktur & terkunci pasca-finalisasi dengan amandemen kronologis',
        'Resep digital terhubung farmasi FEFO, obat racikan (compounding) & obat terkendali',
        'Order laboratorium, verifikasi hasil, lampiran radiologi & rawat inap ICU/Bedah',
        'Integrasi Timbangan Digital (WebSerial), Lab Analyzer (HL7) & Radiologi USG/X-Ray (DICOM)',
        'Pengingat booster vaksin otomatis + buku kesehatan digital bagi pemilik anabul',
      ],
      preview_title: 'Klinik & Rawat Inap · Ruang Periksa 1',
      preview_badge: 'IGD Siaga 24 Jam',
      preview_metrics: [
        { label: 'Antrean Dokter', value: '6 Pasien' },
        { label: 'Lab Terverifikasi', value: '9 Panel' },
        { label: 'Rawat Inap / ICU', value: '4 Bangsal' },
      ],
      preview_rows: [
        {
          title: 'Coco · Anjing Mix (Triase Kuning)',
          detail: 'SOAP + Panel Hematologi + Resep FEFO',
          status: 'Diperiksa',
        },
        {
          title: 'Neko · Kucing Persia',
          detail: 'Vaksin F3 Booster · Kartu Vaksin Terbit',
          status: 'Finalisasi',
        },
        {
          title: 'Max · Husky (ICU Bed 02)',
          detail: 'SpO2 98% · Infus RL 20 ml/jam · Stabil',
          status: 'Terpantau',
        },
      ],
    },
    {
      id: 'chat',
      label: 'Chat & WhatsApp',
      icon_key: 'MessageSquare',
      headline: 'Chat cabang realtime + WA otomatis dari nomor toko sendiri',
      summary:
        'Hubungkan pemilik anabul dan tim cabang dalam satu ekosistem: chat dua arah, tele-triage dokter hewan, pengingat WA otomatis, artikel edukasi cabang, serta akun resmi mitra di komunitas.',
      summary_rich: buildParagraphRichBlock(
        'Hubungkan pemilik anabul dan tim cabang dalam satu ekosistem: chat dua arah, tele-triage dokter hewan, pengingat WA otomatis, artikel edukasi cabang, serta akun resmi mitra di komunitas.',
      ),
      bullets: [
        'Chat dua arah realtime antara Portal Anabul & dasbor staf cabang',
        'Jalur khusus Tele-Triage dokter hewan untuk konsultasi awal gejala',
        'WA Gateway per cabang dengan proteksi quiet hours (21.00–08.00 WIB)',
        'Sapaan & pengingat otomatis pelanggan tidak berkunjung >30 hari / jatuh tempo vaksin',
        'Publikasi Artikel Edukasi Cabang di /guides & Akun Resmi Mitra di /community',
      ],
      preview_title: 'Kotak Masuk Cabang & WA Gateway',
      preview_badge: 'WA Terhubung',
      preview_metrics: [
        { label: 'Chat Aktif', value: '7 Percakapan' },
        { label: 'WA Terkirim Hari Ini', value: '42 Pesan' },
        { label: 'Respons Rata-Rata', value: '2 Menit' },
      ],
      preview_rows: [
        {
          title: 'Ibu Sinta · Milo (Grooming)',
          detail: '"Milo sudah wangi & siap dijemput ya Kak!"',
          status: 'Dibaca',
        },
        {
          title: 'Bapak Reza · Tele-Triage',
          detail: 'Konsultasi awal nafsu makan turun -> Jadwal 15:00',
          status: 'Dokter Aktif',
        },
        {
          title: 'Kampanye Re-Engagement >30 Hari',
          detail: '18 pelanggan rutin menerima pengingat grooming',
          status: 'Terkirim',
        },
      ],
    },
    {
      id: 'loyalty',
      label: 'Loyalitas, BI & Akuntansi',
      icon_key: 'BarChart3',
      headline: 'Program member QR, analitik lintas cabang & buku besar akuntansi',
      summary:
        'Ubah pengunjung sekali datang menjadi pelanggan setia sekaligus kelola pembukuan double-entry, neraca, laba rugi, dan ekspor e-Faktur DJP.',
      summary_rich: buildParagraphRichBlock(
        'Ubah pengunjung sekali datang menjadi pelanggan setia sekaligus kelola pembukuan double-entry, neraca, laba rugi, dan ekspor e-Faktur DJP.',
      ),
      bullets: [
        'Poin loyalitas, level member, promo & voucher khusus per cabang',
        'Laporan BI lintas cabang (omzet, margin, valuasi stok FIFO/WAC) ekspor Excel',
        'Buku besar akuntansi penuh (COA, Jurnal Double-Entry, Neraca, Laba Rugi, e-Faktur)',
        'Asisten AI terkendali untuk draf SOAP/ringkasan & peramalan restok otomatis',
      ],
      preview_title: 'Ringkasan Eksekutif Multi-Cabang',
      preview_badge: 'Bulan Berjalan',
      preview_metrics: [
        { label: 'Pendapatan Total', value: 'Rp 148,5 jt' },
        { label: 'Margin Bersih', value: '34,2%' },
        { label: 'Pelanggan Repeat', value: '68%' },
      ],
      preview_rows: [
        {
          title: 'Cabang Kemang Utama',
          detail: 'Klinik + Grooming + Toko Online · 312 transaksi',
          status: '+18% MoM',
        },
        {
          title: 'Cabang Bintaro Jaya',
          detail: 'Petshop + Pet Hotel · 204 transaksi',
          status: '+12% MoM',
        },
        {
          title: 'Jurnal Otomatis & e-Faktur',
          detail: '100% faktur terposting seimbang ke Buku Besar',
          status: 'Siap Ekspor',
        },
      ],
    },
  ],
  advantages_eyebrow: 'Kapabilitas Ekosistem Pawsnora',
  advantages_headline:
    'Dua belas fondasi modern untuk operasional klinik, petshop & pelayanan pelanggan',
  advantages: [
    {
      id: 'whatsapp',
      badge: 'WhatsApp',
      title: 'WA Otomatis Nomor Cabang Sendiri',
      description:
        'Kirim pengingat booking, vaksin, tagihan, dan progres anabul langsung dari nomor cabang dengan aturan jam tenang anti-spam.',
      icon_key: 'MessageSquare',
    },
    {
      id: 'realtime-chat',
      badge: 'Realtime',
      title: 'Chat Cabang & Tele-Triage Dokter',
      description:
        'Percakapan dua arah antara pemilik hewan dan resepsionis atau dokter hewan langsung di dalam ekosistem Pawsnora.',
      icon_key: 'HeartHandshake',
    },
    {
      id: 'ecommerce',
      badge: 'E-Commerce',
      title: 'Toko Online + Pickup & Kurir Cabang',
      description:
        'Etalase produk real-time tersambung stok gudang, mendukung Ambil di Toko, Kurir Cabang, GoSend, GrabExpress, JNE, J&T & SiCepat.',
      icon_key: 'Truck',
    },
    {
      id: 'booking',
      badge: 'Reservasi',
      title: 'Booking Online 24/7 & Konversi 1-Klik',
      description:
        'Terima permintaan jadwal kapan saja, lalu ubah menjadi agenda kalender operasional dan pasien terdaftar dalam satu klik.',
      icon_key: 'CalendarCheck2',
    },
    {
      id: 'clinical-devices',
      badge: 'Klinis',
      title: 'Buku Vaksin, Health Passport & Perangkat Medis',
      description:
        'Rekam medis & buku vaksin digital untuk pemilik hewan, terhubung ke Timbangan Digital, Lab Analyzer (HL7) & Radiologi USG/X-Ray (DICOM).',
      icon_key: 'FileCheck2',
    },
    {
      id: 'loyalty',
      badge: 'Loyalitas',
      title: 'Poin Member, Voucher & Promo Cabang',
      description:
        'Tingkatkan kunjungan berulang dengan sistem poin otomatis, kode promo fleksibel, dan riwayat penukaran transparan.',
      icon_key: 'Award',
    },
    {
      id: 'payments-pos',
      badge: 'Pembayaran',
      title: 'QRIS, Payment Gateway & Perangkat Kasir',
      description:
        'Terima pembayaran lokal QRIS & Virtual Account lengkap dengan dukungan Printer Thermal 58/80mm, Laci Kasir, Label Barcode ZPL/TSPL & Barcode Scanner.',
      icon_key: 'QrCode',
    },
    {
      id: 'reengagement',
      badge: 'Retensi',
      title: 'Re-Engagement Pelanggan Otomatis',
      description:
        'Deteksi pelanggan yang >30 hari belum grooming atau jatuh tempo booster vaksin, lalu sapa otomatis via WhatsApp.',
      icon_key: 'Sparkles',
    },
    {
      id: 'directory-community',
      badge: 'Direktori',
      title: 'Peta Lokasi, IGD 24 Jam, Panduan & Komunitas',
      description:
        'Cabang tampil di direktori publik & IGD 24 Jam, dapat menerbitkan Artikel Edukasi di /guides serta hadir sebagai Akun Resmi Mitra di /community.',
      icon_key: 'MapPin',
    },
    {
      id: 'accounting-bi',
      badge: 'Akuntansi',
      title: 'Laporan BI, Buku Besar & e-Faktur',
      description:
        'Pantau omzet, margin, valuasi stok FIFO/WAC, neraca, laba rugi double-entry, dan ekspor CSV Excel serta e-Faktur DJP.',
      icon_key: 'BarChart3',
    },
    {
      id: 'inventory-forecast',
      badge: 'Inventaris',
      title: 'Buku Besar Stok, Racikan & Forecasting',
      description:
        'Stok anti-negatif, kontrol batch FEFO, obat racikan farmasi, blind stock opname, EDI pemasok & peramalan restok otomatis.',
      icon_key: 'FlaskConical',
    },
    {
      id: 'omnichannel-audit',
      badge: 'Notifikasi',
      title: 'Pusat Notifikasi Omnichannel & Audit',
      description:
        'Notifikasi in-app, email OTP, WhatsApp, serta kontrol akses 9 peran per cabang, MFA/Passkey, dan jejak audit permanen.',
      icon_key: 'BellRing',
    },
  ],
  trust_eyebrow: 'Kesiapan Operasional & Keamanan',
  trust_headline: 'Dibangun untuk Realita Operasional Pet Care di Indonesia',
  trust_cards: [
    {
      id: 'safe-wa',
      badge: 'Komunikasi Aman',
      title: 'WA Nomor Bisnis Sendiri + Jam Tenang',
      description:
        'Kredensial WA terenkripsi per tenant dengan jam tenang otomatis 21.00–08.00 WIB agar komunikasi ke pelanggan tetap sopan dan aman.',
      icon_key: 'MessageSquare',
    },
    {
      id: 'anti-conflict',
      badge: 'Anti-Bentrok',
      title: 'Kunci Slot Jadwal, Kamar & Stok Reservasi',
      description:
        'Perlindungan otomatis mencegah jadwal tumpang tindih, dobel booking kamar hotel, maupun stok minus saat transaksi bersamaan.',
      icon_key: 'CalendarCheck2',
    },
    {
      id: 'security-pdp',
      badge: 'Keamanan & UU PDP',
      title: 'Isolasi Data Bisnis, MFA/Passkey & Privasi',
      description:
        'Setiap bisnis terisolasi ketat, dilengkapi 9 peran staf per cabang, verifikasi dua langkah (MFA), Passkey & hak hapus akun UU PDP.',
      icon_key: 'ShieldCheck',
    },
    {
      id: 'indonesia-local',
      badge: 'Lokal Indonesia',
      title: 'Dukungan Wilayah Indonesia, WIB/WITA/WIT & IGD',
      description:
        'Mendukung filter provinsi hingga kelurahan, tiga zona waktu Indonesia, mata uang Rupiah presisi tinggi, QRIS & pencari IGD 24 Jam.',
      icon_key: 'Globe2',
    },
  ],
  onboarding_eyebrow: 'Mulai Cepat',
  onboarding_headline: 'Langsung Jalan dalam 3 Langkah Singkat',
  onboarding_steps: [
    {
      step: '01',
      title: 'Daftar 2 Menit Tanpa Kartu Kredit',
      description:
        'Pilih akun Pemilik Bisnis atau Pemilik Hewan, masuk via Google/Email/Passkey, dan ruang kerja cabang langsung terbentuk otomatis.',
      icon_key: 'Users',
    },
    {
      step: '02',
      title: 'Atur Layanan, Produk & Tim Cabang',
      description:
        'Masukkan katalog grooming, kamar pet hotel, produk ritel, jam operasional 7 hari, dan undang kasir, groomer, atau dokter hewan.',
      icon_key: 'Tag',
    },
    {
      step: '03',
      title: 'Buka Kasir & Terima Booking Online',
      description:
        'Aktifkan etalase direktori publik untuk mulai menerima booking 24/7, pesanan toko online QRIS, dan chat langsung dari pemilik anabul.',
      icon_key: 'CreditCard',
    },
  ],
  bottom_cta_eyebrow: 'Mulai Bersama Pawsnora',
  bottom_cta_headline:
    'Bangun standar pelayanan hewan yang modern, tertib, dan terukur dari hari pertama',
  bottom_cta_description:
    'Daftar sebagai Pemilik Bisnis untuk mulai mengelola toko/klinik, atau jelajahi direktori mitra & Portal Anabul secara gratis.',
};
