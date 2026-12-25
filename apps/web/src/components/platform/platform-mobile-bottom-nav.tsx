'use client';

import { MobileBottomNavBar } from '@/components/shared/mobile-bottom-nav-bar';
import type { MobileBottomNavItem } from '@/components/shared/mobile-bottom-nav.types';
import { PLATFORM_NAV_ITEMS } from './platform-console.constants';
import { PLATFORM_MOBILE_SHORT_LABELS } from './platform-mobile-bottom-nav.constants';
import type { PlatformMobileBottomNavProps } from './platform-mobile-bottom-nav.types';

/**
 * Bottom Navigation Bar seluler untuk Konsol Pemilik SaaS (`/platform/**`).
 */
export function PlatformMobileBottomNav({ pathname }: PlatformMobileBottomNavProps) {
  const items: MobileBottomNavItem[] = PLATFORM_NAV_ITEMS.map((item) => ({
    id: item.href,
    label: PLATFORM_MOBILE_SHORT_LABELS[item.href] ?? item.label,
    href: item.href,
    icon: item.icon,
    active: item.exact ? pathname === item.href : pathname.startsWith(item.href),
  }));

  return <MobileBottomNavBar items={items} ariaLabel="Navigasi bawah Konsol Pemilik SaaS" />;
}
