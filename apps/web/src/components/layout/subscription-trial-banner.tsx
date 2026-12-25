'use client';

import { CreditCard, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatLongDate } from '@/lib/format';
import type { SubscriptionTrialBannerProps } from './subscription-status-banner.types';
import { computeRemainingDays } from './subscription-status-banner.utils';

export function SubscriptionTrialBanner({
  planName,
  trialEndsAt,
  subscriptionHref,
  showAction,
}: SubscriptionTrialBannerProps) {
  const daysLeft = computeRemainingDays(trialEndsAt);
  const isEndingSoon = daysLeft !== null && daysLeft <= 3;

  return (
    <div
      className={cn(
        'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
        isEndingSoon
          ? 'border-amber-300/80 bg-amber-50/75 text-amber-950'
          : 'border-forest-200 bg-forest-50/65 text-forest-950',
      )}
    >
      <div className="flex items-start gap-2.5">
        <Sparkles
          className={cn(
            'mt-0.5 h-4 w-4 shrink-0',
            isEndingSoon ? 'text-amber-700' : 'text-forest-700',
          )}
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">
            Uji Coba Gratis 14 Hari · Paket {planName}
            {daysLeft !== null
              ? daysLeft === 0
                ? ' (Berakhir hari ini)'
                : ` · Sisa ${daysLeft} hari`
              : ''}
          </p>
          <p className="mt-0.5 text-xs opacity-90">
            Seluruh modul paket ini terbuka penuh
            {trialEndsAt ? ` hingga ${formatLongDate(new Date(trialEndsAt))}` : ''}. Aktifkan
            melalui Checkout Midtrans kapan saja agar operasional tetap berjalan tanpa jeda.
          </p>
        </div>
      </div>
      {showAction && (
        <Link
          href={subscriptionHref}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-forest-800"
        >
          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          Aktifkan Paket
        </Link>
      )}
    </div>
  );
}
