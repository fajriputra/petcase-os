'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { CurrentUser } from '@/components/workspace-shell.types';
import {
  ApiClientError,
  apiRequest,
  clearBrowserSessionHint,
  hasBrowserSessionHint,
} from '@/lib/api-client';

/**
 * Hook pembacaan sesi opsional khusus halaman publik dan penjaga tamu.
 * Tidak memanggil `/me` atau `/auth/refresh` sama sekali ketika pengunjung belum login
 * (tidak ada cookie `pc_csrf`), sehingga bebas error 401/403 di DevTools & navigasi publik.
 */
export function useOptionalSession() {
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
  }, []);

  return useQuery<CurrentUser | null>({
    queryKey: ['me'],
    enabled: hasSession,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      try {
        return (await apiRequest<CurrentUser>('/me')).data;
      } catch (err) {
        if (err instanceof ApiClientError && (err.isUnauthenticated || err.isForbidden)) {
          clearBrowserSessionHint();
          setHasSession(false);
          return null;
        }
        throw err;
      }
    },
  });
}
