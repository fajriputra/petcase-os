'use client';

import { Bell } from 'lucide-react';
import { useState } from 'react';
import { useOptionalSession } from '@/hooks/use-optional-session';
import {
  useMeNotifications,
  useSocialNotificationRealtime,
} from '@/hooks/use-social-notifications';
import { cn } from '@/lib/cn';
import { GlobalNotificationsDrawer } from './global-notifications-drawer';

export interface GlobalNotificationsBellProps {
  /**
   * Opsional: bila status login sudah diketahui oleh parent (`PublicNavbar` / `PlatformShell`),
   * kirim `true` atau `false` untuk menghindari pembacaan sesi tambahan.
   */
  isAuthenticated?: boolean;
  className?: string;
}

function AuthenticatedNotificationsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  useSocialNotificationRealtime(true);
  const notifQuery = useMeNotifications(true);

  const unreadCount = notifQuery.data?.unreadCount ?? 0;
  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka pusat notifikasi"
        aria-expanded={open}
        title={
          unreadCount > 0 ? `Pusat Notifikasi (${unreadCount} belum dibaca)` : 'Pusat Notifikasi'
        }
        className={cn(
          'touch-press relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink-soft shadow-sm transition-colors hover:bg-paper-deep hover:text-ink',
          className,
        )}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} notifikasi belum dibaca`}
            className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
          >
            {badgeText}
          </span>
        )}
      </button>

      <GlobalNotificationsDrawer
        open={open}
        isAuthenticated
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function SessionAwareNotificationsBell({ className }: { className?: string }) {
  const sessionQuery = useOptionalSession();
  if (!sessionQuery.data) {
    return null;
  }
  return <AuthenticatedNotificationsBell className={className} />;
}

/**
 * Tombol lonceng notifikasi global untuk seluruh akun yang sedang login.
 * Tidak merender apapun dan tidak memanggil API/SSE sama sekali untuk pengunjung tamu.
 */
export function GlobalNotificationsBell({
  isAuthenticated,
  className,
}: GlobalNotificationsBellProps) {
  if (isAuthenticated === false) {
    return null;
  }
  if (isAuthenticated === true) {
    return <AuthenticatedNotificationsBell className={className} />;
  }
  return <SessionAwareNotificationsBell className={className} />;
}
