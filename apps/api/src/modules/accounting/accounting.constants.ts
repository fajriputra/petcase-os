export const GL_ACCOUNT_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const;
export type GlAccountType = (typeof GL_ACCOUNT_TYPES)[number];

export const GL_NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;
export type GlNormalBalance = (typeof GL_NORMAL_BALANCES)[number];

export const GL_PERIOD_STATUSES = ['OPEN', 'CLOSED', 'LOCKED'] as const;

export const GL_JOURNAL_STATUSES = ['DRAFT', 'POSTED', 'REVERSED'] as const;
export type GlJournalStatus = (typeof GL_JOURNAL_STATUSES)[number];

export const GL_JOURNAL_SOURCE_TYPES = ['MANUAL', 'INVOICE', 'EXPENSE', 'REVERSAL'] as const;

export const ACCOUNTING_REPORT_TYPES = ['trial-balance', 'profit-loss', 'balance-sheet'] as const;
export type AccountingReportType = (typeof ACCOUNTING_REPORT_TYPES)[number];

export const GL_JOURNAL_DOC_TYPE = 'GL_JOURNAL';

export const CORE_AUTOPOST_ACCOUNT_CODES = ['1101', '1103', '2102', '4101', '5201'] as const;

export const MANUAL_GL_ACCOUNT_CODE_REGEX = /^[1-5]\d{2,5}(\.\d{1,3})?$/;

export const PSAK_ACCOUNT_CODE_SERIES: Readonly<
  Record<GlAccountType, { readonly prefix: string; readonly fallbackBase: number }>
> = {
  ASSET: { prefix: '1', fallbackBase: 1100 },
  LIABILITY: { prefix: '2', fallbackBase: 2100 },
  EQUITY: { prefix: '3', fallbackBase: 3100 },
  REVENUE: { prefix: '4', fallbackBase: 4100 },
  EXPENSE: { prefix: '5', fallbackBase: 5200 },
};

export interface DefaultGlAccountSeed {
  readonly code: string;
  readonly name: string;
  readonly account_type: GlAccountType;
  readonly normal_balance: GlNormalBalance;
}

export const DEFAULT_INDONESIAN_VET_COA: readonly DefaultGlAccountSeed[] = [
  { code: '1101', name: 'Kas', account_type: 'ASSET', normal_balance: 'DEBIT' },
  { code: '1102', name: 'Bank / QRIS', account_type: 'ASSET', normal_balance: 'DEBIT' },
  { code: '1103', name: 'Piutang Usaha', account_type: 'ASSET', normal_balance: 'DEBIT' },
  { code: '1201', name: 'Persediaan Barang', account_type: 'ASSET', normal_balance: 'DEBIT' },
  { code: '2101', name: 'Utang Usaha', account_type: 'LIABILITY', normal_balance: 'CREDIT' },
  { code: '2102', name: 'PPN Keluaran', account_type: 'LIABILITY', normal_balance: 'CREDIT' },
  { code: '3101', name: 'Modal Pemilik', account_type: 'EQUITY', normal_balance: 'CREDIT' },
  {
    code: '4101',
    name: 'Pendapatan Klinik & Jasa',
    account_type: 'REVENUE',
    normal_balance: 'CREDIT',
  },
  {
    code: '4102',
    name: 'Pendapatan Penjualan Ritel',
    account_type: 'REVENUE',
    normal_balance: 'CREDIT',
  },
  { code: '5101', name: 'HPP Persediaan', account_type: 'EXPENSE', normal_balance: 'DEBIT' },
  { code: '5201', name: 'Beban Operasional', account_type: 'EXPENSE', normal_balance: 'DEBIT' },
] as const;

export const EFAKTUR_TAX_PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const EFAKTUR_NPWP_DIGITS_REGEX = /^\d{15,16}$/;
export const EFAKTUR_NSFP_REGEX = /^(\d{3}\.\d{3}-\d{2}\.\d{8}|\d{16})$/;
