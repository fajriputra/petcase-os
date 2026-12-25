import { describe, expect, it } from 'vitest';
import { selectWorkspaceMobileNavItems } from '@/components/layout/workspace-mobile-bottom-nav.utils';
import {
  buildPublicBottomNavItems,
  isPublicBottomTabActive,
} from '@/components/public/public-mobile-nav.utils';
import { WORKSPACE_NAV_GROUPS } from '@/components/workspace-shell.constants';
import { filterWorkspaceNavGroups } from '@/components/workspace-shell.utils';

describe('Mobile Bottom Navbar — Publik & Dashboard Bisnis', () => {
  it('menentukan status aktif tab publik secara akurat termasuk sub-rute kota dan etalase toko', () => {
    expect(isPublicBottomTabActive('/', 'home')).toBe(true);
    expect(isPublicBottomTabActive('/discover', 'discover')).toBe(true);
    expect(isPublicBottomTabActive('/discover/jakarta-selatan', 'discover')).toBe(true);
    expect(isPublicBottomTabActive('/stores/klinik-nusantara/MAIN', 'discover')).toBe(true);
    expect(isPublicBottomTabActive('/discover/products', 'discover')).toBe(false);
    expect(isPublicBottomTabActive('/discover/products', 'products')).toBe(true);
    expect(isPublicBottomTabActive('/emergency', 'emergency')).toBe(true);
    expect(isPublicBottomTabActive('/portal', 'account')).toBe(true);
  });

  it('membangun 5 tab Bottom Navbar publik dengan label akun dinamis sesuai tipe pengguna', () => {
    const guestItems = buildPublicBottomNavItems({
      pathname: '/',
      workspaceHref: '/select-org',
      workspaceShortLabel: 'Bisnis',
      isBusinessOrPlatform: false,
    });
    expect(guestItems).toHaveLength(5);
    expect(guestItems[4]?.label).toBe('Portal');
    expect(guestItems[4]?.href).toBe('/portal');
    expect(guestItems[3]?.urgent).toBe(true);

    const bizItems = buildPublicBottomNavItems({
      pathname: '/discover/products',
      workspaceHref: '/select-org',
      workspaceShortLabel: 'Bisnis',
      isBusinessOrPlatform: true,
    });
    expect(bizItems[2]?.active).toBe(true);
    expect(bizItems[4]?.label).toBe('Bisnis');
    expect(bizItems[4]?.href).toBe('/select-org');
  });

  it('memilih pintasan Bottom Navbar Dashboard Bisnis sesuai RBAC & Entitlement + slot Menu', () => {
    // Role Kasir Starter: hanya Dashboard, POS, Pelanggan (tidak punya klinis/RS)
    const cashierPerms = new Set(['pos.sale.execute', 'customer.read', 'ecommerce.read']);
    const starterEntitlements = new Set(['module.pos', 'module.inventory']);
    const visibleGroups = filterWorkspaceNavGroups(
      WORKSPACE_NAV_GROUPS,
      (code) => cashierPerms.has(code),
      (ent) => !ent || starterEntitlements.has(ent),
    );

    const navItems = selectWorkspaceMobileNavItems(
      visibleGroups,
      'pawtopia',
      '?branch=MAIN',
      'pos',
      false,
      () => undefined,
    );

    expect(navItems).toHaveLength(5);
    expect(navItems.map((i) => i.id)).toEqual([
      'dashboard',
      'pos',
      'ecommerce',
      'customers',
      '__menu__',
    ]);
    expect(navItems[1]?.active).toBe(true);
    expect(navItems[1]?.href).toBe('/org/pawtopia/pos?branch=MAIN');
    expect(navItems[4]?.label).toBe('Menu');
    expect(navItems[4]?.active).toBe(false);
  });

  it('menyorot tab Menu saat pengguna membuka halaman yang tidak berada di 4 pintasan utama', () => {
    const ownerGroups = filterWorkspaceNavGroups(
      WORKSPACE_NAV_GROUPS,
      () => true,
      () => true,
    );
    const navItems = selectWorkspaceMobileNavItems(
      ownerGroups,
      'klinik-nusantara',
      '',
      'settings/subscription',
      false,
      () => undefined,
    );

    expect(navItems).toHaveLength(5);
    expect(navItems[4]?.id).toBe('__menu__');
    expect(navItems[4]?.active).toBe(true);
  });
});
