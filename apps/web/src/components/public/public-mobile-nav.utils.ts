import { Compass, HeartHandshake, Home, LayoutDashboard, ShoppingBag, Siren } from 'lucide-react';
import type { MobileBottomNavItem } from '@/components/shared/mobile-bottom-nav.types';
import type { PublicBottomNavBuildInput } from './public-mobile-nav.types';

export function isPublicBottomTabActive(pathname: string, tabId: string): boolean {
  if (tabId === 'home') return pathname === '/';
  if (tabId === 'products') return pathname.startsWith('/discover/products');
  if (tabId === 'discover') {
    return (
      (pathname.startsWith('/discover') && !pathname.startsWith('/discover/products')) ||
      pathname.startsWith('/stores')
    );
  }
  if (tabId === 'emergency') return pathname.startsWith('/emergency');
  if (tabId === 'account') {
    return (
      pathname.startsWith('/portal') ||
      pathname.startsWith('/app') ||
      pathname.startsWith('/select-org') ||
      pathname.startsWith('/platform') ||
      pathname.startsWith('/me')
    );
  }
  return false;
}

export function buildPublicBottomNavItems({
  pathname,
  workspaceHref,
  workspaceShortLabel,
  isBusinessOrPlatform,
}: PublicBottomNavBuildInput): MobileBottomNavItem[] {
  return [
    {
      id: 'home',
      label: 'Beranda',
      href: '/',
      icon: Home,
      active: isPublicBottomTabActive(pathname, 'home'),
    },
    {
      id: 'discover',
      label: 'Direktori',
      href: '/discover',
      icon: Compass,
      active: isPublicBottomTabActive(pathname, 'discover'),
    },
    {
      id: 'products',
      label: 'Belanja',
      href: '/discover/products',
      icon: ShoppingBag,
      active: isPublicBottomTabActive(pathname, 'products'),
    },
    {
      id: 'emergency',
      label: 'IGD 24J',
      href: '/emergency',
      icon: Siren,
      urgent: true,
      active: isPublicBottomTabActive(pathname, 'emergency'),
    },
    {
      id: 'account',
      label: isBusinessOrPlatform ? workspaceShortLabel : 'Portal',
      href: isBusinessOrPlatform ? workspaceHref : '/portal',
      icon: isBusinessOrPlatform ? LayoutDashboard : HeartHandshake,
      active: isPublicBottomTabActive(pathname, 'account'),
    },
  ];
}
