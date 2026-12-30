'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  MessageSquareHeart,
  PenLine,
  Search,
  ShieldCheck,
  Star,
  Store,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, initials } from '@/lib/format';
import { REVIEW_SOURCE_BADGE_MAP } from './public.constants';
import type { BranchReviewItem, BranchStorefrontReviewsTabProps } from './public.types';
import { StorefrontRatingSummary } from './storefront-rating-summary';
import { StorefrontReviewDrawer } from './storefront-review-drawer';
import {
  filterReviewsByChip,
  getReviewerAvatarStyle,
  isVerifiedReview,
  REVIEW_FILTER_OPTIONS,
  type ReviewFilterKey,
} from './storefront-review.utils';

export function BranchStorefrontReviewsTab({ profile, reviews }: BranchStorefrontReviewsTabProps) {
  const isMobile = useIsMobile();
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ReviewFilterKey>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  const filterKey = `${debouncedSearch.trim()}|${activeFilter}`;
  const reviewPagination = useServerPagination(8, filterKey);
  const effectivePageSize = activeFilter === 'all' ? reviewPagination.pageSize : 50;

  const reviewsQuery = useQuery({
    queryKey: [
      'public',
      'branch-reviews',
      profile.org_slug,
      profile.branch_code,
      debouncedSearch,
      activeFilter === 'all' ? reviewPagination.page : 1,
      effectivePageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(activeFilter === 'all' ? reviewPagination.page : 1),
        page_size: String(effectivePageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<BranchReviewItem[]>(
        `/public/branches/${profile.org_slug}/${profile.branch_code}/reviews?${qs.toString()}`,
      );
    },
  });

  const rawReviews =
    reviewsQuery.data?.data ??
    (debouncedSearch ? [] : reviews.slice(0, effectivePageSize));

  const accumulatedReviews = useMobileAccumulatedRows(rawReviews, {
    page: activeFilter === 'all' ? reviewPagination.page : 1,
    filterKey,
    isMobile,
    isPlaceholderData: reviewsQuery.isPlaceholderData,
    getKey: (r) => r.id,
  });

  const visibleReviews = useMemo(
    () => filterReviewsByChip(accumulatedReviews, activeFilter),
    [accumulatedReviews, activeFilter],
  );

  const reviewMeta = reviewPagination.resolveMeta(
    reviewsQuery.data?.meta,
    debouncedSearch ? rawReviews.length : reviews.length,
  );

  // Gabungkan ulasan terambil dengan initial reviews (deduplikasi) agar histogram selalu akurat
  const histogramSource = useMemo(() => {
    const map = new Map<string, BranchReviewItem>();
    for (const r of reviews) map.set(r.id, r);
    for (const r of reviewsQuery.data?.data ?? []) map.set(r.id, r);
    return Array.from(map.values());
  }, [reviews, reviewsQuery.data?.data]);

  const totalBranchReviews = Math.max(
    profile.review_count,
    !debouncedSearch.trim() ? reviewMeta.totalItems : profile.review_count,
    histogramSource.length,
  );

  return (
    <div className="space-y-5">
      {/* Kartu Ringkasan Rating Full-Width + Histogram + CTA Tulis Ulasan */}
      <StorefrontRatingSummary
        branchName={profile.branch_name}
        averageRating={Number(profile.average_rating)}
        totalReviewCount={totalBranchReviews}
        loadedReviews={histogramSource}
        onOpenWriteReview={() => setReviewDrawerOpen(true)}
      />

      {/* Daftar Ulasan Pelanggan Full-Width dengan Filter Chip & Pencarian */}
      <Panel
        title={`Semua Ulasan Pelanggan (${
          activeFilter === 'all' ? reviewMeta.totalItems : visibleReviews.length
        })`}
        description="Ulasan terverifikasi berasal dari pesanan toko online, booking, kunjungan klinik, atau struk kasir resmi."
        actions={
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<PenLine className="h-3.5 w-3.5" />}
            onClick={() => setReviewDrawerOpen(true)}
          >
            Tulis Ulasan
          </Button>
        }
      >
        {/* Toolbar Filter Chips + Search Bar */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter ulasan pelanggan"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap"
          >
            {REVIEW_FILTER_OPTIONS.map((opt) => {
              const isActive = activeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveFilter(opt.id)}
                  className={cn(
                    'touch-press shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all',
                    isActive
                      ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
                      : 'border-line bg-paper/60 text-ink-soft hover:border-forest-500/60 hover:bg-white hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau isi ulasan…"
              className="pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                aria-label="Hapus pencarian ulasan"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {reviewsQuery.isLoading && visibleReviews.length === 0 ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : reviewsQuery.isError ? (
          <ErrorState error={reviewsQuery.error} onRetry={() => void reviewsQuery.refetch()} />
        ) : visibleReviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareHeart className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim() || activeFilter !== 'all'
                ? 'Ulasan tidak ditemukan'
                : 'Belum ada ulasan'
            }
            description={
              debouncedSearch.trim() || activeFilter !== 'all'
                ? 'Coba ubah filter atau kata kunci pencarian untuk melihat ulasan lainnya.'
                : 'Jadilah pemilik hewan pertama yang berbagi pengalaman di cabang ini.'
            }
            action={
              debouncedSearch.trim() || activeFilter !== 'all' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setActiveFilter('all');
                    setSearch('');
                  }}
                >
                  Reset Filter
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<PenLine className="h-3.5 w-3.5" />}
                  onClick={() => setReviewDrawerOpen(true)}
                >
                  Tulis Ulasan Pertama
                </Button>
              )
            }
            compact
          />
        ) : (
          <div className="space-y-4">
            <ul className="space-y-3.5">
              {visibleReviews.map((rev) => {
                const badge = REVIEW_SOURCE_BADGE_MAP[rev.verified_source_type] ?? {
                  label: 'Ulasan Pengunjung',
                  tone: 'neutral' as const,
                };
                const verified = isVerifiedReview(rev);
                const avatarStyle = getReviewerAvatarStyle(rev.customer_name);

                return (
                  <li
                    key={rev.id}
                    className="rounded-xl border border-line/85 bg-white p-4 transition-colors hover:border-forest-200 sm:p-5"
                  >
                    <div className="flex items-start gap-3.5">
                      {/* Avatar Inisial Berwarna */}
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1',
                          avatarStyle.bgClass,
                          avatarStyle.textClass,
                          avatarStyle.ringClass,
                        )}
                        aria-hidden="true"
                      >
                        {initials(rev.customer_name) || 'PL'}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ink">{rev.customer_name}</p>
                              <Badge tone={badge.tone}>
                                {verified && (
                                  <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                                )}
                                {badge.label}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-ink-mute">
                              {formatDateTime(rev.created_at)}
                            </p>
                          </div>

                          {/* Baris 5 Bintang Emas */}
                          <div
                            className="flex items-center gap-0.5 rounded-full bg-amber-50/80 px-2.5 py-1 ring-1 ring-inset ring-amber-300/50"
                            aria-label={`Penilaian ${rev.rating} dari 5 bintang`}
                          >
                            {[1, 2, 3, 4, 5].map((starIdx) => (
                              <Star
                                key={starIdx}
                                className={cn(
                                  'h-3.5 w-3.5',
                                  starIdx <= rev.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-line-strong',
                                )}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                        </div>

                        {rev.comment && (
                          <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">
                            {rev.comment}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Balasan Resmi Cabang */}
                    {rev.reply_text && (
                      <div className="ml-3 mt-3.5 rounded-xl border border-forest-200/80 border-l-4 border-l-forest-600 bg-forest-50/55 p-3.5 text-xs sm:ml-12">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-forest-900">
                            <Store className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                            <span>Balasan {profile.branch_name}</span>
                          </span>
                          {rev.replied_at && (
                            <span className="text-[11px] text-ink-mute">
                              {formatDateTime(rev.replied_at)}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 leading-relaxed text-ink-soft">{rev.reply_text}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {activeFilter === 'all' && (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  currentPage={reviewMeta.currentPage}
                  totalPages={reviewMeta.totalPages}
                  totalItems={reviewMeta.totalItems}
                  pageSize={reviewMeta.pageSize}
                  pageSizeOptions={[5, 8, 12, 20]}
                  onPageChange={reviewPagination.setPage}
                  onPageSizeChange={reviewPagination.setPageSize}
                  mobileInfinite={{
                    enabled: true,
                    loadedCount: visibleReviews.length,
                    isLoadingMore: reviewsQuery.isFetching && reviewPagination.page > 1,
                    onLoadMore: () => reviewPagination.setPage(reviewPagination.page + 1),
                  }}
                />
              </div>
            )}
          </div>
        )}
      </Panel>

      {/* Fixed-Footer Drawer Tulis Ulasan */}
      <StorefrontReviewDrawer
        open={reviewDrawerOpen}
        onClose={() => setReviewDrawerOpen(false)}
        profile={profile}
      />
    </div>
  );
}
