import { matchesPermissionRule } from './ui/tab-bar.utils';
import type {
  MyOrganizationSummary,
  WorkspaceNavAccessDecision,
  WorkspaceNavGroup,
  WorkspaceNavItem,
} from './workspace-shell.types';

/**
 * Membangun evaluator entitlement fail-closed berdasarkan snapshot `organization_entitlements`
 * dari server. Feature code yang tidak dikenal atau `is_enabled: false` selalu ditolak (`false`).
 */
export function createEntitlementChecker(
  entitlements: MyOrganizationSummary['entitlements'] | undefined,
): (featureCode: string | undefined) => boolean {
  const entitlementMap = new Map((entitlements ?? []).map((e) => [e.feature_code, e.is_enabled]));
  return (featureCode: string | undefined) => {
    if (!featureCode) return true;
    return entitlementMap.get(featureCode) === true;
  };
}

/**
 * Mengevaluasi apakah pengguna dapat melihat & membuka suatu menu navigasi berdasarkan
 * gabungan RBAC peran pada cabang aktif dan modul paket langganan aktif.
 */
export function evaluateWorkspaceNavAccess(
  item: Pick<WorkspaceNavItem, 'permission' | 'entitlement' | 'accessRules'>,
  can: (code: string) => boolean,
  hasEntitlement: (featureCode: string | undefined) => boolean,
): WorkspaceNavAccessDecision {
  if (item.entitlement && !hasEntitlement(item.entitlement)) {
    return { allowed: false, deniedReason: 'entitlement' };
  }

  if (item.accessRules && item.accessRules.length > 0) {
    let matchedPermissionOnly = false;
    for (const rule of item.accessRules) {
      const permOk = matchesPermissionRule(rule.permission, can);
      const entOk = hasEntitlement(rule.entitlement);
      if (permOk && entOk) {
        return { allowed: true, deniedReason: null };
      }
      if (permOk && !entOk) {
        matchedPermissionOnly = true;
      }
    }
    return {
      allowed: false,
      deniedReason: matchedPermissionOnly ? 'entitlement' : 'permission',
    };
  }

  if (!matchesPermissionRule(item.permission, can)) {
    return { allowed: false, deniedReason: 'permission' };
  }

  return { allowed: true, deniedReason: null };
}

/** Menyaring grup dan item sidebar agar hanya menampilkan menu yang benar-benar dapat diakses. */
export function filterWorkspaceNavGroups(
  groups: readonly WorkspaceNavGroup[],
  can: (code: string) => boolean,
  hasEntitlement: (featureCode: string | undefined) => boolean,
): WorkspaceNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => evaluateWorkspaceNavAccess(item, can, hasEntitlement).allowed,
      ),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Menemukan item navigasi dengan kecocokan awalan terpanjang (longest-prefix match)
 * agar rute turunan seperti `/pos/history` tidak salah mencocokkan `/pos`.
 */
export function findLongestMatchingNavItem(
  pathname: string,
  orgSlug: string,
  groups: readonly WorkspaceNavGroup[],
): WorkspaceNavItem | undefined {
  let best: WorkspaceNavItem | undefined;
  let bestLen = -1;

  for (const group of groups) {
    for (const item of group.items) {
      const href = `/org/${orgSlug}/${item.path}`;
      if (pathname === href || pathname.startsWith(`${href}/`)) {
        if (href.length > bestLen) {
          best = item;
          bestLen = href.length;
        }
      }
    }
  }

  return best;
}
