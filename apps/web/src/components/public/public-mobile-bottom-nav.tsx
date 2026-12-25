'use client';

import { usePathname } from 'next/navigation';
import { MobileBottomNavBar } from '@/components/shared/mobile-bottom-nav-bar';
import type { PublicMobileBottomNavProps } from './public-mobile-nav.types';
import { buildPublicBottomNavItems } from './public-mobile-nav.utils';

/**
 * Bottom Navigation Bar khusus halaman publik Pawsnora di layar seluler (`< lg`).
 */
export function PublicMobileBottomNav({
  workspaceHref,
  workspaceShortLabel,
  isBusinessOrPlatform,
}: PublicMobileBottomNavProps) {
  const pathname = usePathname();
  const items = buildPublicBottomNavItems({
    pathname,
    workspaceHref,
    workspaceShortLabel,
    isBusinessOrPlatform,
  });

  return <MobileBottomNavBar items={items} ariaLabel="Navigasi bawah Pawsnora" />;
}
