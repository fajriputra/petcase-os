'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Scale,
  Search,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { ApprovalDecisionDialog } from './approval-decision-dialog';
import { ApprovalWorkflowsSubtab } from './approval-workflows-subtab';
import { APPROVAL_STATUS_FILTER_OPTIONS } from './governance.constants';
import type { ApprovalRequestItem } from './governance.types';

const SUB_TABS = [
  { id: 'requests', label: 'Daftar Pengajuan' },
  { id: 'workflows', label: 'Alur Persetujuan (Workflow)' },
] as const;

type ApprovalsSubTab = (typeof SUB_TABS)[number]['id'];

export function ApprovalsPanel({
  orgId,
  currentUserId,
  canAct,
  canConfigure = false,
}: {
  orgId: string;
  currentUserId?: string;
  canAct: boolean;
  canConfigure?: boolean;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<ApprovalsSubTab>('requests');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [decisionTarget, setDecisionTarget] = useState<{
    request: ApprovalRequestItem;
    action: 'approve' | 'reject';
  } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ApprovalRequestItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${statusFilter}|${debouncedSearch.trim()}`;
  const pagination = useServerPagination(10, filterKey);

  const listQuery = useQuery({
    queryKey: [
      'approvals',
      orgId,
      statusFilter,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: subTab === 'requests',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<ApprovalRequestItem[]>(`/approvals?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<ApprovalRequestItem>(res.data), meta: res.meta };
    },
  });

  const decideMut = useMutation({
    mutationFn: async (input: { id: string; action: 'approve' | 'reject'; comment?: string }) => {
      await apiRequest(`/approvals/${input.id}/${input.action}`, {
        method: 'POST',
        organizationId: orgId,
        body: { comment: input.comment },
      });
    },
    onSuccess: async (_data, vars) => {
      toast.success(
        vars.action === 'approve'
          ? 'Pengajuan persetujuan berhasil disetujui.'
          : 'Pengajuan persetujuan telah ditolak.',
      );
      setDecisionTarget(null);
      await qc.invalidateQueries({ queryKey: ['approvals', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses keputusan persetujuan.')),
  });

  const cancelMut = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/approvals/${id}/cancel`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      });
    },
    onSuccess: async () => {
      toast.success('Pengajuan persetujuan berhasil dibatalkan.');
      setCancelTarget(null);
      await qc.invalidateQueries({ queryKey: ['approvals', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan pengajuan.')),
  });

  const items = listQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(listQuery.data?.meta, items.length);

  return (
    <div className="space-y-4">
      <TabBar tabs={SUB_TABS} activeTab={subTab} onChange={setSubTab} />

      {subTab === 'workflows' ? (
        <ApprovalWorkflowsSubtab orgId={orgId} canConfigure={canConfigure} />
      ) : (
        <Panel
          title={`Antrean Persetujuan Berjenjang (${meta.totalItems})`}
          description="Tinjau pengajuan pembelian, stock opname, transfer, dan refund. Self-approval otomatis diblokir oleh sistem."
        >
          <div className="mb-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_220px]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama alur, pemohon, jenis target, atau ID…"
                className="h-9 pl-9"
              />
            </div>
            <Select
              aria-label="Filter status persetujuan"
              value={statusFilter}
              options={APPROVAL_STATUS_FILTER_OPTIONS}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>

          {listQuery.isError ? (
            <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
          ) : listQuery.isLoading && items.length === 0 ? (
            <Skeleton className="h-44 w-full" />
          ) : items.length === 0 ? (
            <EmptyState
              compact
              icon={<Scale className="h-5 w-5" aria-hidden="true" />}
              title="Tidak ada antrean persetujuan"
              description={
                search || statusFilter
                  ? 'Tidak ada pengajuan yang cocok dengan filter saat ini.'
                  : 'Pengajuan yang membutuhkan keputusan berjenjang akan tampil di sini.'
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-3">
                {items.map((req) => {
                  const isOwnRequest = Boolean(
                    currentUserId && req.requested_by_user_id === currentUserId,
                  );
                  const canCancelThis = req.status === 'SUBMITTED' && (canConfigure || isOwnRequest);

                  const statusTone =
                    req.status === 'APPROVED'
                      ? 'ok'
                      : req.status === 'REJECTED'
                        ? 'danger'
                        : req.status === 'CANCELLED'
                          ? 'neutral'
                          : 'ochre';

                  const statusLabel =
                    req.status === 'SUBMITTED' ? 'Menunggu' : formatEnumLabel(req.status);

                  return (
                    <article
                      key={req.id}
                      className="rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">
                              {req.workflow_name ?? formatEnumLabel(req.target_type)}
                            </span>
                            <Badge tone="forest">{formatEnumLabel(req.target_type)}</Badge>
                            <Badge tone={statusTone}>{statusLabel}</Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                              Pemohon: <strong className="font-medium text-ink">{req.requester_name ?? 'Staf'}</strong>
                            </span>
                            <span>
                              Tahap {req.current_step_order}
                              {req.status === 'SUBMITTED' && req.current_approver_role_name
                                ? ` · Menunggu ${req.current_approver_role_name}`
                                : ''}
                            </span>
                            <span className="inline-flex items-center gap-1 text-ink-mute">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatDateTime(req.requested_at)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 text-[11px] text-ink-mute">
                            <span>ID Target:</span>
                            <TapInfoPopover
                              label="ID Dokumen Target"
                              text={req.target_id}
                              mono
                              className="max-w-[200px] text-[11px]"
                            />
                          </div>
                        </div>

                        {/* Tombol aksi */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canAct && req.status === 'SUBMITTED' && (
                            isOwnRequest ? (
                              <Badge tone="neutral">Pengajuan Anda sendiri</Badge>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={decideMut.isPending}
                                  iconLeft={<Check className="h-3.5 w-3.5" />}
                                  onClick={() =>
                                    setDecisionTarget({ request: req, action: 'approve' })
                                  }
                                >
                                  Setujui
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={decideMut.isPending}
                                  iconLeft={<X className="h-3.5 w-3.5" />}
                                  onClick={() =>
                                    setDecisionTarget({ request: req, action: 'reject' })
                                  }
                                >
                                  Tolak
                                </Button>
                              </>
                            )
                          )}
                          {canCancelThis && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={cancelMut.isPending}
                              iconLeft={<Ban className="h-3.5 w-3.5 text-danger-600" />}
                              onClick={() => setCancelTarget(req)}
                            >
                              Batalkan
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Linimasa Riwayat Keputusan */}
                      {req.actions && req.actions.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-line/70 pt-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                            Riwayat Keputusan
                          </p>
                          <ol className="space-y-1.5">
                            {req.actions.map((act) => {
                              const approved = act.decision === 'APPROVED';
                              return (
                                <li
                                  key={act.id}
                                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-paper/45 px-3 py-2 text-xs"
                                >
                                  <div className="flex items-start gap-2">
                                    {approved ? (
                                      <CheckCircle2
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok-600"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <XCircle
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-600"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div>
                                      <p className="text-ink">
                                        <span className="font-mono text-[11px] font-semibold text-forest-800">
                                          Tahap {act.step_order}
                                        </span>{' '}
                                        · <strong>{formatEnumLabel(act.decision)}</strong> oleh{' '}
                                        <span className="font-medium">
                                          {act.actor_name ?? 'Penyetuju'}
                                        </span>
                                      </p>
                                      {act.comment && (
                                        <p className="mt-0.5 text-ink-soft">“{act.comment}”</p>
                                      )}
                                    </div>
                                  </div>
                                  <span className="font-mono text-[11px] text-ink-mute">
                                    {formatDateTime(act.acted_at)}
                                  </span>
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      )}
                    </article>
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
      )}

      <ApprovalDecisionDialog
        request={decisionTarget?.request ?? null}
        action={decisionTarget?.action ?? 'approve'}
        loading={decideMut.isPending}
        onClose={() => setDecisionTarget(null)}
        onConfirm={(payload) => decideMut.mutate(payload)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        tone="danger"
        title="Batalkan pengajuan persetujuan?"
        description={
          <>
            Pengajuan <strong>{cancelTarget?.workflow_name ?? 'persetujuan'}</strong> akan ditandai{' '}
            <strong>Dibatalkan</strong> dan tidak dapat dilanjutkan lagi.
          </>
        }
        confirmLabel="Ya, Batalkan Pengajuan"
        loading={cancelMut.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelMut.mutate(cancelTarget.id);
        }}
      />
    </div>
  );
}
