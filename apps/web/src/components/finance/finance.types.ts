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
