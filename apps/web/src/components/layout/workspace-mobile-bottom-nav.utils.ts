import { LayoutGrid } from 'lucide-react';
import type { MobileBottomNavItem } from '@/components/shared/mobile-bottom-nav.types';
import type { WorkspaceNavGroup, WorkspaceNavItem } from '../workspace-shell.types';
import {
  WORKSPACE_MOBILE_PRIORITY_PATHS,
  WORKSPACE_MOBILE_SHORT_LABELS,
} from './workspace-mobile-bottom-nav.constants';

/**
 * Memilih hingga 4 menu cepat teratas dari daftar menu yang sudah lolos RBAC & entitlement paket,
 * kemudian menambahkan tombol "Menu" di slot terakhir untuk membuka seluruh daftar navigasi.
 */
export function selectWorkspaceMobileNavItems(
  visibleGroups: readonly WorkspaceNavGroup[],
  orgSlug: string,
  branchSuffix: string,
  activeNavPath: string | undefined,
  menuOpen: boolean,
  onOpenMenu: () => void,
  maxQuickSlots = 4,
): MobileBottomNavItem[] {
  const allowedItems = visibleGroups.flatMap((g) => g.items);
  const byPath = new Map<string, WorkspaceNavItem>();
  for (const item of allowedItems) {
    byPath.set(item.path, item);
    if (item.children) {
      for (const child of item.children) {
        if (!byPath.has(child.path)) {
          byPath.set(child.path, child);
        }
      }
    }
  }

  const picked: WorkspaceNavItem[] = [];
  for (const path of WORKSPACE_MOBILE_PRIORITY_PATHS) {
    if (picked.length >= maxQuickSlots) break;
    const found = byPath.get(path);
    if (found) {
      picked.push(found);
    }
  }

  // Fallback bila role sangat spesifik dan belum memenuhi 4 slot dari daftar prioritas
  if (picked.length < maxQuickSlots) {
    const pickedPaths = new Set(picked.map((p) => p.path));
    for (const item of allowedItems) {
      if (picked.length >= maxQuickSlots) break;
      if (!pickedPaths.has(item.path)) {
        picked.push(item);
        pickedPaths.add(item.path);
      }
    }
  }

  const quickItems: MobileBottomNavItem[] = picked.map((item) => {
    const isItemActive =
      activeNavPath === item.path ||
      Boolean(item.children?.some((child) => child.path === activeNavPath));
    return {
      id: item.path,
      label: WORKSPACE_MOBILE_SHORT_LABELS[item.path] ?? item.label.split(' ')[0] ?? item.label,
      icon: item.icon,
      href: `/org/${orgSlug}/${item.path}${branchSuffix}`,
      active: !menuOpen && isItemActive,
    };
  });

  const isAnyQuickActive = quickItems.some((item) => item.active);
  const isMenuRouteActive = menuOpen || (Boolean(activeNavPath) && !isAnyQuickActive);

  return [
    ...quickItems,
    {
      id: '__menu__',
      label: 'Menu',
      icon: LayoutGrid,
      active: isMenuRouteActive,
      onClick: onOpenMenu,
    },
  ];
}
