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
  org_name: string | null;
  org_logo_url?: string | null;
  branch_name: string | null;
  branch_code: string | null;
  branch_address: string | null;
  branch_phone: string | null;
  customer_id: string | null;
  customer_name: string | null;
  cashier_name: string | null;
  payment_method: string | null;
  voucher_code: string | null;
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
  org_name: string | null;
  org_logo_url?: string | null;
  branch_name: string | null;
  branch_code: string | null;
  branch_address: string | null;
  branch_phone: string | null;
  cashier_name: string | null;
  customer_name: string | null;
  payment_method: string | null;
  voucher_code: string | null;
  cash_received: string | null;
  change_amount: string | null;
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
  journal_entry_number: string | null;
  is_posted_to_gl: boolean;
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
  id: string;
  rate_percent: string;
  is_inclusive: boolean;
  is_active: boolean;
  is_effective: boolean;
}

export interface VerifyActiveCustomerRow {
  id: string;
  is_active: boolean;
}

export interface VerifyCreditNoteForRefundRow {
  id: string;
  branch_id: string;
  status: string;
}

export interface BranchCurrencyCodeRow {
  currency_code: string;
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
  tax_rate_id: string | null;
  tax_rate_percent: string | null;
  tax_is_inclusive: boolean | null;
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
  journal_entry_number?: string | null;
  is_posted_to_gl?: boolean;
  created_at: Date;
}

export interface LoadSaleQueryRow {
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
  org_name: string | null;
  org_logo_object_key: string | null;
  org_logo_mime_type: string | null;
  branch_name: string | null;
  branch_code: string | null;
  branch_address: string | null;
  branch_phone: string | null;
  cashier_name: string | null;
  customer_name: string | null;
  payment_method: string | null;
  voucher_code: string | null;
  completed_at: Date | null;
  version: number;
  created_at: Date;
}

export interface LoadSaleLineQueryRow {
  id: string;
  product_variant_id: string;
  description: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface ExpenseLockQueryRow {
  id: string;
  branch_id: string;
  coa_account_id: string | null;
  category: string;
  description: string;
  amount: string;
  incurred_date: Date;
  vendor_name: string | null;
}

export interface ExpenseGlJournalCheckRow {
  id: string;
  entry_number: string;
  status: string;
}

export interface ExpenseGlPeriodCheckRow {
  period_code: string;
  status: string;
}

export interface ExpenseCoaVerifyRow {
  id: string;
  account_type: string;
  is_active: boolean;
}

export interface BranchTimezoneRow {
  tz: string;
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
  org_name: string | null;
  org_logo_object_key: string | null;
  org_logo_mime_type: string | null;
  branch_name: string | null;
  branch_code: string | null;
  branch_address: string | null;
  branch_phone: string | null;
  customer_id: string | null;
  customer_name: string | null;
  cashier_name: string | null;
  payment_method: string | null;
  voucher_code: string | null;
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
  name: string;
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

export interface VoucherLockQueryRow {
  id: string;
  branch_id: string | null;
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

export interface VoucherUsageCheckRow {
  has_redemptions: boolean;
  has_storefront_orders: boolean;
}

export interface VoucherDeleteResultView {
  id: string;
  action: 'DELETED' | 'DEACTIVATED';
  message?: string;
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
  branch_id: string;
  order_number: string;
  order_status: string;
  voucher_id: string | null;
  invoice_id: string | null;
  total_amount: string;
}

export interface InboundPaymentWebhookPayload {
  // CoolPay native webhook fields
  event?: string;
  reference?: string;
  merchant_code?: string;
  merchant_ref?: string;
  amount?: string | number;
  fee?: string | number;
  total_paid?: string | number;
  method?: string;
  status?: string;
  paid_at?: string | null;
  sandbox?: boolean;
  checkout_session_id?: string | null;
  payment_link_id?: string | null;
  parent_reference?: string | null;
  // Generic fields untuk pengujian internal
  event_id?: string;
  event_type?: string;
  provider_ref?: string;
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

export interface HasExpenseCoaAccountsRow {
  has_coa: boolean;
}

export interface PosFefoStockBalanceRow {
  batch_id: string | null;
  quantity_on_hand: string;
  expires_date: string | null;
  batch_created_at: Date | null;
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
