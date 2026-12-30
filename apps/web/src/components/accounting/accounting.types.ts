export type GlAccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export interface GlAccountItem {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  account_type: GlAccountType | string;
  normal_balance: string;
  parent_account_id: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface GlAccountsMeta {
  standard_seeded_count: number;
  standard_total_count: number;
  all_standard_seeded: boolean;
  missing_standard_codes: string[];
  next_suggested_codes: Record<GlAccountType, string>;
}

export interface GlJournalLineItem {
  id: string;
  journal_entry_id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  line_no: number;
  memo: string | null;
  debit: string;
  credit: string;
}

export interface GlJournalItem {
  id: string;
  organization_id: string;
  branch_id: string | null;
  period_id: string | null;
  entry_number: string;
  entry_date: string;
  description: string;
  source_type: string;
  source_id: string | null;
  status: 'DRAFT' | 'POSTED' | 'REVERSED' | string;
  total_debit: string;
  total_credit: string;
  reversed_by_entry_id: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
  lines: GlJournalLineItem[];
}

export interface AutoPostInvoicesResult {
  posted_invoices_count: number;
  posted_expenses_count: number;
  skipped_closed_period_count?: number;
  total_journals_created: number;
  journal_ids: string[];
}

export interface TrialBalanceRow {
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  total_debit: string;
  total_credit: string;
  ending_balance: string;
}

export interface TrialBalanceData {
  from_date: string | null;
  to_date: string | null;
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  rows: TrialBalanceRow[];
}

export interface ProfitLossLine {
  account_id: string;
  account_code: string;
  account_name: string;
  amount: string;
}

export interface ProfitLossData {
  from_date: string | null;
  to_date: string | null;
  revenues: ProfitLossLine[];
  expenses: ProfitLossLine[];
  total_revenue: string;
  total_expense: string;
  net_income: string;
}

export interface BalanceSheetLine {
  account_id: string;
  account_code: string;
  account_name: string;
  balance: string;
}

export interface BalanceSheetData {
  as_of_date: string | null;
  assets: BalanceSheetLine[];
  liabilities: BalanceSheetLine[];
  equities: BalanceSheetLine[];
  retained_earnings: string;
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  liabilities_plus_equity: string;
  is_balanced: boolean;
}

export interface EfakturItem {
  id: string;
  organization_id: string;
  branch_id: string;
  invoice_id: string | null;
  invoice_number?: string | null;
  faktur_serial_number: string;
  buyer_name: string;
  buyer_npwp: string | null;
  tax_period: string;
  dpp_amount: string;
  ppn_amount: string;
  status: 'READY' | 'EXPORTED' | string;
  exported_at: string | null;
  created_at: string;
}

export interface EligibleEfakturInvoiceItem {
  id: string;
  branch_id: string;
  invoice_number: string;
  status: string;
  customer_name: string;
  tax_period: string;
  grand_total: string;
  computed_dpp: string;
  computed_ppn: string;
  issued_at: string;
}
