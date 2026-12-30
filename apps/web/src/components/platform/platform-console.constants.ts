import {
  Building2,
  CreditCard,
  FileEdit,
  FileText,
  Globe2,
  HelpCircle,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { CmsArticleFormState, PlatformHomeHeroContent } from './platform-console.types';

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
      { href: '/platform/cms/profile', label: 'Profil, Tentang & Hero', icon: Globe2 },
      { href: '/platform/cms/faqs', label: 'FAQ & Panduan Bantuan', icon: HelpCircle },
      { href: '/platform/cms/payments', label: 'Channel Pembayaran', icon: Wallet },
      { href: '/platform/cms/plans', label: 'Harga & Kuota Paket', icon: CreditCard },
    ],
  },
  { href: '/platform/audit-logs', label: 'Log Audit Global', icon: ScrollText, exact: false },
  {
    href: '/platform/diagnostics',
    label: 'Diagnostik Break-Glass',
    icon: ShieldCheck,
    exact: false,
  },
] as const;

export const PLATFORM_CMS_SUBNAV_ITEMS = [
  { id: 'articles', href: '/platform/cms/articles', label: 'Artikel' },
  { id: 'profile', href: '/platform/cms/profile', label: 'Profil & Hero' },
  { id: 'faqs', href: '/platform/cms/faqs', label: 'FAQ & Bantuan' },
  { id: 'payments', href: '/platform/cms/payments', label: 'Pembayaran' },
  { id: 'plans', href: '/platform/cms/plans', label: 'Paket' },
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
  { value: 'Vaksinasi', label: 'Vaksinasi' },
  { value: 'Darurat IGD', label: 'Darurat IGD' },
  { value: 'Grooming', label: 'Grooming' },
  { value: 'Pet Hotel', label: 'Pet Hotel' },
  { value: 'Nutrisi', label: 'Nutrisi' },
  { value: 'Klinis', label: 'Klinis' },
] as const;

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

export const MIDTRANS_CHANNEL_CATEGORY_META = [
  {
    groupKey: 'QRIS & Dompet Digital',
    title: 'QRIS & E-Wallet',
    description: 'Pembayaran instan melalui QRIS dan dompet digital populer.',
  },
  {
    groupKey: 'Virtual Account Bank',
    title: 'Virtual Account Bank',
    description: 'Transfer otomatis terverifikasi ke 6 bank utama Indonesia.',
  },
  {
    groupKey: 'Gerai Retail',
    title: 'Gerai Retail',
    description: 'Pembayaran tunai lewat kasir minimarket Alfamart & Indomaret.',
  },
] as const;

export function createEmptyCmsArticleForm(): CmsArticleFormState {
  return {
    id: null,
    slug: '',
    title: '',
    summary: '',
    category: 'Vaksinasi',
    readingMinutes: '5',
    coverImageUrl: '',
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Cari Klinik Hewan Terdekat',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywordsCsv: '',
    sections: [
      {
        id: 'sec-initial-1',
        heading: 'Ringkasan Utama',
        paragraphs: [''],
        checklist: [],
      },
    ],
    faqs: [],
    authorName: 'Tim Medis Veteriner Pawsnora',
    authorRole: 'Dokter Hewan Mitra',
    authorOrgSlug: '',
    authorBranchCode: '',
    isPublished: true,
  };
}
