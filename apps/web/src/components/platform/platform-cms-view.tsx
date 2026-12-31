'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PlatformCmsArticlesTab } from './platform-cms-articles-tab';
import { PlatformCmsLandingPanel } from './platform-cms-landing-panel';
import { PlatformCmsLegalPanel } from './platform-cms-legal-panel';
import { PlatformCmsPawrentsPanel } from './platform-cms-pawrents-panel';
import { PlatformCmsPlansTab } from './platform-cms-plans-tab';
import { PlatformCmsSettingsTab } from './platform-cms-settings-tab';
import { PLATFORM_CMS_SUBNAV_ITEMS } from './platform-console.constants';
import type { AdminCmsSettingsResponse } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export type PlatformCmsSectionId =
  | 'articles'
  | 'profile'
  | 'landing'
  | 'pawrents'
  | 'faqs'
  | 'legal'
  | 'payments'
  | 'plans'
  | 'site';

type NormalizedPlatformCmsSection = Exclude<PlatformCmsSectionId, 'site'>;

const CMS_SECTION_HEADER: Record<
  NormalizedPlatformCmsSection,
  { title: string; description: string }
> = {
  articles: {
    title: 'Artikel Panduan (/guides)',
    description:
      'Kelola artikel edukasi SEO, panduan kesehatan hewan, gambar sampul, dan atribusi dokter mitra secara dinamis.',
  },
  profile: {
    title: 'Hero, Profil & Pengumuman',
    description:
      'Atur Banner Pengumuman Global (Web & Mobile), Hero Beranda, profil merek, kontak dukungan, dan halaman Tentang.',
  },
  landing: {
    title: 'Konten Beranda B2B (/)',
    description:
      'Kelola 6 Tab Modul Showcase, 12 Kartu Keunggulan, Kartu Kepercayaan, Langkah Onboarding, dan Banner CTA Bawah.',
  },
  pawrents: {
    title: 'Pawrents & Mobile App (/app)',
    description:
      'Atur konten pemilik hewan di Beranda, fitur & langkah halaman /app, banner aplikasi mobile, dan info hapus akun UU PDP.',
  },
  faqs: {
    title: 'FAQ & Pusat Bantuan',
    description:
      'Kelola daftar pertanyaan umum (FAQ) beranda serta panduan Pusat Bantuan untuk bisnis dan pemilik hewan.',
  },
  legal: {
    title: 'Dokumen Legal (UU PDP)',
    description:
      'Kelola naskah resmi Kebijakan Privasi (/privacy) dan Syarat & Ketentuan (/terms) yang tersinkron ke Web dan Mobile.',
  },
  payments: {
    title: 'Channel Pembayaran CoolPay',
    description:
      'Aktifkan atau nonaktifkan metode pembayaran CoolPay yang tampil pada Checkout SaaS dan Beranda.',
  },
  plans: {
    title: 'Harga, Kuota & Fitur Paket',
    description:
      'Atur harga bulanan/tahunan, batas cabang & staf (sinkron otomatis ke organisasi aktif), serta daftar fitur kartu paket.',
  },
};

export function PlatformCmsView({ section = 'articles' }: { section?: PlatformCmsSectionId }) {
  const normalizedSection: NormalizedPlatformCmsSection =
    section === 'site' ? 'profile' : section;
  const header = CMS_SECTION_HEADER[normalizedSection];

  const settingsQuery = useQuery({
    queryKey: ['platform', 'cms', 'settings'],
    queryFn: async () =>
      (await apiRequest<AdminCmsSettingsResponse>('/platform/cms/settings')).data,
    retry: false,
  });

  return (
    <PlatformShell
      title={header.title}
      description={header.description}
      mfaBlocked={isMfaRequiredError(settingsQuery.error)}
    >
      {/* Sticky Horizontal Mobile Sub-Nav Bar CMS */}
      <nav
        aria-label="Navigasi bagian CMS"
        className="sticky top-14 z-10 -mx-3.5 border-y border-line/80 bg-paper/95 px-3.5 py-2 backdrop-blur-md sm:-mx-7 sm:px-7 lg:hidden"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {PLATFORM_CMS_SUBNAV_ITEMS.map((item) => {
            const active = normalizedSection === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'touch-press shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white shadow-xs'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {normalizedSection === 'articles' && <PlatformCmsArticlesTab />}

      {normalizedSection !== 'articles' &&
        (settingsQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : settingsQuery.isError && !isMfaRequiredError(settingsQuery.error) ? (
          <ErrorState error={settingsQuery.error} onRetry={() => void settingsQuery.refetch()} />
        ) : settingsQuery.data ? (
          normalizedSection === 'profile' ? (
            <PlatformCmsSettingsTab settings={settingsQuery.data} mode="profile" />
          ) : normalizedSection === 'landing' ? (
            <PlatformCmsLandingPanel settings={settingsQuery.data} />
          ) : normalizedSection === 'pawrents' ? (
            <PlatformCmsPawrentsPanel settings={settingsQuery.data} />
          ) : normalizedSection === 'faqs' ? (
            <PlatformCmsSettingsTab settings={settingsQuery.data} mode="faqs" />
          ) : normalizedSection === 'legal' ? (
            <PlatformCmsLegalPanel settings={settingsQuery.data} />
          ) : normalizedSection === 'payments' ? (
            <PlatformCmsPlansTab settings={settingsQuery.data} mode="payments" />
          ) : (
            <PlatformCmsPlansTab settings={settingsQuery.data} mode="plans" />
          )
        ) : null)}
    </PlatformShell>
  );
}
