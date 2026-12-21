import type { SelectOption } from './select.types';

export const DEFAULT_PAGE_SIZE = 10;

export const PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '10', label: '10 / halaman' },
  { value: '20', label: '20 / halaman' },
  { value: '50', label: '50 / halaman' },
  { value: '100', label: '100 / halaman' },
];
