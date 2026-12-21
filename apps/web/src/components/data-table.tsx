'use client';

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type PaginationState,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { EmptyState, Skeleton } from './ui/feedback';
import { TablePagination } from './ui/pagination';
import { DEFAULT_PAGE_SIZE } from './ui/pagination.constants';
import { cn } from '@/lib/cn';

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

/**
 * Tabel data standar PetCare OS berbasis TanStack Table (@tanstack/react-table).
 * Mendukung pencarian, pengurutan, paginasi range dots (1 ... 4 5 6 ... 12), dan kartu responsif mobile.
 */
export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Data yang baru ditambahkan akan langsung tampil di sini.',
  emptyAction,
  emptyIcon,
  searchable = false,
  searchPlaceholder = 'Cari data…',
  toolbar,
  defaultPageSize = DEFAULT_PAGE_SIZE,
  disablePagination = false,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: defaultPageSize,
  });

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter,
      ...(disablePagination ? {} : { pagination }),
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: (next) => {
      setGlobalFilter(next);
      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    },
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(disablePagination ? {} : { getPaginationRowModel: getPaginationRowModel() }),
  });

  if (isLoading) {
    return (
      <div className="space-y-3 p-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  const rows = table.getRowModel().rows;
  const filteredTotal = table.getFilteredRowModel().rows.length;
  const hasToolbar = searchable || Boolean(toolbar);
  const hasActiveSearch = globalFilter.trim().length > 0;

  return (
    <div>
      {hasToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper/40 px-4 py-3 sm:px-5">
          {searchable ? (
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalFilter}
                onChange={(e) => {
                  setGlobalFilter(e.target.value);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-9 w-full rounded-lg border border-line-strong bg-white pl-9 pr-8 text-sm text-ink placeholder:text-ink-mute/80 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
              />
              {hasActiveSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalFilter('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div />
          )}
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="p-4 sm:p-5">
          {hasActiveSearch ? (
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              title="Tidak ada hasil yang cocok"
              description={`Pencarian "${globalFilter}" tidak menemukan data yang sesuai.`}
              action={
                <button
                  type="button"
                  onClick={() => setGlobalFilter('')}
                  className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink hover:bg-paper-deep"
                >
                  Reset pencarian
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={emptyIcon}
              title={emptyTitle}
              description={emptyDescription}
              action={emptyAction}
            />
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-paper/60 text-xs font-semibold uppercase tracking-[0.06em] text-ink-mute">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                          className={cn(
                            'select-none whitespace-nowrap px-5 py-3',
                            canSort ? 'cursor-pointer hover:text-ink' : '',
                          )}
                        >
                          {header.isPlaceholder ? null : (
                            <span className="inline-flex items-center gap-1.5">
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {canSort &&
                                (sorted === 'asc' ? (
                                  <ArrowUp
                                    className="h-3.5 w-3.5 text-forest-700"
                                    aria-hidden="true"
                                  />
                                ) : sorted === 'desc' ? (
                                  <ArrowDown
                                    className="h-3.5 w-3.5 text-forest-700"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ArrowUpDown
                                    className="h-3.5 w-3.5 opacity-40"
                                    aria-hidden="true"
                                  />
                                ))}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-line/80 bg-white">
                {rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-paper/45">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-5 py-3.5 align-middle text-ink">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="space-y-2.5 bg-white px-4 py-4 text-sm">
                {row.getVisibleCells().map((cell) => {
                  const headerLabel =
                    typeof cell.column.columnDef.header === 'string'
                      ? cell.column.columnDef.header
                      : cell.column.id;
                  const isActions = cell.column.id === 'actions';
                  return (
                    <div
                      key={cell.id}
                      className={
                        isActions
                          ? 'flex flex-wrap justify-end gap-2 border-t border-line pt-2.5'
                          : 'flex items-start justify-between gap-4'
                      }
                    >
                      {!isActions && (
                        <span className="shrink-0 text-xs font-medium uppercase tracking-wide text-ink-mute">
                          {headerLabel}
                        </span>
                      )}
                      <div className={isActions ? '' : 'min-w-0 text-right'}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    </div>
                  );
                })}
              </li>
            ))}
          </ul>

          {!disablePagination && (
            <TablePagination
              currentPage={table.getState().pagination.pageIndex + 1}
              totalPages={table.getPageCount()}
              totalItems={filteredTotal}
              pageSize={table.getState().pagination.pageSize}
              onPageChange={(page) => table.setPageIndex(page - 1)}
              onPageSizeChange={(size) => {
                table.setPageSize(size);
                table.setPageIndex(0);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
