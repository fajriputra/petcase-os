'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import Link from 'next/link';
import { PublicBranchCard } from '@/components/public/public-branch-card';
import { PublicLocationPill } from '@/components/public/public-location-pill';
import type {
  DiscoverCityCountItem,
  PublicDirectoryBranch,
} from '@/components/public/public.types';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { POPULAR_INDONESIAN_CITIES, slugifyCity } from '@/lib/seo';
import {
  type GeoCoords,
  type LocationSource,
  usePublicPreferencesStore,
} from '@/stores/public-preferences.store';
import { HOME_QUICK_FILTERS } from './home.constants';

export function HomeFeaturedDirectory({
  coords,
  locationLabel = null,
  locationSource = null,
  locationAccuracyM = null,
  locating = false,
  onRequestGps,
  onSelectManual,
  onClearGps,
}: {
  coords: GeoCoords | null;
  locationLabel?: string | null;
  locationSource?: LocationSource;
  locationAccuracyM?: number | null;
  locating?: boolean;
  onRequestGps: () => void;
  onSelectManual?: (coords: GeoCoords, label: string) => void;
  onClearGps?: () => void;
}) {
  const activeFilter = usePublicPreferencesStore((s) => s.homeQuickFilter);
  const setActiveFilter = usePublicPreferencesStore((s) => s.setHomeQuickFilter);

  const query = useQuery({
    queryKey: ['public', 'home-featured', activeFilter, coords],
    staleTime: 10_000,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (activeFilter === 'emergency') qs.set('emergency_only', 'true');
      if (activeFilter === 'ecommerce') qs.set('ecommerce_only', 'true');
      if (activeFilter === 'clinic') qs.set('business_type', 'VETERINARY_CLINIC');
      if (activeFilter === 'petshop') qs.set('business_type', 'PETSHOP');
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      return (await apiRequest<PublicDirectoryBranch[]>(`/public/discover?${qs.toString()}`)).data;
    },
  });

  const regionsQuery = useQuery({
    queryKey: ['public', 'regions', 'home-cities'],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () =>
      (await apiRequest<{ city_counts?: DiscoverCityCountItem[] }>('/public/regions')).data,
  });

  const branches = (query.data ?? []).slice(0, 6);
  const activeCityItems =
    regionsQuery.data?.city_counts && regionsQuery.data.city_counts.length > 0
      ? regionsQuery.data.city_counts.slice(0, 12).map((item) => ({
          city: item.city,
          slug: item.slug || slugifyCity(item.city),
          count: item.count,
        }))
      : POPULAR_INDONESIAN_CITIES.slice(0, 12).map((cityName) => ({
          city: cityName,
          slug: slugifyCity(cityName),
          count: null as number | null,
        }));

  return (
    <section id="mitra-terdekat" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Mitra Terverifikasi di Pawsnora
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Klinik hewan, petshop & grooming siap melayani
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Buka etalase cabang untuk melihat jam operasional, katalog belanja online, booking
            jadwal 24/7, dan ulasan pelanggan.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <PublicLocationPill
            coords={coords}
            locationLabel={locationLabel}
            locationSource={locationSource}
            locationAccuracyM={locationAccuracyM}
            locating={locating}
            onRequestGps={onRequestGps}
            onSelectManual={(nextCoords, label) => onSelectManual?.(nextCoords, label)}
            onClear={() => onClearGps?.()}
          />
          <Link
            href="/discover"
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Filter Cepat */}
      <div className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto pb-1">
        {HOME_QUICK_FILTERS.map((f) => {
          const active = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={cn(
                'touch-press shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200',
                active
                  ? 'border-forest-700 bg-forest-700 text-white shadow-xs'
                  : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {query.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : branches.length === 0 ? (
          <EmptyState
            framed
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada mitra pada kategori ini"
            description="Coba pilih kategori lain atau buka halaman direktori lengkap untuk mencari di semua kota."
            action={
              <Link
                href="/discover"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
              >
                <span>Buka Direktori Lengkap</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
        ) : (
          <div key={activeFilter} className="grid animate-fade-up gap-4 md:grid-cols-2">
            {branches.map((branch) => (
              <PublicBranchCard
                key={branch.id}
                branch={branch}
                highlightEmergency={activeFilter === 'emergency'}
              />
            ))}
          </div>
        )}
      </div>

      {/* Pintasan Direktori Kota Populer Indonesia (Navigasi Cepat + SEO Internal Link) */}
      <div className="mt-7 rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <MapPin className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
            Jelajahi klinik hewan, petshop &amp; grooming berdasarkan kota
          </p>
          <Link href="/discover" className="text-xs font-medium text-forest-700 hover:underline">
            Semua wilayah Indonesia →
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {activeCityItems.map((item) => (
            <Link
              key={item.slug}
              href={`/discover/${item.slug}`}
              className="touch-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper/50 px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:bg-white hover:text-ink"
            >
              <span>{item.city}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-forest-800">
                  {item.count}
                </span>
              )}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
