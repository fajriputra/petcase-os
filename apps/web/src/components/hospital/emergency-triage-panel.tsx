'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, Plus } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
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
  const pagination = useServerPagination(10);

  const casesQuery = useQuery({
    queryKey: ['emergency-cases', orgId, branchId, pagination.page, pagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<EmergencyCaseItem[]>(`/emergency-cases?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const cases = casesQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(casesQuery.data?.meta, cases.length);

  return (
    <Panel
      title={`Kasus Gawat Darurat & Triase (${meta.totalItems})`}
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
      {!casesQuery.isLoading && cases.length === 0 ? (
        <EmptyState
          compact
          icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada kasus gawat darurat"
          description="Kasus IGD yang masuk pada cabang ini akan tampil di sini."
        />
      ) : (
        <div className="space-y-3">
          {cases.map((ec) => {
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
    </Panel>
  );
}
