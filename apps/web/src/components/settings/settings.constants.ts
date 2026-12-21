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

export const STAFF_STATUS_FILTER_OPTIONS: readonly SelectOption<'ALL' | 'ACTIVE' | 'SUSPENDED'>[] =
  [
    { value: 'ALL', label: 'Semua status' },
    { value: 'ACTIVE', label: 'Aktif' },
    { value: 'SUSPENDED', label: 'Ditangguhkan' },
  ];
