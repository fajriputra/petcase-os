'use client';

import { LockKeyhole } from 'lucide-react';
import Link from 'next/link';
import { Wordmark } from '@/components/ui/logo';

export function OnboardingAccessBlockedState() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
          <LockKeyhole className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-2xl text-ink">
          Hanya pemilik yang dapat membuat bisnis baru
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Akun Anda terdaftar sebagai staf undangan. Kembali ke daftar bisnis untuk melanjutkan
          pekerjaan di cabang Anda.
        </p>
        <Link
          href="/select-org?chosen=1"
          className="mt-6 inline-flex h-10 items-center rounded-md bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
        >
          Kembali ke ruang kerja
        </Link>
      </main>
    </div>
  );
}
