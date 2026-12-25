export interface CashSessionView {
  id: string;
  organization_id: string;
  branch_id: string;
  session_number: string;
  business_date: string;
  currency_code: string;
  status: string;
  opening_balance: string;
  expected_close_amount: string | null;
  counted_close_amount: string | null;
  variance_amount: string | null;
  variance_note: string | null;
  opened_at: string;
  closed_at: string | null;
  version: number;
}

export interface InvoiceLineView {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  tax_rate_id: string | null;
  tax_amount: string;
  line_total: string;
  source_type: string | null;
  source_id: string | null;
  is_active_claim: boolean;
}

export interface InvoiceView {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string | null;
  customer_name: string | null;
  invoice_number: string;
  currency_code: string;
  subtotal: string;
  tax_total: string;
  discount_total: string;
  grand_total: string;
  amount_paid: string;
  amount_credited: string;
  status: string;
  issued_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
  version: number;
  lines: InvoiceLineView[];
  created_at: string;
}

export interface PaymentView {
  id: string;
  organization_id: string;
  branch_id: string;
  cash_session_id: string | null;
  payment_method: string;
  qris_mode: string | null;
  provider: string | null;
  provider_ref: string | null;
  qr_string: string | null;
  currency_code: string;
  amount: string;
  status: string;
  succeeded_at: string | null;
  verified_at: string | null;
  allocations: { invoice_id: string; amount: string }[];
  created_at: string;
}

export interface SaleView {
  id: string;
  branch_id: string;
  customer_id: string | null;
  cash_session_id: string | null;
  invoice_id: string | null;
  sale_number: string;
  status: string;
  currency_code: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  grand_total: string;
  completed_at: string | null;
  version: number;
  lines: {
    id: string;
    product_variant_id: string;
    description: string;
    quantity: string;
    unit_price: string;
    line_total: string;
  }[];
  created_at: string;
}

export interface ExpenseView {
  id: string;
  branch_id: string;
  coa_account_id?: string | null;
  coa_account_code?: string | null;
  coa_account_name?: string | null;
  category: string;
  description: string;
  currency_code: string;
  amount: string;
  incurred_date: string;
  vendor_name: string | null;
  created_at: string;
}

export interface PromoVoucherView {
  id: string;
  branch_id: string | null;
  branch_name?: string | null;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  max_discount_amount: string | null;
  min_order_amount: string | null;
  usage_limit_total: number | null;
  usage_limit_per_customer?: number | null;
  usage_count: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface LoyaltyTierConfig {
  code: string;
  name: string;
  min_points: number;
  discount_percent: number;
  perk_label?: string;
}

export interface LoyaltyProgramView {
  id: string;
  name: string;
  points_per_currency_unit: string;
  currency_unit_amount: string;
  point_redemption_value: string;
  tiers_json: LoyaltyTierConfig[] | null;
  is_active: boolean;
}

export interface MemberCardLookupView {
  customer_id: string;
  customer_code: string;
  full_name: string;
  phone: string | null;
  qr_token: string;
  loyalty_points_balance: number;
  tier_code: string;
  tier_name: string;
  discount_percent: number;
  perk_label: string | null;
}

export interface LookupMemberCardQueryRow {
  id: string;
  code: string;
  full_name: string;
  phone: string | null;
  loyalty_points_balance: number;
  loyalty_tier: string | null;
}

export interface CountCustomerVoucherRedemptionsRow {
  cnt: number;
}

export interface ListCashSessionsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  session_number: string;
  business_date: Date;
  currency_code: string;
  status: string;
  opening_balance: string;
  expected_close_amount: string | null;
  counted_close_amount: string | null;
  variance_amount: string | null;
  variance_note: string | null;
  opened_at: Date;
  closed_at: Date | null;
  version: number;
}

export interface OpenCashSessionQueryRow {
  id: string;
}

export interface OpenCashSessionQueryRow2 {
  id: string;
  session_number: string;
  business_date: Date;
  currency_code: string;
  status: string;
  opening_balance: string;
  opened_at: Date;
  version: number;
}

export interface AddCashMovementQueryRow {
  branch_id: string;
  status: string;
}

export interface AddCashMovementQueryRow2 {
  id: string;
  amount_delta: string;
  occurred_at: Date;
}

export interface CloseCashSessionQueryRow {
  id: string;
  branch_id: string;
  session_number: string;
  business_date: Date;
  currency_code: string;
  status: string;
  opening_balance: string;
  opened_at: Date;
  version: number;
}

export interface CloseCashSessionQueryRow2 {
  expected: string;
  variance: string;
}

export interface CloseCashSessionQueryRow3 {
  closed_at: Date;
  version: number;
}

export interface CreateInvoiceQueryRow {
  rate_percent: string;
}

export interface IssueInvoiceQueryRow {
  branch_id: string;
  status: string;
  version: number;
}

export interface VoidInvoiceQueryRow {
  branch_id: string;
  status: string;
  has_payments: boolean;
  has_credits: boolean;
  has_pending_payments: boolean;
  version: number;
}

export interface CreatePaymentQueryRow {
  over: boolean;
}

export interface CreatePaymentQueryRow2 {
  id: string;
  succeeded_at: Date | null;
  created_at: Date;
}

