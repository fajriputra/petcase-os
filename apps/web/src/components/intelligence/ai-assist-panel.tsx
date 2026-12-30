'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Copy,
  FileText,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { AiReviewDialog } from './ai-review-dialog';
import { AI_ASSIST_KIND_OPTIONS, AI_REVIEW_STATUS_OPTIONS } from './intelligence.constants';
import type { AiAssistItem } from './intelligence.types';

const AI_KIND_FILTER_OPTIONS = [{ value: '', label: 'Semua jenis draf' }, ...AI_ASSIST_KIND_OPTIONS];
const MAX_INPUT_CHARS = 4000;
const MIN_INPUT_CHARS = 10;

export function AiAssistPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();

  const [aiFormOpen, setAiFormOpen] = useState(false);
  const [assistKind, setAssistKind] = useState('SOAP_DRAFT');
  const [inputSummary, setInputSummary] = useState('');

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    log: AiAssistItem;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${kindFilter}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const aiStatusQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'ai-status'],
    enabled: Boolean(branchId),
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ configured: boolean; mode: 'AI_GENERATIVE' | 'CONTROLLED_TEMPLATE' }>(
          '/intelligence/ai/status',
          { organizationId: orgId, branchId },
        )
      ).data,
  });

  const aiQuery = useQuery({
    queryKey: [
      'intelligence',
      orgId,
      branchId,
      'ai',
      debouncedSearch.trim(),
      kindFilter,
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (kindFilter) qs.set('assist_kind', kindFilter);
      if (statusFilter) qs.set('review_status', statusFilter);
      const res = await apiRequest<AiAssistItem[]>(`/intelligence/ai/logs?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: extractList<AiAssistItem>(res.data), meta: res.meta };
    },
  });

  const draftMutation = useMutation({
    mutationFn: () =>
      apiRequest('/intelligence/ai/draft', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { assist_kind: assistKind, input_summary: inputSummary.trim() },
      }),
    onSuccess: () => {
      toast.success('Draf AI terkendali berhasil disusun (wajib verifikasi manusia).');
      setInputSummary('');
      setAiFormOpen(false);
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'ai'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyusun draf AI.')),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      review_notes,
    }: {
      id: string;
      decision: 'APPROVED' | 'REJECTED';
      review_notes?: string;
    }) =>
      apiRequest(`/intelligence/ai/logs/${id}/review`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { decision, review_notes },
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.decision === 'APPROVED'
          ? 'Draf AI disetujui dan tercatat permanen di audit.'
          : 'Draf AI ditolak dan tercatat permanen di audit.',
      );
      setReviewTarget(null);
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'ai'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memverifikasi draf AI.')),
  });

  async function handleCopyDraft(log: AiAssistItem) {
    try {
      await navigator.clipboard.writeText(log.draft_output);
      setCopiedId(log.id);
      toast.success('Hasil draf AI disalin ke papan klip.');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === log.id ? null : prev));
      }, 2000);
    } catch {
      toast.error('Gagal menyalin hasil AI ke papan klip.');
    }
  }

  const trimmedInputLen = inputSummary.trim().length;
  const inputTooShort = inputSummary.length > 0 && trimmedInputLen < MIN_INPUT_CHARS;

  const items = aiQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(aiQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Asisten AI Klinis & Admin Terkendali (${meta.totalItems})`}
        description="Seluruh draf diberi tanda air wajib verifikasi dokter hewan/staf dan terekam permanen (tidak dapat dihapus)."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {aiStatusQuery.data && (
              <Badge tone={aiStatusQuery.data.configured ? 'ok' : 'neutral'}>
                {aiStatusQuery.data.configured ? 'AI Generatif Aktif' : 'Mode Template Terkendali'}
              </Badge>
            )}
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setAiFormOpen(true)}
              >
                Susun Draf AI
              </Button>
            )}
          </div>
        }
      >
        <div className="mb-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_210px_210px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari masukan, hasil draf, model, atau catatan…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter jenis draf AI"
            value={kindFilter}
            options={AI_KIND_FILTER_OPTIONS}
            onChange={(e) => setKindFilter(e.target.value)}
          />
          <Select
            aria-label="Filter status verifikasi AI"
            value={statusFilter}
            options={AI_REVIEW_STATUS_OPTIONS}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </div>

        {aiQuery.isError ? (
          <ErrorState error={aiQuery.error} onRetry={() => void aiQuery.refetch()} />
        ) : aiQuery.isLoading && items.length === 0 ? (
          <div className="space-y-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada log draf AI"
            description={
              search || kindFilter || statusFilter
                ? 'Tidak ada log draf AI yang cocok dengan filter saat ini.'
                : "Klik 'Susun Draf AI' untuk menyusun draf SOAP, ringkasan pulang, atau balasan admin."
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-3">
              {items.map((log) => (
                <article
                  key={log.id}
                  className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(23,33,29,0.03)] transition-colors hover:border-line-strong"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="forest">{formatEnumLabel(log.assist_kind)}</Badge>
                      <Badge
                        tone={
                          log.review_status === 'APPROVED'
                            ? 'ok'
                            : log.review_status === 'REJECTED'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {log.review_status === 'DRAFT'
                          ? 'Menunggu Verifikasi'
                          : formatEnumLabel(log.review_status)}
                      </Badge>
                      <Badge tone={log.model_label.startsWith('gemini-') ? 'ok' : 'neutral'}>
                        {log.model_label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatDateTime(log.created_at)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={
                          copiedId === log.id ? (
                            <Check className="h-3.5 w-3.5 text-ok-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => void handleCopyDraft(log)}
                      >
                        {copiedId === log.id ? 'Tersalin' : 'Salin Hasil AI'}
                      </Button>
                    </div>
                  </div>

                  {/* Ringkasan masukan staf */}
                  <div className="mt-3 rounded-lg border border-line/80 bg-paper/40 px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                      <FileText className="h-3 w-3" aria-hidden="true" />
                      Ringkasan Masukan
                      {log.requested_by_name ? ` · oleh ${log.requested_by_name}` : ''}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-soft">
                      {log.input_summary}
                    </p>
                  </div>

                  {/* Hasil draf AI */}
                  <pre className="mt-2.5 whitespace-pre-wrap rounded-lg border border-line bg-paper/20 p-3 font-sans text-xs leading-relaxed text-ink">
                    {log.draft_output}
                  </pre>

                  {/* Jejak verifikasi manusia */}
                  {log.review_status !== 'DRAFT' && (log.reviewed_at || log.review_notes) && (
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line/70 bg-paper/35 px-3 py-2 text-xs">
                      <div className="space-y-0.5">
                        <p className="inline-flex items-center gap-1.5 font-medium text-ink">
                          <UserCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                          <span>
                            Diverifikasi
                            {log.reviewed_by_name ? ` oleh ${log.reviewed_by_name}` : ''}
                          </span>
                        </p>
                        {log.review_notes && (
                          <p className="text-ink-soft">Catatan: {log.review_notes}</p>
                        )}
                      </div>
                      {log.reviewed_at && (
                        <span className="font-mono text-[11px] text-ink-mute">
                          {formatDateTime(log.reviewed_at)}
                        </span>
                      )}
                    </div>
                  )}

                  {canManage && log.review_status === 'DRAFT' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewMutation.isPending}
                        iconLeft={<Check className="h-3.5 w-3.5" />}
                        onClick={() => setReviewTarget({ log, decision: 'APPROVED' })}
                      >
                        Setujui Draf
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={reviewMutation.isPending}
                        iconLeft={<X className="h-3.5 w-3.5" />}
                        onClick={() => setReviewTarget({ log, decision: 'REJECTED' })}
                      >
                        Tolak Draf
                      </Button>
                    </div>
                  )}
                </article>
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

      <Drawer
        open={aiFormOpen}
        onClose={() => !draftMutation.isPending && setAiFormOpen(false)}
        size="md"
        title="Susun Draf AI Terkendali"
        description="Draf disusun otomatis dengan tanda air wajib verifikasi manusia dan tercatat permanen pada log audit."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={draftMutation.isPending}
              onClick={() => setAiFormOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              loading={draftMutation.isPending}
              disabled={trimmedInputLen < MIN_INPUT_CHARS || inputSummary.length > MAX_INPUT_CHARS}
              iconLeft={<Sparkles className="h-4 w-4" />}
              onClick={() => draftMutation.mutate()}
            >
              Susun Draf Terkendali
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Jenis Draf Bantuan" htmlFor="ai-kind">
            <Select
              id="ai-kind"
              value={assistKind}
              options={AI_ASSIST_KIND_OPTIONS}
              placeholder="Pilih jenis draf…"
              onChange={(e) => setAssistKind(e.target.value)}
            />
          </Field>
          <Field
            label="Ringkasan Masukan / Keluhan"
            htmlFor="ai-input"
            required
            error={
              inputTooShort
                ? `Minimal ${MIN_INPUT_CHARS} karakter bermakna (saat ini ${trimmedInputLen} karakter).`
                : undefined
            }
            hint={`${inputSummary.length.toLocaleString('id-ID')} / ${MAX_INPUT_CHARS.toLocaleString('id-ID')} karakter · Hindari memasukkan data sensitif yang tidak diperlukan.`}
          >
            <Textarea
              id="ai-input"
              rows={6}
              maxLength={MAX_INPUT_CHARS}
              hasError={inputTooShort}
              value={inputSummary}
              onChange={(e) => setInputSummary(e.target.value)}
              placeholder="Tuliskan ringkasan keluhan pasien, temuan singkat, atau pertanyaan pemilik hewan (minimal 10 karakter)…"
            />
          </Field>
        </div>
      </Drawer>

      <AiReviewDialog
        log={reviewTarget?.log ?? null}
        decision={reviewTarget?.decision ?? 'APPROVED'}
        loading={reviewMutation.isPending}
        onClose={() => setReviewTarget(null)}
        onConfirm={(payload) => reviewMutation.mutate(payload)}
      />
    </>
  );
}
