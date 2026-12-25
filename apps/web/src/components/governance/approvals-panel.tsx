'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { ApprovalRequestItem } from './governance.types';

export function ApprovalsPanel({ orgId, canAct }: { orgId: string; canAct: boolean }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, statusFilter);

  const listQuery = useQuery({
    queryKey: ['approvals', orgId, statusFilter, pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<ApprovalRequestItem[]>(`/approvals?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const decideMut = useMutation({
    mutationFn: async (input: { id: string; action: 'approve' | 'reject' }) => {
      await apiRequest(`/approvals/${input.id}/${input.action}`, {
        method: 'POST',
        organizationId: orgId,
        body: { comment: input.action === 'approve' ? 'Disetujui' : 'Ditolak' },
      });
    },
    onSuccess: async (_data, vars) => {
      toast.success(
        vars.action === 'approve'
          ? 'Pengajuan persetujuan berhasil disetujui.'
          : 'Pengajuan persetujuan telah ditolak.',
      );
      await qc.invalidateQueries({ queryKey: ['approvals', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses keputusan persetujuan.')),
  });

  const items = listQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(listQuery.data?.meta, items.length);

  return (
    <Panel
      title={`Antrean Persetujuan Berjenjang (${meta.totalItems})`}
      description="Tinjau pengajuan pembelian, penyesuaian stok, dan transaksi yang memerlukan persetujuan."
      actions={
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-44"
          aria-label="Filter status persetujuan"
        >
          <option value="">Semua status</option>
          <option value="SUBMITTED">Menunggu</option>
          <option value="APPROVED">Disetujui</option>
          <option value="REJECTED">Ditolak</option>
        </Select>
      }
    >
      {!listQuery.isLoading && items.length === 0 ? (
        <EmptyState
          compact
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          title="Tidak ada antrean persetujuan"
          description="Pengajuan yang membutuhkan keputusan Anda akan tampil di sini."
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {items.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">
                      {req.workflow_name ?? formatEnumLabel(req.target_type)}
                    </span>
                    <Badge
                      tone={
                        req.status === 'APPROVED'
                          ? 'ok'
                          : req.status === 'REJECTED'
                            ? 'danger'
                            : 'ochre'
                      }
                    >
                      {req.status === 'APPROVED'
                        ? 'Disetujui'
                        : req.status === 'REJECTED'
                          ? 'Ditolak'
                          : 'Menunggu'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Tahap {req.current_step_order} · Diajukan{' '}
                    {new Date(req.requested_at).toLocaleString('id-ID')}
                  </p>
                </div>
                {canAct && req.status === 'SUBMITTED' && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      disabled={decideMut.isPending}
                      onClick={() => decideMut.mutate({ id: req.id, action: 'approve' })}
                    >
                      Setujui
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={decideMut.isPending}
                      onClick={() => decideMut.mutate({ id: req.id, action: 'reject' })}
                    >
                      Tolak
                    </Button>
                  </div>
                )}
              </div>
            ))}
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
