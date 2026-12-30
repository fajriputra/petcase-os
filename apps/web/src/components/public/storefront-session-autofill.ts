'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useOptionalSession } from '@/hooks/use-optional-session';
import {
  ApiClientError,
  apiRequest,
  clearBrowserSessionHint,
  hasBrowserSessionHint,
} from '@/lib/api-client';
import type { PortalDashboardPayload } from './portal.types';

export interface StorefrontSessionProfile {
  hasSession: boolean;
  isAuthenticated: boolean;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
}

/**
 * Membaca profil pelanggan yang sedang masuk secara aman pada halaman etalase publik.
 * Hanya mengirim permintaan ketika cookie penanda sesi (`pc_csrf`) tersedia sehingga
 * pengunjung tamu tidak memicu galat 401/403.
 */
export function useStorefrontSessionProfile(): StorefrontSessionProfile {
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
  }, []);

  const meQuery = useOptionalSession();

  const portalDashQuery = useQuery<PortalDashboardPayload | null>({
    queryKey: ['portal', 'me', 'dashboard'],
    enabled: hasSession,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      try {
        return (await apiRequest<PortalDashboardPayload>('/portal/me/dashboard')).data;
      } catch (err) {
        if (err instanceof ApiClientError && (err.isUnauthenticated || err.isForbidden)) {
          clearBrowserSessionHint();
          setHasSession(false);
          return null;
        }
        return null;
      }
    },
  });

  const portalProfile = portalDashQuery.data?.profile ?? null;
  const meUser = meQuery.data ?? null;

  const isAuthenticated = Boolean(hasSession && (portalProfile || meUser));
  const customerName = (portalProfile?.full_name ?? meUser?.full_name ?? '').trim();
  const customerPhone = (portalProfile?.phone ?? '').trim();
  const customerEmail = (portalProfile?.email ?? meUser?.email ?? '').trim();

  return {
    hasSession,
    isAuthenticated,
    customerName,
    customerPhone,
    customerEmail,
  };
}
