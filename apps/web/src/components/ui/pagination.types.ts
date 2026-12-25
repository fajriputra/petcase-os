import type { SelectOption } from './select.types';

export type PaginationRangeToken = number | 'dots-left' | 'dots-right';

export interface MobileInfinitePaginationConfig {
  enabled: boolean;
  loadedCount: number;
  isLoadingMore?: boolean;
  maxAutoLoadPages?: number;
  onLoadMore: () => void;
}

export interface TablePaginationProps {
  /** Nomor halaman berbasis 1 (1..totalPages) */
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions?: readonly (SelectOption | number)[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  /** Aktifkan mode Infinite Scroll hibrida khusus mobile (< md) sambil mempertahankan paginasi angka di desktop */
  mobileInfinite?: MobileInfinitePaginationConfig;
}
