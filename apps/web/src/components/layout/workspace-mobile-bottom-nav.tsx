'use client';

import { MobileBottomNavBar } from '@/components/shared/mobile-bottom-nav-bar';
import type { WorkspaceMobileBottomNavProps } from './workspace-mobile-bottom-nav.types';
import { selectWorkspaceMobileNavItems } from './workspace-mobile-bottom-nav.utils';

/**
 * Bottom Navigation Bar seluler untuk Dashboard Bisnis yang adaptif mengikuti RBAC & Paket aktif.
 */
export function WorkspaceMobileBottomNav({
  orgSlug,
  branchSuffix,
  activeNavPath,
  visibleGroups,
  menuOpen,
  onOpenMenu,
}: WorkspaceMobileBottomNavProps) {
  const items = selectWorkspaceMobileNavItems(
    visibleGroups,
    orgSlug,
    branchSuffix,
    activeNavPath,
    menuOpen,
    onOpenMenu,
  );

  return <MobileBottomNavBar items={items} ariaLabel="Navigasi bawah ruang kerja bisnis" />;
}
