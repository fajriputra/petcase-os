'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Scale } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { SEVERITY_META } from './governance.constants';
import type { ClinicalIncidentItem } from './governance.types';

export function ClinicalIncidentsPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const incidentsQuery = useQuery({
    queryKey: ['clinical-incidents', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<ClinicalIncidentItem[]>('/clinical-incidents', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  return (
    <Panel
      title="Pelaporan Insiden & Tindak Lanjut"
      description="Catat kejadian operasional serta rencana tindakan perbaikan di cabang."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/governance/incidents/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Laporkan Insiden
          </Link>
        ) : undefined
      }
    >
      {!incidentsQuery.isLoading && (incidentsQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada laporan insiden"
          description="Laporan kejadian dan tindak lanjut perbaikan akan tercatat di sini."
        />
      ) : (
        <div className="space-y-2.5">
          {(incidentsQuery.data ?? []).map((inc) => {
            const sev = SEVERITY_META[inc.severity] ?? {
              label: inc.severity,
              tone: 'neutral' as const,
            };
            return (
              <div key={inc.id} className="rounded-xl border border-line p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {inc.incident_type}
                    </span>
                    <Badge tone={sev.tone}>{sev.label}</Badge>
                    <Badge tone="neutral">{inc.status}</Badge>
                  </div>
                  <span className="text-xs text-ink-soft">
                    {new Date(inc.occurred_at).toLocaleString('id-ID')}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-ink">{inc.description}</p>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
