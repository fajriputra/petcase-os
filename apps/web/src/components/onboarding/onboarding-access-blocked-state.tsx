'use client';

import { ArrowRight, Building2, LockKeyhole, PawPrint } from 'lucide-react';
import Link from 'next/link';
import { Wordmark } from '@/components/ui/logo';
import type { OnboardingAccessBlockedStateProps } from './onboarding.types';

export function OnboardingAccessBlockedState({
  reason,
  existingOrgName,
  dashboardHref = '/select-org?chosen=1',
  subscriptionHref,
}: OnboardingAccessBlockedStateProps) {
  const isOwner = reason === 'already_owns_org';
  const isPortal = reason === 'portal';

  const Icon = isOwner ? Building2 : isPortal ? PawPrint : LockKeyhole;
  const heading = isOwner
    ? 'Bisnis Anda sudah terdaftar'
    : isPortal
      ? 'Akun Anda terdaftar sebagai Pemilik Anabul'
      : 'Hanya pemilik bisnis baru yang dapat membuat bisnis';

  const description = isOwner
    ? `Setiap akun pemilik terhubung ke 1 bisnis utama${existingOrgName ? ` (${existingOrgName})` : ''}. Untuk menambah lokasi baru atau memperluas layanan (petshop, grooming, klinik, maupun rumah sakit), gunakan menu Cabang atau Ganti Paket di dalam ruang kerja bisnis Anda.`
    : isPortal
      ? 'Akun pemilik anabul digunakan untuk mengelola hewan peliharaan, booking layanan, dan belanja di toko cabang. Untuk mendaftarkan bisnis, gunakan email berbeda pada pendaftaran Pemilik Bisnis.'
      : 'Akun Anda terdaftar sebagai staf undangan. Kembali ke ruang kerja untuk melanjutkan tugas di cabang Anda.';

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-paper-deep text-forest-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-2xl text-ink">{heading}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {isPortal ? (
            <Link
              href="/portal"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              <span>Buka Portal Anabul</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                href={dashboardHref}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
              >
                <span>{isOwner ? 'Buka Dashboard Bisnis' : 'Kembali ke ruang kerja'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {isOwner && subscriptionHref && (
                <Link
                  href={subscriptionHref}
                  className="inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:border-line-strong"
                >
                  Kelola Paket &amp; Cabang
                </Link>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
