import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface WorkspaceNavAccessRule {
  readonly permission?: string | readonly string[] | null;
  readonly entitlement?: string;
}

export interface WorkspaceNavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly permission: string | readonly string[] | null;
  readonly entitlement?: string;
  /**
   * Untuk menu multi-tab yang memiliki syarat izin/entitlement berbeda antar tab:
   * menu hanya tampil & dapat diakses jika minimal 1 aturan di bawah ini lolos (permission && entitlement).
   */
  readonly accessRules?: readonly WorkspaceNavAccessRule[];
  /** Sub-menu berjenjang di bawah menu induk ini (collapsible di sidebar). */
  readonly children?: readonly WorkspaceNavItem[];
}

export interface WorkspaceNavGroup {
  readonly label: string | null;
  readonly dynamicLabel: boolean;
  readonly items: readonly WorkspaceNavItem[];
}

export interface WorkspaceNavAccessDecision {
  readonly allowed: boolean;
  readonly deniedReason: 'entitlement' | 'permission' | null;
}

export interface OrgSubscriptionSummary {
  status: string;
  plan_code: string;
  plan_name: string;
  current_period_end: string;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
}

export interface MyOrganizationSummary {
  organization_id: string;
  membership_id: string;
  name: string;
  slug: string;
  status: string;
  business_type: string;
  currency_code: string;
  timezone: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  branches: Array<{
    id: string;
    code: string;
    name: string;
    is_active: boolean;
    is_primary?: boolean;
  }>;
  roles: Array<{ role_code: string; role_name: string; branch_id: string | null }>;
  entitlements: Array<{
    feature_code: string;
    entitlement_type: string;
    is_enabled: boolean;
    limit_value: number | null;
  }>;
  /** Gabungan izin efektif akun ini pada bisnis tersebut (server tetap menegakkan). */
  permissions: string[];
  /** Izin lintas-cabang (peran dengan branch_id IS NULL). */
  org_wide_permissions?: string[];
  /** Izin efektif per cabang (gabungan org-wide + peran cabang tertentu). */
  permissions_by_branch?: Record<string, string[]>;
  /** Ringkasan status langganan/trial aktif organisasi untuk banner dashboard. */
  subscription?: OrgSubscriptionSummary | null;
}

export interface CurrentUser {
  id: string;
  email: string;
  full_name: string;
  principal_type?: 'TENANT_STAFF' | 'PORTAL_CUSTOMER' | 'PLATFORM_ADMIN';
  mfa_enabled: boolean;
  email_verified_at: string | null;
  can_create_organization: boolean;
  trial_eligible?: boolean;
}

export interface ShellRenderContext {
  org: MyOrganizationSummary;
  user: CurrentUser | undefined;
  activeBranchId: string | undefined;
  activeBranchCode: string | undefined;
  can: (permission: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
}

export interface WorkspaceShellProps {
  orgSlug: string;
  title: string;
  description?: ReactNode | ((entityLabel: string) => ReactNode);
  actions?: ReactNode;
  permission?: string | readonly string[];
  entitlement?: string;
  /** Perlebar kontainer utama hingga 1440px (mis. Kasir POS atau papan antrean/bangsal). */
  wide?: boolean;
  children: (ctx: ShellRenderContext) => ReactNode;
}

export interface WorkspaceSidebarProps {
  orgSlug: string;
  activeOrg: MyOrganizationSummary;
  user: CurrentUser | undefined;
  entityLabel: string;
  branchSuffix: string;
  pathname: string;
  canSwitchOrg: boolean;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
  isLoggingOut: boolean;
  onSwitchOrgClick: () => void;
  onCloseMobile: () => void;
  onLogout: () => void;
}

export interface WorkspaceTopbarProps {
  orgName: string;
  branches: MyOrganizationSummary['branches'];
  activeBranchCode: string;
  activeBranchName: string;
  onOpenMenu: () => void;
  onChangeBranch: (code: string) => void;
}
