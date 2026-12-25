import type { LucideIcon } from 'lucide-react';

export interface MobileBottomNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  active?: boolean;
  urgent?: boolean;
  badgeCount?: number;
  onClick?: () => void;
}

export interface MobileBottomNavBarProps {
  items: readonly MobileBottomNavItem[];
  ariaLabel: string;
}

export interface MobileBottomNavTabProps {
  item: MobileBottomNavItem;
}
