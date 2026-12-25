'use client';

import { ArrowRight, BookOpen, Clock } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { PET_CARE_GUIDES } from '@/components/public/guides.constants';
import { mapCmsArticleToGuide, type PetCareGuide } from '@/components/public/guides.types';
import { Badge } from '@/components/ui/panel';
import { usePublicCmsArticles } from '@/hooks/use-public-site-config';

export function HomeGuidesPreviewSection() {
  const cmsQuery = usePublicCmsArticles();
  const featuredGuides = useMemo<readonly PetCareGuide[]>(() => {
    if (cmsQuery.data && cmsQuery.data.length > 0) {
      return cmsQuery.data.slice(0, 3).map(mapCmsArticleToGuide);
    }
    return PET_CARE_GUIDES.slice(0, 3);
  }, [cmsQuery.data]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Panduan Kesehatan &amp; Perawatan Anabul
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Artikel terkurasi untuk pemilik kucing &amp; anjing
          </h2>
        </div>
        <Link
          href="/guides"
          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
        >
          <span>Lihat Semua Panduan</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {featuredGuides.map((guide) => (
          <article
            key={guide.slug}
            className="flex flex-col justify-between rounded-xl border border-line bg-white p-5 transition-all hover:border-forest-600/60 hover:shadow-xs"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="forest">{guide.category}</Badge>
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-mute">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {guide.readingMinutes} mnt baca
                </span>
              </div>
              <h3 className="mt-3 font-display text-lg font-medium leading-snug text-ink">
                <Link
                  href={`/guides/${guide.slug}`}
                  className="hover:text-forest-700 hover:underline"
                >
                  {guide.title}
                </Link>
              </h3>
              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink-soft">
                {guide.summary}
              </p>
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
              >
                <span>Baca panduan lengkap</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
