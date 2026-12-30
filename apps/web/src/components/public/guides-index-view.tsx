'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  Heart,
  PenSquare,
  RotateCcw,
  Search,
  Siren,
  SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { usePublicCmsArticles } from '@/hooks/use-public-site-config';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { GuideAuthorAttribution } from './guide-author-attribution';
import {
  getSpeciesLabel,
  GUIDE_AUTHOR_TYPE_FILTERS,
  GUIDE_SORT_OPTIONS,
  GUIDE_SPECIES_OPTIONS,
  PET_CARE_GUIDES,
  resolveSafeGuideUrl,
} from './guides.constants';
import {
  type GuideAuthorType,
  type GuideSpeciesTag,
  type GuidesIndexViewProps,
  mapCmsArticleToGuide,
  type PetCareGuide,
  type PublicCmsArticle,
} from './guides.types';
import { PublicNavbar } from './public-navbar';

export function GuidesIndexView({ initialGuides }: GuidesIndexViewProps = {}) {
  const isMobile = useIsMobile();
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [selectedAuthorType, setSelectedAuthorType] = useState<'ALL' | GuideAuthorType>('ALL');
  const [selectedSpecies, setSelectedSpecies] = useState<GuideSpeciesTag>('ALL');
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>('latest');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const allCmsQuery = usePublicCmsArticles();

  const filterKey = `${selectedCategory}|${selectedAuthorType}|${selectedSpecies}|${sortBy}|${debouncedSearch}`;
  const pagination = useServerPagination(6, filterKey);

  const pagedQuery = useQuery({
    queryKey: [
      'public',
      'cms-articles-paged',
      selectedCategory,
      selectedAuthorType,
      selectedSpecies,
      sortBy,
      debouncedSearch,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
        sort: sortBy,
      });
      if (selectedCategory !== 'Semua') qs.set('category', selectedCategory);
      if (selectedAuthorType !== 'ALL') qs.set('author_type', selectedAuthorType);
      if (selectedSpecies !== 'ALL') qs.set('species_tag', selectedSpecies);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PublicCmsArticle[]>(`/public/cms/articles?${qs.toString()}`);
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

  const hasActiveFilters =
    selectedCategory !== 'Semua' ||
    selectedAuthorType !== 'ALL' ||
    selectedSpecies !== 'ALL' ||
    sortBy !== 'latest' ||
    Boolean(search.trim());

  const resetAllFilters = () => {
    setSelectedCategory('Semua');
    setSelectedAuthorType('ALL');
    setSelectedSpecies('ALL');
    setSortBy('latest');
    setSearch('');
  };

  const rawVisibleGuides = useMemo<PetCareGuide[]>(() => {
    if (pagedQuery.data) {
      return pagedQuery.data.data.map(mapCmsArticleToGuide);
    }
    if (
      !debouncedSearch.trim() &&
      selectedCategory === 'Semua' &&
      selectedAuthorType === 'ALL' &&
      selectedSpecies === 'ALL' &&
      sortBy === 'latest'
    ) {
      return [...allGuidesForCategories.slice(0, pagination.pageSize)];
    }
    return [];
  }, [
    pagedQuery.data,
    debouncedSearch,
    selectedCategory,
    selectedAuthorType,
    selectedSpecies,
    sortBy,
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
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Portal Panduan Kesehatan &amp; Perawatan Anabul
              </p>
              <h1 className="mt-2 font-display text-3xl tracking-tight text-ink sm:text-4xl">
                Panduan praktis merawat kucing &amp; anjing di Indonesia
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
                Disusun bersama jaringan mitra klinik hewan, praktisi pet care terverifikasi, tim
                editorial Pawsnora, dan komunitas pemilik anabul di Indonesia.
              </p>
            </div>

            <Link
              href="/portal?tab=articles"
              className="touch-press inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800"
            >
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              <span>Tulis Artikel</span>
            </Link>
          </div>

          {/* Filter Kategori & Pencarian */}
          <div className="mt-6 space-y-4 border-t border-line pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

            {/* Filter Jenis Penulis, Spesies, dan Urutkan */}
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper/45 p-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Penulis:
                </span>
                {GUIDE_AUTHOR_TYPE_FILTERS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedAuthorType(opt.value)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                      selectedAuthorType === opt.value
                        ? 'border-forest-700 bg-forest-50 text-forest-900'
                        : 'border-transparent bg-white text-ink-soft hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-40">
                  <Select
                    aria-label="Filter berdasarkan spesies hewan"
                    value={selectedSpecies}
                    options={GUIDE_SPECIES_OPTIONS}
                    onChange={(e) => setSelectedSpecies(e.target.value as GuideSpeciesTag)}
                  />
                </div>

                <div
                  role="group"
                  aria-label="Urutkan panduan"
                  className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-white p-1"
                >
                  {GUIDE_SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSortBy(opt.value)}
                      className={cn(
                        'rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                        sortBy === opt.value
                          ? 'bg-forest-700 text-white'
                          : 'text-ink-soft hover:text-ink',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-ink-soft hover:bg-white hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {pagedQuery.isLoading && visibleGuides.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : pagedQuery.isError ? (
          <ErrorState error={pagedQuery.error} onRetry={() => void pagedQuery.refetch()} />
        ) : visibleGuides.length === 0 ? (
          <EmptyState
            framed
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="Panduan tidak ditemukan"
            description="Coba ubah kata kunci pencarian, kategori, jenis penulis, atau spesies hewan yang dipilih."
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3.5 text-xs font-semibold text-ink hover:bg-paper"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tampilkan Semua Panduan</span>
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {visibleGuides.map((guide) => {
                const coverUrl = resolveSafeGuideUrl(guide.coverImageUrl);
                const showSpeciesBadge = Boolean(guide.speciesTag && guide.speciesTag !== 'ALL');

                return (
                  <article
                    key={guide.slug}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-white transition-all hover:border-forest-600/60 hover:shadow-xs"
                  >
                    <div>
                      {coverUrl && (
                        <Link
                          href={`/guides/${guide.slug}`}
                          className="block aspect-[16/9] w-full overflow-hidden border-b border-line bg-paper/50"
                        >
                          <img
                            src={coverUrl}
                            alt={guide.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </Link>
                      )}

                      <div className="p-5 pb-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                            {guide.category}
                          </Badge>
                          {showSpeciesBadge && (
                            <Badge tone="neutral">{getSpeciesLabel(guide.speciesTag)}</Badge>
                          )}
                        </div>

                        <h2 className="mt-3 font-display text-lg font-medium leading-snug text-ink sm:text-xl">
                          <Link
                            href={`/guides/${guide.slug}`}
                            className="hover:text-forest-700 hover:underline"
                          >
                            {guide.title}
                          </Link>
                        </h2>
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-soft">
                          {guide.summary}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 px-5 pb-5">
                      <div className="rounded-xl border border-line/80 bg-paper/40 px-3 py-2.5">
                        <GuideAuthorAttribution guide={guide} compact />
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                        <div className="flex items-center gap-3 text-[11px] text-ink-mute">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {guide.readingMinutes} mnt
                          </span>
                          <span
                            className="inline-flex items-center gap-1 tabular-nums"
                            title="Jumlah suka"
                          >
                            <Heart className="h-3.5 w-3.5 text-danger-500/80" aria-hidden="true" />
                            {guide.likesCount ?? 0}
                          </span>
                        </div>
                        <Link
                          href={`/guides/${guide.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                        >
                          <span>Baca Panduan</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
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
            <div className="flex items-center gap-2 text-sm font-semibold text-danger-600">
              <Siren className="h-4 w-4 text-danger-600" aria-hidden="true" />
              <span>Kondisi darurat medis saat ini?</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
              Akses daftar klinik dan rumah sakit hewan siaga IGD 24 jam terdekat dengan tombol
              telepon &amp; rute Google Maps cepat.
            </p>
            <Link
              href="/emergency"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-600 px-4 text-xs font-medium text-white hover:bg-danger-500"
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
