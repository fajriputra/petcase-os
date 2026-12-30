import type { SelectOption } from '@/components/ui/select.types';

export const BRANCH_SCOPE_OPTIONS: readonly SelectOption<'EXPLICIT' | 'ALL_BRANCHES'>[] = [
  { value: 'EXPLICIT', label: 'Cabang terpilih saja' },
  { value: 'ALL_BRANCHES', label: 'Semua cabang' },
];

export const AUDIT_OUTCOME_OPTIONS: readonly SelectOption<
  'ALL' | 'SUCCESS' | 'DENIED' | 'FAILED'
>[] = [
  { value: 'ALL', label: 'Semua hasil' },
  { value: 'SUCCESS', label: 'Berhasil' },
  { value: 'DENIED', label: 'Ditolak' },
  { value: 'FAILED', label: 'Gagal' },
];

export type StaffStatusFilterValue = 'ALL' | 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'REVOKED';

export const STAFF_STATUS_FILTER_OPTIONS: readonly SelectOption<StaffStatusFilterValue>[] = [
  { value: 'ALL', label: 'Semua status' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'INVITED', label: 'Diundang' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'REVOKED', label: 'Dicabut' },
];

export const TIMEZONE_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB · UTC+7)' },
  { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA · UTC+8)' },
  { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT · UTC+9)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT · UTC+8)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Asia/Kuala_Lumpur (MYT · UTC+8)' },
];

export const LOCALE_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'id-ID', label: 'Bahasa Indonesia (id-ID)' },
  { value: 'en-US', label: 'English — US (en-US)' },
  { value: 'en-SG', label: 'English — Singapore (en-SG)' },
  { value: 'ms-MY', label: 'Bahasa Melayu (ms-MY)' },
];

export const CURRENCY_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'IDR', label: 'IDR — Rupiah Indonesia (Rp)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'SGD', label: 'SGD — Singapore Dollar (S$)' },
  { value: 'MYR', label: 'MYR — Malaysian Ringgit (RM)' },
];
