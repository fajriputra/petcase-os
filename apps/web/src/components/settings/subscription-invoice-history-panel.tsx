'use client';

import { useQuery } from '@tanstack/react-query';
import { FileText, Printer } from 'lucide-react';
import type {
  SubscriptionInvoiceHistoryItem,
  SubscriptionInvoiceHistoryPanelProps,
} from '@/components/settings/settings.types';
import { INVOICE_STATUS_BADGE_MAP } from '@/components/settings/subscription-checkout.constants';
import { formatSubscriptionPlanDisplayName } from '@/components/settings/subscription-checkout.utils';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { printSubscriptionReceiptDocument } from '@/lib/print-document';
import { tenantQueryKey } from '@/lib/query-keys';

export function SubscriptionInvoiceHistoryPanel({ orgId }: SubscriptionInvoiceHistoryPanelProps) {
  const invoicesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-invoices'),
    queryFn: async () =>
      (
        await apiRequest<SubscriptionInvoiceHistoryItem[]>('/subscription/invoices', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  const items = invoicesQuery.data ?? [];

  return (
    <Panel
      title="Riwayat Tagihan & Kuitansi Langganan"
      description="Daftar seluruh transaksi checkout langganan Pawsnora beserta dokumen invoice / kuitansi PDF untuk pembukuan bisnis Anda."
    >
      {invoicesQuery.isLoading ? (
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
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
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
      )}
    </Panel>
  );
}
