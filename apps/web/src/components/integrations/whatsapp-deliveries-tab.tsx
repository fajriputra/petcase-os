'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, MessageSquareText, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge.constants';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import type { WhatsappDeliveryLogItem } from './integrations.types';

const STATUS_CHIPS = [
  { id: 'ALL', label: 'Semua' },
  { id: 'SENT', label: 'Terkirim' },
  { id: 'DELIVERED', label: 'Diterima' },
  { id: 'PENDING', label: 'Antre' },
  { id: 'FAILED', label: 'Gagal' },
] as const;

const STATUS_META: Readonly<Record<string, { label: string; tone: BadgeTone }>> = {
  SENT: { label: 'Terkirim', tone: 'ok' },
  DELIVERED: { label: 'Diterima', tone: 'ok' },
  PENDING: { label: 'Dalam Antrean', tone: 'warn' },
  FAILED: { label: 'Gagal', tone: 'danger' },
};

export function WhatsappDeliveriesTab({ orgId }: { orgId: string }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(15, `${debouncedSearch.trim()}|${statusFilter}`);

  const logsQuery = useQuery({
    queryKey: [
      'whatsapp-deliveries',
      orgId,
      debouncedSearch.trim(),
      statusFilter,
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
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await apiRequest<WhatsappDeliveryLogItem[]>(
        `/integrations/whatsapp/deliveries?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<WhatsappDeliveryLogItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const items = logsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(logsQuery.data?.meta, items.length);

  return (
    <Panel
      title={`Log Pengiriman WhatsApp (${meta.totalItems})`}
      description="Pantau status pengiriman pesan uji, pengingat jadwal/vaksin, dan kampanye re-engagement secara transparan."
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor, nama, atau isi…"
              className="h-9 pl-9"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={logsQuery.isFetching}
            iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void logsQuery.refetch()}
          >
            Muat Ulang
          </Button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {STATUS_CHIPS.map((chip) => {
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-forest-700 bg-forest-700 text-white'
                  : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {logsQuery.isError ? (
        <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
      ) : logsQuery.isLoading && items.length === 0 ? (
        <Skeleton className="h-44 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<MessageSquareText className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada riwayat pengiriman WhatsApp"
          description="Kirim pesan uji dari tab Kanal & Koneksi atau jadwalkan kampanye untuk melihat log di sini."
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {items.map((log) => {
              const badge = STATUS_META[log.status] ?? { label: log.status, tone: 'neutral' };
              return (
                <div
                  key={log.id}
                  className="rounded-xl border border-line bg-white p-3.5 transition-colors hover:border-line-strong"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="font-mono text-xs font-semibold text-ink">
                        {log.destination ?? '—'}
                      </span>
                      {log.recipient_name && (
                        <span className="text-xs text-ink-soft">· {log.recipient_name}</span>
                      )}
                    </div>
                    <span className="text-xs text-ink-mute">
                      {formatDateTime(log.sent_at ?? log.created_at)}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-soft">
                    {log.rendered_body}
                  </p>

                  {log.provider_message_id && (
                    <p className="mt-1.5 font-mono text-[11px] text-ink-mute">
                      Ref Provider: {log.provider_message_id}
                    </p>
                  )}

                  {log.error_detail && (
                    <div
                      title={log.error_detail}
                      className="mt-2 flex items-start gap-1.5 rounded-lg border border-danger-600/20 bg-danger-50 px-2.5 py-1.5 text-xs text-danger-600"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="break-words">{log.error_detail}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...meta}
              pageSizeOptions={[15, 30, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
