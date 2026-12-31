'use client';

import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { PublicNavbar } from './public-navbar';

export function AboutPetCareView() {
  const siteConfig = usePublicSiteConfig();
  const about = siteConfig.data?.about_content;

  const leadHtml = about?.lead_rich?.html?.trim() ?? '';
  const b2bHtml = about?.b2b_description_rich?.html?.trim() ?? '';
  const b2cHtml = about?.b2c_description_rich?.html?.trim() ?? '';

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-12 sm:px-6">
        <article className="rounded-2xl border border-line bg-white p-7 sm:p-9">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            {about?.eyebrow ?? 'Tentang Pawsnora'}
          </p>
          <h1 className="mt-2 font-display text-3xl text-ink">
            {about?.headline ??
              'Infrastruktur Digital Terpadu untuk Ekosistem Perawatan Hewan Indonesia'}
          </h1>
          {leadHtml ? (
            <RichTextRenderer
              html={leadHtml}
              className="mt-4 !text-sm !leading-relaxed !text-ink-soft [&>*+*]:!mt-2.5"
            />
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              {about?.lead ??
                'Pawsnora dibangun untuk menjembatani dua sisi utama industri pet care di Indonesia: pelaku usaha (petshop, salon grooming, pet hotel, praktik dokter hewan, klinik hewan, hingga rumah sakit hewan multi-cabang) dan jutaan pemilik hewan yang membutuhkan akses layanan terpercaya secara cepat.'}
            </p>
          )}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <h2 className="text-sm font-semibold text-ink">
                {about?.b2b_title ?? 'Untuk Mitra Bisnis (B2B)'}
              </h2>
              {b2bHtml ? (
                <RichTextRenderer
                  html={b2bHtml}
                  className="mt-1.5 !text-xs !leading-relaxed !text-ink-soft [&>*+*]:!mt-2"
                />
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                  {about?.b2b_description ??
                    'Arsitektur modular multi-tenant dengan isolasi data hingga lapisan database, buku besar inventaris anti-negatif, rekam medis SOAP terkunci, serta akuntansi buku besar double-entry.'}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <h2 className="text-sm font-semibold text-ink">
                {about?.b2c_title ?? 'Untuk Pemilik Hewan (B2C)'}
              </h2>
              {b2cHtml ? (
                <RichTextRenderer
                  html={b2cHtml}
                  className="mt-1.5 !text-xs !leading-relaxed !text-ink-soft [&>*+*]:!mt-2"
                />
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                  {about?.b2c_description ??
                    'Direktori berbasis lokasi GPS, pencari klinik darurat IGD 24 jam, belanja toko online cabang dengan kurir, buku vaksin digital, foto harian pet hotel, Komunitas Anabul, panduan terkurasi, dan chat cabang gratis selamanya.'}
                </p>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/auth/register"
              className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              Mulai Uji Coba Gratis
            </Link>
            <Link
              href="/discover"
              className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
            >
              Jelajahi Direktori Mitra
            </Link>
          </div>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
