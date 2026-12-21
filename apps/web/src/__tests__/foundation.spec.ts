import { describe, expect, it } from 'vitest';
import { getWebEnv } from '@/lib/env';
import { tenantQueryKey } from '@/lib/query-keys';
import { useUiShellStore } from '@/stores/ui-shell.store';

describe('@petcare/web foundation', () => {
  it('membentuk queryKey TanStack Query terisolasi per organization_id & branch_id', () => {
    const branchKey = tenantQueryKey('org-1', 'br-1', 'invoices', { status: 'ISSUED' });
    expect(branchKey).toEqual(['org', 'org-1', 'branch', 'br-1', 'invoices', { status: 'ISSUED' }]);

    const orgKey = tenantQueryKey('org-1', null, 'customers');
    expect(orgKey).toEqual(['org', 'org-1', 'customers']);
  });

  it('mengelola client UI state di Zustand secara terisolasi', () => {
    expect(useUiShellStore.getState().sidebarCollapsed).toBe(false);
    useUiShellStore.getState().toggleSidebar();
    expect(useUiShellStore.getState().sidebarCollapsed).toBe(true);
    useUiShellStore.getState().setTableDensity('compact');
    expect(useUiShellStore.getState().tableDensity).toBe('compact');
  });

  it('memvalidasi environment frontend', () => {
    const env = getWebEnv();
    expect(env.NEXT_PUBLIC_APP_NAME).toBe('PetCare OS');
    expect(env.NEXT_PUBLIC_API_BASE_URL).toContain('/api/v1');
  });
});
