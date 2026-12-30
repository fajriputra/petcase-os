export interface InvoiceHistoryRow {
  id: string;
  invoice_number: string;
  org_name?: string | null;
  branch_name?: string | null;
  branch_code?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  customer_name?: string | null;
  cashier_name?: string | null;
  payment_method?: string | null;
  voucher_code?: string | null;
  currency_code?: string;
  status: string;
  grand_total: string;
  amount_paid: string;
  created_at: string;
}

export interface InvoiceDetailLine {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  tax_amount: string;
  line_total: string;
}

export interface InvoiceDetailView {
  id: string;
  invoice_number: string;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_code?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  customer_name: string | null;
  cashier_name?: string | null;
  payment_method?: string | null;
  voucher_code?: string | null;
  currency_code: string;
  subtotal: string;
  tax_total: string;
  discount_total: string;
  grand_total: string;
  amount_paid: string;
  status: string;
  created_at: string;
  lines: InvoiceDetailLine[];
}

export interface PosSalesHistoryInnerProps {
  orgId: string;
  branchId: string | undefined;
}
