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
}

export interface OrganizationEntitlementRow {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
  source: string;
}

export type CheckoutBillingInterval = 'MONTHLY' | 'YEARLY';

export type SubscriptionPaymentMethod = 'QRIS' | 'VA_BCA' | 'VA_MANDIRI' | 'VA_BNI' | 'VA_BRI';

export type PaymentGatewayProvider = 'MIDTRANS' | 'XENDIT';

export interface TenantGatewayCredential {
  provider: PaymentGatewayProvider;
  serverKey: string;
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
}

export interface PaymentGatewayChargeResult {
  payment_reference: string;
  provider: PaymentGatewayProvider;
  payment_method: SubscriptionPaymentMethod;
  qr_string: string | null;
  qr_image_url: string | null;
  va_number: string | null;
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
}

export interface ProvisionInitialSubscriptionInTxQueryRow {
  id: string;
  code: string;
}

export interface ProvisionInitialSubscriptionInTxQueryRow2 {
  id: string;
}

export interface GetUsageQueryRow {
  count: string;
}

export interface GetUsageQueryRow2 {
  feature_code: string;
  limit_value: number | null;
}

export interface ChangePlanQueryRow {
  id: string;
  code: string;
  name: string;
  price_amount: string;
  billing_interval: string;
}

export interface ChangePlanQueryRow2 {
  id: string;
  plan_id: string;
  status: string;
  current_price_amount: string;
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
  settlement_status: 'PENDING' | 'PAID';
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
