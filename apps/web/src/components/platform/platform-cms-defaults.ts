import type {
  CanonicalPlanCode,
  CmsRichTextBlock,
  PlatformAnnouncementBannerConfig,
  PlatformHomeLandingConfig,
  PlatformLegalDocumentsConfig,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationItem,
  PlatformPlanPresentationsConfig,
} from '@/lib/cms-site-config.types';
import { plainTextToRichHtml } from '@/components/rich-text/rich-text.utils';

export function buildRichBlock(
  rich: CmsRichTextBlock | undefined,
  plainFallback: string,
): CmsRichTextBlock {
  if (rich && rich.html && rich.html.trim().length > 0) {
    return {
      html: rich.html,
      json: rich.json ?? null,
    };
  }
  return {
    html: plainTextToRichHtml(plainFallback),
    json: null,
  };
}

export const DEFAULT_ANNOUNCEMENT_BANNER: PlatformAnnouncementBannerConfig = {
  is_active: false,
  badge: 'Info Terbaru',
  title: 'Pembaruan Ekosistem Pawsnora',
  message:
    'Nikmati kemudahan booking online 24/7, buku vaksin digital, dan pengingat WhatsApp otomatis untuk seluruh mitra & pemilik anabul.',
  message_rich: {
    html: '<p>Nikmati kemudahan <strong>booking online 24/7</strong>, buku vaksin digital, dan pengingat WhatsApp otomatis untuk seluruh mitra &amp; pemilik anabul.</p>',
    json: null,
  },
  cta_label: 'Pelajari Selengkapnya',
  cta_href: '/discover',
  tone: 'forest',
  show_on_web: true,
  show_on_mobile: true,
};

export const DEFAULT_LEGAL_DOCUMENTS: PlatformLegalDocumentsConfig = {
  privacy: {
    eyebrow: 'Pelindungan Data Pribadi · UU No. 27/2022',
    title: 'Kebijakan Privasi Pawsnora',
    updated_label: 'Diperbarui Desember 2026',
    content_rich: {
      html: '<h2>1. Ruang Lingkup &amp; Jenis Data yang Diproses</h2><p>Pawsnora memproses Data Pribadi Umum yang diperlukan untuk mengoperasikan layanan direktori, pemesanan layanan, toko online cabang, Portal Anabul, dan aplikasi operasional bisnis perawatan hewan sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).</p>',
      json: null,
    },
  },
  terms: {
    eyebrow: 'Ketentuan Layanan Platform',
    title: 'Syarat & Ketentuan Pawsnora',
    updated_label: 'Berlaku efektif Desember 2026',
    content_rich: {
      html: '<h2>1. Ruang Lingkup Layanan</h2><p>Pawsnora menyediakan platform perangkat lunak operasional berbasis cloud (SaaS) bagi bisnis perawatan hewan serta layanan direktori, booking online, toko online cabang, dan Portal Anabul bagi pemilik hewan.</p>',
      json: null,
    },
  },
};

export const CANONICAL_PLAN_ORDER: readonly CanonicalPlanCode[] = [
  'PETSHOP_STARTER',
  'CLINIC_PRO',
  'HOSPITAL_ENTERPRISE',
];

export const DEFAULT_PLAN_PRESENTATIONS: PlatformPlanPresentationsConfig = {
  items: [
    {
      code: 'PETSHOP_STARTER',
      popular: false,
      hardware_tier_label: 'Kasir & Gudang (Barcode, Struk Thermal & Label)',
      features: [
        'Kasir POS gabungan produk & jasa + QRIS Statis/Dinamis',
        'Manajemen inventaris FEFO & opname stok',
        'Jadwal grooming, penitipan & booking online 24/7',
        'Toko online cabang & chat pelanggan real-time',
      ],
    },
    {
      code: 'CLINIC_PRO',
      popular: true,
      hardware_tier_label: '+ Timbangan Digital & Analyzer Lab (HL7)',
      features: [
        'Semua fitur Petshop & Grooming Starter',
        'Rekam medis SOAP terkunci permanen & buku vaksin digital',
        'Farmasi resep dokter, laboratorium & pengingat WhatsApp',
        'Laporan akuntansi dasar & pantau multi-cabang',
      ],
    },
    {
      code: 'HOSPITAL_ENTERPRISE',
      popular: false,
      hardware_tier_label: 'Lengkap (+ Radiologi DICOM & Monitor ICU)',
      features: [
        'Semua fitur Klinik Hewan Pro tanpa batas cabang/staf',
        'Rawat inap, ICU, ruang bedah & informed consent digital',
        'Business Intelligence, akuntansi konsolidasi & webhook API',
        'Dukungan onboarding khusus & SLA prioritas',
      ],
    },
  ],
};

