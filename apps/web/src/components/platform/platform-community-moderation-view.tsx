'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, EyeOff, Flag, MessageSquare, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

interface CommunityReportItem {
  id: string;
  post_id: string | null;
  comment_id: string | null;
  reason: string;
  details: string | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  reporter_name: string;
  reporter_email: string;
  post_content: string | null;
  post_author: string | null;
  comment_content: string | null;
  comment_author: string | null;
}

const REPORT_REASON_LABELS: Record<string, string> = {
  SPAM_JUDI_PENIPUAN: 'Spam / Judi / Penipuan',
  KONTEN_TIDAK_PANTAS: 'Konten Tidak Pantas',
  KEKERASAN_HEWAN: 'Kekerasan Hewan',
  MISINFORMASI_MEDIS: 'Misinformasi Medis',
  PELECEHAN: 'Pelecehan / Ujaran Kebencian',
  LAINNYA: 'Alasan Lainnya',
};

const REPORT_STATUS_META: Record<
  string,
  { label: string; tone: 'warn' | 'ok' | 'neutral' }
> = {
  OPEN: { label: 'Menunggu Tinjauan', tone: 'warn' },
  RESOLVED: { label: 'Ditindaklanjuti', tone: 'ok' },
  DISMISSED: { label: 'Diabaikan', tone: 'neutral' },
};

