'use client';

import { ArrowRight, BookOpen, Clock, Compass, Siren } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/panel';
import { usePublicCmsArticles } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import { PET_CARE_GUIDES } from './guides.constants';
import { type GuidesIndexViewProps, mapCmsArticleToGuide, type PetCareGuide } from './guides.types';
import { PublicNavbar } from './public-navbar';

export function GuidesIndexView({ initialGuides }: GuidesIndexViewProps = {}) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const cmsQuery = usePublicCmsArticles();

  const guides = useMemo<readonly PetCareGuide[]>(() => {
    if (cmsQuery.data && cmsQuery.data.length > 0) {
      return cmsQuery.data.map(mapCmsArticleToGuide);
    }
    if (initialGuides && initialGuides.length > 0) return initialGuides;
    return PET_CARE_GUIDES;
  }, [cmsQuery.data, initialGuides]);

  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(guides.map((g) => g.category)))],
    [guides],
  );

  const visibleGuides =
    selectedCategory === 'Semua' ? guides : guides.filter((g) => g.category === selectedCategory);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-8">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Portal Panduan Kesehatan &amp; Perawatan Anabul
          </p>
          <h1 className="mt-2 font-display text-3xl tracking-tight text-ink sm:text-4xl">
            Panduan praktis merawat kucing &amp; anjing di Indonesia
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Disusun bersama jaringan mitra klinik hewan &amp; praktisi pet care Pawsnora. Dilengkapi
            checklist jadwal vaksin, tanda bahaya IGD 24 jam, tips grooming, pet hotel &amp; nutrisi
            harian.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                  selectedCategory === cat
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleGuides.map((guide) => (
            <article
              key={guide.slug}
              className="flex flex-col justify-between rounded-2xl border border-line bg-white p-6 transition-all hover:border-forest-600/60 hover:shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                    {guide.category}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {guide.readingMinutes} menit baca
                  </span>
                </div>
                <h2 className="mt-3.5 font-display text-xl font-medium leading-snug text-ink">
                  <Link
                    href={`/guides/${guide.slug}`}
                    className="hover:text-forest-700 hover:underline"
                  >
                    {guide.title}
                  </Link>
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{guide.summary}</p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                <span className="text-[11px] text-ink-mute">Diperbarui {guide.updatedAt}</span>
                <Link
                  href={`/guides/${guide.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                >
                  <span>Baca Panduan</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-forest-200 bg-forest-50/70 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-forest-900">
              <Compass className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <span>Butuh layanan langsung untuk anabul Anda?</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
              Temukan klinik dokter hewan, salon grooming, pet hotel &amp; toko pakan terdekat
              lengkap dengan ulasan terverifikasi dan booking online 24/7.
            </p>
            <Link
              href="/discover"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
            >
              <span>Buka Direktori Lokasi</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-2xl border border-danger-500/30 bg-danger-50/50 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger-800">
              <Siren className="h-4 w-4 text-danger-600" aria-hidden="true" />
              <span>Kondisi darurat medis saat ini?</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
              Akses daftar klinik dan rumah sakit hewan siaga IGD 24 jam terdekat dengan tombol
              telepon &amp; rute Google Maps cepat.
            </p>
            <Link
              href="/emergency"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-600 px-4 text-xs font-medium text-white hover:bg-danger-700"
            >
              <span>Cari IGD 24 Jam Terdekat</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
