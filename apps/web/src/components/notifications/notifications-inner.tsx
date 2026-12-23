'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  NotificationsListResponse,
} from './notifications.types';

export function NotificationsInner({
  orgId,
  branchId,
  onRefresh,
}: {
  orgId: string;
  branchId: string | undefined;
  onRefresh: () => void;
}) {
  const listQuery = useQuery({
    queryKey: ['notifications', orgId, 'list'],
    queryFn: async () =>
      (
        await apiRequest<NotificationsListResponse>('/notifications', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)]">
      <Panel
        title={`Kotak Masuk (${listQuery.data?.unread_count ?? 0} belum dibaca)`}
        actions={
          <div className="flex flex-wrap gap-2">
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
        ) : (listQuery.data?.items ?? []).length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada notifikasi masuk"
            description="Pembaruan janji temu, pesanan toko online, dan peringatan stok akan muncul di sini."
          />
        ) : (
          <div className="space-y-2.5">
            {(listQuery.data?.items ?? []).map((item) => (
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
          </div>
        )}
      </Panel>

      <Panel
        title="Preferensi Kanal Notifikasi"
        description="Pilih jenis notifikasi yang ingin Anda terima."
      >
        <div className="space-y-3">
          {NOTIFICATION_PREFERENCE_MATRIX.map((row) => {
            const key = `${row.channel}:${row.category}`;
            const checked = prefMap.get(key) ?? true;
            return (
              <div key={key} className="rounded-xl border border-line bg-paper/35 p-3">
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
      </Panel>
    </div>
  );
}
