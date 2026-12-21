'use client';

import { useQuery } from '@tanstack/react-query';
import { Clock, PawPrint } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import type { PetTimelineEntry } from './patients.types';

interface PetTimelinePanelProps {
  orgId: string;
  branchId: string | undefined;
  petId: string;
}

export function PetTimelinePanel({ orgId, branchId, petId }: PetTimelinePanelProps) {
  const query = useQuery({
    queryKey: ['pets', orgId, 'timeline', petId],
    queryFn: async () =>
      (
        await apiRequest<{ items: PetTimelineEntry[] }>(`/pets/${petId}/timeline?limit=30`, {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  return (
    <Panel
      title="Linimasa kontinuitas lintas cabang"
      description="Riwayat layanan dan kunjungan pasien lintas cabang."
    >
      {query.isLoading ? (
        <p className="text-sm text-ink-soft">Memuat linimasa pasien...</p>
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState
          compact
          icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada riwayat linimasa"
          description="Riwayat janji temu, kunjungan klinis, vaksinasi, rawat inap, pembedahan, atau grooming akan tampil di sini."
        />
      ) : (
        <ol className="space-y-3 border-l-2 border-line pl-4">
          {query.data.map((ev) => (
            <li
              key={`${ev.type}-${ev.id}`}
              className="relative rounded-lg border border-line bg-white p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="forest">{ev.type}</Badge>
                  <span className="font-medium text-ink">{ev.title}</span>
                  <Badge tone="neutral">{ev.status}</Badge>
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
      )}
    </Panel>
  );
}
