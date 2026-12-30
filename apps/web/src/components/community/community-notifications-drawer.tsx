'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, MessageCircle, Repeat2, Sparkles, Stethoscope, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { COMMUNITY_NOTIFICATION_LABELS } from './community.constants';
import { normalizeNotificationsEnvelope } from './community.utils';

export interface CommunityNotificationsDrawerProps {
  open: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
}

function renderNotifIcon(type: string) {
  switch (type) {
    case 'VET_ANSWER':
      return <Stethoscope className="h-4 w-4 text-forest-700" aria-hidden="true" />;
    case 'FOLLOW':
      return <UserPlus className="h-4 w-4 text-sky-700" aria-hidden="true" />;
    case 'REPOST':
      return <Repeat2 className="h-4 w-4 text-teal-700" aria-hidden="true" />;
    case 'REACTION':
      return <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />;
    default:
      return <MessageCircle className="h-4 w-4 text-clay-600" aria-hidden="true" />;
  }
}

/**
 * Drawer fixed-footer Notifikasi Komunitas Pawsnora.
 */
export function CommunityNotificationsDrawer({
  open,
  isAuthenticated,
  onClose,
}: CommunityNotificationsDrawerProps) {
  const qc = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ['community', 'notifications'],
    enabled: open && isAuthenticated,
    staleTime: 15_000,
    queryFn: async () => {
      const res = await apiRequest<unknown>('/community/notifications?page=1&page_size=30');
      return normalizeNotificationsEnvelope(res);
    },
  });

  const readAllMutation = useMutation({
    mutationFn: () => apiRequest('/community/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Semua notifikasi ditandai sudah dibaca.');
      void qc.invalidateQueries({ queryKey: ['community', 'notifications'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui status notifikasi.'));
    },
  });

  const items = notifQuery.data?.items ?? [];
  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Notifikasi Komunitas"
      description={
        unreadCount > 0
          ? `${unreadCount} aktivitas baru dari sesama pemilik anabul dan dokter hewan.`
          : 'Pantau balasan komentar, mention, reaksi, dan pengikut baru Anda.'
      }
      size="sm"
      footer={
        <>
          {unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              loading={readAllMutation.isPending}
              iconLeft={<CheckCheck className="h-4 w-4" aria-hidden="true" />}
              onClick={() => readAllMutation.mutate()}
            >
              Tandai Semua Dibaca
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      {notifQuery.isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Bell className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada notifikasi"
          description="Saat seseorang menyebut @handle Anda, membalas komentar, atau dokter hewan menjawab pertanyaan Anda, kabarnya akan muncul di sini."
        />
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const actionLabel = COMMUNITY_NOTIFICATION_LABELS[item.type] ?? 'berinteraksi dengan Anda';
            const href = item.post_id
              ? `/community/post/${item.post_id}`
              : `/community/u/${encodeURIComponent(item.actor_handle_snapshot)}`;
            return (
              <Link
                key={item.id}
                href={href}
                onClick={onClose}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3 transition-colors hover:border-forest-300',
                  item.is_read
                    ? 'border-line bg-white hover:bg-paper/45'
                    : 'border-forest-200 bg-forest-50/50 hover:bg-forest-50',
                )}
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-line">
                  {renderNotifIcon(item.type)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug text-ink">
                    <strong className="font-semibold">{item.actor_name_snapshot}</strong>{' '}
                    <span className="text-ink-mute">@{item.actor_handle_snapshot}</span>{' '}
                    <span>{actionLabel}</span>
                  </p>
                  {item.excerpt && (
                    <p className="mt-1 line-clamp-2 text-xs text-ink-soft">“{item.excerpt}”</p>
                  )}
                  <p className="mt-1 text-[11px] text-ink-mute">
                    {formatRelativeTime(item.created_at)}
                  </p>
                </div>
                {!item.is_read && (
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-forest-600"
                    aria-label="Belum dibaca"
                  />
                )}
              </Link>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}