export function PlatformCommunityModerationView() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [pendingAction, setPendingAction] = useState<{
    report: CommunityReportItem;
    status: 'RESOLVED' | 'DISMISSED';
    hideTarget: boolean;
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const pagination = useServerPagination(10, statusFilter);

  const reportsQuery = useQuery({
    queryKey: ['platform', 'community', 'reports', statusFilter, pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<CommunityReportItem[]>(`/platform/community/reports?${qs.toString()}`);
    },
    retry: false,
  });

  const resolveMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: 'RESOLVED' | 'DISMISSED';
      hideTarget: boolean;
      note: string;
    }) =>
      apiRequest(`/platform/community/reports/${payload.id}`, {
        method: 'PATCH',
        body: {
          status: payload.status,
          hide_target: payload.hideTarget,
          ...(payload.note.trim() ? { resolution_note: payload.note.trim() } : {}),
        },
      }),
    onSuccess: () => {
      toast.success('Laporan komunitas berhasil ditindaklanjuti.');
      setPendingAction(null);
      setResolutionNote('');
      void qc.invalidateQueries({ queryKey: ['platform', 'community', 'reports'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status laporan.')),
  });

  const items = reportsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(reportsQuery.data?.meta, items.length);

  return (
    <PlatformShell
      title="Moderasi Komunitas Hewan"
      description="Tinjau laporan postingan & komentar dari komunitas Pawsnora untuk menjaga ruang aman bebas spam dan kekerasan hewan."
      mfaBlocked={isMfaRequiredError(reportsQuery.error)}
    >
      <Panel
        title={`Antrean Laporan Komunitas (${meta.totalItems})`}
        description="Konten yang disembunyikan moderator otomatis hilang dari feed publik dan profil pengguna."
        actions={
          <div className="w-48">
            <Select
              aria-label="Filter status laporan"
              value={statusFilter}
              options={[
                { value: 'OPEN', label: 'Menunggu Tinjauan' },
                { value: '', label: 'Semua Status' },
                { value: 'RESOLVED', label: 'Ditindaklanjuti' },
                { value: 'DISMISSED', label: 'Diabaikan' },
              ]}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        }
      >
        {reportsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : reportsQuery.isError ? (
          <ErrorState error={reportsQuery.error} onRetry={() => void reportsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            framed
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="Tidak ada laporan pada filter ini"
            description="Semua laporan komunitas telah ditinjau atau belum ada konten yang dilaporkan."
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              {items.map((rep) => {
                const stMeta = REPORT_STATUS_META[rep.status] ?? {
                  label: rep.status,
                  tone: 'neutral' as const,
                };
                const isComment = Boolean(rep.comment_id);
                const snippet = isComment ? rep.comment_content : rep.post_content;
                const author = isComment ? rep.comment_author : rep.post_author;

                return (
                  <article
                    key={rep.id}
                    className="rounded-xl border border-line bg-paper/35 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={stMeta.tone}>{stMeta.label}</Badge>
                        <Badge tone="danger">
                          <Flag className="mr-1 h-3 w-3" aria-hidden="true" />
                          {REPORT_REASON_LABELS[rep.reason] ?? rep.reason}
                        </Badge>
                        <Badge tone="neutral">
                          <MessageSquare className="mr-1 h-3 w-3" aria-hidden="true" />
                          {isComment ? 'Komentar' : 'Postingan'}
                        </Badge>
                      </div>
                      <span className="text-xs text-ink-mute">{formatDateTime(rep.created_at)}</span>
                    </div>

                    <div className="rounded-lg border border-line bg-white p-3 text-sm">
                      <p className="text-xs font-semibold text-ink-mute">
                        Penulis Konten: <span className="text-ink">{author || '—'}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-ink-soft">
                        {snippet || '(Konten media / stiker tanpa teks)'}
                      </p>
                    </div>

                    <div className="text-xs text-ink-soft">
                      <span className="font-semibold text-ink">Pelapor:</span> {rep.reporter_name} (
                      {rep.reporter_email})
                      {rep.details ? (
                        <p className="mt-1 text-ink-mute">Catatan pelapor: &ldquo;{rep.details}&rdquo;</p>
                      ) : null}
                      {rep.resolution_note ? (
                        <p className="mt-1 text-forest-800">
                          Catatan moderator: {rep.resolution_note}
                        </p>
                      ) : null}
                    </div>

                    {rep.status === 'OPEN' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setResolutionNote('');
                            setPendingAction({
                              report: rep,
                              status: 'RESOLVED',
                              hideTarget: true,
                            });
                          }}
                        >
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Sembunyikan Konten &amp; Selesaikan
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setResolutionNote('');
                            setPendingAction({
                              report: rep,
                              status: 'RESOLVED',
                              hideTarget: false,
                            });
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Tandai Selesai (Pertahankan)
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setResolutionNote('');
                            setPendingAction({
                              report: rep,
                              status: 'DISMISSED',
                              hideTarget: false,
                            });
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Abaikan Laporan
                        </Button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[10, 20, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.hideTarget
            ? 'Sembunyikan konten dan selesaikan laporan?'
            : pendingAction?.status === 'DISMISSED'
              ? 'Abaikan laporan ini?'
              : 'Tandai laporan selesai?'
        }
        description={
          <div className="space-y-3">
            <p>
              {pendingAction?.hideTarget
                ? 'Konten yang dilaporkan akan disembunyikan dari feed publik dan dicatat pada log audit platform.'
                : 'Status laporan akan diperbarui tanpa menyembunyikan konten asli.'}
            </p>
            <Field label="Catatan moderator (opsional)" htmlFor="comm-mod-note">
              <Textarea
                id="comm-mod-note"
                rows={2}
                placeholder="Mis. Melanggar aturan promosi atau spam."
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
              />
            </Field>
          </div>
        }
        confirmLabel={
          pendingAction?.hideTarget
            ? 'Sembunyikan Konten'
            : pendingAction?.status === 'DISMISSED'
              ? 'Abaikan Laporan'
              : 'Tandai Selesai'
        }
        tone={pendingAction?.hideTarget ? 'danger' : 'primary'}
        loading={resolveMutation.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (!pendingAction) return;
          resolveMutation.mutate({
            id: pendingAction.report.id,
            status: pendingAction.status,
            hideTarget: pendingAction.hideTarget,
            note: resolutionNote,
          });
        }}
      />
    </PlatformShell>
  );
}
