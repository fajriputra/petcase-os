'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import type { CurrentUser } from '@/components/workspace-shell.types';
import { apiRequest } from '@/lib/api-client';

function targetForUser(user: CurrentUser): string {
  if (user.principal_type === 'PORTAL_CUSTOMER') return '/portal';
  if (user.principal_type === 'PLATFORM_ADMIN') return '/platform/diagnostics';
  return '/select-org';
}

/**
 * Penjaga halaman tamu (login, register, lupa/reset kata sandi).
 * Jika pengguna sudah memiliki sesi aktif, langsung dialihkan ke ruang kerja atau portal yang sesuai.
 */
export function AuthGuestGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (meQuery.data) {
      router.replace(targetForUser(meQuery.data));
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
