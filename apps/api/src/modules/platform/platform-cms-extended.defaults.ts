import { plainTextToRichBlock } from './platform-cms-richtext.util';
import type {
  CmsRichTextBlock,
  PlatformAnnouncementBannerConfig,
  PlatformHomeLandingConfig,
  PlatformLegalDocumentsConfig,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationsConfig,
} from './platform-cms.types';

function buildSimpleLegalDoc(heading: string, paragraph: string): CmsRichTextBlock {
  return {
    html: `<h2>${heading}</h2><p>${paragraph}</p>`,
    json: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: heading }] },
        { type: 'paragraph', content: [{ type: 'text', text: paragraph }] },
      ],
    },
  };
}

export const FALLBACK_ANNOUNCEMENT_BANNER: PlatformAnnouncementBannerConfig = {
  is_active: false,
  badge: 'Info Terbaru',
  title: 'Selamat datang di Pawsnora',
  message:
    'Nikmati fitur Komunitas Anabul, Panduan Perawatan interaktif, serta pembayaran QRIS dan Virtual Account otomatis.',
  message_rich: plainTextToRichBlock(
    'Nikmati fitur Komunitas Anabul, Panduan Perawatan interaktif, serta pembayaran QRIS dan Virtual Account otomatis.',
  ),
  cta_label: 'Jelajahi Komunitas',
  cta_href: '/community',
  tone: 'forest',
  show_on_web: true,
  show_on_mobile: true,
};

export const FALLBACK_LEGAL_DOCUMENTS: PlatformLegalDocumentsConfig = {
  privacy: {
    eyebrow: 'Kepatuhan UU No. 27 Tahun 2022 (UU PDP)',
    title: 'Kebijakan Privasi Pawsnora',
    updated_label: 'Diperbarui Desember 2026',
    content_rich: buildSimpleLegalDoc(
      '1. Pelindungan Data Pribadi',
      'Pawsnora memproses Data Pribadi Umum yang diperlukan untuk mengoperasikan direktori, booking, toko online cabang, Portal Anabul, dan operasional bisnis pet care sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.',
    ),
  },
  terms: {
    eyebrow: 'Dokumen Legal & Perjanjian Layanan',
    title: 'Syarat & Ketentuan Layanan Pawsnora',
    updated_label: 'Berlaku efektif Desember 2026',
    content_rich: buildSimpleLegalDoc(
      '1. Ruang Lingkup Layanan',
      'Pawsnora menyediakan perangkat lunak operasional berbasis cloud (SaaS) bagi bisnis perawatan hewan serta layanan direktori, booking online, toko online cabang, Portal Anabul, Panduan, dan Komunitas bagi pemilik hewan di Indonesia.',
    ),
  },
};

export const FALLBACK_PLAN_PRESENTATIONS: PlatformPlanPresentationsConfig = {
  items: [
    {
      code: 'PETSHOP_STARTER',
      popular: false,
      features: [
        'Kasir POS ritel/jasa lengkap dengan shift kasir, mode siaga offline & printer thermal/label',
        'Salon grooming anti-bentrok, Pet Hotel (kamar live & foto harian) & buku besar stok FEFO',
        'Booking online 24/7, toko online + kurir, QRIS cabang & chat pelanggan realtime',
      ],
      hardware_tier_label: 'Thermal, Barcode & Label',
    },
    {
      code: 'CLINIC_PRO',
      popular: true,
      features: [
        'Seluruh fitur Starter + Rekam Medis SOAP terkunci, Buku Vaksin & Order Laboratorium',
        'Farmasi FEFO, obat racikan, kontrol kedaluwarsa & buku besar narkotika',
        'Integrasi Timbangan Digital & Lab Analyzer (HL7), laporan BI serta valuasi stok FIFO/WAC',
      ],
      hardware_tier_label: '+ Timbangan & Lab HL7',
    },
    {
      code: 'HOSPITAL_ENTERPRISE',
      popular: false,
      features: [
        'Seluruh fitur Klinik Pro + Rawat Inap Bangsal/ICU, IGD 24 Jam & Bedah 8-Langkah',
        'Akuntansi Buku Besar Double-Entry, Neraca, Laba Rugi & e-Faktur DJP',
        'Asisten AI terkendali, Demand Forecasting & EDI Pemasok multi-cabang',
      ],
      hardware_tier_label: 'Lengkap + DICOM & ICU',
    },
  ],
};

