import { describe, expect, it } from 'vitest';
import { FINANCE_TABS } from '@/components/finance/finance.constants';
import {
  countEffectiveRolePermissions,
  filterRolePermissionMatrix,
} from '@/components/settings/role-permissions-matrix.utils';
import { filterAuthorizedTabs, matchesPermissionRule } from '@/components/ui/tab-bar.utils';
import { WORKSPACE_NAV_GROUPS } from '@/components/workspace-shell.constants';
import {
  createEntitlementChecker,
  evaluateWorkspaceNavAccess,
  filterWorkspaceNavGroups,
  findLongestMatchingNavItem,
} from '@/components/workspace-shell.utils';

describe('RBAC Level Tab (filterAuthorizedTabs & matchesPermissionRule)', () => {
  it('menyembunyikan seluruh tab jika akun tidak memiliki izin apa pun pada menu', () => {
    const can = () => false;
    const result = filterAuthorizedTabs(FINANCE_TABS, can);
    expect(result).toHaveLength(0);
  });

  it('hanya menampilkan tab 2 (Biaya Operasional) jika akun hanya punya izin tab 2', () => {
    const allowed = new Set(['finance.payment.record']);
    const can = (code: string) => allowed.has(code);
    const result = filterAuthorizedTabs(FINANCE_TABS, can);
    expect(result.map((t) => t.id)).toEqual(['expenses']);
  });

  it('menghormati entitlement modul pada tab Promo & Loyalitas', () => {
    const allowed = new Set(['finance.invoice.read', 'promo.voucher.manage']);
    const can = (code: string) => allowed.has(code);

    const withLoyalty = filterAuthorizedTabs(FINANCE_TABS, can, () => true);
    expect(withLoyalty.map((t) => t.id)).toEqual(['invoices', 'promo-loyalty']);

    const withoutLoyalty = filterAuthorizedTabs(
      FINANCE_TABS,
      can,
      (feature) => feature !== 'module.loyalty',
    );
    expect(withoutLoyalty.map((t) => t.id)).toEqual(['invoices']);
  });

  it('matchesPermissionRule mendukung aturan string tunggal maupun daftar izin OR', () => {
    const can = (code: string) => code === 'loyalty.manage';
    expect(matchesPermissionRule('finance.invoice.read', can)).toBe(false);
    expect(matchesPermissionRule(['promo.voucher.manage', 'loyalty.manage'], can)).toBe(true);
    expect(matchesPermissionRule(null, can)).toBe(true);
  });
});

