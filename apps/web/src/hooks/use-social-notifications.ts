'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import { DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES } from '@/lib/social-notifications.constants';
import type {
  SocialNotificationItem,
  SocialNotificationsListData,
  UpdateSocialNotificationPreferencesPayload,
  UserSocialNotificationPreferences,
} from '@/lib/social-notifications.types';
import { toast } from '@/stores/toast.store';

interface PortalRealtimeNotificationEvent {
  event_type?: string;
  title?: string;
  message?: string;
  invalidate_keys?: string[];
}

export function normalizeSocialNotificationsEnvelope(
  raw: unknown,
  fallbackPageSize = 25,
): SocialNotificationsListData {
  const empty: SocialNotificationsListData = {
    items: [],
    unreadCount: 0,
    page: 1,
    pageSize: fallbackPageSize,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  };

  if (!raw || typeof raw !== 'object') return empty;

  const envelope = raw as Record<string, unknown>;
  let items: SocialNotificationItem[] = [];
  let explicitUnread: number | null = null;

  if (typeof envelope['unread_count'] === 'number') {
    explicitUnread = envelope['unread_count'];
  }

  const meta =
    envelope['meta'] && typeof envelope['meta'] === 'object'
      ? (envelope['meta'] as Record<string, unknown>)
      : null;

  if (meta && typeof meta['unread_count'] === 'number') {
    explicitUnread = meta['unread_count'];
  }

  const dataField = envelope['data'];
  if (Array.isArray(dataField)) {
    items = dataField as SocialNotificationItem[];
  } else if (dataField && typeof dataField === 'object') {
    const inner = dataField as Record<string, unknown>;
    if (Array.isArray(inner['data'])) {
      items = inner['data'] as SocialNotificationItem[];
    }
    if (typeof inner['unread_count'] === 'number') {
      explicitUnread = inner['unread_count'];
    }
  }

  const computedUnread = items.filter((item) => !item.is_read).length;

  return {
    items,
    unreadCount: explicitUnread !== null ? explicitUnread : computedUnread,
    page: typeof meta?.['page'] === 'number' ? meta['page'] : 1,
    pageSize: typeof meta?.['page_size'] === 'number' ? meta['page_size'] : fallbackPageSize,
    total: typeof meta?.['total'] === 'number' ? meta['total'] : items.length,
    totalPages: typeof meta?.['total_pages'] === 'number' ? meta['total_pages'] : 1,
    hasNext: Boolean(meta?.['has_next']),
    hasPrev: Boolean(meta?.['has_prev']),
  };
}

/**
 * Mengambil daftar notifikasi global akun yang sedang login (`GET /me/notifications`).
 * Wajib `enabled = false` untuk tamu agar tidak ada request 401 sama sekali.
 */
export function useMeNotifications(enabled: boolean, pageSize = 25) {
  const queryKey =
    pageSize === 25
      ? (['me', 'notifications'] as const)
      : (['me', 'notifications', pageSize] as const);

  return useQuery<SocialNotificationsListData>({
    queryKey,
    enabled: Boolean(enabled),
    staleTime: 15_000,
    retry: false,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: '1',
        page_size: String(pageSize),
        unread_only: 'false',
      });
      const res = await apiRequest<SocialNotificationItem[]>(
        `/me/notifications?${qs.toString()}`,
      );
      return normalizeSocialNotificationsEnvelope(res, pageSize);
    },
  });
}

/**
 * Mengambil preferensi notifikasi global & opt-in Hewan Hilang (`GET /me/notification-preferences`).
 */
export function useSocialNotificationPreferences(enabled: boolean) {
  return useQuery<UserSocialNotificationPreferences>({
    queryKey: ['me', 'notification-preferences'],
    enabled: Boolean(enabled),
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const res = await apiRequest<UserSocialNotificationPreferences>(
        '/me/notification-preferences',
      );
      return {
        ...DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES,
        ...(res.data ?? {}),
      };
    },
  });
}

/**
 * Menandai satu notifikasi sebagai sudah dibaca (`PATCH /me/notifications/:id/read`).
 */
