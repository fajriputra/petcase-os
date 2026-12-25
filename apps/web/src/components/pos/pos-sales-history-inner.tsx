'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History, Printer, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import type { InvoiceHistoryRow, PosSalesHistoryInnerProps } from './pos.types';

export function PosSalesHistoryInner({ orgId, branchId }: PosSalesHistoryInnerProps) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [selected, setSelected] = useState<InvoiceHistoryRow | null>(null);
  const pagination = useServerPagination(10, debouncedSearch);

  const query = useQuery({
    queryKey: [
      'pos',
      orgId,
      branchId,
      'history',
      debouncedSearch,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<unknown>(`/invoices?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const rawRows = extractList<InvoiceHistoryRow>(query.data?.data);
  const rows = useMobileAccumulatedRows(rawRows, {
    page: pagination.page,
    filterKey: debouncedSearch,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (inv) => inv.id,
  });
  const meta = pagination.resolveMeta(query.data?.meta, rawRows.length);

  return (
    <div className="space-y-6">
      <Panel
        title="Daftar Transaksi & Struk Penjualan"
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor faktur atau status…"
              className="pl-9"
            />
          </div>
        }
      >
        {query.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada riwayat transaksi penjualan"
            description="Transaksi kasir POS dan faktur cabang akan tercatat otomatis di sini."
          />
        ) : (
          <>
            {/* Kartu Mobile (< md) */}
            <div className="space-y-2.5 md:hidden">
              {rows.map((inv) => (
                <div
                  key={inv.id}
                  className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TapInfoPopover
                      label="Nomor Faktur"
                      text={inv.invoice_number}
                      mono
                      className="text-sm font-semibold text-ink"
                    />
                    <Badge
                      tone={
                        inv.status === 'PAID' ? 'ok' : inv.status === 'VOID' ? 'danger' : 'warn'
                      }
                    >
                      {formatEnumLabel(inv.status)}
                    </Badge>
                  </div>
                  <p className="text-ink-soft">{formatDateTime(inv.created_at)}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                    <div>
                      <p className="font-mono text-sm font-semibold text-ink">
                        {formatIdr(inv.grand_total)}
                      </p>
                      <p className="text-[11px] text-ink-mute">
                        Dibayar: {formatIdr(inv.amount_paid)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      iconLeft={<Printer className="h-3.5 w-3.5" />}
                      onClick={() => setSelected(inv)}
                    >
                      Cetak Ulang
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabel Desktop (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-ink-mute">
                    <th className="px-4 py-2.5">Nomor Faktur</th>
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                    <th className="px-4 py-2.5 text-right">Dibayar</th>
                    <th className="px-4 py-2.5 text-right">Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {rows.map((inv) => (
                    <tr key={inv.id} className="hover:bg-paper/30">
                      <td className="px-4 py-3 font-mono font-semibold text-ink">
                        {inv.invoice_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">
                        {formatDateTime(inv.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            inv.status === 'PAID' ? 'ok' : inv.status === 'VOID' ? 'danger' : 'warn'
                          }
                        >
                          {formatEnumLabel(inv.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatIdr(inv.grand_total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatIdr(inv.amount_paid)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          iconLeft={<Printer className="h-3.5 w-3.5" />}
                          onClick={() => setSelected(inv)}
                        >
                          Cetak Ulang
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {meta.totalItems > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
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
                loadedCount: rows.length,
                isLoadingMore: query.isFetching && pagination.page > 1,
                onLoadMore: () => pagination.setPage(pagination.page + 1),
              }}
            />
          </div>
        )}
      </Panel>

      {selected && (
        <Panel
          title={`Pratinjau Struk — ${selected.invoice_number}`}
          actions={
            <Button
              type="button"
              size="sm"
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => window.print()}
            >
              Cetak Sekarang
            </Button>
          }
        >
          <div className="max-w-sm space-y-1.5 rounded-xl border border-dashed border-line-strong bg-paper/45 p-5 font-mono text-xs text-ink">
            <p className="text-center text-sm font-bold">PAWSNORA · STRUK RESMI</p>
            <p>Nomor: {selected.invoice_number}</p>
            <p>Waktu: {formatDateTime(selected.created_at)}</p>
            <p>Status: {formatEnumLabel(selected.status)}</p>
            <div className="border-t border-dashed border-line-strong pt-2">
              <p className="font-bold">Total Tagihan: {formatIdr(selected.grand_total)}</p>
              <p>Total Dibayar: {formatIdr(selected.amount_paid)}</p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
