'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';

export function VerifyEmailSuccess() {
  return (
    <AuthShell guestOnly={false}>
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ok-50 text-ok-600">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-5 font-display text-[30px] leading-tight tracking-tight">
        Email berhasil diverifikasi
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        Seluruh fitur akun Anda—termasuk mengundang staf dan mengelola langganan—sekarang terbuka
        penuh.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/select-org"
          className="inline-flex h-10 items-center gap-2 rounded-md bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
        >
          <span>Lanjut ke ruang kerja</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </AuthShell>
  );
}