export function useMarkNotificationRead() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ marked_read: boolean }>(
        `/me/notifications/${encodeURIComponent(id)}/read`,
        { method: 'PATCH' },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['me', 'notifications'] });
      void qc.invalidateQueries({ queryKey: ['community', 'notifications'] });
    },
  });
}

/**
 * Menandai seluruh notifikasi sebagai sudah dibaca (`POST /me/notifications/read-all`).
 */
export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiRequest<{ marked_read: boolean }>('/me/notifications/read-all', {
        method: 'POST',
      }),
    onSuccess: () => {
      toast.success('Semua notifikasi ditandai sudah dibaca.');
      void qc.invalidateQueries({ queryKey: ['me', 'notifications'] });
      void qc.invalidateQueries({ queryKey: ['community', 'notifications'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui status notifikasi.'));
    },
  });
}

/**
 * Memperbarui preferensi notifikasi pengguna (`PUT /me/notification-preferences`).
 */
export function useUpdateSocialNotificationPreferences() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSocialNotificationPreferencesPayload) =>
      apiRequest<UserSocialNotificationPreferences>('/me/notification-preferences', {
        method: 'PUT',
        body: payload,
      }),
    onSuccess: (res) => {
      if (res.data) {
        qc.setQueryData<UserSocialNotificationPreferences>(['me', 'notification-preferences'], {
          ...DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES,
          ...res.data,
        });
      }
      toast.success('Pengaturan notifikasi berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: ['me', 'notification-preferences'] });
      void qc.invalidateQueries({ queryKey: ['me', 'notifications'] });
      void qc.invalidateQueries({ queryKey: ['community', 'notifications'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan pengaturan notifikasi.'));
    },
  });
}

type RealtimeSubscriber = () => void;

const realtimeSubscribers = new Set<RealtimeSubscriber>();
let sharedEventSource: EventSource | null = null;
let sharedListener: EventListener | null = null;
let lastToastFingerprint = '';
let lastToastAtMs = 0;

function isSocialNotificationRealtimeEvent(parsed: PortalRealtimeNotificationEvent): boolean {
  if (parsed.event_type === 'social.notification.received') {
    return true;
  }
  const keys = parsed.invalidate_keys ?? [];
  return keys.includes('me-notifications') || keys.includes('community-notifications');
}

function attachSharedSocialRealtime(onInvalidate: RealtimeSubscriber): () => void {
  realtimeSubscribers.add(onInvalidate);

  if (!sharedEventSource && typeof EventSource !== 'undefined') {
    const baseUrl = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/realtime/portal-stream`;
    const es = new EventSource(url, { withCredentials: true });

    const onEvent = (evt: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(evt.data) as PortalRealtimeNotificationEvent;
        if (!isSocialNotificationRealtimeEvent(parsed)) {
          return;
        }
        for (const notify of realtimeSubscribers) {
          notify();
        }
        const title = parsed.title?.trim();
        if (title) {
          const message = parsed.message?.trim();
          const text = message ? `${title} — ${message}` : title;
          const now = Date.now();
          if (text !== lastToastFingerprint || now - lastToastAtMs > 1500) {
            lastToastFingerprint = text;
            lastToastAtMs = now;
            toast.info(text);
          }
        }
      } catch {
        // Abaikan event malformed
      }
    };

    sharedEventSource = es;
    sharedListener = onEvent as EventListener;
    es.addEventListener('petcare_event', sharedListener);
  }

  return () => {
    realtimeSubscribers.delete(onInvalidate);
    if (realtimeSubscribers.size === 0 && sharedEventSource) {
      if (sharedListener) {
        sharedEventSource.removeEventListener('petcare_event', sharedListener);
      }
      sharedEventSource.close();
      sharedEventSource = null;
      sharedListener = null;
    }
  };
}

/**
 * Sinkronisasi SSE realtime untuk notifikasi sosial & artikel via `/realtime/portal-stream`.
 * Menggunakan koneksi tunggal bersama (ref-counted) agar tidak membuka duplikat stream,
 * dan otomatis menutup koneksi saat unmount atau logout (`enabled = false`).
 */
export function useSocialNotificationRealtime(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') {
      return;
    }

    const handleInvalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['community', 'notifications'] });
    };

    return attachSharedSocialRealtime(handleInvalidate);
  }, [enabled, queryClient]);
}
