'use client';

import { PenLine, ShieldCheck, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { BranchReviewItem } from './public.types';
import { computeRatingHistogram, isVerifiedReview } from './storefront-review.utils';

export interface StorefrontRatingSummaryProps {
  branchName: string;
  averageRating: number;
  totalReviewCount: number;
  loadedReviews: readonly BranchReviewItem[];
  onOpenWriteReview: () => void;
}

/**
 * Kartu Ringkasan Rating Full-Width:
 * - Skor hero besar (4.8 / 5.0), 5 bintang emas, total ulasan
 * - Histogram distribusi 5★ turun ke 1★ berdasarkan ulasan yang dimuat
 * - Tombol CTA "Tulis Ulasan" untuk membuka StorefrontReviewDrawer
 */
export function StorefrontRatingSummary({
  branchName,
  averageRating,
  totalReviewCount,
  loadedReviews,
  onOpenWriteReview,
}: StorefrontRatingSummaryProps) {
  const safeAvg = Number.isFinite(averageRating) ? Math.max(0, Math.min(5, averageRating)) : 0;
  const histogram = computeRatingHistogram(loadedReviews);
  const verifiedCount = loadedReviews.filter(isVerifiedReview).length;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-[200px_minmax(0,1fr)_220px] lg:items-center">
        {/* Skor Hero Besar */}
        <div className="flex flex-col items-start border-b border-line/80 pb-4 md:border-b-0 md:border-r md:pb-0 md:pr-6">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-5xl font-bold leading-none tracking-tight text-ink">
              {safeAvg.toFixed(1)}
            </span>
            <span className="text-sm font-medium text-ink-mute">/ 5.0</span>
          </div>

          <div
            className="mt-2.5 flex items-center gap-1"
            aria-label={`Rating rata-rata ${safeAvg.toFixed(1)} dari 5 bintang`}
          >
            {[1, 2, 3, 4, 5].map((starIdx) => {
              const filled = safeAvg >= starIdx - 0.25;
              return (
                <Star
                  key={starIdx}
                  className={cn(
                    'h-4 w-4',
                    filled ? 'fill-amber-400 text-amber-400' : 'text-line-strong',
                  )}
                  aria-hidden="true"
                />
              );
            })}
          </div>

          <p className="mt-2 text-xs font-medium text-ink-soft">
            {totalReviewCount > 0
              ? `Berdasarkan ${totalReviewCount} ulasan pelanggan`
              : 'Belum ada ulasan tercatat'}
          </p>

          {verifiedCount > 0 && (
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{verifiedCount} terverifikasi</span>
            </span>
          )}
        </div>

        {/* Histogram 5★ turun ke 1★ */}
        <div className="space-y-2">
          {histogram.map((row) => (
            <div key={row.star} className="flex items-center gap-3 text-xs">
              <div className="flex w-10 shrink-0 items-center justify-end gap-1 font-mono font-semibold text-ink">
                <span>{row.star}</span>
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
              </div>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${row.percent}%` }}
                />
              </div>
              <span className="w-8 shrink-0 text-right font-mono text-[11px] text-ink-mute">
                {row.count}
              </span>
            </div>
          ))}
        </div>

        {/* CTA Tulis Ulasan */}
        <div className="flex flex-col items-start gap-2.5 border-t border-line/80 pt-4 md:col-span-2 md:flex-row md:items-center md:justify-between lg:col-span-1 lg:flex-col lg:items-end lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 lg:text-right">
          <p className="text-xs leading-relaxed text-ink-soft">
            Pernah berbelanja atau berkunjung ke <strong className="text-ink">{branchName}</strong>?
            Bagikan pengalaman Anda untuk membantu pemilik hewan lainnya.
          </p>
          <Button
            type="button"
            iconLeft={<PenLine className="h-4 w-4" />}
            onClick={onOpenWriteReview}
            className="w-full shrink-0 md:w-auto"
          >
            Tulis Ulasan
          </Button>
        </div>
      </div>
    </section>
  );
}
