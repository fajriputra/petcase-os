'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import type { ApprovalRequestItem } from './governance.types';

export function ApprovalsPanel({ orgId, canAct }: { orgId: string; canAct: boolean }) {
  const qc = useQueryClient();
  const listQuery = useQuery({
    queryKey: ['approvals', orgId],
    queryFn: async () =>
      (await apiRequest<ApprovalRequestItem[]>('/approvals', { organizationId: orgId })).data,
  });

  const decideMut = useMutation({
    mutationFn: async (input: { id: string; action: 'approve' | 'reject' }) => {
      await apiRequest(`/approvals/${input.id}/${input.action}`, {
        method: 'POST',
        organizationId: orgId,
        body: { comment: input.action === 'approve' ? 'Disetujui' : 'Ditolak' },
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['approvals', orgId] });
    },
  });

  return (
    <Panel
      title="Antrean Persetujuan Berjenjang"
      description="Tinjau pengajuan pembelian, penyesuaian stok, dan transaksi yang memerlukan persetujuan."
    >
      {!listQuery.isLoading && (listQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          title="Tidak ada antrean persetujuan"
          description="Pengajuan yang membutuhkan keputusan Anda akan tampil di sini."
        />
      ) : (
        <div className="space-y-2.5">
          {(listQuery.data ?? []).map((req) => (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">
                    {req.workflow_name ?? req.target_type}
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
      )}
    </Panel>
  );
}
