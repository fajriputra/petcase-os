import { Building2, FileEdit, LayoutDashboard, ScrollText, ShieldCheck } from 'lucide-react';
import type { CmsArticleFormState } from './platform-console.types';

export const PLATFORM_NAV_ITEMS = [
  { href: '/platform', label: 'Ringkasan Platform', icon: LayoutDashboard, exact: true },
  { href: '/platform/tenants', label: 'Tenant & Mitra Unggulan', icon: Building2, exact: false },
  { href: '/platform/cms', label: 'CMS & Pembayaran', icon: FileEdit, exact: false },
  { href: '/platform/audit-logs', label: 'Log Audit Global', icon: ScrollText, exact: false },
  {
    href: '/platform/diagnostics',
    label: 'Diagnostik Break-Glass',
    icon: ShieldCheck,
    exact: false,
  },
] as const;

export const PLATFORM_SUBSCRIPTION_STATUS_ITEMS = [
  { key: 'ACTIVE', label: 'Aktif Berbayar', tone: 'ok' as const },
  { key: 'TRIALING', label: 'Uji Coba 14 Hari', tone: 'forest' as const },
  { key: 'PAST_DUE', label: 'Jatuh Tempo', tone: 'warn' as const },
  { key: 'SUSPENDED', label: 'Ditangguhkan', tone: 'danger' as const },
  { key: 'CANCELLED', label: 'Dibatalkan', tone: 'neutral' as const },
] as const;

export const PLATFORM_AUDIT_OUTCOME_OPTIONS = [
  { value: '', label: 'Semua status hasil' },
  { value: 'SUCCESS', label: 'Berhasil' },
  { value: 'DENIED', label: 'Ditolak' },
  { value: 'FAILURE', label: 'Gagal' },
] as const;

export const PLATFORM_CMS_TABS = [
  { id: 'articles', label: 'Artikel Panduan (/guides)' },
  { id: 'site', label: 'Profil, Tentang, Bantuan & FAQ' },
  { id: 'plans', label: 'Paket & Channel Midtrans' },
] as const;

export const CMS_ARTICLE_CATEGORY_OPTIONS = [
  { value: 'Vaksinasi', label: 'Vaksinasi' },
  { value: 'Darurat IGD', label: 'Darurat IGD' },
  { value: 'Grooming', label: 'Grooming' },
  { value: 'Pet Hotel', label: 'Pet Hotel' },
  { value: 'Nutrisi', label: 'Nutrisi' },
  { value: 'Klinis', label: 'Klinis' },
] as const;

export const CMS_ARTICLE_BUSINESS_TYPE_OPTIONS = [
  { value: 'VETERINARY_CLINIC', label: 'Klinik Hewan' },
  { value: 'ANIMAL_HOSPITAL', label: 'Rumah Sakit Hewan' },
  { value: 'PETSHOP', label: 'Petshop & Grooming' },
  { value: 'VETERINARY_PRACTICE', label: 'Praktik Dokter Hewan' },
] as const;

export const EMPTY_CMS_ARTICLE_FORM: CmsArticleFormState = {
  id: null,
  slug: '',
  title: '',
  summary: '',
  category: 'Vaksinasi',
  readingMinutes: '5',
  targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
  targetDiscoverLabel: 'Cari Klinik Hewan Terdekat',
  recommendedBusinessType: 'VETERINARY_CLINIC',
  keywordsCsv: '',
  bodyMarkdown:
    '## Ringkasan Utama\nTulis isi panduan di sini.\n- Poin checklist pertama\n- Poin checklist kedua',
  faqText: '',
  authorName: 'Tim Medis Veteriner Pawsnora',
  authorRole: 'Dokter Hewan Mitra',
  authorOrgSlug: '',
  authorBranchCode: '',
  isPublished: true,
};
