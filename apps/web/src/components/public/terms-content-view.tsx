'use client';

import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import {
  TERMS_OF_SERVICE_SECTIONS,
  TERMS_OF_SERVICE_UPDATED_LABEL,
} from './legal-pages.constants';
import { PublicNavbar } from './public-navbar';

export function TermsContentView() {
  const siteConfig = usePublicSiteConfig();
  const supportEmail = siteConfig.data?.site_profile?.support_email ?? 'hellopawsnora@gmail.com';

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <article className="space-y-6 rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-9">
          <header className="border-b border-line pb-5">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              Dokumen Legal &amp; Perjanjian Layanan
            </p>
            <h1 className="mt-1.5 font-display text-2xl text-ink sm:text-3xl">
              Syarat &amp; Ketentuan Layanan Pawsnora
            </h1>
            <p className="mt-1 text-xs text-ink-mute">{TERMS_OF_SERVICE_UPDATED_LABEL}</p>
          </header>

          {TERMS_OF_SERVICE_SECTIONS.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="space-y-2.5 text-sm leading-relaxed text-ink-soft"
            >
              <h2 className="text-base font-semibold text-ink">{section.title}</h2>
              {section.paragraphs.map((text, idx) => (
                <p key={`${section.id}-p-${idx}`}>{text}</p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc space-y-1.5 pl-5">
                  {section.bullets.map((item, idx) => (
                    <li key={`${section.id}-b-${idx}`}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <div className="rounded-xl border border-line bg-paper/60 p-4 text-sm text-ink-soft">
            <p className="font-semibold text-ink">Pertanyaan Terkait Ketentuan &amp; Kemitraan</p>
            <p className="mt-1">
              Informasi lengkap tentang perlindungan data pribadi diatur pada{' '}
              <Link
                href="/privacy"
                className="font-medium text-forest-700 underline underline-offset-2 hover:text-forest-900"
              >
                Kebijakan Privasi Pawsnora
              </Link>
              . Bila membutuhkan klarifikasi ketentuan layanan atau dokumen kemitraan, hubungi{' '}
              <a
                href={`mailto:${supportEmail}`}
                className="font-mono font-medium text-forest-700 underline underline-offset-2"
              >
                {supportEmail}
              </a>
              .
            </p>
          </div>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
