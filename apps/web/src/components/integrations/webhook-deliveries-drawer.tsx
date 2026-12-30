'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Activity, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge.constants';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import type { WebhookDeliveryItem, WebhookEndpointItem } from './integrations.types';

const STATUS_BADGE: Readonly<Record<string, { label: string; tone: BadgeTone }>> = {
  DELIVERED: { label: 'Terkirim', tone: 'ok' },
  SENT: { label: 'Terkirim', tone: 'ok' },
  PENDING: { label: 'Antre', tone: 'warn' },
  FAILED: { label: 'Gagal', tone: 'danger' },
};

export function WebhookDeliveriesDrawer({
  orgId,
  endpoint,
  onClose,
}: {
  orgId: string;
  endpoint: WebhookEndpointItem | null;
  onClose: () => void;
}) {
  const pagination = useServerPagination(10, endpoint?.id ?? '');

  const deliveriesQuery = useQuery({
    queryKey: [
      'webhook-deliveries',
      orgId,
      endpoint?.id ?? '',
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(endpoint),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      const res = await apiRequest<WebhookDeliveryItem[]>(
        `/webhook-endpoints/${endpoint!.id}/deliveries?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<WebhookDeliveryItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const items = deliveriesQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(deliveriesQuery.data?.meta, items.length);

  return (
    <Drawer
      open={Boolean(endpoint)}
      onClose={onClose}
      size="lg"
      title="Log Pengiriman Webhook"
      description={endpoint ? endpoint.url : undefined}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            loading={deliveriesQuery.isFetching}
            iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void deliveriesQuery.refetch()}
          >
            Muat Ulang
          </Button>
          <Button type="button" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      {deliveriesQuery.isError ? (
        <ErrorState error={deliveriesQuery.error} onRetry={() => void deliveriesQuery.refetch()} />
      ) : deliveriesQuery.isLoading && items.length === 0 ? (
        <Skeleton className="h-48 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Activity className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada log pengiriman"
          description="Gunakan tombol Uji Ping pada daftar endpoint untuk memverifikasi respons server tujuan."
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {items.map((del) => {
              const badge = STATUS_BADGE[del.status] ?? { label: del.status, tone: 'neutral' };
              return (
                <div
                  key={del.id}
                  className="rounded-xl border border-line bg-white p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="font-mono font-semibold text-ink">{del.event_type}</span>
                      {del.http_status_code !== null && (
                        <Badge
                          tone={
                            del.http_status_code >= 200 && del.http_status_code < 300
                              ? 'ok'
                              : 'danger'
                          }
                        >
                          HTTP {del.http_status_code}
                        </Badge>
                      )}
                      {del.duration_ms !== null && (
                        <span className="font-mono text-ink-mute">{del.duration_ms} ms</span>
                      )}
                    </div>
                    <span className="text-ink-mute">{formatDateTime(del.attempted_at)}</span>
                  </div>
                  {del.response_excerpt && (
                    <p className="mt-2 rounded-lg border border-line/70 bg-paper/45 px-2.5 py-1.5 font-mono text-[11px] text-ink-soft">
                      {del.response_excerpt}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...meta}
              pageSizeOptions={[10, 25, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        </div>
      )}
    </Drawer>
  );
}
