export interface GlAccountItem {
  id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  is_active: boolean;
}

export interface GlJournalItem {
  id: string;
  entry_number: string;
  entry_date: string;
  description: string;
  source_type: string;
  status: string;
  total_debit: string;
  total_credit: string;
}

export interface TrialBalanceData {
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  rows: Array<{
    account_id: string;
    account_code: string;
    account_name: string;
    account_type: string;
    total_debit: string;
    total_credit: string;
    ending_balance: string;
  }>;
}

export interface ProfitLossData {
  total_revenue: string;
  total_expense: string;
  net_income: string;
}

export interface BalanceSheetData {
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  liabilities_plus_equity: string;
  is_balanced: boolean;
}

export interface EfakturItem {
  id: string;
  faktur_serial_number: string;
  buyer_name: string;
  buyer_npwp: string | null;
  tax_period: string;
  dpp_amount: string;
  ppn_amount: string;
  status: string;
}
