import { describe, expect, it } from 'vitest';
import { FINANCE_TABS } from '@/components/finance/finance.constants';
import {
  countEffectiveRolePermissions,
  filterRolePermissionMatrix,
} from '@/components/settings/role-permissions-matrix.utils';
import { filterAuthorizedTabs, matchesPermissionRule } from '@/components/ui/tab-bar.utils';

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

describe('Matriks Visual Peran & Izin (filterRolePermissionMatrix)', () => {
  it('menyembunyikan menu & tab di luar paket langganan aktif', () => {
    const enabledModules = new Set(['module.pos', 'module.finance', 'module.inventory']);
    const menus = filterRolePermissionMatrix({
      allPermissions: [],
      hasEntitlement: (feature) => !feature || enabledModules.has(feature),
      can: () => true,
    });
    const ids = menus.map((m) => m.id);
    expect(ids).toContain('finance');
    expect(ids).toContain('inventory');
    expect(ids).not.toContain('surgery');
    expect(ids).not.toContain('hospital');
    expect(ids).not.toContain('clinical');

    // Tab Promo & Loyalitas (module.loyalty) juga hilang pada menu Keuangan
    const finance = menus.find((m) => m.id === 'finance');
    expect(finance?.tabs?.map((t) => t.id)).toEqual(['invoices', 'expenses']);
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
