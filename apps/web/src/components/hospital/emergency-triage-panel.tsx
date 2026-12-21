'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, Plus } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { ACUITY_META } from './hospital.constants';
import type { EmergencyCaseItem } from './hospital.types';

export function EmergencyTriagePanel({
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
  const casesQuery = useQuery({
    queryKey: ['emergency-cases', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<EmergencyCaseItem[]>('/emergency-cases', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  return (
    <Panel
      title="Kasus Gawat Darurat & Triase"
      description="Pencatatan cepat pasien darurat dan riwayat penilaian prioritas."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/hospital/emergency/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Catat Kasus IGD
          </Link>
        ) : undefined
      }
    >
      {!casesQuery.isLoading && (casesQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada kasus gawat darurat"
          description="Kasus IGD yang masuk pada cabang ini akan tampil di sini."
        />
      ) : (
        <div className="space-y-3">
          {(casesQuery.data ?? []).map((ec) => {
            const ac = ACUITY_META[ec.acuity_level] ?? {
              label: ec.acuity_level,
              tone: 'neutral' as const,
            };
            return (
              <div key={ec.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-clay-600" />
                    <span className="font-semibold text-ink">{ec.pet_name ?? ec.pet_id}</span>
                    <Badge tone={ac.tone}>{ac.label}</Badge>
                  </div>
                  <span className="font-mono text-xs text-ink-soft">
                    {new Date(ec.arrival_at).toLocaleString('id-ID')}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-ink">{ec.chief_complaint}</p>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
