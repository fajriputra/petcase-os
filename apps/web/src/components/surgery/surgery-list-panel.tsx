'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Plus } from 'lucide-react';
import Link from 'next/link';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { SURGERY_STATUS_META } from './surgery.constants';
import type { SurgeryListItem } from './surgery.types';

export function SurgeryListPanel({
  orgSlug,
  orgId,
  branchId,
  canManage,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const listQuery = useQuery({
    queryKey: ['surgeries', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<SurgeryListItem[]>('/surgeries', { organizationId: orgId, branchId })).data,
  });

  const columns: ColumnDef<SurgeryListItem>[] = [
    {
      header: 'Prosedur & Pasien',
      accessorKey: 'procedure_name',
      cell: ({ row }) => (
        <div>
          <Link
            href={`/org/${orgSlug}/surgery/${row.original.id}`}
            className="font-semibold text-forest-700 hover:underline"
          >
            {row.original.procedure_name}
          </Link>
          <p className="text-xs text-ink-soft">Pasien: {row.original.pet_name}</p>
        </div>
      ),
    },
    {
      header: 'Jadwal',
      accessorKey: 'scheduled_at',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-ink-soft">
          {row.original.scheduled_at
            ? new Date(row.original.scheduled_at).toLocaleString('id-ID')
            : 'Belum dijadwalkan'}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: ({ row }) => {
        const meta = SURGERY_STATUS_META[row.original.status] ?? {
          label: row.original.status,
          tone: 'neutral' as const,
        };
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      header: 'Aksi',
      id: 'actions',
      cell: ({ row }) => (
        <Link href={`/org/${orgSlug}/surgery/${row.original.id}`}>
          <Button size="sm" variant="secondary">
            Buka Detail Bedah
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <Panel
      flush
      title="Daftar Pembedahan & Anestesi"
      description="Pantau jadwal tindakan bedah, persiapan pra-operasi, anestesi, hingga pemulihan pasien."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/surgery/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Jadwalkan Bedah
          </Link>
        ) : undefined
      }
    >
      <DataTable
        searchable
        searchPlaceholder="Cari prosedur atau nama pasien…"
        columns={columns}
        data={listQuery.data ?? []}
        isLoading={listQuery.isLoading}
        emptyIcon={<Activity className="h-5 w-5" aria-hidden="true" />}
        emptyTitle="Belum ada jadwal pembedahan"
        emptyDescription="Tindakan pembedahan yang dijadwalkan pada cabang ini akan tampil di sini."
      />
    </Panel>
  );
}
