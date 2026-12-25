'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import type { VerifyEmailSuccessProps } from './verify-email.types';

export function VerifyEmailSuccess({
  principalType,
  targetHref,
  autoLoggedIn,
}: VerifyEmailSuccessProps) {
  const isBusiness = principalType === 'TENANT_STAFF';
  const isOnboarding = targetHref.startsWith('/onboarding');

  return (
    <AuthShell guestOnly={false} variant={isBusiness ? 'business' : 'pet_parent'}>
      <div className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ok-50 text-ok-600">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-[28px] leading-tight tracking-tight text-ink">
          Email berhasil diverifikasi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          {autoLoggedIn && isOnboarding
            ? 'Akun mitra bisnis Anda sudah aktif. Anda akan diarahkan otomatis ke halaman persiapan bisnis (onboarding) untuk memilih paket uji coba gratis 14 hari.'
            : autoLoggedIn
              ? 'Akun Anda sudah terverifikasi dan aktif. Anda akan diarahkan otomatis ke ruang kerja bisnis.'
              : 'Akun Pemilik Hewan Anda sudah terverifikasi. Anda akan diarahkan ke halaman masuk untuk mengakses Portal Anabul.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={targetHref}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-forest-700 px-4 text-sm font-medium text-white transition-colors hover:bg-forest-800"
          >
            <span>
              {autoLoggedIn && isOnboarding
                ? 'Lanjut ke Persiapan Bisnis'
                : autoLoggedIn
                  ? 'Masuk ke Ruang Kerja'
                  : 'Lanjut ke Halaman Masuk'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
