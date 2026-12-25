'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useOptionalSession } from '@/hooks/use-optional-session';
import type { AuthGuestGuardProps } from './auth.types';
import { targetPathForSignedInUser } from './auth.utils';

/**
 * Penjaga halaman tamu (login, register, lupa/reset kata sandi).
 * Jika pengguna sudah memiliki sesi aktif, langsung dialihkan ke ruang kerja atau portal yang sesuai.
 */
export function AuthGuestGuard({ children }: AuthGuestGuardProps) {
  const router = useRouter();
  const meQuery = useOptionalSession();

  useEffect(() => {
    if (meQuery.data) {
      router.replace(targetPathForSignedInUser(meQuery.data));
    }
  }, [meQuery.data, router]);

  if (meQuery.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6 text-sm text-ink-soft">
        Anda sudah masuk. Mengalihkan ke halaman akun Anda…
      </div>
    );
  }

  return <>{children}</>;
}
