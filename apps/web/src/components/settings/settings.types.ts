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
  locale: string;
  timezone: string;
  currency_code: string;
  logo_file_asset_id?: string | null;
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
  member_count?: number;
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
  user_id?: string;
  email: string;
  full_name: string;
  phone?: string | null;
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  branch_ids: string[];
  role_assignments: RoleAssignmentItem[];
}

export interface CoolpayPaymentMethodOption {
  code: string;
  label: string;
  group: string;
  description: string;
  fee_label?: string;
  min_amount?: number;
  max_amount?: number;
  expires_in_seconds?: number;
}

export interface SubscriptionCheckoutResult {
  payment_reference: string;
  order_id?: string;
  provider: string;
  payment_method: string;
  plan_code?: string;
  plan_name?: string;
  billing_interval?: 'MONTHLY' | 'YEARLY';
  base_amount?: string;
  proration_credit?: string;
  remaining_days?: number;
  amount: string;
  qr_string: string | null;
  qr_image_url: string | null;
  payment_url: string | null;
  va_number: string | null;
  biller_code: string | null;
  bill_key: string | null;
  payment_code: string | null;
  bank_code: string | null;
  expires_at: string;
  mode: 'LIVE' | 'SANDBOX';
  instructions?: string[];
  cancelled_previous_orders?: string[];
}

export interface ReconciledCheckoutEvent {
  status: 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';
  plan_code?: string;
  plan_name?: string;
}

export interface SubscriptionCheckoutOptions {
  provider: 'COOLPAY';
  mode: 'LIVE' | 'SANDBOX';
  is_production: boolean;
  payment_methods: CoolpayPaymentMethodOption[];
  active_pending_checkout: SubscriptionCheckoutResult | null;
  last_reconciled_event?: ReconciledCheckoutEvent | null;
}

export type SubscriptionCheckoutSettlementStatus =
  'PENDING' | 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';

export interface SubscriptionCheckoutStatusResult {
  payment_reference: string;
  order_id: string | null;
  provider: string;
  settlement_status: SubscriptionCheckoutSettlementStatus;
  settled_at: string | null;
  subscription_id: string;
  subscription_status: string;
  current_period_end: string;
  active_plan_code: string;
  active_plan_name: string;
}

export interface ScheduledPlanChange {
  plan_code: string;
  plan_name: string;
  price_amount: string;
  currency_code: string;
  effective_at: string;
  scheduled_at: string;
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

export interface SubscriptionInvoiceHistoryItem {
  id: string;
  invoice_number: string;
  order_id: string;
  payment_reference: string;
  provider: string;
  plan_code: string;
  plan_name: string;
  billing_interval: 'MONTHLY' | 'YEARLY';
  payment_method: string;
  currency_code: string;
  base_amount: string;
  proration_credit: string;
  amount: string;
  status: SubscriptionCheckoutSettlementStatus;
  mode: 'LIVE' | 'SANDBOX';
  issued_at: string;
  settled_at: string | null;
  expires_at: string | null;
  organization_name: string;
  tax_registration_no: string | null;
}

export interface SubscriptionCurrent {
  status: string;
  current_period_start?: string;
  current_period_end?: string;
  trial_ends_at?: string | null;
  grace_ends_at?: string | null;
  scheduled_plan_change?: ScheduledPlanChange | null;
  proration_credit_available?: string;
  remaining_days?: number;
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

export interface SubscriptionCheckoutInstructionCardProps {
  result: SubscriptionCheckoutResult;
  methodLabel: string;
  isProduction: boolean;
  cancelling: boolean;
  expiring: boolean;
  onCancel: () => void;
  onExpired: () => void;
}

export interface SubscriptionInvoiceHistoryPanelProps {
  orgId: string;
}

export interface RoleDetailViewProps {
  orgId: string;
  orgSlug: string;
  roleId: string;
  canManage: boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
}

export interface RolePermissionMatrixPickerProps {
  allPermissions: readonly PermissionItem[];
  selectedCodes: readonly string[];
  onChange: (nextCodes: string[]) => void;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
  error?: string;
}
