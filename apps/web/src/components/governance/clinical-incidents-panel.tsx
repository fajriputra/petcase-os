'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Scale } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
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
  const pagination = useServerPagination(10);

  const incidentsQuery = useQuery({
    queryKey: ['clinical-incidents', orgId, branchId, pagination.page, pagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<ClinicalIncidentItem[]>(`/clinical-incidents?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const items = incidentsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(incidentsQuery.data?.meta, items.length);

  return (
    <Panel
      title={`Pelaporan Insiden & Tindak Lanjut (${meta.totalItems})`}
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
      {!incidentsQuery.isLoading && items.length === 0 ? (
        <EmptyState
          compact
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada laporan insiden"
          description="Laporan kejadian dan tindak lanjut perbaikan akan tercatat di sini."
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {items.map((inc) => {
              const sev = SEVERITY_META[inc.severity] ?? {
                label: formatEnumLabel(inc.severity),
                tone: 'neutral' as const,
              };
              return (
                <div key={inc.id} className="rounded-xl border border-line p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink">
                        {formatEnumLabel(inc.incident_type)}
                      </span>
                      <Badge tone={sev.tone}>{sev.label}</Badge>
                      <Badge tone="neutral">{formatEnumLabel(inc.status)}</Badge>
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
