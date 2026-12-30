'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PlatformCmsArticlesTab } from './platform-cms-articles-tab';
import { PlatformCmsPlansTab } from './platform-cms-plans-tab';
import { PlatformCmsSettingsTab } from './platform-cms-settings-tab';
import { PLATFORM_CMS_SUBNAV_ITEMS } from './platform-console.constants';
import type { AdminCmsSettingsResponse } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export type PlatformCmsSectionId = 'articles' | 'profile' | 'faqs' | 'payments' | 'plans' | 'site';

type NormalizedPlatformCmsSection = 'articles' | 'profile' | 'faqs' | 'payments' | 'plans';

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
    title: 'Profil, Tentang & Hero Beranda',
    description:
      'Ubah konten Hero Beranda, identitas merek, kontak dukungan, dan narasi halaman Tentang tanpa deploy ulang.',
  },
  faqs: {
    title: 'FAQ & Panduan Bantuan',
    description:
      'Kelola daftar pertanyaan umum (FAQ) beranda serta panduan Pusat Bantuan untuk bisnis dan pemilik hewan.',
  },
  payments: {
    title: 'Channel Pembayaran Midtrans',
    description:
      'Aktifkan atau nonaktifkan metode pembayaran Midtrans yang tampil pada Checkout SaaS dan Beranda.',
  },
  plans: {
    title: 'Harga & Kuota Paket',
    description:
      'Atur nama, harga bulanan/tahunan, deskripsi, serta batas cabang & staf dengan sinkronisasi otomatis ke organisasi aktif.',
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
          ) : normalizedSection === 'faqs' ? (
            <PlatformCmsSettingsTab settings={settingsQuery.data} mode="faqs" />
          ) : normalizedSection === 'payments' ? (
            <PlatformCmsPlansTab settings={settingsQuery.data} mode="payments" />
          ) : (
            <PlatformCmsPlansTab settings={settingsQuery.data} mode="plans" />
          )
        ) : null)}
    </PlatformShell>
  );
}
