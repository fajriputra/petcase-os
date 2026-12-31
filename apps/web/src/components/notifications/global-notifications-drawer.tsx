'use client';

import {
  AlertTriangle,
  AtSign,
  Bell,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileEdit,
  Heart,
  MessageCircle,
  Repeat2,
  Save,
  Sparkles,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { TabBar, type TabItem } from '@/components/ui/tab-bar';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMeNotifications,
} from '@/hooks/use-social-notifications';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/format';
import {
  getSocialNotificationMeta,
  resolveNotificationHref,
  SOCIAL_NOTIFICATION_TONE_CLASSES,
} from '@/lib/social-notifications.constants';
import type {
  SocialNotificationIconKey,
  SocialNotificationItem,
} from '@/lib/social-notifications.types';
import { SocialNotificationPreferencesPanel } from './social-notification-preferences-panel';

export type GlobalNotificationsTabId = 'notifications' | 'settings';

export interface GlobalNotificationsDrawerProps {
  open: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
  title?: string;
  initialTab?: GlobalNotificationsTabId;
}

const PREFERENCES_FORM_ID = 'global-social-notification-preferences-form';

const DRAWER_TABS: readonly TabItem<GlobalNotificationsTabId>[] = [
  { id: 'notifications', label: 'Notifikasi' },
  { id: 'settings', label: 'Pengaturan' },
];

function renderNotificationIcon(icon: SocialNotificationIconKey, className: string) {
  switch (icon) {
    case 'at_sign':
      return <AtSign className={className} aria-hidden="true" />;
    case 'stethoscope':
      return <Stethoscope className={className} aria-hidden="true" />;
    case 'alert_triangle':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'book_open':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'check_circle':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'file_edit':
      return <FileEdit className={className} aria-hidden="true" />;
    case 'clock':
      return <Clock className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'user_plus':
      return <UserPlus className={className} aria-hidden="true" />;
    case 'repeat':
      return <Repeat2 className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'message_circle':
    default:
      return <MessageCircle className={className} aria-hidden="true" />;
  }
}

function badgeToneForNotification(type: SocialNotificationItem['type']) {
  switch (type) {
    case 'LOST_PET_ALERT':
      return 'danger' as const;
    case 'ARTICLE_APPROVED':
      return 'ok' as const;
    case 'ARTICLE_REJECTED':
    case 'ARTICLE_PENDING_REVIEW':
      return 'warn' as const;
    case 'VET_ANSWER':
    case 'NEW_ARTICLE':
    case 'NEW_POST':
    case 'MENTION':
      return 'forest' as const;
    default:
      return 'neutral' as const;
  }
}

/**
 * Drawer fixed-footer Pusat Notifikasi Global Pawsnora dengan tab Notifikasi & Pengaturan.
 */
export function GlobalNotificationsDrawer({
  open,
  isAuthenticated,
  onClose,
  title = 'Pusat Notifikasi',
  initialTab = 'notifications',
}: GlobalNotificationsDrawerProps) {
  const [activeTab, setActiveTab] = useState<GlobalNotificationsTabId>(initialTab);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const notifQuery = useMeNotifications(open && isAuthenticated, 25);
  const markReadMutation = useMarkNotificationRead();
  const readAllMutation = useMarkAllNotificationsRead();

  const items = notifQuery.data?.items ?? [];
  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  function handleItemClick(item: SocialNotificationItem) {
    if (!item.is_read) {
      markReadMutation.mutate(item.id);
    }
    onClose();
  }

  const description =
    activeTab === 'settings'
      ? 'Atur jenis pemberitahuan in-app, push HP, email moderasi, serta peringatan Hewan Hilang di kota Anda.'
      : unreadCount > 0
        ? `${unreadCount} notifikasi belum dibaca dari komunitas, panduan artikel, dan aktivitas akun Anda.`
        : 'Pantau interaksi komunitas, jawaban dokter hewan, peringatan hewan hilang, dan status artikel Anda.';

  const footer =
    activeTab === 'settings' ? (
      <>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={savingPrefs}>
          Tutup
        </Button>
        <Button
          type="submit"
          form={PREFERENCES_FORM_ID}
          variant="primary"
          size="sm"
          loading={savingPrefs}
          iconLeft={<Save className="h-4 w-4" aria-hidden="true" />}
        >
          Simpan Pengaturan
        </Button>
      </>
    ) : (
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
    );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="md"
      footer={footer}
    >
      <div className="space-y-4">
        <TabBar tabs={DRAWER_TABS} activeTab={activeTab} onChange={setActiveTab} />

        {activeTab === 'settings' ? (
          <SocialNotificationPreferencesPanel
            formId={PREFERENCES_FORM_ID}
            enabled={open && isAuthenticated}
            onSavingChange={setSavingPrefs}
          />
        ) : notifQuery.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : notifQuery.isError ? (
          <ErrorState error={notifQuery.error} onRetry={() => void notifQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada notifikasi"
            description="Saat ada sebutan @handle, balasan komentar, jawaban dokter hewan, peringatan hewan hilang di kota Anda, atau kabar artikel baru, semuanya akan tampil di sini."
          />
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const meta = getSocialNotificationMeta(item.type);
              const toneStyle = SOCIAL_NOTIFICATION_TONE_CLASSES[meta.tone];
              const href = resolveNotificationHref(item);
              const isLostPet = item.type === 'LOST_PET_ALERT';
              const cleanHandle = item.actor_handle_snapshot.replace(/^@+/, '');

              return (
                <Link
                  key={item.id}
                  href={href}
                  onClick={() => handleItemClick(item)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 transition-colors',
                    isLostPet && !item.is_read
                      ? 'border-danger-500/35 bg-danger-50/60 hover:border-danger-500/60 hover:bg-danger-50'
                      : !item.is_read
                        ? 'border-forest-200 bg-forest-50/50 hover:border-forest-500/50 hover:bg-forest-50'
                        : 'border-line bg-white hover:border-forest-200 hover:bg-paper/45',
                  )}
                >
                  <div
                    className={cn(
                      'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1',
                      toneStyle.iconBg,
                    )}
                  >
                    {renderNotificationIcon(meta.icon, cn('h-4 w-4', toneStyle.iconText))}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={badgeToneForNotification(item.type)}>{meta.badgeLabel}</Badge>
                      <span className="text-[11px] text-ink-mute">
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>

                    {item.title && (
                      <p className="text-xs font-semibold leading-snug text-ink">{item.title}</p>
                    )}

                    <p className="text-xs leading-snug text-ink-soft">
                      <strong className="font-semibold text-ink">
                        {item.actor_name_snapshot}
                      </strong>
                      {cleanHandle && (
                        <span className="text-ink-mute"> @{cleanHandle}</span>
                      )}{' '}
                      <span>{meta.actionLabel}</span>
                    </p>

                    {item.excerpt && (
                      <p className="line-clamp-2 text-xs text-ink-soft">“{item.excerpt}”</p>
                    )}
                  </div>

                  {!item.is_read && (
                    <span
                      className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', toneStyle.dot)}
                      aria-label="Belum dibaca"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}
