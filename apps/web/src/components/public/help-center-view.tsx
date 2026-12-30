'use client';

import { Clock, Mail, MessageSquare, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { resolveAdminWhatsappDigits } from '@/components/shared/whatsapp-floating-button.utils';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { HELP_BUSINESS_GUIDES, HELP_PAWRENT_GUIDES } from './public-pages.constants';
import { PublicNavbar } from './public-navbar';

export function HelpCenterView() {
  const siteConfig = usePublicSiteConfig();
  const profile = siteConfig.data?.site_profile;
  const help = siteConfig.data?.help_guides;
  const verifiedSupportWhatsapp = resolveAdminWhatsappDigits(null, profile?.support_whatsapp)
    ? profile?.support_whatsapp?.trim()
    : null;

  const businessGuides =
    help?.business_guides && help.business_guides.length > 0
      ? help.business_guides
      : HELP_BUSINESS_GUIDES;
  const pawrentGuides =
    help?.pawrent_guides && help.pawrent_guides.length > 0
      ? help.pawrent_guides
      : HELP_PAWRENT_GUIDES;

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-line bg-white p-7">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Pusat Bantuan &amp; Dukungan
          </p>
          <h1 className="mt-1.5 font-display text-3xl text-ink">
            {help?.headline ?? 'Kami Siap Membantu Tim Bisnis & Pemilik Anabul'}
          </h1>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <MessageSquare className="h-5 w-5 text-forest-700" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-ink">
                WhatsApp Operasional
                {verifiedSupportWhatsapp ? ` · ${verifiedSupportWhatsapp}` : ''}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                {profile?.whatsapp_sla_label ?? 'Estimasi balas ±15 menit pada jam kerja'}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <Mail className="h-5 w-5 text-forest-700" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-ink">
                {profile?.support_email ?? 'hellopawsnora@gmail.com'}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Bantuan teknis, billing &amp; kepatuhan data
              </p>
            </div>
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <Clock className="h-5 w-5 text-forest-700" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-ink">
                {profile?.support_hours ?? 'Senin–Sabtu, 08.00–20.00 WIB'}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">Dukungan seluruh zona waktu Indonesia</p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-line bg-white p-6">
            <h2 className="font-display text-xl text-ink">Panduan Pemilik Bisnis</h2>
            <div className="mt-4 space-y-4">
              {businessGuides.map((g) => (
                <div key={g.title} className="rounded-xl border border-line bg-paper/35 p-4">
                  <p className="text-sm font-semibold text-ink">{g.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{g.detail}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-6">
            <h2 className="font-display text-xl text-ink">Panduan Pemilik Hewan</h2>
            <div className="mt-4 space-y-4">
              {pawrentGuides.map((g) => (
                <div key={g.title} className="rounded-xl border border-line bg-paper/35 p-4">
                  <p className="text-sm font-semibold text-ink">{g.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{g.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest-700/20 bg-forest-50/55 p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-forest-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">
                Butuh menghapus akun atau data pribadi?
              </p>
              <p className="text-xs text-ink-soft">
                Sesuai UU PDP, Anda dapat mengajukan penghapusan akun mandiri kapan saja.
              </p>
            </div>
          </div>
          <Link
            href="/account-deletion"
            className="touch-press inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
          >
            Hapus Akun &amp; Data
          </Link>
        </div>
      </main>
      <HomeFooter />
    </div>
  );
}
