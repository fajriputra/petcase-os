export type PlanSummaryRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  billing_interval: string;
  currency_code: string;
  price_amount: string;
};

export interface ActivePlanEntitlementRow {
  plan_id: string;
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface AvailablePlanSummary extends PlanSummaryRow {
  annual_price_amount: string;
  annual_monthly_equivalent: string;
  annual_savings_amount: string;
  annual_free_months: number;
  max_branches: number | null;
  max_staff: number | null;
  enabled_modules: string[];
}

export interface PlanEntitlementRow {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface SubscriptionWithPlanRow {
  id: string;
  status: string;
  current_period_start: Date;
  current_period_end: Date;
  trial_ends_at: Date | null;
  grace_ends_at: Date | null;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  billing_interval: string;
  currency_code: string;
  price_amount: string;
  latest_settled_billing_interval: string | null;
  latest_settled_base_amount: string | null;
}

export interface OrganizationEntitlementRow {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
  source: string;
}

export type CheckoutBillingInterval = 'MONTHLY' | 'YEARLY';

export type SubscriptionPaymentMethod =
  | 'QRIS'
  | 'VA_BCA'
  | 'VA_MANDIRI'
  | 'VA_BNI'
  | 'VA_BRI'
  | 'VA_CIMB'
  | 'VA_BSS'
  | 'VA_SINARMAS'
  | 'RETAIL_ALFAMART'
  | 'RETAIL_ALFAMIDI'
  | 'RETAIL_POS_INDONESIA'
  | 'RETAIL_PEGADAIAN'
  | 'RETAIL_DANDAN';

export type PaymentGatewayProvider = 'COOLPAY';

export type CoolpayPaymentMethodGroup = 'QRIS' | 'Virtual Account Bank' | 'Gerai Retail';

export interface CoolpayPaymentMethodOption {
  code: SubscriptionPaymentMethod;
  label: string;
  group: CoolpayPaymentMethodGroup;
  description: string;
  fee_label?: string;
  min_amount?: number;
  max_amount?: number;
  expires_in_seconds?: number;
}

export interface TenantGatewayCredential {
  provider: 'COOLPAY';
  apiKey: string;
  webhookSecret?: string;
  isProduction?: boolean;
}

export interface PaymentGatewayChargeInput {
  orderId: string;
  organizationId: string;
  planCode: string;
  planName: string;
  billingInterval: CheckoutBillingInterval;
  paymentMethod: SubscriptionPaymentMethod;
  amount: string;
  currencyCode: string;
  customerName: string;
  customerEmail: string;
  preferredProvider?: PaymentGatewayProvider;
  tenantCredential?: TenantGatewayCredential;
  merchantName?: string;
  orgSlug?: string;
  chargeContext?: 'SUBSCRIPTION' | 'STOREFRONT';
}

export interface PaymentGatewayChargeResult {
  payment_reference: string;
  provider: PaymentGatewayProvider;
  payment_method: SubscriptionPaymentMethod;
  qr_string: string | null;
  qr_image_url: string | null;
  payment_url: string | null;
  va_number: string | null;
  biller_code: string | null;
  bill_key: string | null;
  payment_code: string | null;
  bank_code: string | null;
  currency_code: string;
  amount: string;
  expires_at: string;
  mode: 'LIVE' | 'SANDBOX';
  instructions: string[];
}

export interface SubscriptionCheckoutResponse extends PaymentGatewayChargeResult {
  subscription_id: string;
  subscription_status: string;
  plan_code: string;
  plan_name: string;
  billing_interval: CheckoutBillingInterval;
  order_id: string;
  base_amount?: string;
  proration_credit?: string;
  remaining_days?: number;
  cancelled_previous_orders?: string[];
}

export type DowngradeMode = 'IMMEDIATE' | 'END_OF_PERIOD';

export interface DeactivatedBranchSummary {
  id: string;
  code: string;
  name: string;
}

export interface BranchQuotaEnforcementRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  is_primary: boolean;
}

export interface ReconciledCheckoutEvent {
  status: 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';
  plan_code?: string;
  plan_name?: string;
}

export interface SubscriptionCheckoutOptionsView {
  provider: 'COOLPAY';
  mode: 'LIVE' | 'SANDBOX';
  is_production: boolean;
  payment_methods: CoolpayPaymentMethodOption[];
  active_pending_checkout: SubscriptionCheckoutResponse | null;
  last_reconciled_event?: ReconciledCheckoutEvent | null;
}

export interface PendingSubscriptionCheckoutRow {
  id: string;
  subscription_id: string;
  subscription_status: string;
  external_id: string;
  provider: string;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

export interface ProvisionInitialSubscriptionInTxQueryRow {
  id: string;
  code: string;
}

export interface ProvisionInitialSubscriptionInTxQueryRow2 {
  id: string;
  status?: string;
  trial_ends_at?: Date | null;
}

export interface GetUsageQueryRow {
  count: string;
}

export interface GetUsageQueryRow2 {
  feature_code: string;
  limit_value: number | null;
}

export interface EffectiveQuotaEntitlementRow {
  feature_code: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface ChangePlanQueryRow {
  id: string;
  code: string;
  name: string;
  price_amount: string;
  billing_interval: string;
}

export type SubscriptionCheckoutSettlementStatus =
  'PENDING' | 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';

export interface ScheduledPlanChangeView {
  plan_code: string;
  plan_name: string;
  price_amount: string;
  currency_code: string;
  effective_at: string;
  scheduled_at: string;
}

export interface ScheduledPlanChangeExtRefRow {
  id: string;
  subscription_id: string;
  metadata: Record<string, unknown> | null;
}

export interface ChangePlanQueryRow2 {
  id: string;
  plan_id: string;
  status: string;
  current_price_amount: string;
  current_period_end: Date;
}

export interface CheckoutSubscriptionQueryRow {
  id: string;
  code: string;
  name: string;
  billing_interval: string;
  currency_code: string;
  price_amount: string;
}

export interface CheckoutSubscriptionQueryRow2 {
  id: string;
  plan_id: string;
  status: string;
  current_period_start: Date;
  current_period_end: Date;
  current_billing_interval: string;
  current_price_amount: string;
  current_plan_name: string;
  latest_settled_billing_interval: string | null;
  latest_settled_base_amount: string | null;
}

export interface SubscriptionInvoiceHistoryRow {
  id: string;
  external_id: string;
  provider: string;
  metadata: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
  organization_name: string;
  tax_registration_no: string | null;
}

export interface SubscriptionInvoiceHistoryItem {
  id: string;
  invoice_number: string;
  order_id: string;
  payment_reference: string;
  provider: string;
  plan_code: string;
  plan_name: string;
  billing_interval: CheckoutBillingInterval;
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

export interface SubscriptionCheckoutExtRefRow {
  id: string;
  subscription_id: string;
  external_id: string;
  provider: string;
  metadata: Record<string, unknown> | null;
}

export interface SubscriptionCheckoutStatusRow {
  payment_reference: string;
  provider: string;
  metadata: Record<string, unknown> | null;
  subscription_id: string;
  subscription_status: string;
  current_period_end: Date;
  active_plan_code: string;
  active_plan_name: string;
}

export interface SubscriptionCheckoutStatusView {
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

export interface OrgOwnerContactRow {
  email: string;
  full_name: string;
  organization_name: string;
}

export interface SubscriptionLatePaymentAlert {
  ownerContact: OrgOwnerContactRow | null;
  paymentReference: string;
  orderId: string;
  amount: string | null;
  previousStatus: string;
  planName: string | null;
}