export interface HandleInboundPaymentWebhookQueryRow {
  id: string;
  branch_id: string;
  amount: string;
  status: string;
}

export interface IssueCreditNoteQueryRow {
  branch_id: string;
  status: string;
  customer_id: string | null;
  currency_code: string;
  exceeds: boolean;
}

export interface CreateRefundQueryRow {
  branch_id: string;
  payment_method: string;
  currency_code: string;
  amount: string;
  status: string;
}

export interface CreateRefundQueryRow2 {
  exceeds: boolean;
}

export interface CompletePosSaleQueryRow {
  name: string;
  sell_price: string;
  line_sub: string;
}

export interface CompletePosSaleQueryRow2 {
  subtotal: string;
}

export interface CompletePosSaleQueryRow3 {
  grand: string;
}

export interface CompletePosSaleQueryRow4 {
  id: string;
  completed_at: Date;
  created_at: Date;
}

export interface CompletePosSaleQueryRow5 {
  points_earned: number;
}

export interface CompletePosSaleQueryRow6 {
  loyalty_points_balance: number;
}

export interface ListExpensesQueryRow {
  id: string;
  branch_id: string;
  coa_account_id: string | null;
  coa_account_code?: string | null;
  coa_account_name?: string | null;
  category: string;
  description: string;
  currency_code: string;
  amount: string;
  incurred_date: Date;
  vendor_name: string | null;
  created_at: Date;
}

export interface ApplyAllocationsToInvoicesInTxQueryRow {
  invoice_id: string;
  amount: string;
}

export interface ApplyAllocationsToInvoicesInTxQueryRow2 {
  branch_id: string;
  status: string;
  over: boolean;
  fully_paid: boolean;
}

export interface LoadInvoiceInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string | null;
  customer_name: string | null;
  invoice_number: string;
  currency_code: string;
  subtotal: string;
  tax_total: string;
  discount_total: string;
  grand_total: string;
  amount_paid: string;
  amount_credited: string;
  status: string;
  issued_at: Date | null;
  voided_at: Date | null;
  void_reason: string | null;
  version: number;
  created_at: Date;
}

export interface LoadPaymentInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  cash_session_id: string | null;
  payment_method: string;
  qris_mode: string | null;
  provider: string | null;
  provider_ref: string | null;
  qr_string: string | null;
  currency_code: string;
  amount: string;
  status: string;
  succeeded_at: Date | null;
  verified_at: Date | null;
  created_at: Date;
}

export interface ListVouchersQueryRow {
  id: string;
  branch_id: string | null;
  branch_name?: string | null;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  max_discount_amount: string | null;
  min_order_amount: string | null;
  usage_limit_total: number | null;
  usage_limit_per_customer: number | null;
  usage_count: number;
  starts_at: Date;
  ends_at: Date;
  is_active: boolean;
}

export interface EvaluateVoucherInTxQueryRow {
  id: string;
  branch_id: string | null;
  code: string;
  discount_type: string;
  discount_value: string;
  max_discount_amount: string | null;
  min_order_amount: string | null;
  usage_limit_total: number | null;
  usage_limit_per_customer: number | null;
  usage_count: number;
  is_active: boolean;
  within_window: boolean;
}

export interface EvaluateVoucherInTxQueryRow2 {
  meets_min: boolean;
  discount: string;
}

export interface GetCustomerLoyaltyQueryRow {
  id: string;
  loyalty_points_balance: number;
  loyalty_tier: string | null;
}

export interface GetCustomerLoyaltyQueryRow2 {
  id: string;
  entry_type: string;
  points_delta: number;
  balance_after: number;
  notes: string | null;
  occurred_at: Date;
}

export interface RedeemPointsQueryRow {
  loyalty_points_balance: number;
}

export interface HandleInboundPaymentWebhookQueryRow2 {
  id: string;
}

export interface StorefrontOrderWebhookMatchRow {
  id: string;
  order_id: string;
  order_number: string;
  order_status: string;
}

export interface InboundPaymentWebhookPayload {
  event_id?: string;
  event_type?: string;
  provider_ref?: string;
  status?: string;
  // Midtrans Core API native fields
  order_id?: string;
  transaction_id?: string;
  transaction_status?: string;
  fraud_status?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  // Xendit native fields
  id?: string;
  external_id?: string;
  payment_id?: string;
  reference_id?: string;
}

export interface PosBranchStaticQrisRow {
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
}

export interface OrgActiveGatewayRow {
  provider: string;
}

export interface ExpenseCoaAccountRow {
  id: string;
  code: string;
  name: string;
}

export interface PosCheckoutPaymentOptionView {
  code: string;
  payment_method: 'CASH' | 'QRIS' | 'CARD' | 'BANK_TRANSFER' | 'EWALLET';
  qris_mode: 'DYNAMIC' | 'STATIC' | null;
  label: string;
  description: string;
}

export interface PosCheckoutOptionsView {
  has_dynamic_qris: boolean;
  has_static_qris: boolean;
  dynamic_provider: string | null;
  static_qris_merchant_name: string | null;
  payment_methods: PosCheckoutPaymentOptionView[];
}

export interface ExpenseCategoryOptionView {
  coa_account_id: string | null;
  code: string;
  name: string;
  label: string;
  from_coa: boolean;
}
