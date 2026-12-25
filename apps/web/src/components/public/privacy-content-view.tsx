'use client';

import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { PRIVACY_POLICY_SECTIONS, PRIVACY_POLICY_UPDATED_LABEL } from './legal-pages.constants';
import { PublicNavbar } from './public-navbar';

export function PrivacyContentView() {
  const siteConfig = usePublicSiteConfig();
  const supportEmail = siteConfig.data?.site_profile?.support_email ?? 'hellopawsnora@gmail.com';
  const supportHours =
    siteConfig.data?.site_profile?.support_hours ?? 'Senin–Sabtu, 08.00–20.00 WIB';

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <article className="space-y-6 rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-9">
          <header className="border-b border-line pb-5">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              Kepatuhan UU No. 27 Tahun 2022 (UU PDP)
            </p>
            <h1 className="mt-1.5 font-display text-2xl text-ink sm:text-3xl">
              Kebijakan Privasi Pawsnora
            </h1>
            <p className="mt-1 text-xs text-ink-mute">{PRIVACY_POLICY_UPDATED_LABEL}</p>
          </header>

          {PRIVACY_POLICY_SECTIONS.map((section) => (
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
              {section.id === 'hak-subjek' && (
                <p>
                  Ajukan penghapusan akun secara mandiri melalui{' '}
                  <Link
                    href="/account-deletion"
                    className="font-medium text-forest-700 underline underline-offset-2 hover:text-forest-900"
                  >
                    halaman Penghapusan Akun Mandiri
                  </Link>
                  .
                </p>
              )}
            </section>
          ))}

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
              ({supportHours}). Baca juga{' '}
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