describe('Filter Sidebar Navigasi (RBAC + Modul Paket Fail-Closed)', () => {
  const starterEntitlements = [
    {
      feature_code: 'module.clinical',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.pharmacy',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.inventory',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
    {
      feature_code: 'module.procurement',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.hospital',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.surgery',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.pos',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
    {
      feature_code: 'module.grooming',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
    {
      feature_code: 'module.boarding',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
    {
      feature_code: 'module.webhooks',
      entitlement_type: 'BOOLEAN',
      is_enabled: false,
      limit_value: null,
    },
    {
      feature_code: 'module.whatsapp',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
    {
      feature_code: 'module.loyalty',
      entitlement_type: 'BOOLEAN',
      is_enabled: true,
      limit_value: null,
    },
  ];

  it('createEntitlementChecker bersikap fail-closed untuk kode modul tidak dikenal atau nonaktif', () => {
    const hasEntitlement = createEntitlementChecker(starterEntitlements);
    expect(hasEntitlement(undefined)).toBe(true);
    expect(hasEntitlement('module.pos')).toBe(true);
    expect(hasEntitlement('module.clinical')).toBe(false);
    expect(hasEntitlement('module.unknown_fake')).toBe(false);
  });

  it('paket PETSHOP_STARTER menyembunyikan seluruh menu Klinis, Farmasi, Lab, Rawat Inap, Bedah, Akuntansi, dan AI', () => {
    const hasEntitlement = createEntitlementChecker(starterEntitlements);
    const groups = filterWorkspaceNavGroups(WORKSPACE_NAV_GROUPS, () => true, hasEntitlement);
    const paths = groups.flatMap((g) => g.items.map((i) => i.path));

    expect(paths).toContain('pos');
    expect(paths).toContain('finance');
    expect(paths).toContain('inventory');
    expect(paths).toContain('pet-services');
    expect(paths).not.toContain('clinical/encounters');
    expect(paths).not.toContain('laboratory');
    expect(paths).not.toContain('pharmacy');
    expect(paths).not.toContain('hospital');
    expect(paths).not.toContain('hospital-advanced');
    expect(paths).not.toContain('surgery');
    expect(paths).not.toContain('accounting');
    expect(paths).not.toContain('intelligence');
  });

  it('menyembunyikan menu multi-tab jika izin staf hanya cocok ke tab yang modulnya terkunci paket', () => {
    const hasEntitlement = createEntitlementChecker(starterEntitlements);

    // Staf hanya punya izin webhook (module.webhooks = false di Starter) -> menu Integrasi disembunyikan
    const webhookOnlyPaths = filterWorkspaceNavGroups(
      WORKSPACE_NAV_GROUPS,
      (code) => code === 'integration.webhook.manage',
      hasEntitlement,
    ).flatMap((g) => g.items.map((i) => i.path));
    expect(webhookOnlyPaths).not.toContain('settings/integrations');

    // Staf hanya punya izin pengadaan PO (module.procurement = false di Starter) -> menu Inventaris disembunyikan
    const procurementOnlyPaths = filterWorkspaceNavGroups(
      WORKSPACE_NAV_GROUPS,
      (code) => code === 'procurement.po.manage',
      hasEntitlement,
    ).flatMap((g) => g.items.map((i) => i.path));
    expect(procurementOnlyPaths).not.toContain('inventory');

    // Alasan penolakan untuk akses langsung URL mengembalikan 'entitlement'
    const invItem = WORKSPACE_NAV_GROUPS.flatMap((g) => g.items).find(
      (i) => i.path === 'inventory',
    );
    expect(
      evaluateWorkspaceNavAccess(
        invItem!,
        (code) => code === 'procurement.po.manage',
        hasEntitlement,
      ),
    ).toEqual({ allowed: false, deniedReason: 'entitlement' });
  });

  it('menyembunyikan grup sidebar yang kosong dan mencocokkan longest-prefix rute turunan', () => {
    const hasEntitlement = createEntitlementChecker(starterEntitlements);
    const cashierPerms = new Set(['pos.sale.execute', 'customer.read']);
    const groups = filterWorkspaceNavGroups(
      WORKSPACE_NAV_GROUPS,
      (code) => cashierPerms.has(code),
      hasEntitlement,
    );

    // Grup Penagihan & Tata kelola tidak tampil karena Kasir tidak punya izin di dalamnya
    expect(groups.map((g) => g.label)).not.toContain('Penagihan');
    expect(groups.map((g) => g.label)).not.toContain('Tata kelola');

    // Longest-prefix match membedakan /pos/history dari /pos
    const matched = findLongestMatchingNavItem(
      '/org/pawtopia-hotel/pos/history',
      'pawtopia-hotel',
      WORKSPACE_NAV_GROUPS,
    );
    expect(matched?.path).toBe('pos/history');
  });
});

describe('Matriks Visual Peran & Izin (filterRolePermissionMatrix)', () => {
  it('menyembunyikan menu & tab di luar paket langganan aktif', () => {
    const enabledModules = new Set(['module.pos', 'module.inventory']);
    const menus = filterRolePermissionMatrix({
      allPermissions: [],
      hasEntitlement: (feature) => !feature || enabledModules.has(feature),
      can: () => true,
    });
    const ids = menus.map((m) => m.id);
    expect(ids).toContain('finance');
    expect(ids).toContain('inventory');
    expect(ids).not.toContain('accounting');
    expect(ids).not.toContain('surgery');
    expect(ids).not.toContain('hospital');
    expect(ids).not.toContain('clinical');

    // Tab Promo & Loyalitas (module.loyalty) hilang pada menu Keuangan & Pengadaan (module.procurement) hilang di Inventaris
    const finance = menus.find((m) => m.id === 'finance');
    expect(finance?.tabs?.map((t) => t.id)).toEqual(['invoices', 'expenses']);
    const inventory = menus.find((m) => m.id === 'inventory');
    expect(inventory?.tabs?.map((t) => t.id)).not.toContain('procurement');
  });

  it('countEffectiveRolePermissions memisahkan izin aktif paket vs izin modul terkunci paket', () => {
    const enabledModules = new Set(['module.pos', 'module.inventory']);
    const stats = countEffectiveRolePermissions(
      ['customer.read', 'pos.sale.execute', 'clinical.encounter.read', 'surgery.read'],
      (feature) => !feature || enabledModules.has(feature),
    );
    expect(stats.activeCount).toBe(2);
    expect(stats.hiddenByPlanCount).toBe(2);
    expect(stats.totalStored).toBe(4);
  });
});
