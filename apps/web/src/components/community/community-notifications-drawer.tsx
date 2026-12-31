'use client';

import { GlobalNotificationsDrawer } from '@/components/notifications/global-notifications-drawer';

export interface CommunityNotificationsDrawerProps {
  open: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
}

/**
 * Drawer fixed-footer Notifikasi Komunitas Pawsnora — mendelegasikan penuh ke
 * `GlobalNotificationsDrawer` agar seluruh 14 tipe notifikasi, mark-read per item,
 * dan tab Pengaturan (termasuk opt-in Hewan Hilang) tersinkron penuh.
 */
export function CommunityNotificationsDrawer({
  open,
  isAuthenticated,
  onClose,
}: CommunityNotificationsDrawerProps) {
  return (
    <GlobalNotificationsDrawer
      open={open}
      isAuthenticated={isAuthenticated}
      onClose={onClose}
      title="Notifikasi Komunitas"
    />
  );
}
