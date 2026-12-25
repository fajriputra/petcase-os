'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ScrollText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { AUDIT_OUTCOME_OPTIONS } from '@/components/settings/settings.constants';
import type { AuditLogRow } from '@/components/settings/settings.types';
import { Combobox } from '@/components/ui/combobox';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { auditActionLabel, formatDateTime, formatEnumLabel } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';

export function AuditLogsPageContent({ orgId, timezone }: { orgId: string; timezone: string }) {
  const [outcome, setOutcome] = useState<'ALL' | 'SUCCESS' | 'DENIED' | 'FAILED'>('ALL');

  const auditQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'audit-logs', { outcome }),
    queryFn: async () => {
      const qs =
        outcome === 'ALL'
          ? '/audit-logs?limit=50'
          : `/audit-logs?limit=50&outcome=${encodeURIComponent(outcome)}`;
      return (await apiRequest<AuditLogRow[]>(qs, { organizationId: orgId })).data;
    },
    retry: false,
  });

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Waktu',
        cell: ({ getValue }) => (
          <span className="font-mono text-xs tabular-nums text-ink-soft">
            {formatDateTime(String(getValue()), timezone)}
          </span>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Aktivitas',
        cell: ({ getValue }) => {
          const code = String(getValue());
          return (
            <div>
              <p className="font-medium text-ink">{auditActionLabel(code)}</p>
              <p className="text-[11px] text-ink-mute">{formatEnumLabel(code)}</p>
            </div>
          );
        },
      },
      {
        accessorKey: 'resource_type',
        header: 'Objek',
        cell: ({ getValue }) => (
          <span className="text-sm text-ink-soft">{formatEnumLabel(String(getValue()))}</span>
        ),
      },
      {
        accessorKey: 'outcome',
        header: 'Hasil',
        cell: ({ getValue }) => {
          const v = String(getValue());
          return (
            <Badge tone={v === 'SUCCESS' ? 'ok' : v === 'DENIED' ? 'danger' : 'warn'}>
              {v === 'SUCCESS' ? 'Berhasil' : v === 'DENIED' ? 'Ditolak' : 'Gagal'}
            </Badge>
          );
        },
      },
    ],
    [timezone],
  );

  return (
    <div className="space-y-6">
      <Alert tone="info">
        Catatan riwayat aktivitas tersimpan secara <strong>permanen</strong> dan tidak dapat diubah
        maupun dihapus demi keutuhan pemeriksaan operasional.
      </Alert>

      <Panel
        title="Riwayat aktivitas terbaru"
        description="Menampilkan hingga 50 catatan terbaru sesuai filter hasil."
        flush
      >
        {auditQuery.isError ? (
          <ErrorState error={auditQuery.error} onRetry={() => void auditQuery.refetch()} />
        ) : (
          <DataTable
            columns={columns}
            data={auditQuery.data ?? []}
            isLoading={auditQuery.isLoading}
            searchable
            searchPlaceholder="Cari kode aktivitas atau objek…"
            toolbar={
              <Combobox
                placeholder="Filter hasil audit…"
                size="sm"
                align="end"
                searchable={false}
                aria-label="Filter hasil audit"
                value={outcome}
                options={AUDIT_OUTCOME_OPTIONS}
                className="w-40"
                onValueChange={(next) =>
                  setOutcome(next as 'ALL' | 'SUCCESS' | 'DENIED' | 'FAILED')
                }
              />
            }
            emptyIcon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada catatan audit"
            emptyDescription="Setiap perubahan pengaturan, cabang, staf, peran, dan percobaan akses ditolak akan tercatat otomatis."
          />
        )}
      </Panel>
    </div>
  );
}
