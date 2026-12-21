'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getWebEnv } from '@/lib/env';
import { toast } from '@/stores/toast.store';

interface PortalRealtimeMessagePayload {
  event_type: string;
  title?: string;
  message?: string;
  invalidate_keys?: string[];
}

export function usePortalRealtime(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') {
      return;
    }

    const baseUrl = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/realtime/portal-stream`;
    const es = new EventSource(url, { withCredentials: true });

    const onEvent = (evt: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(evt.data) as PortalRealtimeMessagePayload;
        void queryClient.invalidateQueries({ queryKey: ['portal'] });
        if (parsed.message) {
          toast.info(parsed.title ? `${parsed.title}: ${parsed.message}` : parsed.message);
        }
      } catch {
        // abaikan event malformed
      }
    };

    es.addEventListener('petcare_event', onEvent as EventListener);
    return () => {
      es.removeEventListener('petcare_event', onEvent as EventListener);
      es.close();
    };
  }, [enabled, queryClient]);
}
