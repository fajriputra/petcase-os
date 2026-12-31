'use client';

import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { Skeleton } from '@/components/ui/feedback';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { PublicNavbar } from './public-navbar';

export function PrivacyContentView() {
  const siteConfig = usePublicSiteConfig();
  const supportEmail = siteConfig.data?.site_profile?.support_email ?? 'hellopawsnora@gmail.com';
  const supportHours =
    siteConfig.data?.site_profile?.support_hours ?? 'Senin–Sabtu, 08.00–20.00 WIB';
  const doc = siteConfig.data?.legal_documents?.privacy;
  const contentHtml = doc?.content_rich?.html?.trim() ?? '';

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <article className="space-y-6 rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-9">
          <header className="border-b border-line pb-5">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              {doc?.eyebrow?.trim() || 'Kepatuhan UU No. 27 Tahun 2022 (UU PDP)'}
            </p>
            <h1 className="mt-1.5 font-display text-2xl text-ink sm:text-3xl">
              {doc?.title?.trim() || 'Kebijakan Privasi Pawsnora'}
            </h1>
            {doc?.updated_label?.trim() && (
              <p className="mt-1 text-xs text-ink-mute">{doc.updated_label.trim()}</p>
            )}
          </header>

          {siteConfig.isLoading && !contentHtml ? (
            <div className="space-y-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-6 w-3/5" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : contentHtml ? (
            <RichTextRenderer html={contentHtml} />
          ) : (
            <p className="text-sm text-ink-soft">
              Dokumen Kebijakan Privasi sedang dimuat. Silakan muat ulang halaman atau hubungi tim
              dukungan kami di bawah ini.
            </p>
          )}

          <div className="rounded-xl border border-forest-200 bg-forest-50/55 p-4 text-sm text-ink-soft">
            <p className="font-semibold text-forest-900">Kontak Privasi &amp; Pelindungan Data</p>
            <p className="mt-1">
              Untuk pertanyaan privasi, permintaan akses/koreksi data, atau pelaporan insiden
              keamanan, hubungi tim privasi Pawsnora melalui email{' '}
              <a
                href={`mailto:${supportEmail}`}
                className="font-mono font-medium text-forest-800 underline underline-offset-2"
              >
                {supportEmail}
              </a>{' '}
              ({supportHours}). Anda juga dapat mengajukan penghapusan akun mandiri melalui{' '}
              <Link
                href="/account-deletion"
                className="font-medium text-forest-800 underline underline-offset-2"
              >
                halaman Penghapusan Akun &amp; Data
              </Link>{' '}
              atau membaca{' '}
              <Link
                href="/terms"
                className="font-medium text-forest-800 underline underline-offset-2"
              >
                Syarat &amp; Ketentuan Layanan
              </Link>
              .
            </p>
          </div>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