export function normalizePlanPresentations(
  raw: PlatformPlanPresentationsConfig | undefined,
): PlatformPlanPresentationsConfig {
  const byCode = new Map<CanonicalPlanCode, PlatformPlanPresentationItem>();
  for (const fallback of DEFAULT_PLAN_PRESENTATIONS.items) {
    byCode.set(fallback.code, { ...fallback, features: [...fallback.features] });
  }
  if (raw && Array.isArray(raw.items)) {
    for (const item of raw.items) {
      if (byCode.has(item.code)) {
        byCode.set(item.code, {
          code: item.code,
          popular: Boolean(item.popular),
          hardware_tier_label: item.hardware_tier_label ?? '',
          features: Array.isArray(item.features) ? [...item.features] : [],
        });
      }
    }
  }
  return {
    items: CANONICAL_PLAN_ORDER.map((code) => byCode.get(code)!),
  };
}

export const DEFAULT_PAWRENT_APP_CONTENT: PlatformPawrentAppConfig = {
  home_badge: 'Gratis 100% untuk Pemilik Anabul',
  home_headline: 'Rawat Anabul Lebih Tenang dengan Portal & Aplikasi Pawsnora',
  home_description:
    'Cari klinik hewan & petshop terdekat, booking 24/7 tanpa antre, simpan buku vaksin digital, dan pantau aktivitas harian anabul dari satu aplikasi.',
  home_description_rich: {
    html: '<p>Cari klinik hewan &amp; petshop terdekat, booking 24/7 tanpa antre, simpan buku vaksin digital, dan pantau aktivitas harian anabul dari satu aplikasi.</p>',
    json: null,
  },
  home_benefits: [
    'Direktori GPS klinik, IGD 24 jam, grooming & pet hotel terverifikasi',
    'Buku vaksin digital & riwayat kunjungan tersinkron langsung dari klinik',
    'Belanja pakan & kebutuhan anabul dengan kurir instan dan QRIS',
    'Komunitas Anabul untuk berbagi cerita, foto, dan tanya jawab perawatan',
  ],
  home_portal_eyebrow: 'Portal Anabul Terpadu',
  home_portal_title: 'Satu Akun untuk Semua Anabul Kesayangan Anda',
  home_portal_description:
    'Masuk instan dengan Google atau Email OTP untuk melacak pesanan, pengingat vaksin otomatis, dan chat langsung dengan cabang langganan.',
  app_hero_badge: '100% Gratis untuk Pemilik Hewan di Indonesia',
  app_hero_headline:
    'Portal & Aplikasi Pemilik Anabul — Semua Kebutuhan Perawatan dalam Genggaman.',
  app_hero_description:
    'Cari klinik hewan & petshop terdekat, booking online 24/7, belanja pakan dengan kurir, pantau buku vaksin digital, foto harian pet hotel, berbagi momen di Komunitas Anabul, hingga chat langsung dengan cabang.',
  app_features_title: 'Fitur Utama untuk Pemilik Anabul',
  app_features: [],
  app_steps_title: 'Mulai dalam 3 Langkah Singkat',
  app_steps: [],
  mobile_about_pillars: [],
  mobile_home_community_badge: 'Komunitas Anabul',
  mobile_home_community_title: 'Berbagi Momen & Tips Bersama Sesama Pawrents',
  mobile_home_community_subtitle:
    'Diskusi sehat, foto menggemaskan, dan rekomendasi perawatan terverifikasi di seluruh Indonesia.',
  account_deletion_title: 'Penghapusan Akun & Hak Data Pribadi (UU PDP)',
  account_deletion_info:
    'Anda dapat mengajukan penghapusan akun secara mandiri kapan saja dengan masa tenggang 14 hari kalender untuk pembatalan bila diajukan secara tidak sengaja.',
  account_deletion_info_rich: {
    html: '<p>Anda dapat mengajukan penghapusan akun secara mandiri kapan saja dengan <strong>masa tenggang 14 hari kalender</strong> untuk pembatalan bila diajukan secara tidak sengaja.</p>',
    json: null,
  },
};

export const DEFAULT_HOME_LANDING_SECTIONS: PlatformHomeLandingConfig = {
  modules_eyebrow: 'Ekosistem Modul Lengkap',
  modules_headline: 'Satu Platform untuk Kasir, Grooming, Pet Hotel, Klinik & Rumah Sakit Hewan',
  modules_subheadline:
    'Setiap cabang bekerja rapi dengan data terisolasi, jadwal anti-bentrok, dan laporan keuangan otomatis.',
  modules: [],
  advantages_eyebrow: 'Mengapa Mitra Memilih Pawsnora',
  advantages_headline: 'Dirancang Khusus untuk Realitas Operasional Pet Care Indonesia',
  advantages: [],
  trust_eyebrow: 'Keamanan & Kepatuhan',
  trust_headline: 'Arsitektur Enterprise yang Tetap Ringan Dipakai Harian',
  trust_cards: [],
  onboarding_eyebrow: 'Mulai Cepat Tanpa Ribet',
  onboarding_headline: 'Aktifkan Cabang Pertama Anda dalam Hitungan Menit',
  onboarding_steps: [],
  bottom_cta_eyebrow: 'Siap Naik Kelas?',
  bottom_cta_headline: 'Coba Gratis 14 Hari Tanpa Kartu Kredit',
  bottom_cta_description:
    'Rasakan operasional kasir, grooming, pet hotel, dan klinik hewan yang jauh lebih rapi mulai hari ini.',
};
