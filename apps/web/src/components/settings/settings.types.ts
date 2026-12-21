export interface AuditLogRow {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  created_at: string;
}

export interface OrganizationDetail {
  id: string;
  name: string;
  slug: string;
  business_type: string;
  timezone: string;
  currency_code: string;
  localization: {
    blind_stock_opname: boolean;
    is_tax_registered: boolean;
    tax_registration_no: string | null;
  };
}

export interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permission_codes: string[];
}

export interface PermissionItem {
  id: string;
  code: string;
  module_code: string;
  description: string | null;
}

export interface RoleOption {
  id: string;
  code: string;
  name: string;
  is_system: boolean;
}

export interface RoleAssignmentItem {
  role_id: string;
  role_code: string;
  role_name: string;
  branch_id: string | null;
}

export interface MembershipRow {
  id: string;
  email: string;
  full_name: string;
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  branch_ids: string[];
  role_assignments: RoleAssignmentItem[];
}

export interface SubscriptionCheckoutResult {
  payment_reference: string;
  order_id?: string;
  provider: string;
  payment_method: string;
  amount: string;
  qr_string: string | null;
  va_number: string | null;
  expires_at: string;
  mode: 'LIVE' | 'SANDBOX';
}

export interface SubscriptionCheckoutStatusResult {
  payment_reference: string;
  order_id: string | null;
  provider: string;
  settlement_status: 'PENDING' | 'PAID';
  settled_at: string | null;
  subscription_id: string;
  subscription_status: string;
  current_period_end: string;
  active_plan_code: string;
  active_plan_name: string;
}

export interface AvailablePlan {
  code: string;
  name: string;
  description: string | null;
  price_amount: string;
  currency_code: string;
  annual_price_amount?: string;
  annual_monthly_equivalent?: string;
  annual_savings_amount?: string;
  annual_free_months?: number;
  max_branches?: number | null;
  max_staff?: number | null;
  enabled_modules?: string[];
}

export interface SubscriptionCurrent {
  status: string;
  plan: { code: string; name: string; price_amount: string; currency_code: string };
  available_plans: AvailablePlan[];
}

export interface EntitlementItem {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface UsageSummary {
  branches: { used: number; limit: number | null };
  staff: { used: number; limit: number | null };
}
