export interface CashSessionItem {
  id: string;
  session_number: string;
  business_date: string;
  currency_code: string;
  status: string;
  opening_balance: string;
  expected_close_amount: string | null;
  counted_close_amount: string | null;
  variance_amount: string | null;
  opened_at: string;
  closed_at: string | null;
  version: number;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  currency_code: string;
  grand_total: string;
  amount_paid: string;
  amount_credited: string;
  status: string;
  version: number;
  created_at: string;
}

export interface ExpenseListItem {
  id: string;
  coa_account_id?: string | null;
  coa_account_code?: string | null;
  coa_account_name?: string | null;
  category: string;
  description: string;
  currency_code: string;
  amount: string;
  incurred_date: string;
  vendor_name: string | null;
}

export interface PromoVoucherItem {
  id: string;
  branch_id?: string | null;
  branch_name?: string | null;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  min_order_amount?: string | null;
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

export interface LoyaltyProgramItem {
  id: string;
  name: string;
  points_per_currency_unit: string;
  currency_unit_amount: string;
  point_redemption_value: string;
  tiers_json?: LoyaltyTierConfig[] | null;
  is_active: boolean;
}

export interface CartRow {
  variantId: string;
  sku: string;
  name: string;
  price: string;
  qty: number;
  maxStock?: number | null;
}

export interface CompletedSaleReceipt {
  id: string;
  sale_number: string;
  subtotal: string;
  discount_total: string;
  grand_total: string;
  completed_at: string;
  lines: {
    id: string;
    description: string;
    quantity: string;
    unit_price: string;
    line_total: string;
  }[];
}

export interface ExpenseCategoryOption {
  coa_account_id: string | null;
  code: string;
  name: string;
  label: string;
  from_coa: boolean;
}

export interface ExpensesPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

export interface InvoicesPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
  canVoid: boolean;
}

export interface PosPaymentOption {
  code: string;
  payment_method: 'CASH' | 'QRIS' | 'CARD' | 'BANK_TRANSFER' | 'EWALLET';
  qris_mode: 'DYNAMIC' | 'STATIC' | null;
  label: string;
  description: string;
}

export interface PosCheckoutOptions {
  has_dynamic_qris: boolean;
  has_static_qris: boolean;
  dynamic_provider: string | null;
  static_qris_merchant_name: string | null;
  payment_methods: PosPaymentOption[];
}

export interface MemberQrLookup {
  customer_id: string;
  customer_code: string;
  full_name: string;
  qr_token: string;
  loyalty_points_balance: number;
  tier_name: string;
  discount_percent: number;
  perk_label: string | null;
}

export interface PosCheckoutPanelProps {
  orgId: string;
  branchId: string | undefined;
}

export interface PosReceiptPanelProps {
  receipt: CompletedSaleReceipt;
}
