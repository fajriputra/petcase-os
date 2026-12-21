export const GL_ACCOUNT_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const;

export const GL_NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;

export const GL_PERIOD_STATUSES = ['OPEN', 'CLOSED', 'LOCKED'] as const;

export const GL_JOURNAL_STATUSES = ['DRAFT', 'POSTED', 'REVERSED'] as const;

export const GL_JOURNAL_DOC_TYPE = 'GL_JOURNAL';

export interface DefaultGlAccountSeed {
  readonly code: string;
  readonly name: string;
  readonly account_type: (typeof GL_ACCOUNT_TYPES)[number];
  readonly normal_balance: (typeof GL_NORMAL_BALANCES)[number];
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
