'use client';

import { Loader2 } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';

export function VerifyEmailLoading() {
  return (
    <AuthShell guestOnly={false}>
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-50 text-forest-700">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      </div>
      <h1 className="mt-5 font-display text-[30px] leading-tight tracking-tight">
        Memverifikasi email Anda…
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        Tunggu sebentar, kami sedang memeriksa tautan.
      </p>
    </AuthShell>
  );
}
