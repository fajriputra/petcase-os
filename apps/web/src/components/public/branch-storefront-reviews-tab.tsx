'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareHeart, Search, Star } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PUBLIC_REVIEW_INITIAL, RATING_OPTIONS, REVIEW_SOURCE_BADGE_MAP } from './public.constants';
import { publicReviewSchema, type PublicReviewValues } from './public.schemas';
import type { BranchReviewItem, BranchStorefrontReviewsTabProps } from './public.types';

export function BranchStorefrontReviewsTab({ profile, reviews }: BranchStorefrontReviewsTabProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const form = useZodForm(publicReviewSchema, PUBLIC_REVIEW_INITIAL);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const reviewPagination = useServerPagination(5, debouncedSearch);

  const reviewsQuery = useQuery({
    queryKey: [
      'public',
      'branch-reviews',
      profile.org_slug,
      profile.branch_code,
      debouncedSearch,
      reviewPagination.page,
      reviewPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(reviewPagination.page),
        page_size: String(reviewPagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<BranchReviewItem[]>(
        `/public/branches/${profile.org_slug}/${profile.branch_code}/reviews?${qs.toString()}`,
      );
    },
  });

  const rawReviews = reviewsQuery.data?.data ?? (debouncedSearch ? [] : reviews.slice(0, 5));
  const pagedReviews = useMobileAccumulatedRows(rawReviews, {
    page: reviewPagination.page,
    filterKey: debouncedSearch,
    isMobile,
    isPlaceholderData: reviewsQuery.isPlaceholderData,
    getKey: (r) => r.id,
  });
  const reviewMeta = reviewPagination.resolveMeta(
    reviewsQuery.data?.meta,
    debouncedSearch ? rawReviews.length : reviews.length,
  );

  const mutation = useMutation({
    mutationFn: (values: PublicReviewValues) =>
      apiRequest<BranchReviewItem>('/public/reviews', {
        method: 'POST',
        body: {
          org_slug: profile.org_slug,
          branch_code: profile.branch_code,
          customer_name: values.customer_name,
          rating: Number(values.rating),
          source_reference: values.source_reference?.trim() || undefined,
          comment: values.comment || undefined,
        },
      }),
    onSuccess: () => {
      form.reset(PUBLIC_REVIEW_INITIAL);
      toast.success('Terima kasih! Ulasan Anda berhasil diterbitkan.');
      void queryClient.invalidateQueries({
        queryKey: ['public', 'branch', profile.org_slug, profile.branch_code],
      });
      void queryClient.invalidateQueries({
        queryKey: ['public', 'branch-reviews', profile.org_slug, profile.branch_code],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim ulasan.')),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <Panel
        title={`Ulasan pelanggan (${reviewMeta.totalItems})`}
        description={`Rating rata-rata ${Number(profile.average_rating).toFixed(1)} dari 5.0 bintang.`}
        actions={
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ulasan pelanggan…"
              className="pl-9"
            />
          </div>
        }
      >
        {reviewsQuery.isLoading && pagedReviews.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : reviewsQuery.isError ? (
          <ErrorState error={reviewsQuery.error} onRetry={() => void reviewsQuery.refetch()} />
        ) : pagedReviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareHeart className="h-5 w-5" aria-hidden="true" />}
            title={debouncedSearch.trim() ? 'Ulasan tidak ditemukan' : 'Belum ada ulasan'}
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian ulasan.'
                : 'Jadilah pemilik hewan pertama yang berbagi pengalaman di cabang ini.'
            }
            compact
          />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-line">
              {pagedReviews.map((rev) => {
                const badge = REVIEW_SOURCE_BADGE_MAP[rev.verified_source_type] ?? {
                  label: 'Ulasan Pengunjung',
                  tone: 'neutral' as const,
                };
                return (
                  <li key={rev.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-ink">{rev.customer_name}</p>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <div className="flex items-center gap-0.5 text-warn-500">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ))}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{rev.comment}</p>
                    )}
                    <p className="mt-1 text-xs text-ink-mute">{formatDateTime(rev.created_at)}</p>
                    {rev.reply_text && (
                      <div className="mt-2.5 rounded-lg border border-forest-200 bg-forest-50/50 p-3 text-xs text-ink-soft">
                        <p className="font-semibold text-forest-800">
                          Balasan {profile.branch_name}:
                        </p>
                        <p className="mt-0.5">{rev.reply_text}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={reviewMeta.currentPage}
                totalPages={reviewMeta.totalPages}
                totalItems={reviewMeta.totalItems}
                pageSize={reviewMeta.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={reviewPagination.setPage}
                onPageSizeChange={reviewPagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: pagedReviews.length,
                  isLoadingMore: reviewsQuery.isFetching && reviewPagination.page > 1,
                  onLoadMore: () => reviewPagination.setPage(reviewPagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </Panel>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <Panel
          title="Tulis ulasan Anda"
          description="Sertakan nomor pesanan, kode booking, atau nomor struk untuk mendapatkan lencana Terverifikasi."
        >
          <form
            noValidate
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
            className="space-y-4"
          >
            <Field label="Nama Anda" htmlFor="rev-name" required error={form.errors.customer_name}>
              <Input
                id="rev-name"
                placeholder="Masukkan nama Anda"
                invalid={Boolean(form.errors.customer_name)}
                value={form.values.customer_name}
                onChange={(e) => form.setValue('customer_name', e.target.value)}
              />
            </Field>
            <Field
              label="Kode pesanan / booking / struk (opsional)"
              htmlFor="rev-ref"
              hint="Diisi untuk verifikasi otomatis lencana Pembeli/Booking/Transaksi Terverifikasi."
            >
              <Input
                id="rev-ref"
                placeholder="Contoh: ORD-261224-XXXXXX atau BKG-..."
                value={form.values.source_reference}
                onChange={(e) => form.setValue('source_reference', e.target.value)}
              />
            </Field>
            <Field label="Penilaian" htmlFor="rev-rating" required error={form.errors.rating}>
              <Select
                id="rev-rating"
                placeholder="Pilih bintang penilaian…"
                value={form.values.rating}
                options={RATING_OPTIONS}
                onChange={(e) => form.setValue('rating', e.target.value)}
              />
            </Field>
            <Field label="Komentar (opsional)" htmlFor="rev-comment">
              <Textarea
                id="rev-comment"
                rows={3}
                placeholder="Tulis ulasan singkat tentang pelayanan, kebersihan, atau pengiriman…"
                value={form.values.comment}
                onChange={(e) => form.setValue('comment', e.target.value)}
              />
            </Field>
            <Button type="submit" className="w-full" loading={mutation.isPending}>
              Kirim Ulasan
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
