import { useMemo, useState } from 'react';
import type { TabItem } from './tab-bar.types';

export function matchesPermissionRule(
  rule: string | readonly string[] | null | undefined,
  can: (code: string) => boolean,
): boolean {
  if (!rule) return true;
  if (typeof rule === 'string') return can(rule);
  if (rule.length === 0) return true;
  return rule.some((code) => can(code));
}

export function filterAuthorizedTabs<T extends string>(
  tabs: readonly TabItem<T>[],
  can: (code: string) => boolean,
  hasEntitlement?: (featureCode: string | undefined) => boolean,
): TabItem<T>[] {
  return tabs.filter((tab) => {
    if (!matchesPermissionRule(tab.permission, can)) {
      return false;
    }
    if (tab.entitlement && hasEntitlement && !hasEntitlement(tab.entitlement)) {
      return false;
    }
    return true;
  });
}

export function useAuthorizedTabs<T extends string>(
  tabs: readonly TabItem<T>[],
  can: (code: string) => boolean,
  hasEntitlement?: (featureCode: string | undefined) => boolean,
  initialTab?: T,
) {
  const visibleTabs = useMemo(
    () => filterAuthorizedTabs(tabs, can, hasEntitlement),
    [tabs, can, hasEntitlement],
  );
  const [selectedTab, setSelectedTab] = useState<T | undefined>(initialTab);

  const activeTab = useMemo<T | undefined>(() => {
    if (visibleTabs.length === 0) return undefined;
    if (selectedTab && visibleTabs.some((t) => t.id === selectedTab)) {
      return selectedTab;
    }
    return visibleTabs[0]?.id;
  }, [visibleTabs, selectedTab]);

  return {
    visibleTabs,
    activeTab,
    setActiveTab: (id: T) => setSelectedTab(id),
    hasAccess: visibleTabs.length > 0,
  };
}
