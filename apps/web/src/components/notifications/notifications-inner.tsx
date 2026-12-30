'use client';

import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, Send, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { NOTIFICATION_PREFERENCE_MATRIX } from './notifications.constants';
import type {
  NotificationChannelType,
  NotificationPreferenceItem,
  NotificationsInnerProps,
  NotificationsListResponse,
} from './notifications.types';

export function NotificationsInner({
  orgId,
  branchId,
  canSendTest = false,
  onRefresh,
}: NotificationsInnerProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const listQuery = useInfiniteQuery({
    queryKey: ['notifications', orgId, 'list'],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const res = await apiRequest<NotificationsListResponse>(
        `/notifications?page=${Number(pageParam)}&page_size=10`,
        { organizationId: orgId, branchId },
      );
      return { data: res.data, meta: res.meta };
    },
    getNextPageParam: (lastPage) => {
      const meta = lastPage.meta;
      if (typeof meta?.page === 'number' && typeof meta?.total_pages === 'number') {
        return meta.page < meta.total_pages ? meta.page + 1 : undefined;
      }
      return undefined;
    },
  });

  const items = useMemo(
    () => (listQuery.data?.pages ?? []).flatMap((p) => p.data.items ?? []),
    [listQuery.data?.pages],
  );
  const unreadCount = listQuery.data?.pages[0]?.data.unread_count ?? 0;
  const totalItems = listQuery.data?.pages[0]?.meta?.total ?? items.length;

  const prefsQuery = useQuery({
    queryKey: ['notifications', orgId, 'prefs'],
    queryFn: async () =>
      (
        await apiRequest<{ items: NotificationPreferenceItem[] }>('/notifications/preferences', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  const markOneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notifications/${id}/read`, { method: 'PATCH', organizationId: orgId, branchId }),
    onSuccess: () => onRefresh(),
    onError: (e: Error) => toast.error(e.message),
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiRequest('/notifications/read-all', { method: 'POST', organizationId: orgId, branchId }),
    onSuccess: () => {
      toast.success('Seluruh notifikasi ditandai sudah dibaca.');
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sendTestMutation = useMutation({
    mutationFn: () =>
      apiRequest('/notifications/send-in-app', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          subject: 'Uji Notifikasi In-App Pawsnora',
          body: 'Kanal notifikasi operasional cabang aktif dan siap menerima pembaruan.',
        },
      }),
    onSuccess: () => {
      toast.success('Notifikasi uji coba berhasil dikirim.');
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const prefMutation = useMutation({
    mutationFn: (payload: {
      channel: NotificationChannelType;
      category: string;
      is_enabled: boolean;
    }) =>
      apiRequest('/notifications/preferences', {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: payload,
      }),
    onSuccess: () => {
      toast.success('Preferensi notifikasi diperbarui.');
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const prefMap = new Map(
    (prefsQuery.data ?? []).map((p) => [`${p.channel}:${p.category}`, p.is_enabled]),
  );

  return (
    <div className="space-y-6">
      <Panel
        title={`Kotak Masuk (${unreadCount} belum dibaca)`}
        description="Notifikasi operasional cabang dan pengingat penting tampil secara berurutan."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              iconLeft={<SlidersHorizontal className="h-3.5 w-3.5" />}
              onClick={() => setPrefsOpen(true)}
            >
              Preferensi Kanal
            </Button>
            {canSendTest && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={sendTestMutation.isPending}
                iconLeft={<Send className="h-3.5 w-3.5" />}
                onClick={() => sendTestMutation.mutate()}
              >
                Kirim Uji Coba
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              loading={markAllMutation.isPending}
              iconLeft={<CheckCheck className="h-3.5 w-3.5" />}
              onClick={() => markAllMutation.mutate()}
            >
              Tandai Semua Dibaca
            </Button>
          </div>
        }
      >
        {listQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : listQuery.isError ? (
          <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada notifikasi masuk"
            description="Pembaruan janji temu, pesanan toko online, dan peringatan stok akan muncul di sini."
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'rounded-xl border p-4 transition-colors',
                  item.is_read ? 'border-line bg-white' : 'border-forest-700/30 bg-forest-50/45',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-ink">
                        {item.subject ?? 'Notifikasi Operasional'}
                      </p>
                      {!item.is_read && <Badge tone="forest">Baru</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">{item.rendered_body}</p>
                    <p className="mt-1.5 text-xs text-ink-mute">
                      {formatDateTime(item.created_at)} · {formatEnumLabel(item.channel)}
                    </p>
                  </div>
                  {!item.is_read && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => markOneMutation.mutate(item.id)}
                    >
                      Tandai Dibaca
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={Boolean(listQuery.hasNextPage)}
              isFetchingNextPage={listQuery.isFetchingNextPage}
              onLoadMore={() => {
                if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
                  void listQuery.fetchNextPage();
                }
              }}
              totalLoaded={items.length}
              totalItems={totalItems}
              endLabel="Seluruh notifikasi ditampilkan"
            />
          </div>
        )}
      </Panel>

      <Drawer
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Preferensi Kanal Notifikasi"
        description="Pilih jenis notifikasi operasional yang ingin Anda terima."
        size="md"
        footer={
          <Button type="button" variant="secondary" onClick={() => setPrefsOpen(false)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          {NOTIFICATION_PREFERENCE_MATRIX.map((row) => {
            const key = `${row.channel}:${row.category}`;
            const checked = prefMap.get(key) ?? true;
            return (
              <div key={key} className="rounded-xl border border-line bg-paper/35 p-3.5">
                <CheckboxField
                  name={key}
                  label={row.label}
                  checked={checked}
                  onChange={(e) =>
                    prefMutation.mutate({
                      channel: row.channel,
                      category: row.category,
                      is_enabled: e.target.checked,
                    })
                  }
                />
              </div>
            );
          })}
        </div>
      </Drawer>
    </div>
  );
}
