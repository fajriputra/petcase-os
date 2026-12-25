import type { ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  emptyIcon?: ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  defaultPageSize?: number;
  disablePagination?: boolean;
}
