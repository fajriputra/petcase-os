'use client';

import { Clock, PawPrint } from 'lucide-react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import type { PetTimelineEntry, PetTimelinePanelProps } from './patients.types';

export function PetTimelinePanel({ orgId, branchId, petId }: PetTimelinePanelProps) {
  const feed = useServerInfiniteList<PetTimelineEntry>({
    queryKey: ['pets', orgId, 'timeline', petId],
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<{ items: PetTimelineEntry[] }>(
        `/pets/${petId}/timeline?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data.items ?? [], meta: res.meta };
    },
  });

  return (
    <Panel
      title={`Linimasa kontinuitas lintas cabang (${feed.totalItems})`}
      description="Riwayat layanan dan kunjungan pasien lintas cabang."
    >
      {feed.isLoading ? (
        <p className="text-sm text-ink-soft">Memuat linimasa pasien…</p>
      ) : feed.items.length === 0 ? (
        <EmptyState
          compact
          icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada riwayat linimasa"
          description="Riwayat janji temu, kunjungan klinis, vaksinasi, rawat inap, pembedahan, atau grooming akan tampil di sini."
        />
      ) : (
        <div className="max-h-[32rem] overflow-y-auto pr-1">
          <ol className="space-y-3 border-l-2 border-line pl-4">
            {feed.items.map((ev) => (
              <li
                key={`${ev.type}-${ev.id}`}
                className="relative rounded-lg border border-line bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="forest">{formatEnumLabel(ev.type)}</Badge>
                    <span className="font-medium text-ink">{ev.title}</span>
                    <Badge tone="neutral">{formatEnumLabel(ev.status)}</Badge>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-ink-mute">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDateTime(ev.occurred_at)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                  {ev.branch_name && <span>Cabang: {ev.branch_name}</span>}
                  {ev.summary && <span>· {ev.summary}</span>}
                </div>
              </li>
            ))}
          </ol>
          <InfiniteScrollSentinel
            hasNextPage={feed.hasNextPage}
            isFetchingNextPage={feed.isFetchingNextPage}
            onLoadMore={feed.fetchNextPage}
            totalLoaded={feed.items.length}
            totalItems={feed.totalItems}
            endLabel="Seluruh riwayat linimasa ditampilkan"
          />
        </div>
      )}
    </Panel>
  );
}
