'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getWebEnv } from '@/lib/env';
import { toast } from '@/stores/toast.store';

interface RealtimeMessagePayload {
  event_type: string;
  title?: string;
  message?: string;
  invalidate_keys?: string[];
}

export function useBranchRealtime(
  organizationId: string | undefined,
  branchId: string | undefined,
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!organizationId || !branchId || typeof EventSource === 'undefined') {
      return;
    }

    const baseUrl = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/realtime/branch-stream?organization_id=${encodeURIComponent(organizationId)}&branch_id=${encodeURIComponent(branchId)}`;
    const es = new EventSource(url, { withCredentials: true });

    const onEvent = (evt: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(evt.data) as RealtimeMessagePayload;
        const keys = parsed.invalidate_keys ?? [];
        if (keys.length > 0) {
          void queryClient.invalidateQueries({
            predicate: (query) =>
              query.queryKey.some((part) => typeof part === 'string' && keys.includes(part)),
          });
        }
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
  }, [organizationId, branchId, queryClient]);
}
