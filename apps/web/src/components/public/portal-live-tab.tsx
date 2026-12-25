'use client';

import { Camera, Scissors } from 'lucide-react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import type {
  PortalBoardingPhotoItem,
  PortalGroomingLiveItem,
  PortalLiveTabProps,
} from './portal.types';

export function PortalLiveTab({ enabled }: PortalLiveTabProps) {
  const groomingFeed = useServerInfiniteList<PortalGroomingLiveItem>({
    queryKey: ['portal', 'me', 'grooming-live'],
    enabled,
    pageSize: 8,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalGroomingLiveItem[]>(
        `/portal/me/grooming-live?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const boardingFeed = useServerInfiniteList<PortalBoardingPhotoItem>({
    queryKey: ['portal', 'me', 'boarding-photos'],
    enabled,
    pageSize: 8,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalBoardingPhotoItem[]>(
        `/portal/me/boarding-photos?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Panel title={`Progres Grooming Live (${groomingFeed.totalItems})`}>
        {groomingFeed.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : groomingFeed.items.length === 0 ? (
          <EmptyState
            icon={<Scissors className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada sesi grooming aktif"
            description="Status pengerjaan salon grooming anabul akan tampil real-time di sini."
          />
        ) : (
          <div className="max-h-[30rem] space-y-2.5 overflow-y-auto pr-1">
            {groomingFeed.items.map((g) => (
              <div key={g.id} className="rounded-xl border border-line bg-paper/40 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {g.pet_name} · {g.service_name}
                  </p>
                  <Badge tone="forest">{formatEnumLabel(g.status)}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {g.branch_name} · Progres {g.checklist_progress.progress_percent}%
                </p>
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={groomingFeed.hasNextPage}
              isFetchingNextPage={groomingFeed.isFetchingNextPage}
              onLoadMore={groomingFeed.fetchNextPage}
              totalLoaded={groomingFeed.items.length}
              totalItems={groomingFeed.totalItems}
              endLabel="Seluruh sesi grooming ditampilkan"
            />
          </div>
        )}
      </Panel>

      <Panel title={`Laporan & Foto Harian Pet Hotel (${boardingFeed.totalItems})`}>
        {boardingFeed.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : boardingFeed.items.length === 0 ? (
          <EmptyState
            icon={<Camera className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada log harian pet hotel"
            description="Laporan makan, mood, dan foto harian saat anabul menginap akan tampil di sini."
          />
        ) : (
          <div className="max-h-[30rem] space-y-2.5 overflow-y-auto pr-1">
            {boardingFeed.items.map((b) => (
              <div
                key={b.reservation_id}
                className="rounded-xl border border-line bg-paper/40 p-3.5 text-xs"
              >
                <p className="text-sm font-semibold text-ink">
                  {b.pet_name} · {b.branch_name}
                </p>
                <p className="mt-1 text-ink-soft">
                  {b.daily_logs.length} log harian · {b.photos.length} foto terlampir
                </p>
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={boardingFeed.hasNextPage}
              isFetchingNextPage={boardingFeed.isFetchingNextPage}
              onLoadMore={boardingFeed.fetchNextPage}
              totalLoaded={boardingFeed.items.length}
              totalItems={boardingFeed.totalItems}
              endLabel="Seluruh laporan pet hotel ditampilkan"
            />
          </div>
        )}
      </Panel>
    </div>
  );
}
