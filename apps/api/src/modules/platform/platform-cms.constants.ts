import type {
  PlatformAboutConfig,
  PlatformHelpGuidesConfig,
  PlatformHomeHeroConfig,
  PlatformSiteProfileConfig,
} from './platform-cms.types';

export const ALLOWED_SETTING_KEYS = new Set([
  'site_profile',
  'about_content',
  'home_hero',
  'help_guides',
  'home_faqs',
  'midtrans_payment_methods',
]);

export const PLATFORM_ORG_SCAN_LIMIT = 200;

export const ENTERPRISE_PLAN_CODE = 'HOSPITAL_ENTERPRISE';

export const ACTIVE_SYNC_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'GRACE_PERIOD',
]);

export const FALLBACK_SITE_PROFILE: PlatformSiteProfileConfig = {
  brand_name: 'Pawsnora',
  tagline: 'Direktori Klinik Hewan, Petshop & Platform Operasional Pet Care',
  description:
    'Temukan klinik hewan, IGD 24 jam, petshop, salon grooming & pet hotel terdekat dengan ulasan terverifikasi dan booking 24/7.',
  support_email: 'hellopawsnora@gmail.com',
  support_whatsapp: '',
  support_hours: 'Senin–Sabtu, 08.00–20.00 WIB',
  whatsapp_sla_label: 'Estimasi balas ±15 menit pada jam kerja',
  footer_summary:
    'Ekosistem digital untuk pemilik hewan dan pelaku usaha pet care di Indonesia—mendukung zona waktu WIB/WITA/WIT, pembayaran lokal QRIS, serta perlindungan data pribadi sesuai UU PDP.',
  country_served: 'Indonesia',
};

export const FALLBACK_ABOUT_CONFIG: PlatformAboutConfig = {
  eyebrow: 'Tentang Pawsnora',
  headline: 'Infrastruktur Digital Terpadu untuk Ekosistem Perawatan Hewan Indonesia',
  lead: 'Pawsnora menjembatani pelaku usaha pet care dan pemilik hewan di seluruh Indonesia.',
  b2b_title: 'Untuk Mitra Bisnis (B2B)',
  b2b_description:
    'Sistem operasional multi-cabang dengan isolasi data per bisnis, POS, stok FEFO, rekam medis SOAP & akuntansi.',
  b2c_title: 'Untuk Pemilik Hewan (B2C)',
  b2c_description:
    'Direktori lokasi GPS, IGD 24 jam, belanja toko online cabang, buku vaksin digital & chat cabang gratis.',
};

export const FALLBACK_HOME_HERO: PlatformHomeHeroConfig = {
  eyebrow: 'Pawsnora · Ekosistem Digital Perawatan Hewan Indonesia',
  headline:
    'Temukan layanan hewan terpercaya, atau jalankan bisnis pet care lebih presisi.',
  subheadline:
    'Menghubungkan pemilik hewan dengan klinik, IGD 24 jam, petshop, grooming, dan pet hotel terdekat—sekaligus menghadirkan sistem operasional multi-cabang hingga rumah sakit hewan.',
  primary_cta_label: 'Pelaku Usaha Pet Care',
  secondary_cta_label: 'Pemilik Hewan',
  trust_note: 'Isolasi Tenant & Kepatuhan UU PDP',
};

export const FALLBACK_HELP_CONFIG: PlatformHelpGuidesConfig = {
  headline: 'Kami Siap Membantu Tim Bisnis & Pemilik Anabul',
  business_guides: [],
  pawrent_guides: [],
};
