'use client';

import { ArrowRight, HeartHandshake, MessagesSquare, ShoppingBag, Siren } from 'lucide-react';
import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';
import { PublicNavbar } from './public-navbar';

export function PetParentAppLandingView() {
  const siteConfig = usePublicSiteConfig();
  const pawrent = siteConfig.data?.pawrent_app_content;
  const features = pawrent?.app_features ?? [];
  const steps = pawrent?.app_steps ?? [];

  const heroBadge =
    pawrent?.app_hero_badge?.trim() || '100% Gratis untuk Pemilik Hewan di Indonesia';
  const heroHeadline =
    pawrent?.app_hero_headline?.trim() ||
    'Portal & Aplikasi Pemilik Anabul — Semua Kebutuhan Perawatan dalam Genggaman.';
  const heroDescription =
    pawrent?.app_hero_description?.trim() ||
    'Cari klinik hewan & petshop terdekat, booking online 24/7, belanja pakan dengan kurir, pantau buku vaksin digital, foto harian pet hotel, berbagi momen di Komunitas Anabul, hingga chat langsung dengan cabang.';

  const rawFeaturesTitle = pawrent?.app_features_title?.trim() || 'Fitur Utama untuk Pemilik Anabul';
  const featuresHeading =
    features.length > 0 && !/^\d+\s/.test(rawFeaturesTitle)
      ? `${features.length} ${rawFeaturesTitle}`
      : rawFeaturesTitle;
  const stepsTitle = pawrent?.app_steps_title?.trim() || 'Mulai dalam 3 Langkah Singkat';

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="flex-1">
        <section className="bg-ruled bg-forest-950 text-paper">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="max-w-6xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/10 px-3 py-1 text-xs font-semibold text-forest-200">
                <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{heroBadge}</span>
              </div>
              <h1 className="mt-4 font-display text-3xl leading-tight text-paper sm:text-5xl">
                {heroHeadline}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-paper/75">{heroDescription}</p>
              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <Link
                  href="/auth/register?type=pet_parent"
                  className="touch-press inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-500 px-5 text-sm font-semibold text-white hover:bg-forest-600"
                >
                  <span>Daftar Akun Gratis</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  href="/discover"
                  className="touch-press inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-paper/20 bg-paper/10 px-4 text-sm font-medium text-paper hover:bg-paper/15"
                >
                  Cari Petshop &amp; Klinik
                </Link>
                <Link
                  href="/discover/products"
                  className="touch-press inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-paper/20 bg-paper/10 px-4 text-sm font-medium text-paper hover:bg-paper/15"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Belanja Produk</span>
                </Link>
                <Link
                  href="/community"
                  className="touch-press inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-300/40 bg-forest-800/70 px-4 text-sm font-medium text-paper hover:bg-forest-700/80"
                >
                  <MessagesSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Buka Komunitas</span>
                </Link>
                <Link
                  href="/emergency"
                  className="touch-press inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-danger-500/60 bg-danger-600/25 px-4 text-sm font-semibold text-paper hover:bg-danger-600/40"
                >
                  <Siren className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>IGD Hewan 24 Jam</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {(siteConfig.isLoading || features.length > 0) && (
          <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="font-display text-2xl text-ink sm:text-3xl">{featuresHeading}</h2>
            {siteConfig.isLoading && features.length === 0 ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-44 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {features.map((feat, idx) => {
                  const Icon = resolveCmsIcon(feat.icon_key);
                  return (
                    <div
                      key={feat.id || `${feat.title}-${idx}`}
                      className="rounded-xl border border-line bg-white p-5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        {feat.badge && <Badge tone="forest">{feat.badge}</Badge>}
                      </div>
                      <h3 className="mt-3.5 text-sm font-semibold text-ink">{feat.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                        {feat.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(siteConfig.isLoading || steps.length > 0) && (
          <section className="border-t border-line bg-white">
            <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
              <h2 className="font-display text-2xl text-ink sm:text-3xl">{stepsTitle}</h2>
              {siteConfig.isLoading && steps.length === 0 ? (
                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-40 w-full rounded-xl" />
                  ))}
                </div>
              ) : (
                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {steps.map((step, idx) => {
                    const Icon = resolveCmsIcon(step.icon_key);
                    return (
                      <div
                        key={`${step.step}-${idx}`}
                        className="rounded-xl border border-line bg-paper/40 p-5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="font-mono text-xs font-semibold text-ink-mute">
                            {step.step}
                          </span>
                        </div>
                        <h3 className="mt-4 text-base font-semibold text-ink">{step.title}</h3>
                        <p className="mt-1.5 text-sm text-ink-soft">{step.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}
