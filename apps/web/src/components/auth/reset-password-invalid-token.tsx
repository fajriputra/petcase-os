'use client';

import { ArrowRight, XCircle } from 'lucide-react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';

export function ResetPasswordInvalidToken() {
  return (
    <AuthShell>
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-danger-50 text-danger-600">
        <XCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-5 font-display text-[30px] leading-tight tracking-tight">
        Tautan tidak valid
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        Buka tautan langsung dari email yang Anda terima, atau ajukan permintaan atur ulang baru.
      </p>
      <Link
        href="/auth/forgot-password"
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
      >
        <span>Minta tautan baru</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </AuthShell>
  );
}
