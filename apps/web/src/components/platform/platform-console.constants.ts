import {
  Building2,
  CreditCard,
  FileEdit,
  FileText,
  Globe2,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  MessagesSquare,
  Scale,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type { BadgeTone } from '@/components/ui/panel';
import type {
  ArticleAuthorType,
  ArticleModerationStatus,
  ArticleReportReason,
  ArticleReportStatus,
  ArticleSpeciesTag,
  CmsArticleFormState,
  PlatformHomeHeroContent,
} from './platform-console.types';

export const PLATFORM_NAV_ITEMS = [
  { href: '/platform', label: 'Ringkasan Platform', icon: LayoutDashboard, exact: true },
  { href: '/platform/tenants', label: 'Tenant & Mitra Unggulan', icon: Building2, exact: false },
  {
    href: '/platform/cms',
    label: 'CMS & Pembayaran',
    icon: FileEdit,
    exact: false,
    children: [
      { href: '/platform/cms/articles', label: 'Artikel Panduan', icon: FileText },
      { href: '/platform/cms/profile', label: 'Hero, Profil & Pengumuman', icon: Globe2 },
      { href: '/platform/cms/landing', label: 'Konten Beranda B2B', icon: LayoutGrid },
      { href: '/platform/cms/pawrents', label: 'Pawrents & Mobile App', icon: Smartphone },
      { href: '/platform/cms/faqs', label: 'FAQ & Pusat Bantuan', icon: HelpCircle },
      { href: '/platform/cms/legal', label: 'Dokumen Legal (UU PDP)', icon: Scale },
      { href: '/platform/cms/payments', label: 'Channel Pembayaran', icon: Wallet },
      { href: '/platform/cms/plans', label: 'Harga, Kuota & Fitur Paket', icon: CreditCard },
    ],
  },
  { href: '/platform/community', label: 'Moderasi Komunitas', icon: MessagesSquare, exact: false },
  { href: '/platform/audit-logs', label: 'Log Audit Global', icon: ScrollText, exact: false },
  {
    href: '/platform/diagnostics',
    label: 'Diagnostik Break-Glass',
    icon: ShieldCheck,
    exact: false,
  },
] as const;

export const PLATFORM_CMS_SUBNAV_ITEMS = [
  { id: 'articles', href: '/platform/cms/articles', label: 'Artikel Panduan' },
  { id: 'profile', href: '/platform/cms/profile', label: 'Hero, Profil & Pengumuman' },
  { id: 'landing', href: '/platform/cms/landing', label: 'Konten Beranda B2B' },
  { id: 'pawrents', href: '/platform/cms/pawrents', label: 'Pawrents & Mobile App' },
  { id: 'faqs', href: '/platform/cms/faqs', label: 'FAQ & Pusat Bantuan' },
  { id: 'legal', href: '/platform/cms/legal', label: 'Dokumen Legal (UU PDP)' },
  { id: 'payments', href: '/platform/cms/payments', label: 'Channel Pembayaran' },
  { id: 'plans', href: '/platform/cms/plans', label: 'Harga, Kuota & Fitur Paket' },
] as const;

export const PLATFORM_SUBSCRIPTION_STATUS_ITEMS = [
  { key: 'ACTIVE', label: 'Aktif Berbayar', tone: 'ok' as const },
  { key: 'TRIALING', label: 'Uji Coba 14 Hari', tone: 'forest' as const },
  { key: 'PAST_DUE', label: 'Jatuh Tempo', tone: 'warn' as const },
  { key: 'GRACE_PERIOD', label: 'Masa Tenggang', tone: 'warn' as const },
  { key: 'SUSPENDED', label: 'Ditangguhkan', tone: 'danger' as const },
  { key: 'CANCELLED', label: 'Dibatalkan', tone: 'neutral' as const },
] as const;

export const PLATFORM_TENANT_BUSINESS_TYPE_OPTIONS = [
  { value: '', label: 'Semua tipe bisnis' },
  { value: 'PETSHOP', label: 'Petshop & Grooming' },
  { value: 'VETERINARY_PRACTICE', label: 'Praktik Dokter Hewan' },
  { value: 'VETERINARY_CLINIC', label: 'Klinik Hewan' },
  { value: 'ANIMAL_HOSPITAL', label: 'Rumah Sakit Hewan' },
  { value: 'MIXED', label: 'Grup Multi-Layanan' },
] as const;

export const PLATFORM_TENANT_SUB_STATUS_OPTIONS = [
  { value: '', label: 'Semua status langganan' },
  { value: 'ACTIVE', label: 'Aktif Berbayar' },
  { value: 'TRIALING', label: 'Uji Coba 14 Hari' },
  { value: 'PAST_DUE', label: 'Jatuh Tempo' },
  { value: 'GRACE_PERIOD', label: 'Masa Tenggang' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
] as const;

export const PLATFORM_AUDIT_OUTCOME_OPTIONS = [
  { value: '', label: 'Semua status hasil' },
  { value: 'SUCCESS', label: 'Berhasil' },
  { value: 'DENIED', label: 'Ditolak' },
  { value: 'FAILED', label: 'Gagal' },
] as const;

export const CMS_ARTICLE_CATEGORY_OPTIONS = [
  { value: 'Kesehatan & Vaksin', label: 'Kesehatan & Vaksin' },
  { value: 'Darurat IGD', label: 'Darurat IGD' },
  { value: 'Penyakit & Medis', label: 'Penyakit & Medis' },
  { value: 'Nutrisi', label: 'Nutrisi' },
  { value: 'Grooming', label: 'Grooming' },
  { value: 'Pet Hotel', label: 'Pet Hotel' },
  { value: 'Tips Harian', label: 'Tips Harian' },
  { value: 'Cerita & Pengalaman', label: 'Cerita & Pengalaman' },
  { value: 'Review & Rekomendasi', label: 'Review & Rekomendasi' },
] as const;

export const CMS_ARTICLE_SPECIES_OPTIONS: ReadonlyArray<{
  value: ArticleSpeciesTag;
  label: string;
}> = [
  { value: 'ALL', label: 'Semua Hewan' },
  { value: 'CAT', label: 'Kucing' },
  { value: 'DOG', label: 'Anjing' },
  { value: 'BIRD', label: 'Burung' },
  { value: 'RABBIT', label: 'Kelinci' },
  { value: 'EXOTIC', label: 'Eksotis' },
] as const;

export const ARTICLE_SPECIES_LABELS: Readonly<Record<ArticleSpeciesTag, string>> = {
  ALL: 'Semua Hewan',
  CAT: 'Kucing',
  DOG: 'Anjing',
  BIRD: 'Burung',
  RABBIT: 'Kelinci',
  EXOTIC: 'Eksotis',
};

export const CMS_ARTICLE_MODERATION_FILTERS: ReadonlyArray<{
  value: 'all' | ArticleModerationStatus;
  label: string;
}> = [
  { value: 'all', label: 'Semua' },
  { value: 'PENDING_REVIEW', label: 'Menunggu Moderasi' },
  { value: 'PUBLISHED', label: 'Terbit' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'REJECTED', label: 'Ditolak' },
] as const;

export const CMS_ARTICLE_AUTHOR_TYPE_FILTERS: ReadonlyArray<{
  value: 'all' | ArticleAuthorType;
  label: string;
}> = [
  { value: 'all', label: 'Semua Penulis' },
  { value: 'PLATFORM', label: 'Resmi Pawsnora' },
  { value: 'BUSINESS', label: 'Mitra Bisnis' },
  { value: 'PET_PARENT', label: 'Pemilik Anabul' },
] as const;

export const ARTICLE_MODERATION_META: Readonly<
  Record<ArticleModerationStatus, { label: string; tone: BadgeTone }>
> = {
  PENDING_REVIEW: { label: 'Menunggu Moderasi', tone: 'warn' },
  PUBLISHED: { label: 'Terbit', tone: 'ok' },
  DRAFT: { label: 'Draf', tone: 'neutral' },
  REJECTED: { label: 'Ditolak', tone: 'danger' },
};

export const ARTICLE_AUTHOR_TYPE_META: Readonly<
  Record<ArticleAuthorType, { label: string; tone: BadgeTone }>
> = {
  PLATFORM: { label: 'Resmi Pawsnora', tone: 'forest' },
  BUSINESS: { label: 'Mitra Bisnis', tone: 'ok' },
  PET_PARENT: { label: 'Pemilik Anabul', tone: 'ochre' },
};

export const CMS_ARTICLE_REPORT_STATUS_FILTERS: ReadonlyArray<{
  value: 'all' | ArticleReportStatus;
  label: string;
}> = [
  { value: 'OPEN', label: 'Menunggu Tindakan' },
  { value: 'all', label: 'Semua Laporan' },
  { value: 'RESOLVED', label: 'Selesai' },
  { value: 'DISMISSED', label: 'Diabaikan' },
] as const;

export const ARTICLE_REPORT_STATUS_META: Readonly<
  Record<ArticleReportStatus, { label: string; tone: BadgeTone }>
> = {
  OPEN: { label: 'Menunggu Tindakan', tone: 'warn' },
  RESOLVED: { label: 'Selesai Ditangani', tone: 'ok' },
  DISMISSED: { label: 'Diabaikan', tone: 'neutral' },
};

export const ARTICLE_REPORT_REASON_LABELS: Readonly<Record<ArticleReportReason, string>> = {
  MISINFORMASI_MEDIS: 'Misinformasi Medis',
  SPAM_PROMOSI: 'Spam atau Promosi Berlebihan',
  KONTEN_TIDAK_PANTAS: 'Konten Tidak Pantas',
  PLAGIARISME: 'Plagiarisme / Hak Cipta',
  LAINNYA: 'Alasan Lainnya',
};

export const CMS_ARTICLE_STATUS_FILTERS = [
  { value: 'all', label: 'Semua' },
  { value: 'published', label: 'Tayang' },
  { value: 'draft', label: 'Draf' },
] as const;

export const CMS_ARTICLE_BUSINESS_TYPE_OPTIONS = [
  { value: 'VETERINARY_CLINIC', label: 'Klinik Hewan' },
  { value: 'ANIMAL_HOSPITAL', label: 'Rumah Sakit Hewan' },
  { value: 'PETSHOP', label: 'Petshop & Grooming' },
  { value: 'VETERINARY_PRACTICE', label: 'Praktik Dokter Hewan' },
] as const;

export const DEFAULT_HOME_HERO_CONTENT: PlatformHomeHeroContent = {
  eyebrow: 'Pawsnora · Ekosistem Digital Perawatan Hewan Indonesia',
  headline: 'Temukan layanan hewan terpercaya, atau jalankan bisnis pet care lebih presisi.',
  subheadline:
    'Menghubungkan pemilik hewan dengan klinik, IGD 24 jam, petshop, grooming, dan pet hotel terdekat—sekaligus menghadirkan sistem operasional multi-cabang hingga rumah sakit hewan.',
  primary_cta_label: 'Pelaku Usaha Pet Care',
  secondary_cta_label: 'Pemilik Hewan',
  trust_note: 'Isolasi Tenant & Kepatuhan UU PDP',
};

export const COOLPAY_CHANNEL_CATEGORY_META = [
  {
    groupKey: 'QRIS',
    title: 'QRIS Dinamis',
    description: 'Pembayaran instan melalui QRIS untuk seluruh aplikasi mobile banking & e-wallet.',
  },
  {
    groupKey: 'Virtual Account Bank',
    title: 'Virtual Account Bank',
    description:
      'Transfer otomatis terverifikasi ke 7 bank utama Indonesia (BCA, Mandiri, BNI, BRI, CIMB Niaga, Bank Sahabat Sampoerna, Sinarmas).',
  },
  {
    groupKey: 'Gerai Retail',
    title: 'Gerai Retail',
    description:
      'Pembayaran tunai lewat kasir Alfamart, Alfamidi, Pos Indonesia, Pegadaian & Dan+Dan (maks. Rp 2.500.000 per tagihan).',
  },
] as const;

export function createEmptyCmsArticleForm(): CmsArticleFormState {
  return {
    id: null,
    slug: '',
    title: '',
    summary: '',
    category: 'Kesehatan & Vaksin',
    speciesTag: 'ALL',
    readingMinutes: '5',
    coverImageUrl: '',
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Cari Klinik Hewan Terdekat',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywordsCsv: '',
    contentJson: null,
    contentHtml: '',
    sections: [],
    faqs: [],
    authorName: 'Tim Medis Veteriner Pawsnora',
    authorRole: 'Dokter Hewan Mitra',
    authorOrgSlug: '',
    authorBranchCode: '',
    isPublished: true,
    notifyUsers: false,
  };
}
