'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Clock, Compass, Search, Siren } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { PlatformCmsArticleItem } from '@/components/platform/platform-console.types';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { usePublicCmsArticles } from '@/hooks/use-public-site-config';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PET_CARE_GUIDES } from './guides.constants';
import { type GuidesIndexViewProps, mapCmsArticleToGuide, type PetCareGuide } from './guides.types';
import { PublicNavbar } from './public-navbar';

export function GuidesIndexView({ initialGuides }: GuidesIndexViewProps = {}) {
  const isMobile = useIsMobile();
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const allCmsQuery = usePublicCmsArticles();

  const filterKey = `${selectedCategory}|${debouncedSearch}`;
  const pagination = useServerPagination(6, filterKey);

  const pagedQuery = useQuery({
    queryKey: [
      'public',
      'cms-articles-paged',
      selectedCategory,
      debouncedSearch,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (selectedCategory !== 'Semua') qs.set('category', selectedCategory);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PlatformCmsArticleItem[]>(`/public/cms/articles?${qs.toString()}`);
    },
  });

  const allGuidesForCategories = useMemo<readonly PetCareGuide[]>(() => {
    if (allCmsQuery.data && allCmsQuery.data.length > 0) {
      return allCmsQuery.data.map(mapCmsArticleToGuide);
    }
    if (initialGuides && initialGuides.length > 0) return initialGuides;
    return PET_CARE_GUIDES;
  }, [allCmsQuery.data, initialGuides]);

  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(allGuidesForCategories.map((g) => g.category)))],
    [allGuidesForCategories],
  );

  const rawVisibleGuides = useMemo<PetCareGuide[]>(() => {
    if (pagedQuery.data) {
      return pagedQuery.data.data.map(mapCmsArticleToGuide);
    }
    if (!debouncedSearch.trim() && selectedCategory === 'Semua') {
      return [...allGuidesForCategories.slice(0, pagination.pageSize)];
    }
    return [];
  }, [
    pagedQuery.data,
    debouncedSearch,
    selectedCategory,
    allGuidesForCategories,
    pagination.pageSize,
  ]);

  const visibleGuides = useMobileAccumulatedRows(rawVisibleGuides, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: pagedQuery.isPlaceholderData,
    getKey: (g) => g.slug,
  });

  const meta = pagination.resolveMeta(
    pagedQuery.data?.meta,
    pagedQuery.data ? rawVisibleGuides.length : allGuidesForCategories.length,
  );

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

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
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
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari panduan perawatan…"
                className="pl-9"
              />
            </div>
          </div>
        </section>

        {pagedQuery.isLoading && visibleGuides.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : pagedQuery.isError ? (
          <ErrorState error={pagedQuery.error} onRetry={() => void pagedQuery.refetch()} />
        ) : visibleGuides.length === 0 ? (
          <EmptyState
            framed
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="Panduan tidak ditemukan"
            description="Coba ubah kata kunci pencarian atau pilih kategori lain."
          />
        ) : (
          <div className="space-y-4">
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
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[6, 12, 24]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: visibleGuides.length,
                  isLoadingMore: pagedQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            </div>
          </div>
        )}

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
