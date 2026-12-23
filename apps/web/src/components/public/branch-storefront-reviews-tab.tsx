'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquareHeart, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PUBLIC_REVIEW_INITIAL, RATING_OPTIONS } from './public.constants';
import { publicReviewSchema, type PublicReviewValues } from './public.schemas';
import type { BranchReviewItem, PublicDirectoryBranch } from './public.types';

export function BranchStorefrontReviewsTab({
  profile,
  reviews,
}: {
  profile: PublicDirectoryBranch;
  reviews: BranchReviewItem[];
}) {
  const queryClient = useQueryClient();
  const form = useZodForm(publicReviewSchema, PUBLIC_REVIEW_INITIAL);

  const mutation = useMutation({
    mutationFn: (values: PublicReviewValues) =>
      apiRequest<BranchReviewItem>('/public/reviews', {
        method: 'POST',
        body: {
          org_slug: profile.org_slug,
          branch_code: profile.branch_code,
          customer_name: values.customer_name,
          rating: Number(values.rating),
          comment: values.comment || undefined,
        },
      }),
    onSuccess: () => {
      form.reset(PUBLIC_REVIEW_INITIAL);
      toast.success('Terima kasih! Ulasan Anda berhasil diterbitkan.');
      void queryClient.invalidateQueries({
        queryKey: ['public', 'branch', profile.org_slug, profile.branch_code],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim ulasan.')),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Panel
        title={`Ulasan pelanggan (${reviews.length})`}
        description={`Rating rata-rata ${Number(profile.average_rating).toFixed(1)} dari 5.0 bintang.`}
      >
        {reviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareHeart className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada ulasan"
            description="Jadilah pemilik hewan pertama yang berbagi pengalaman di cabang ini."
            compact
          />
        ) : (
          <ul className="divide-y divide-line">
            {reviews.map((rev) => (
              <li key={rev.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{rev.customer_name}</p>
                    <Badge
                      tone={
                        rev.verified_source_type === 'GOOGLE_REVIEWS'
                          ? 'warn'
                          : rev.verified_source_type === 'ONLINE_ORDER' ||
                              rev.verified_source_type === 'ONLINE_BOOKING' ||
                              rev.verified_source_type === 'POS_SALE'
                            ? 'ok'
                            : 'forest'
                      }
                    >
                      {rev.verified_source_type === 'GOOGLE_REVIEWS'
                        ? 'Google Reviews'
                        : rev.verified_source_type === 'ONLINE_ORDER'
                          ? 'Pembeli Terverifikasi'
                          : rev.verified_source_type === 'ONLINE_BOOKING'
                            ? 'Booking Terverifikasi'
                            : rev.verified_source_type === 'CLINIC_VISIT'
                              ? 'Pasien Terverifikasi'
                              : rev.verified_source_type === 'POS_SALE'
                                ? 'Transaksi Kasir'
                                : 'Terverifikasi'}
                    </Badge>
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
                    <p className="font-semibold text-forest-800">Balasan {profile.branch_name}:</p>
                    <p className="mt-0.5">{rev.reply_text}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Tulis ulasan Anda"
        description="Bagikan pengalaman kunjungan atau belanja Anda."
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
  );
}
