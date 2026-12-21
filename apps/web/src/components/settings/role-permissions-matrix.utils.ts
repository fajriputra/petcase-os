import { ROLE_PERMISSION_MENU_MATRIX } from './role-permissions-matrix.constants';
import type {
  RoleActionPermission,
  RoleMenuPermissionGroup,
  RoleTabPermissionGroup,
} from './role-permissions-matrix.types';
import type { PermissionItem } from './settings.types';

export function collectMenuCodes(menu: RoleMenuPermissionGroup): string[] {
  const direct = (menu.actions ?? []).map((a) => a.code);
  const fromTabs = (menu.tabs ?? []).flatMap((t) => t.actions.map((a) => a.code));
  return [...new Set([...direct, ...fromTabs])];
}

export function collectTabCodes(tab: RoleTabPermissionGroup): string[] {
  return tab.actions.map((a) => a.code);
}

export function filterRolePermissionMatrix(params: {
  allPermissions: readonly PermissionItem[];
  hasEntitlement: (featureCode: string | undefined) => boolean;
  can: (permissionCode: string) => boolean;
  searchQuery?: string;
}): RoleMenuPermissionGroup[] {
  const { allPermissions, hasEntitlement, can, searchQuery } = params;
  const serverCodes = new Set(allPermissions.map((p) => p.code));
  const q = (searchQuery ?? '').trim().toLowerCase();

  const isActionAllowed = (action: RoleActionPermission) =>
    !action.code.startsWith('platform.') &&
    (serverCodes.size === 0 || serverCodes.has(action.code)) &&
    can(action.code);

  const matchesSearch = (text: string) => !q || text.toLowerCase().includes(q);

  const result: RoleMenuPermissionGroup[] = [];

  for (const menu of ROLE_PERMISSION_MENU_MATRIX) {
    if (menu.entitlement && !hasEntitlement(menu.entitlement)) {
      continue;
    }

    const menuMatches = matchesSearch(menu.label) || matchesSearch(menu.description);

    if (menu.tabs && menu.tabs.length > 0) {
      const visibleTabs: RoleTabPermissionGroup[] = [];
      for (const tab of menu.tabs) {
        if (tab.entitlement && !hasEntitlement(tab.entitlement)) {
          continue;
        }
        const tabMatches = menuMatches || matchesSearch(tab.label);
        const actions = tab.actions.filter(
          (a) => isActionAllowed(a) && (tabMatches || matchesSearch(a.label)),
        );
        if (actions.length > 0) {
          visibleTabs.push({ ...tab, actions });
        }
      }
      if (visibleTabs.length > 0) {
        result.push({ ...menu, tabs: visibleTabs });
      }
    } else if (menu.actions && menu.actions.length > 0) {
      const actions = menu.actions.filter(
        (a) => isActionAllowed(a) && (menuMatches || matchesSearch(a.label)),
      );
      if (actions.length > 0) {
        result.push({ ...menu, actions });
      }
    }
  }

  return result;
}
