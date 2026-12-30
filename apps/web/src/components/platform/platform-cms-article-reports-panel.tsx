'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  ARTICLE_AUTHOR_TYPE_META,
  ARTICLE_MODERATION_META,
  ARTICLE_REPORT_REASON_LABELS,
  ARTICLE_REPORT_STATUS_META,
  CMS_ARTICLE_REPORT_STATUS_FILTERS,
} from './platform-console.constants';
import type {
  ArticleReportReason,
  ArticleReportStatus,
  PlatformCmsArticleReportItem,
} from './platform-console.types';
import {
  normalizeArticleAuthorType,
  normalizeArticleModerationStatus,
} from './platform-console.utils';

interface PendingReportAction {
  report: PlatformCmsArticleReportItem;
  mode: 'RESOLVE_UNPUBLISH' | 'DISMISS';
}

export function PlatformCmsArticleReportsPanel() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<'all' | ArticleReportStatus>('OPEN');
  const [pendingAction, setPendingAction] = useState<PendingReportAction | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const filterKey = `reports|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const reportsQuery = useQuery({
    queryKey: ['platform', 'cms', 'article-reports', statusFilter, pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      return apiRequest<PlatformCmsArticleReportItem[]>(
        `/platform/cms/article-reports?${qs.toString()}`,
      );
    },
    retry: false,
  });

  const rawReports = reportsQuery.data?.data ?? [];
  const reports = useMobileAccumulatedRows(rawReports, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: reportsQuery.isPlaceholderData,
    getKey: (r) => r.id,
  });
  const meta = pagination.resolveMeta(reportsQuery.data?.meta, rawReports.length);

  const resolveMutation = useMutation({
    mutationFn: ({ report, mode, note }: PendingReportAction & { note: string }) =>
      apiRequest(`/platform/cms/article-reports/${report.id}`, {
        method: 'PATCH',
        body: {
          status: mode === 'RESOLVE_UNPUBLISH' ? 'RESOLVED' : 'DISMISSED',
          unpublish_article: mode === 'RESOLVE_UNPUBLISH',
          resolution_note: note.trim() || undefined,
        },
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.mode === 'RESOLVE_UNPUBLISH'
          ? 'Laporan diselesaikan dan artikel telah diturunkan dari /guides.'
          : 'Laporan pembaca telah ditandai sebagai diabaikan.',
      );
      setPendingAction(null);
      setResolutionNote('');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'article-reports'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses laporan artikel.')),
  });

  function openActionConfirm(report: PlatformCmsArticleReportItem, mode: PendingReportAction['mode']) {
    setResolutionNote('');
    setPendingAction({ report, mode });
  }

  function resolveReasonLabel(raw: string): string {
    const key = raw.trim().toUpperCase() as ArticleReportReason;
    return ARTICLE_REPORT_REASON_LABELS[key] ?? raw;
  }

  function resolveReportStatusMeta(raw: string) {
    const key = raw.trim().toUpperCase() as ArticleReportStatus;
    return ARTICLE_REPORT_STATUS_META[key] ?? { label: 'Menunggu Tindakan', tone: 'warn' as const };
  }

  return (
    <div className="space-y-4">
      <Panel
        title={`Laporan Pembaca (${meta.totalItems})`}
        description="Tinjau laporan misinformasi medis, spam, atau pelanggaran konten yang dikirim pembaca di halaman /guides."
      >
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Status Laporan:
          </span>
          {CMS_ARTICLE_REPORT_STATUS_FILTERS.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => setStatusFilter(st.value)}
              className={cn(
                'touch-press rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                statusFilter === st.value
                  ? 'border-forest-700 bg-forest-700 text-white'
                  : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
              )}
            >
              {st.label}
            </button>
          ))}
        </div>

        {reportsQuery.isLoading && reports.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : reportsQuery.isError ? (
          <ErrorState error={reportsQuery.error} onRetry={() => void reportsQuery.refetch()} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={<Flag className="h-5 w-5" aria-hidden="true" />}
            title={
              statusFilter === 'OPEN'
                ? 'Tidak ada laporan pembaca yang menunggu tindakan'
                : 'Belum ada laporan pembaca'
            }
            description={
              statusFilter === 'OPEN'
                ? 'Semua laporan artikel dari pembaca sudah ditangani.'
                : 'Laporan yang masuk dari pembaca portal /guides akan muncul di sini.'
            }
            compact
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              {reports.map((rep) => {
                const statusMeta = resolveReportStatusMeta(rep.status);
                const authorType = normalizeArticleAuthorType(rep.author_type);
                const authorMeta = ARTICLE_AUTHOR_TYPE_META[authorType];
                const modStatus = normalizeArticleModerationStatus(rep.moderation_status);
                const modMeta = ARTICLE_MODERATION_META[modStatus];
                const isOpen = rep.status.toUpperCase() === 'OPEN';

                return (
                  <div
                    key={rep.id}
                    className="space-y-3 rounded-xl border border-line bg-paper/35 p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          <Badge tone="danger">
                            <ShieldAlert className="mr-1 inline h-3 w-3" aria-hidden="true" />
                            {resolveReasonLabel(rep.reason)}
                          </Badge>
                          <Badge tone={authorMeta.tone}>{authorMeta.label}</Badge>
                          <Badge tone={modMeta.tone}>Artikel: {modMeta.label}</Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <p className="break-words text-sm font-semibold text-ink">
                            {rep.article_title}
                          </p>
                          <Link
                            href={`/guides/${rep.article_slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
                          >
                            <span>Buka Artikel</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>

                        <p className="text-xs text-ink-soft">
                          Penulis artikel: <span className="font-medium text-ink">{rep.author_name || 'Redaksi Pawsnora'}</span> ·
                          Pelapor: <span className="font-medium text-ink">{rep.reporter_name}</span> ({rep.reporter_email}) ·{' '}
                          {formatDateTime(rep.created_at)}
                        </p>

                        {rep.details && (
                          <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink-soft">
                            <span className="font-semibold text-ink">Keterangan pelapor: </span>
                            {rep.details}
                          </div>
                        )}

                        {rep.resolution_note && (
                          <div className="rounded-lg border border-forest-700/20 bg-forest-50/50 px-3 py-2 text-xs text-forest-900">
                            <span className="font-semibold">Catatan penyelesaian: </span>
                            {rep.resolution_note}
                            {rep.resolved_at ? ` (${formatDateTime(rep.resolved_at)})` : ''}
                          </div>
                        )}
                      </div>

                      {isOpen && (
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="danger"
                            iconLeft={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => openActionConfirm(rep, 'RESOLVE_UNPUBLISH')}
                          >
                            Selesaikan &amp; Turunkan Artikel
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            iconLeft={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => openActionConfirm(rep, 'DISMISS')}
                          >
                            Abaikan Laporan
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[10, 20, 30]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: reports.length,
                  isLoadingMore: reportsQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        tone={pendingAction?.mode === 'RESOLVE_UNPUBLISH' ? 'danger' : 'primary'}
        title={
          pendingAction?.mode === 'RESOLVE_UNPUBLISH'
            ? 'Selesaikan laporan & turunkan artikel?'
            : 'Abaikan laporan pembaca ini?'
        }
        description={
          pendingAction ? (
            <div className="space-y-3">
              <p>
                {pendingAction.mode === 'RESOLVE_UNPUBLISH'
                  ? `Artikel "${pendingAction.report.article_title}" akan segera diturunkan dari portal publik /guides dan statusnya diubah menjadi Ditolak.`
                  : `Laporan terhadap artikel "${pendingAction.report.article_title}" akan ditandai sebagai Diabaikan dan artikel tetap tayang.`}
              </p>
              <Field
                label="Catatan penyelesaian (opsional)"
                htmlFor="report-resolution-note"
              >
                <Textarea
                  id="report-resolution-note"
                  rows={2}
                  maxLength={500}
                  placeholder={
                    pendingAction.mode === 'RESOLVE_UNPUBLISH'
                      ? 'Contoh: Ditemukan klaim dosis obat yang tidak sesuai panduan medis.'
                      : 'Contoh: Isi artikel sudah sesuai referensi medis, laporan tidak terbukti.'
                  }
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                />
              </Field>
            </div>
          ) : null
        }
        confirmLabel={
          pendingAction?.mode === 'RESOLVE_UNPUBLISH'
            ? 'Ya, Selesaikan & Turunkan'
            : 'Ya, Abaikan Laporan'
        }
        loading={resolveMutation.isPending}
        onCancel={() => {
          setPendingAction(null);
          setResolutionNote('');
        }}
        onConfirm={() => {
          if (!pendingAction) return;
          resolveMutation.mutate({ ...pendingAction, note: resolutionNote });
        }}
      />
    </div>
  );
}
