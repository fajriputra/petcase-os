'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Scale } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import type { ClinicalProtocolItem } from './governance.types';

export function ClinicalProtocolsPanel({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const protocolsQuery = useQuery({
    queryKey: ['clinical-protocols', orgId],
    queryFn: async () =>
      (await apiRequest<ClinicalProtocolItem[]>('/clinical-protocols', { organizationId: orgId }))
        .data,
  });

  return (
    <Panel
      title="Protokol & SOP Internal Klinik"
      description="Standar operasional yang disusun dan disetujui oleh tim dokter hewan Anda."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/governance/protocols/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Protokol
          </Link>
        ) : undefined
      }
    >
      {!protocolsQuery.isLoading && (protocolsQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada protokol tercatat"
          description="Tambahkan SOP atau panduan kerja agar tim memiliki acuan yang seragam."
        />
      ) : (
        <div className="space-y-2.5">
          {(protocolsQuery.data ?? []).map((p) => (
            <div key={p.id} className="rounded-xl border border-line p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  {p.code} — {p.title}
                </span>
                <Badge tone="forest">{p.category}</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-soft">{p.versions.length} versi tersimpan</p>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
