'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileText, Printer } from 'lucide-react';
import type {
  SubscriptionInvoiceHistoryItem,
  SubscriptionInvoiceHistoryPanelProps,
} from '@/components/settings/settings.types';
import { INVOICE_STATUS_BADGE_MAP } from '@/components/settings/subscription-checkout.constants';
import { formatSubscriptionPlanDisplayName } from '@/components/settings/subscription-checkout.utils';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { printSubscriptionReceiptDocument } from '@/lib/print-document';
import { tenantQueryKey } from '@/lib/query-keys';

export function SubscriptionInvoiceHistoryPanel({ orgId }: SubscriptionInvoiceHistoryPanelProps) {
  const isMobile = useIsMobile();
  const pagination = useServerPagination(10);

  const invoicesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-invoices', {
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<SubscriptionInvoiceHistoryItem[]>(
        `/subscription/invoices?${qs.toString()}`,
        {
          organizationId: orgId,
        },
      );
    },
    retry: false,
  });

  const rawItems = invoicesQuery.data?.data ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey: orgId,
    isMobile,
    isPlaceholderData: invoicesQuery.isPlaceholderData,
    getKey: (item) => item.id,
  });
  const meta = pagination.resolveMeta(invoicesQuery.data?.meta, rawItems.length);

  return (
    <Panel
      title={`Riwayat Tagihan & Kuitansi Langganan (${meta.totalItems})`}
      description="Daftar seluruh transaksi checkout langganan Pawsnora beserta dokumen invoice / kuitansi PDF untuk pembukuan bisnis Anda."
    >
      {invoicesQuery.isLoading && items.length === 0 ? (
        <div className="space-y-2.5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : invoicesQuery.isError ? (
        <ErrorState error={invoicesQuery.error} onRetry={() => void invoicesQuery.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<FileText className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada riwayat tagihan langganan"
          description="Tagihan dan kuitansi PDF otomatis tercatat di sini setelah Anda menerbitkan checkout langganan Midtrans."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {/* Kartu Mobile (< md) */}
          <div className="divide-y divide-line md:hidden">
            {items.map((item) => {
              const badge = INVOICE_STATUS_BADGE_MAP[item.status] ?? {
                label: formatEnumLabel(item.status),
                tone: 'neutral' as const,
              };
              const prorationNum = Number(item.proration_credit || 0);
              return (
                <div key={item.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <TapInfoPopover
                        label="Nomor Invoice"
                        text={item.invoice_number}
                        mono
                        className="font-semibold text-ink"
                      />
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        {formatDateTime(item.settled_at ?? item.issued_at)}
                      </p>
                    </div>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </div>
                  <div className="space-y-1 text-ink-soft">
                    <p className="font-medium text-ink">
                      {formatSubscriptionPlanDisplayName(item.plan_name)} ·{' '}
                      {item.billing_interval === 'YEARLY' ? 'Tahunan' : 'Bulanan'}
                    </p>
                    <p>Metode: {formatEnumLabel(item.payment_method)}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                    <div>
                      <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatIdr(item.amount)}
                      </p>
                      {prorationNum > 0 && (
                        <p className="text-[11px] font-medium text-forest-700">
                          Prorata -{formatIdr(prorationNum)}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Printer className="h-3.5 w-3.5" />}
                      onClick={() => printSubscriptionReceiptDocument(item)}
                    >
                      {item.status === 'SETTLEMENT' ? 'Kuitansi PDF' : 'Invoice PDF'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabel Desktop (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper/45 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <th className="px-4 py-3">No. Invoice</th>
                  <th className="px-4 py-3">Paket & Siklus</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3 text-right">Dokumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {items.map((item) => {
                  const badge = INVOICE_STATUS_BADGE_MAP[item.status] ?? {
                    label: formatEnumLabel(item.status),
                    tone: 'neutral' as const,
                  };
                  const prorationNum = Number(item.proration_credit || 0);
                  return (
                    <tr key={item.id} className="hover:bg-paper/25">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-ink">
                          {item.invoice_number}
                        </p>
                        <p className="font-mono text-[11px] text-ink-mute">
                          Ref: {item.payment_reference}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">
                          {formatSubscriptionPlanDisplayName(item.plan_name)}
                        </p>
                        <p className="text-xs text-ink-mute">
                          {item.billing_interval === 'YEARLY' ? 'Tahunan (12 bln)' : 'Bulanan'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">
                        {formatEnumLabel(item.payment_method)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="font-mono text-xs font-semibold tabular-nums text-ink">
                          {formatIdr(item.amount)}
                        </p>
                        {prorationNum > 0 && (
                          <p className="text-[11px] font-medium text-forest-700">
                            Prorata -{formatIdr(prorationNum)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">
                        <p>{formatDateTime(item.settled_at ?? item.issued_at)}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          iconLeft={<Printer className="h-3.5 w-3.5" />}
                          onClick={() => printSubscriptionReceiptDocument(item)}
                        >
                          {item.status === 'SETTLEMENT' ? 'Kuitansi PDF' : 'Invoice PDF'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            {...meta}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: items.length,
              isLoadingMore: invoicesQuery.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        </div>
      )}
    </Panel>
  );
}
