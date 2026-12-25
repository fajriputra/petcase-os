import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { DiscoverActiveCitiesSectionProps } from './public.types';

export function DiscoverActiveCitiesSection({
  cities,
  activeCitySlug,
  activeCategorySlug,
}: DiscoverActiveCitiesSectionProps) {
  if (cities.length === 0) return null;

  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <MapPin className="h-4 w-4 text-forest-700" aria-hidden="true" />
        <h2>Jelajahi Klinik Hewan &amp; Petshop per Kota Aktif</h2>
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        Menampilkan kota yang memiliki mitra cabang aktif di direktori Pawsnora beserta jumlah
        cabangnya.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {cities.map((entry) => {
          const href = activeCategorySlug
            ? `/discover/${entry.slug}/${activeCategorySlug}`
            : `/discover/${entry.slug}`;
          const isCurrent = activeCitySlug === entry.slug;
          return (
            <Link
              key={entry.slug}
              href={href}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                isCurrent
                  ? 'border-forest-700 bg-forest-50 text-forest-800'
                  : 'border-line bg-paper/50 text-ink-soft hover:border-forest-600 hover:bg-white hover:text-ink',
              )}
            >
              <span>{entry.city}</span>
              <span className="rounded-full bg-forest-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-forest-800">
                {entry.count}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
