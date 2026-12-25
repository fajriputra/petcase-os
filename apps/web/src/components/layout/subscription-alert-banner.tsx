'use client';

import { AlertTriangle, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatLongDate } from '@/lib/format';
import type { SubscriptionAlertBannerProps } from './subscription-status-banner.types';

export function SubscriptionAlertBanner({
  planName,
  isSuspended,
  graceEndsAt,
  subscriptionHref,
  showAction,
}: SubscriptionAlertBannerProps) {
  return (
    <div
      className={cn(
        'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
        isSuspended
          ? 'border-danger-300 bg-danger-50/80 text-danger-900'
          : 'border-amber-300 bg-amber-50/85 text-amber-950',
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className={cn(
            'mt-0.5 h-4 w-4 shrink-0',
            isSuspended ? 'text-danger-600' : 'text-amber-700',
          )}
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">
            {isSuspended
              ? `Langganan ${planName} Ditangguhkan`
              : `Aktivasi / Perpanjangan Paket ${planName} Diperlukan`}
          </p>
          <p className="mt-0.5 text-xs opacity-90">
            {isSuspended
              ? 'Mutasi modul dibatasi sementara; rekam medis & faktur tetap dapat dibaca dan diekspor 365 hari. Selesaikan pembayaran untuk membuka kembali seluruh modul.'
              : graceEndsAt
                ? `Masa tenggang aktif hingga ${formatLongDate(new Date(graceEndsAt))}. Selesaikan pembayaran via Checkout Midtrans agar layanan tidak tertangguhkan.`
                : 'Selesaikan pembayaran melalui Checkout Midtrans untuk mengaktifkan paket langganan bisnis ini.'}
          </p>
        </div>
      </div>
      {showAction && (
        <Link
          href={subscriptionHref}
          className={cn(
            'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-white shadow-xs transition-colors',
            isSuspended ? 'bg-danger-600 hover:bg-danger-700' : 'bg-forest-700 hover:bg-forest-800',
          )}
        >
          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          {isSuspended ? 'Aktifkan Kembali' : 'Bayar & Aktifkan'}
        </Link>
      )}
    </div>
  );
}
