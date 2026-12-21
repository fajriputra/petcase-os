'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Scale } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import type { MedicalAccessLogItem } from './governance.types';

export function MedicalAccessLogsPanel({ orgId }: { orgId: string }) {
  const medLogsQuery = useQuery({
    queryKey: ['medical-access-logs', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ items: MedicalAccessLogItem[] }>('/medical-access-logs', {
          organizationId: orgId,
        })
      ).data.items ?? [],
  });

  const columns: ColumnDef<MedicalAccessLogItem>[] = [
    {
      header: 'Staf',
      accessorKey: 'actor_name',
      cell: ({ row }) => (
        <span className="font-medium text-ink">{row.original.actor_name ?? 'Pengguna'}</span>
      ),
    },
    {
      header: 'Aktivitas',
      accessorKey: 'access_action',
      cell: ({ row }) => (
        <span className="text-xs text-ink-soft">{row.original.access_action}</span>
      ),
    },
    {
      header: 'Jenis Catatan',
      accessorKey: 'resource_type',
      cell: ({ row }) => <Badge tone="forest">{row.original.resource_type}</Badge>,
    },
    {
      header: 'Pasien',
      accessorKey: 'pet_name',
      cell: ({ row }) => <span className="text-sm text-ink">{row.original.pet_name ?? '—'}</span>,
    },
    {
      header: 'Waktu Akses',
      accessorKey: 'accessed_at',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-ink-soft">
          {new Date(row.original.accessed_at).toLocaleString('id-ID')}
        </span>
      ),
    },
  ];

  return (
    <Panel
      flush
      title="Riwayat Akses Rekam Medis"
      description="Catatan otomatis setiap kali staf membuka riwayat medis, kunjungan, rawat inap, atau bedah."
    >
      <DataTable
        searchable
        searchPlaceholder="Cari nama staf atau pasien…"
        columns={columns}
        data={medLogsQuery.data ?? []}
        isLoading={medLogsQuery.isLoading}
        emptyIcon={<Scale className="h-5 w-5" aria-hidden="true" />}
        emptyTitle="Belum ada riwayat akses medis"
        emptyDescription="Aktivitas pembukaan rekam medis pasien akan tercatat otomatis di sini."
      />
    </Panel>
  );
}
