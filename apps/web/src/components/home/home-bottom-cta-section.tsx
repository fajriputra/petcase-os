'use client';

import { ArrowRight, Compass, HeartHandshake } from 'lucide-react';
import Link from 'next/link';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';

export function HomeBottomCtaSection() {
  const siteConfig = usePublicSiteConfig();
  const landing = siteConfig.data?.home_landing_sections;

  const eyebrow = landing?.bottom_cta_eyebrow?.trim() || 'Mulai Bersama Pawsnora';
  const headline =
    landing?.bottom_cta_headline?.trim() ||
    'Bangun standar pelayanan hewan yang modern, tertib, dan terukur dari hari pertama';
  const description =
    landing?.bottom_cta_description?.trim() ||
    'Daftar sebagai Pemilik Bisnis untuk mulai mengelola toko/klinik, atau jelajahi direktori mitra & Portal Anabul secara gratis.';

  return (
    <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 sm:pb-12">
      <div className="bg-ruled overflow-hidden rounded-2xl bg-forest-950 p-5 text-paper sm:p-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-50">{eyebrow}</p>
            <h2 className="mt-2 font-display text-2xl leading-snug text-paper sm:text-3xl">
              {headline}
            </h2>
            <p className="mt-2 text-sm text-paper/75">{description}</p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap">
            <Link
              href="/auth/register?type=business"
              className="touch-press inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-forest-600"
            >
              <span>Daftar Bisnis Gratis</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/discover"
              className="touch-press inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-paper/20 bg-paper/10 px-4 text-sm font-medium text-paper hover:bg-paper/15"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Cari Petshop Terdekat</span>
            </Link>
            <Link
              href="/auth/register?type=pet_parent"
              className="touch-press inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-paper/15 px-4 text-sm font-medium text-forest-200 hover:border-paper/35 hover:text-white"
            >
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
              <span>Portal Anabul</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
