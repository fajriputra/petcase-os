'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Printer, Receipt, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';
import { printInvoiceDocument } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { INVOICE_STATUS_FILTER_OPTIONS, INVOICE_STATUS_LABELS } from './finance.constants';
import type { InvoiceListItem, InvoicesPanelProps } from './finance.types';

export function InvoicesPanel({ orgId, branchId, canManage, canVoid }: InvoicesPanelProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const query = useQuery({
    queryKey: [
      'finance',
      orgId,
      branchId,
      'invoices',
      debouncedSearch.trim(),
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<{ items: InvoiceListItem[] }>(`/invoices?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const issueMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/invoices/${id}/issue`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `issue-inv-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Faktur diterbitkan dengan nomor resmi.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menerbitkan faktur.')),
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/invoices/${id}/void`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `void-inv-${id}-v${version}`,
        body: { version, void_reason: 'Dibatalkan oleh manajer keuangan cabang' },
      }),
    onSuccess: () => {
      toast.success('Faktur dibatalkan (VOID) dan klaim penagihan dilepaskan.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan faktur.')),
  });

  const columns = useMemo<ColumnDef<InvoiceListItem>[]>(
    () => [
      {
        accessorKey: 'invoice_number',
        header: 'Nomor faktur',
        cell: ({ row }) => (
          <TapInfoPopover
            label="Nomor Faktur"
            text={row.original.invoice_number}
            mono
            className="text-xs"
          />
        ),
      },
      {
        accessorKey: 'customer_name',
        header: 'Pelanggan',
        cell: ({ row }) => (
          <span className="text-xs">{row.original.customer_name ?? 'Walk-in'}</span>
        ),
      },
      {
        accessorKey: 'grand_total',
        header: 'Total tagihan',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {formatMoney(row.original.grand_total, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_paid',
        header: 'Dibayar',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-forest-700">
            {formatMoney(row.original.amount_paid, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.status === 'PAID'
                ? 'forest'
                : row.original.status === 'VOIDED'
                  ? 'clay'
                  : 'ochre'
            }
          >
            {INVOICE_STATUS_LABELS[row.original.status] ?? row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Dibuat',
        cell: ({ row }) => (
          <span className="text-xs text-ink-mute">{formatDateTime(row.original.created_at)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => printInvoiceDocument(row.original)}
            >
              Cetak A4
            </Button>
            {canManage && row.original.status === 'DRAFT' && (
              <Button
                size="sm"
                onClick={() =>
                  issueMutation.mutate({ id: row.original.id, version: row.original.version })
                }
                loading={issueMutation.isPending}
              >
                Terbitkan
              </Button>
            )}
            {canVoid &&
              (row.original.status === 'DRAFT' || row.original.status === 'ISSUED') &&
              Number(row.original.amount_paid) === 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    voidMutation.mutate({ id: row.original.id, version: row.original.version })
                  }
                  loading={voidMutation.isPending}
                >
                  Void
                </Button>
              )}
          </div>
        ),
      },
    ],
    [canManage, canVoid, issueMutation, voidMutation],
  );

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (inv) => inv.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawItems.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm flex-1 sm:min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor faktur atau nama pelanggan…"
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={INVOICE_STATUS_FILTER_OPTIONS}
          className="w-full sm:w-52"
          aria-label="Filter status faktur"
        />
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada faktur pada cabang ini"
          emptyDescription="Faktur otomatis tercipta dari transaksi kasir atau penagihan layanan klinis."
        />
        {items.length > 0 && (
          <TablePagination
            currentPage={meta.currentPage}
            totalPages={meta.totalPages}
            totalItems={meta.totalItems}
            pageSize={meta.pageSize}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: items.length,
              isLoadingMore: query.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>
    </div>
  );
}
