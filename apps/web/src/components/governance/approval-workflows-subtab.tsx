'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, GitBranch, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatEnumLabel, formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { ApprovalWorkflowDrawer } from './approval-workflow-drawer';
import type { ApprovalWorkflowItem } from './governance.types';

export function ApprovalWorkflowsSubtab({
  orgId,
  canConfigure,
}: {
  orgId: string;
  canConfigure: boolean;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ApprovalWorkflowItem | null>(null);
  const [deleting, setDeleting] = useState<ApprovalWorkflowItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const workflowsQuery = useQuery({
    queryKey: [
      'approval-workflows',
      orgId,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<ApprovalWorkflowItem[]>(
        `/approval-workflows?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<ApprovalWorkflowItem>(res.data), meta: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/approval-workflows/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Alur persetujuan berhasil dihapus.');
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ['approval-workflows', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus alur persetujuan.')),
  });

  const items = workflowsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(workflowsQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Konfigurasi Alur Persetujuan (${meta.totalItems})`}
        description="Atur aturan berjenjang dan peran penyetuju untuk setiap jenis dokumen organisasi."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama alur…"
                className="h-9 pl-9"
              />
            </div>
            {canConfigure && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setEditing(null);
                  setDrawerOpen(true);
                }}
              >
                Alur Baru
              </Button>
            )}
          </div>
        }
      >
        {workflowsQuery.isError ? (
          <ErrorState error={workflowsQuery.error} onRetry={() => void workflowsQuery.refetch()} />
        ) : workflowsQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-36 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<GitBranch className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada alur persetujuan"
            description="Tambahkan alur persetujuan berjenjang agar PO, opname, transfer, atau refund melalui verifikasi peran berwenang."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((wf) => (
                <div
                  key={wf.id}
                  className="rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          {wf.code}
                        </span>
                        <span className="font-semibold text-ink">{wf.name}</span>
                        <Badge tone="forest">{formatEnumLabel(wf.target_type)}</Badge>
                        <Badge tone={wf.is_active ? 'ok' : 'neutral'}>
                          {wf.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </div>

                      {/* Rantai tahapan berjenjang */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                        {wf.steps.map((step, idx) => (
                          <span key={step.id} className="inline-flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-line bg-paper/55 px-2 py-0.5 text-ink">
                              <span className="font-mono text-[11px] font-semibold text-forest-800">
                                T{step.step_order}
                              </span>
                              <span>{step.approver_role_name ?? 'Peran'}</span>
                              {step.min_amount_threshold && (
                                <span className="font-mono text-[11px] text-ink-mute">
                                  (≥ {formatIdr(step.min_amount_threshold)})
                                </span>
                              )}
                            </span>
                            {idx < wf.steps.length - 1 && (
                              <ArrowRight className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                            )}
                          </span>
                        ))}
                      </div>
                    </div>

                    {canConfigure && (
                      <div className="flex flex-wrap items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          iconLeft={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setEditing(wf);
                            setDrawerOpen(true);
                          }}
                        >
                          Ubah
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                          onClick={() => setDeleting(wf)}
                        >
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>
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

      <ApprovalWorkflowDrawer
        open={drawerOpen}
        editing={editing}
        orgId={orgId}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        tone="danger"
        title="Hapus alur persetujuan?"
        description={
          <>
            Alur persetujuan <strong>{deleting?.name}</strong> (<code>{deleting?.code}</code>) akan
            dihapus permanen. Penghapusan ditolak jika alur sudah memiliki riwayat pengajuan.
          </>
        }
        confirmLabel="Ya, Hapus Alur"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id);
        }}
      />
    </>
  );
}