export const FALLBACK_PAWRENT_APP_CONTENT: PlatformPawrentAppConfig = {
  home_badge: 'Aplikasi & Portal Pemilik Anabul · Gratis 100%',
  home_headline: 'Satu Tempat Andalan untuk Semua Kebutuhan Anabulmu',
  home_description:
    'Dari booking grooming, belanja pakan kurir instan, memantau foto harian pet hotel, membuka buku vaksin digital, hingga mencari klinik darurat IGD 24 jam.',
  home_description_rich: plainTextToRichBlock(
    'Dari booking grooming, belanja pakan kurir instan, memantau foto harian pet hotel, membuka buku vaksin digital, hingga mencari klinik darurat IGD 24 jam.',
  ),
  home_benefits: [
    'Booking grooming, pet hotel & kunjungan dokter hewan 24/7 tanpa antre telepon',
    'Belanja pakan & kebutuhan anabul lintas cabang dengan QRIS & pilihan kurir cepat',
    'Buku Vaksin Digital (Health Passport), progres grooming live & foto harian pet hotel',
    'Pencari Klinik Darurat IGD 24 Jam, Komunitas Anabul & Panduan Perawatan terkurasi',
  ],
  home_portal_eyebrow: 'Portal Anabul Web & HP',
  home_portal_title: 'Masuk atau Daftar Akun Pemilik Hewan',
  home_portal_description:
    'Tautkan nomor telepon Anda untuk langsung melihat buku vaksin, jadwal kunjungan, foto pet hotel harian, serta chat dua arah dengan cabang langganan.',
  app_hero_badge: '100% Gratis untuk Pemilik Hewan di Indonesia',
  app_hero_headline:
    'Portal & Aplikasi Pemilik Anabul — Semua Kebutuhan Perawatan dalam Genggaman.',
  app_hero_description:
    'Cari klinik hewan & petshop terdekat, booking online 24/7, belanja pakan dengan kurir, pantau buku vaksin digital, foto harian pet hotel, hingga chat cabang.',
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
        'Beli pakan, vitamin, dan perlengkapan langsung dari stok resmi petshop cabang dengan Ambil di Toko maupun kurir ekspedisi.',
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
        'Berbagi momen hangat anabul, tanya jawab ber-lencana Dokter Hewan, info hewan hilang & adopsi, serta baca panduan perawatan terkurasi.',
      description_rich: plainTextToRichBlock(
        'Berbagi momen hangat anabul, tanya jawab ber-lencana Dokter Hewan, info hewan hilang & adopsi, serta baca panduan perawatan terkurasi.',
      ),
      icon_key: 'Sparkles',
    },
    {
      id: 'privacy-security',
      title: 'Privasi & Keamanan Terjaga',
      description:
        'Data akun dan riwayat kesehatan anabul dikelola bertanggung jawab sesuai ketentuan UU PDP No. 27/2022.',
      description_rich: plainTextToRichBlock(
        'Data akun dan riwayat kesehatan anabul dikelola bertanggung jawab sesuai ketentuan UU PDP No. 27/2022.',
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
    'Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak mengajukan penghapusan akun secara mandiri dengan masa tenggang 14 hari.',
  account_deletion_info_rich: plainTextToRichBlock(
    'Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak mengajukan penghapusan akun secara mandiri dengan masa tenggang 14 hari.',
  ),
};

export const FALLBACK_HOME_LANDING_SECTIONS: PlatformHomeLandingConfig = {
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
        'Atur paket mandi sehat, potong bulu, catatan alergi anabul, hingga foto hasil yang langsung masuk tagihan kasir.',
      summary_rich: plainTextToRichBlock(
        'Atur paket mandi sehat, potong bulu, catatan alergi anabul, hingga foto hasil yang langsung masuk tagihan kasir.',
      ),
      bullets: [
        'Slot anti-bentrok berdasarkan meja grooming & jadwal groomer',
        'Catatan karakter, alergi kulit & gaya potong tersimpan per anabul',
      ],
      preview_title: 'Antrean Grooming · Cabang Kemang',
      preview_badge: 'Kapasitas 85%',
      preview_metrics: [{ label: 'Jadwal Hari Ini', value: '14 Anabul' }],
      preview_rows: [
        {
          title: 'Milo · Pomeranian',
          detail: 'Full Spa + Potong Kuku · 10:00 WIB',
          status: 'Siap Jemput',
        },
      ],
    },
    {
      id: 'clinic',
      label: 'Klinik & RS Hewan',
      icon_key: 'Stethoscope',
      headline: 'Rekam medis SOAP terkunci, farmasi FEFO, lab, ICU & bedah',
      summary:
        'Dirancang untuk praktik dokter hewan hingga RS hewan penuh: triase IGD, rekam medis immutable, racikan obat, dan laboratorium.',
      summary_rich: plainTextToRichBlock(
        'Dirancang untuk praktik dokter hewan hingga RS hewan penuh: triase IGD, rekam medis immutable, racikan obat, dan laboratorium.',
      ),
      bullets: [
        'Rekam medis SOAP terstruktur & terkunci pasca-finalisasi',
        'Resep digital terhubung farmasi FEFO, lab & buku vaksin digital',
      ],
      preview_title: 'Klinik & Rawat Inap · Ruang Periksa 1',
      preview_badge: 'IGD Siaga 24 Jam',
      preview_metrics: [{ label: 'Antrean Dokter', value: '6 Pasien' }],
      preview_rows: [
        {
          title: 'Neko · Kucing Persia',
          detail: 'Vaksin F3 Booster · Kartu Vaksin Terbit',
          status: 'Finalisasi',
        },
      ],
    },
  ],
  advantages_eyebrow: 'Kapabilitas Ekosistem Pawsnora',
  advantages_headline:
    'Fondasi modern untuk operasional klinik, petshop & pelayanan pelanggan',
  advantages: [
    {
      id: 'whatsapp',
      badge: 'WhatsApp',
      title: 'WA Otomatis Nomor Cabang Sendiri',
      description:
        'Kirim pengingat booking, vaksin, dan tagihan langsung dari nomor cabang dengan aturan jam tenang anti-spam.',
      icon_key: 'MessageSquare',
    },
    {
      id: 'ecommerce',
      badge: 'E-Commerce',
      title: 'Toko Online + Pickup & Kurir Cabang',
      description:
        'Etalase produk real-time tersambung stok gudang, mendukung Ambil di Toko dan kurir instan/ekspedisi.',
      icon_key: 'Truck',
    },
  ],
  trust_eyebrow: 'Kesiapan Operasional & Keamanan',
  trust_headline: 'Dibangun untuk Realita Operasional Pet Care di Indonesia',
  trust_cards: [
    {
      id: 'security-pdp',
      badge: 'Keamanan & UU PDP',
      title: 'Isolasi Data Bisnis, MFA/Passkey & Privasi',
      description:
        'Setiap bisnis terisolasi ketat, dilengkapi 9 peran staf per cabang, verifikasi dua langkah (MFA), Passkey & hak hapus akun UU PDP.',
      icon_key: 'ShieldCheck',
    },
  ],
  onboarding_eyebrow: 'Mulai Cepat',
  onboarding_headline: 'Langsung Jalan dalam 3 Langkah Singkat',
  onboarding_steps: [
    {
      step: '01',
      title: 'Daftar 2 Menit Tanpa Kartu Kredit',
      description:
        'Pilih akun Pemilik Bisnis atau Pemilik Hewan dan ruang kerja cabang langsung terbentuk otomatis.',
      icon_key: 'Users',
    },
    {
      step: '02',
      title: 'Atur Layanan, Produk & Tim Cabang',
      description:
        'Masukkan katalog grooming, kamar pet hotel, produk ritel, dan undang kasir, groomer, atau dokter hewan.',
      icon_key: 'Tag',
    },
    {
      step: '03',
      title: 'Buka Kasir & Terima Booking Online',
      description:
        'Aktifkan etalase direktori publik untuk menerima booking 24/7, pesanan toko online QRIS, dan chat langsung.',
      icon_key: 'CreditCard',
    },
  ],
  bottom_cta_eyebrow: 'Mulai Bersama Pawsnora',
  bottom_cta_headline:
    'Bangun standar pelayanan hewan yang modern, tertib, dan terukur dari hari pertama',
  bottom_cta_description:
    'Daftar sebagai Pemilik Bisnis untuk mulai mengelola toko/klinik, atau jelajahi direktori mitra & Portal Anabul secara gratis.',
};
