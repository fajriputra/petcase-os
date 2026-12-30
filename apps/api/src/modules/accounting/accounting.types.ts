import type { GlAccountType } from './accounting.constants';

export interface GlAccountView {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  parent_account_id: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface GlAccountsMetaView {
  standard_seeded_count: number;
  standard_total_count: number;
  all_standard_seeded: boolean;
  missing_standard_codes: string[];
  next_suggested_codes: Record<GlAccountType, string>;
}

export interface GlPeriodView {
  id: string;
  organization_id: string;
  period_code: string;
  starts_on: string;
  ends_on: string;
  status: string;
  closed_at: string | null;
  closed_by_user_id: string | null;
  created_at: string;
}

export interface GlJournalLineView {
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

export interface GlJournalEntryView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  period_id: string | null;
  entry_number: string;
  entry_date: string;
  description: string;
  source_type: string;
  source_id: string | null;
  status: string;
  total_debit: string;
  total_credit: string;
  reversed_by_entry_id: string | null;
  created_by_user_id: string;
  posted_by_user_id: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
  lines: GlJournalLineView[];
}

export interface AutoPostInvoicesResultView {
  posted_invoices_count: number;
  posted_expenses_count: number;
  skipped_closed_period_count?: number;
  total_journals_created: number;
  journal_ids: string[];
}

export interface TrialBalanceRowView {
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  total_debit: string;
  total_credit: string;
  ending_balance: string;
}

export interface TrialBalanceReportView {
  from_date: string | null;
  to_date: string | null;
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  rows: TrialBalanceRowView[];
}

export interface ProfitLossLineView {
  account_id: string;
  account_code: string;
  account_name: string;
  amount: string;
}

export interface ProfitLossReportView {
  from_date: string | null;
  to_date: string | null;
  revenues: ProfitLossLineView[];
  expenses: ProfitLossLineView[];
  total_revenue: string;
  total_expense: string;
  net_income: string;
}

export interface BalanceSheetLineView {
  account_id: string;
  account_code: string;
  account_name: string;
  balance: string;
}

export interface BalanceSheetReportView {
  as_of_date: string | null;
  assets: BalanceSheetLineView[];
  liabilities: BalanceSheetLineView[];
  equities: BalanceSheetLineView[];
  retained_earnings: string;
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  liabilities_plus_equity: string;
  is_balanced: boolean;
}

export interface TaxEfakturExportView {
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
  status: string;
  created_by_user_id: string;
  exported_at: string | null;
  created_at: string;
}

export interface EligibleEfakturInvoiceView {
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

export interface CreateAccountQueryRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  parent_account_id: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface AccountCodeSummaryRow {
  code: string;
  account_type: string;
}

export interface AccountUsageCheckRow {
  used_in_journals: boolean;
  used_in_expenses: boolean;
  used_as_parent: boolean;
}

export interface ParentGlAccountCheckRow {
  id: string;
  is_active: boolean;
}

export interface ListPeriodsQueryRow {
  id: string;
  organization_id: string;
  period_code: string;
  starts_on: Date;
  ends_on: Date;
  status: string;
  closed_at: Date | null;
  closed_by_user_id: string | null;
  created_at: Date;
}

export interface CreatePeriodQueryRow {
  ok: boolean;
}

export interface ClosePeriodQueryRow {
  id: string;
  status: string;
  period_code: string;
}

export interface ListJournalsQueryRow {
  id: string;
}

export interface CreateJournalQueryRow {
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  invalid_lines: number;
  duplicate_opposite_accounts: number;
}

export interface CreateJournalQueryRow2 {
  count: string;
}

export interface PostJournalQueryRow {
  id: string;
  branch_id: string | null;
  period_id: string | null;
  entry_number: string;
  entry_date: Date;
  description: string;
  status: string;
}

export interface PostJournalQueryRow2 {
  line_count: number;
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
}

export interface ReverseJournalQueryRow {
  id: string;
  branch_id: string | null;
  period_id: string | null;
  entry_number: string;
  entry_date: Date;
  description: string;
  source_type: string;
  status: string;
  total_debit: string;
  total_credit: string;
}

export interface ReverseJournalQueryRow2 {
  account_id: string;
  line_no: number;
  memo: string | null;
  debit: string;
  credit: string;
}

export interface AutoPostInvoicesQueryRow {
  id: string;
  code: string;
}

export interface AutoPostInvoicesQueryRow2 {
  id: string;
  branch_id: string;
  invoice_number: string;
  status: string;
  entry_date: Date;
  grand_total: string;
  tax_total: string;
  net_revenue: string;
  cash_debit: string;
  ar_debit: string;
  has_cash_debit: boolean;
  has_ar_debit: boolean;
  has_tax: boolean;
  has_revenue: boolean;
}

export interface AutoPostInvoicesQueryRow3 {
  id: string;
  branch_id: string;
  coa_account_id: string | null;
  resolved_coa_account_id: string | null;
  category: string;
  description: string;
  amount: string;
  incurred_date: Date;
}

export interface GetTrialBalanceQueryRow {
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
}

export interface GetProfitLossQueryRow {
  total_revenue: string;
  total_expense: string;
  net_income: string;
}

export interface GetBalanceSheetQueryRow {
  total_assets: string;
  total_liabilities: string;
  retained_earnings: string;
  total_equity: string;
  liabilities_plus_equity: string;
  is_balanced: boolean;
}

export interface ListEfakturQueryRow {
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
  status: string;
  created_by_user_id: string;
  exported_at: Date | null;
  created_at: Date;
}

export interface CreateEfakturQueryRow {
  id: string;
  branch_id: string;
  status: string;
  customer_name: string | null;
  tax_period: string;
  computed_dpp: string;
  computed_ppn: string;
}

export interface CreateEfakturQueryRow2 {
  ppn: string;
}

export interface EfakturAmountCheckRow {
  dpp_positive: boolean;
  ppn_valid: boolean;
}

export interface EligibleEfakturInvoiceQueryRow {
  id: string;
  branch_id: string;
  invoice_number: string;
  status: string;
  customer_name: string;
  tax_period: string;
  grand_total: string;
  computed_dpp: string;
  computed_ppn: string;
  issued_at: Date;
}

export interface ExportEfakturCsvQueryRow {
  id: string;
  invoice_id: string | null;
  faktur_serial_number: string;
  buyer_name: string;
  buyer_npwp: string | null;
  tax_period: string;
  dpp_amount: string;
  ppn_amount: string;
  created_at: Date;
}

export interface AssertPeriodOpenForDateInTxQueryRow {
  id: string;
  status: string;
  date_in_range?: boolean;
}

export interface LoadJournalInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  period_id: string | null;
  entry_number: string;
  entry_date: Date;
  description: string;
  source_type: string;
  source_id: string | null;
  status: string;
  total_debit: string;
  total_credit: string;
  reversed_by_entry_id: string | null;
  created_by_user_id: string;
  posted_by_user_id: string | null;
  posted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}
