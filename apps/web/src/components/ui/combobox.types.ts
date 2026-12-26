import type { SelectOption } from './select.types';

export interface ComboboxProps {
  id?: string;
  name?: string;
  value?: string;
  options: readonly SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  noOptionsText?: string;
  disabled?: boolean;
  invalid?: boolean;
  size?: 'sm' | 'md';
  align?: 'start' | 'center' | 'end';
  searchable?: boolean;
  /** Jumlah opsi awal & penambahan per guliran infinite scroll (default 10). */
  pageSize?: number;
  /** Callback pencarian server (otomatis di-debounce oleh Combobox). */
  onSearchChange?: (query: string) => void;
  /** Jedah debounce dalam milidetik saat mengetik di pencarian (default 350ms). */
  searchDebounceMs?: number;
  /** Status sedang memuat data opsi dari server. */
  loading?: boolean;
  /** Menandakan masih ada halaman opsi berikutnya di server. */
  hasMore?: boolean;
  /** Dipanggil otomatis ketika pengguna menggulir sampai akhir daftar opsi. */
  onLoadMore?: () => void;
  /** Callback saat popover daftar pilihan dibuka/ditutup (untuk lazy-loading data server). */
  onOpenChange?: (open: boolean) => void;
  className?: string;
  popoverClassName?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
}
