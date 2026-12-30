'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileText, Printer, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  SubscriptionCheckoutSettlementStatus,
  SubscriptionInvoiceHistoryItem,
  SubscriptionInvoiceHistoryPanelProps,
} from '@/components/settings/settings.types';
import { INVOICE_STATUS_BADGE_MAP } from '@/components/settings/subscription-checkout.constants';
import { formatSubscriptionPlanDisplayName } from '@/components/settings/subscription-checkout.utils';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { printSubscriptionReceiptDocument } from '@/lib/print-document';
import { tenantQueryKey } from '@/lib/query-keys';

type InvoiceStatusFilter = 'ALL' | SubscriptionCheckoutSettlementStatus;

const INVOICE_STATUS_FILTER_CHIPS: ReadonlyArray<{ id: InvoiceStatusFilter; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'SETTLEMENT', label: 'Lunas' },
  { id: 'PENDING', label: 'Menunggu' },
  { id: 'EXPIRED', label: 'Kedaluwarsa' },
  { id: 'CANCELLED', label: 'Dibatalkan' },
  { id: 'DENY', label: 'Ditolak' },
];

export function SubscriptionInvoiceHistoryPanel({
  orgId,
  plans,
}: SubscriptionInvoiceHistoryPanelProps & {
  plans?: ReadonlyArray<{ code: string; name: string }>;
}) {
  const isMobile = useIsMobile();
  const siteConfig = usePublicSiteConfig();
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const isFiltering = statusFilter !== 'ALL' || search.trim().length > 0;
  const pagination = useServerPagination(10, `${orgId}|${statusFilter}|${search.trim()}`);

  const livePlanNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of plans ?? []) {
      if (p.code && p.name) {
        map.set(p.code.trim().toUpperCase(), p.name.trim());
      }
    }
    return map;
  }, [plans]);

  const resolvePlanLabel = (item: SubscriptionInvoiceHistoryItem): string => {
    const byCode = item.plan_code ? livePlanNameMap.get(item.plan_code.trim().toUpperCase()) : null;
    if (byCode) return byCode;
    return formatSubscriptionPlanDisplayName(item.plan_name, livePlanNameMap);
  };

  const handlePrintInvoice = (item: SubscriptionInvoiceHistoryItem) => {
    const profile = siteConfig.data?.site_profile;
    printSubscriptionReceiptDocument({
      ...item,
      plan_name: resolvePlanLabel(item),
      brandName: profile?.brand_name,
      tagline: profile?.tagline,
      supportEmail: profile?.support_email,
    });
  };

  const invoicesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-invoices', {
      page: isFiltering ? 1 : pagination.page,
      pageSize: isFiltering ? 50 : pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(isFiltering ? 1 : pagination.page),
        page_size: String(isFiltering ? 50 : pagination.pageSize),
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
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawItems.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (q) {
        const hay = [
          item.invoice_number,
          item.order_id,
          item.payment_reference,
          item.plan_name,
          formatSubscriptionPlanDisplayName(item.plan_code || item.plan_name, livePlanNameMap),
          formatSubscriptionPlanDisplayName(item.plan_name, livePlanNameMap),
          item.payment_method,
          formatEnumLabel(item.payment_method),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawItems, statusFilter, search, livePlanNameMap]);

  const items = useMobileAccumulatedRows(filteredItems, {
    page: pagination.page,
    filterKey: `${orgId}|${statusFilter}|${search.trim()}`,
    isMobile: isMobile && !isFiltering,
    isPlaceholderData: invoicesQuery.isPlaceholderData,
    getKey: (item) => item.id,
  });
  const meta = pagination.resolveMeta(
    isFiltering ? undefined : invoicesQuery.data?.meta,
    filteredItems.length,
  );

  return (
    <Panel
      title={`Riwayat Tagihan & Kuitansi Langganan (${isFiltering ? filteredItems.length : meta.totalItems})`}
      description="Daftar seluruh transaksi checkout langganan Pawsnora beserta dokumen invoice / kuitansi PDF untuk pembukuan bisnis Anda."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-paper/60 p-1">
          {INVOICE_STATUS_FILTER_CHIPS.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-white text-forest-800 shadow-2xs ring-1 ring-line'
                    : 'text-ink-soft hover:text-ink',
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. invoice, paket, metode…"
            aria-label="Cari riwayat tagihan langganan"
            className="h-9 pl-9 pr-8"
          />
          {search.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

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
          title={isFiltering ? 'Tidak ada tagihan yang cocok' : 'Belum ada riwayat tagihan langganan'}
          description={
            isFiltering
              ? 'Coba ubah filter status atau kata kunci pencarian.'
              : 'Tagihan dan kuitansi PDF otomatis tercatat di sini setelah Anda menerbitkan pembayaran langganan.'
          }
          action={
            isFiltering ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setStatusFilter('ALL');
                  setSearch('');
                }}
              >
                Reset filter
              </Button>
            ) : undefined
          }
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
                      {resolvePlanLabel(item)} ·{' '}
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
                      onClick={() => handlePrintInvoice(item)}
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
                  <th className="px-4 py-3">Paket &amp; Siklus</th>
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
                        <p className="font-medium text-ink">{resolvePlanLabel(item)}</p>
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
                          onClick={() => handlePrintInvoice(item)}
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
          {!isFiltering && (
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
          )}
        </div>
      )}
    </Panel>
  );
}
