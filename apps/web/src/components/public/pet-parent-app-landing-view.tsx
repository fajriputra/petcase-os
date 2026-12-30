'use client';

import { ArrowRight, HeartHandshake, MessagesSquare, ShoppingBag, Siren } from 'lucide-react';
import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { Badge } from '@/components/ui/panel';
import { APP_PAWRENT_FEATURES, APP_PAWRENT_STEPS } from './public-pages.constants';
import { PublicNavbar } from './public-navbar';

export function PetParentAppLandingView() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="flex-1">
        <section className="bg-ruled bg-forest-950 text-paper">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="max-w-6xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/10 px-3 py-1 text-xs font-semibold text-forest-200">
                <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                <span>100% Gratis untuk Pemilik Hewan di Indonesia</span>
              </div>
              <h1 className="mt-4 font-display text-3xl leading-tight text-paper sm:text-5xl">
                Portal & Aplikasi Pemilik Anabul — Semua Kebutuhan Perawatan dalam Genggaman.
              </h1>
              <p className="mt-4 text-base leading-relaxed text-paper/75">
                Cari klinik hewan &amp; petshop terdekat, booking online 24/7, belanja pakan dengan
                kurir, pantau buku vaksin digital, foto harian pet hotel, berbagi momen di Komunitas
                Anabul, hingga chat langsung dengan cabang.
              </p>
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

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="font-display text-2xl text-ink sm:text-3xl">
            {APP_PAWRENT_FEATURES.length} Fitur Utama untuk Pemilik Anabul
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {APP_PAWRENT_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="rounded-xl border border-line bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <Badge tone="forest">{feat.badge}</Badge>
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-ink">{feat.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="font-display text-2xl text-ink sm:text-3xl">
              Mulai dalam 3 Langkah Singkat
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {APP_PAWRENT_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.step} className="rounded-xl border border-line bg-paper/40 p-5">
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
          </div>
        </section>
      </main>
      <HomeFooter />
    </div>
  );
}
