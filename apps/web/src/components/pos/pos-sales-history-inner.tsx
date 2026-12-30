'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileText, History, Printer, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { formatDateTime, formatEnumLabel, formatIdr, formatMoney } from '@/lib/format';
import { printInvoiceDocument, printThermalPosReceipt } from '@/lib/print-document';
import type {
  InvoiceDetailView,
  InvoiceHistoryRow,
  PosSalesHistoryInnerProps,
} from './pos.types';

export function PosSalesHistoryInner({ orgId, branchId }: PosSalesHistoryInnerProps) {
  const isMobile = useIsMobile();
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [selected, setSelected] = useState<InvoiceHistoryRow | null>(null);
  const pagination = useServerPagination(10, debouncedSearch);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [selected]);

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

  const detailQuery = useQuery({
    queryKey: ['pos', orgId, branchId, 'invoice-detail', selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: async () =>
      (
        await apiRequest<InvoiceDetailView>(`/invoices/${selected!.id}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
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

  const detail = detailQuery.data;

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
                        inv.status === 'PAID'
                          ? 'ok'
                          : inv.status === 'VOID' || inv.status === 'VOIDED'
                            ? 'danger'
                            : 'warn'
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
                            inv.status === 'PAID'
                              ? 'ok'
                              : inv.status === 'VOID' || inv.status === 'VOIDED'
                                ? 'danger'
                                : 'warn'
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

      {/* Modal Pratinjau & Cetak Ulang Struk Lengkap */}
      {selected &&
        mounted &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div
              className="fixed inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
              aria-hidden="true"
              onClick={() => setSelected(null)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reprint-receipt-title"
              className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="reprint-receipt-title" className="font-display text-xl text-ink">
                    Pratinjau Struk &amp; Faktur
                  </h2>
                  <p className="font-mono text-xs text-ink-mute">{selected.invoice_number}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Tutup pratinjau struk"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-mute hover:bg-paper hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {detailQuery.isLoading ? (
                <Skeleton className="h-56 w-full" />
              ) : detailQuery.isError ? (
                <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
              ) : detail ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-dashed border-line-strong bg-paper/40 p-4 text-xs text-ink">
                    <div className="border-b border-dashed border-line-strong pb-3 text-center">
                      <p className="font-mono text-sm font-bold">
                        {detail.org_name?.trim() || detail.branch_name?.trim() || 'Struk Penjualan'}
                      </p>
                      {detail.branch_name && detail.branch_name.trim() !== detail.org_name?.trim() && (
                        <p className="mt-0.5 text-xs font-semibold text-forest-800">
                          {detail.branch_name}
                          {detail.branch_code ? ` (${detail.branch_code})` : ''}
                        </p>
                      )}
                      {detail.branch_address && (
                        <p className="mt-0.5 text-[11px] text-ink-soft">{detail.branch_address}</p>
                      )}
                      {detail.branch_phone && (
                        <p className="text-[11px] text-ink-mute">Telp: {detail.branch_phone}</p>
                      )}
                      <p className="mt-1.5 font-mono text-ink-soft">{detail.invoice_number}</p>
                      <p className="text-[11px] text-ink-mute">
                        {formatDateTime(detail.created_at)}
                      </p>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-ink-mute">
                          Pelanggan:{' '}
                          <strong className="text-ink">
                            {detail.customer_name ?? 'Pelanggan Walk-In'}
                          </strong>
                        </span>
                        <Badge
                          tone={
                            detail.status === 'PAID'
                              ? 'ok'
                              : detail.status === 'VOID' || detail.status === 'VOIDED'
                                ? 'danger'
                                : 'warn'
                          }
                        >
                          {formatEnumLabel(detail.status)}
                        </Badge>
                      </div>
                      {detail.cashier_name && (
                        <div className="flex justify-between gap-2">
                          <span className="text-ink-mute">Kasir / Petugas</span>
                          <span className="font-medium text-ink">{detail.cashier_name}</span>
                        </div>
                      )}
                      {detail.payment_method && (
                        <div className="flex justify-between gap-2">
                          <span className="text-ink-mute">Metode Bayar</span>
                          <span className="font-medium text-ink">
                            {formatEnumLabel(detail.payment_method)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="my-3 border-y border-dashed border-line-strong py-3">
                      {detail.lines.length === 0 ? (
                        <p className="text-center text-ink-mute">Tidak ada rincian baris item.</p>
                      ) : (
                        <ul className="space-y-2">
                          {detail.lines.map((line) => (
                            <li
                              key={line.id}
                              className="flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-ink">{line.description}</p>
                                <p className="font-mono text-[11px] text-ink-mute">
                                  {Number(line.quantity)} ×{' '}
                                  {formatMoney(line.unit_price, detail.currency_code)}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono font-semibold text-ink">
                                {formatMoney(line.line_total, detail.currency_code)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-ink-soft">
                        <span>Subtotal</span>
                        <span className="font-mono">
                          {formatMoney(detail.subtotal, detail.currency_code)}
                        </span>
                      </div>
                      {Number(detail.discount_total) > 0 && (
                        <div className="flex justify-between text-forest-700">
                          <span>
                            Diskon{detail.voucher_code ? ` (${detail.voucher_code})` : ''}
                          </span>
                          <span className="font-mono">
                            -{formatMoney(detail.discount_total, detail.currency_code)}
                          </span>
                        </div>
                      )}
                      {Number(detail.tax_total) > 0 && (
                        <div className="flex justify-between text-ink-soft">
                          <span>PPN / Pajak</span>
                          <span className="font-mono">
                            {formatMoney(detail.tax_total, detail.currency_code)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-dashed border-line-strong pt-2 text-sm font-bold text-ink">
                        <span>Total Tagihan</span>
                        <span className="font-mono text-forest-800">
                          {formatMoney(detail.grand_total, detail.currency_code)}
                        </span>
                      </div>
                      <div className="flex justify-between text-ink-soft">
                        <span>Total Dibayar</span>
                        <span className="font-mono">
                          {formatMoney(detail.amount_paid, detail.currency_code)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Printer className="h-3.5 w-3.5" />}
                      onClick={() =>
                        printThermalPosReceipt({
                          sale_number: detail.invoice_number,
                          completed_at: detail.created_at,
                          org_name: detail.org_name,
                          org_logo_url: detail.org_logo_url,
                          branch_name: detail.branch_name,
                          branch_code: detail.branch_code,
                          branch_address: detail.branch_address,
                          branch_phone: detail.branch_phone,
                          cashier_name: detail.cashier_name,
                          customer_name: detail.customer_name,
                          payment_method: detail.payment_method,
                          voucher_code: detail.voucher_code,
                          subtotal: detail.subtotal,
                          discount_total: detail.discount_total,
                          tax_total: detail.tax_total,
                          grand_total: detail.grand_total,
                          lines: detail.lines,
                          width: '58',
                        })
                      }
                    >
                      Cetak Termal 58mm
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Printer className="h-3.5 w-3.5" />}
                      onClick={() =>
                        printThermalPosReceipt({
                          sale_number: detail.invoice_number,
                          completed_at: detail.created_at,
                          org_name: detail.org_name,
                          org_logo_url: detail.org_logo_url,
                          branch_name: detail.branch_name,
                          branch_code: detail.branch_code,
                          branch_address: detail.branch_address,
                          branch_phone: detail.branch_phone,
                          cashier_name: detail.cashier_name,
                          customer_name: detail.customer_name,
                          payment_method: detail.payment_method,
                          voucher_code: detail.voucher_code,
                          subtotal: detail.subtotal,
                          discount_total: detail.discount_total,
                          tax_total: detail.tax_total,
                          grand_total: detail.grand_total,
                          lines: detail.lines,
                          width: '80',
                        })
                      }
                    >
                      Cetak Termal 80mm
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      iconLeft={<FileText className="h-3.5 w-3.5" />}
                      onClick={() =>
                        printInvoiceDocument({
                          invoice_number: detail.invoice_number,
                          org_name: detail.org_name,
                          org_logo_url: detail.org_logo_url,
                          branch_name: detail.branch_name,
                          branch_code: detail.branch_code,
                          branch_address: detail.branch_address,
                          branch_phone: detail.branch_phone,
                          customer_name: detail.customer_name,
                          cashier_name: detail.cashier_name,
                          payment_method: detail.payment_method,
                          voucher_code: detail.voucher_code,
                          status: detail.status,
                          subtotal: detail.subtotal,
                          discount_total: detail.discount_total,
                          tax_total: detail.tax_total,
                          grand_total: detail.grand_total,
                          amount_paid: detail.amount_paid,
                          currency_code: detail.currency_code,
                          created_at: detail.created_at,
                          lines: detail.lines,
                          preset: 'a4',
                        })
                      }
                    >
                      Cetak Faktur A4
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
