import type { SelectOption } from './select.types';

export type PaginationRangeToken = number | 'dots-left' | 'dots-right';

export interface TablePaginationProps {
  /** Nomor halaman berbasis 1 (1..totalPages) */
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions?: readonly SelectOption[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}
