'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Heart,
  Bookmark,
  PawPrint,
  Plus,
  Save,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { toast } from '@/stores/toast.store';
import { PlatformCmsArticleEditor } from './platform-cms-article-editor';
import { PlatformCmsArticleReportsPanel } from './platform-cms-article-reports-panel';
import {
  ARTICLE_AUTHOR_TYPE_META,
  ARTICLE_MODERATION_META,
  ARTICLE_SPECIES_LABELS,
  CMS_ARTICLE_AUTHOR_TYPE_FILTERS,
  CMS_ARTICLE_CATEGORY_OPTIONS,
  CMS_ARTICLE_MODERATION_FILTERS,
  createEmptyCmsArticleForm,
} from './platform-console.constants';
import type {
  ArticleAuthorType,
  ArticleModerationStatus,
  CmsArticleFormState,
  PlatformCmsArticleItem,
  PlatformCmsArticleReportItem,
} from './platform-console.types';
import {
  articleToFormState,
  normalizeArticleAuthorType,
  normalizeArticleModerationStatus,
  normalizeArticleSpeciesTag,
  resolveArticleCoverPreviewUrl,
} from './platform-console.utils';
import { cmsArticleFormSchema } from './platform.schemas';

export function PlatformCmsArticlesTab() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const [subView, setSubView] = useState<'articles' | 'reports'>('articles');
  const [form, setForm] = useState<CmsArticleFormState | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PlatformCmsArticleItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PlatformCmsArticleItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [moderationFilter, setModerationFilter] = useState<'all' | ArticleModerationStatus>('all');
  const [authorTypeFilter, setAuthorTypeFilter] = useState<'all' | ArticleAuthorType>('all');

  const debouncedSearch = useDebouncedValue(search, 300);
  const filterKey = `${debouncedSearch}|${categoryFilter}|${moderationFilter}|${authorTypeFilter}`;
  const pagination = useServerPagination(8, filterKey);

  const isDirty = useMemo(
    () => Boolean(form) && JSON.stringify(form) !== initialSnapshot,
    [form, initialSnapshot],
  );
  useUnsavedChangesWarning(isDirty);

  const openReportsCountQuery = useQuery({
    queryKey: ['platform', 'cms', 'article-reports', 'OPEN', 'badge-count'],
    queryFn: async () => {
      const res = await apiRequest<PlatformCmsArticleReportItem[]>(
        '/platform/cms/article-reports?status=OPEN&page=1&page_size=1',
      );
      return typeof res.meta?.total === 'number' ? res.meta.total : res.data.length;
    },
    retry: false,
  });

  const articlesQuery = useQuery({
    queryKey: [
      'platform',
      'cms',
      'articles',
      debouncedSearch,
      categoryFilter,
      moderationFilter,
      authorTypeFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: subView === 'articles',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (categoryFilter !== 'Semua') qs.set('category', categoryFilter);
      if (moderationFilter !== 'all') qs.set('moderation_status', moderationFilter);
      if (authorTypeFilter !== 'all') qs.set('author_type', authorTypeFilter);
      return apiRequest<PlatformCmsArticleItem[]>(`/platform/cms/articles?${qs.toString()}`);
    },
    retry: false,
  });

  const rawArticles = articlesQuery.data?.data ?? [];
  const articles = useMobileAccumulatedRows(rawArticles, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: articlesQuery.isPlaceholderData,
    getKey: (a) => a.id,
  });
  const meta = pagination.resolveMeta(articlesQuery.data?.meta, rawArticles.length);

  function invalidateArticleCaches() {
    void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
    void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'article-reports'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    void queryClient.invalidateQueries({ queryKey: ['platform', 'overview'] });
  }

  function openNewArticle() {
    const next = createEmptyCmsArticleForm();
    setForm(next);
    setInitialSnapshot(JSON.stringify(next));
    setFormErrors({});
  }

  function openEditArticle(art: PlatformCmsArticleItem) {
    const next = articleToFormState(art);
    setForm(next);
    setInitialSnapshot(JSON.stringify(next));
    setFormErrors({});
  }

  function requestCloseDrawer() {
    if (saveMutation.isPending) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    setForm(null);
    setFormErrors({});
  }

  const saveMutation = useMutation({
    mutationFn: (state: CmsArticleFormState) => {
      const keywords = state.keywordsCsv
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const faqs = state.faqs.map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      }));

      const payload = {
        slug: state.slug.trim() || undefined,
        title: state.title.trim(),
        summary: state.summary.trim(),
        category: state.category,
        species_tag: state.speciesTag,
        reading_minutes: Math.max(1, Number(state.readingMinutes) || 5),
        cover_image_url: state.coverImageUrl.trim() || null,
        target_discover_href: state.targetDiscoverHref.trim() || '/discover',
        target_discover_label: state.targetDiscoverLabel.trim() || 'Cari Mitra Terdekat',
        recommended_business_type: state.recommendedBusinessType,
        keywords,
        content_json: state.contentJson ?? undefined,
        content_html: state.contentHtml,
        faqs,
        author_name: state.authorName.trim() || null,
        author_role: state.authorRole.trim() || null,
        author_org_slug: state.authorOrgSlug.trim() || null,
        author_branch_code: state.authorBranchCode.trim() || null,
        is_published: state.isPublished,
        ...(state.isPublished && state.notifyUsers ? { notify_users: true } : {}),
      };
      if (state.id) {
        return apiRequest<PlatformCmsArticleItem>(`/platform/cms/articles/${state.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }
      return apiRequest<PlatformCmsArticleItem>('/platform/cms/articles', {
        method: 'POST',
        body: payload,
      });
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.isPublished && vars.notifyUsers
          ? 'Artikel panduan berhasil disimpan, tersinkron ke /guides, dan notifikasi dikirim ke pengguna aktif.'
          : 'Artikel panduan berhasil disimpan & otomatis tersinkron ke /guides.',
      );
      setForm(null);
      setInitialSnapshot('');
      setFormErrors({});
      invalidateArticleCaches();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan artikel panduan.')),
  });

  const togglePublishMutation = useMutation({
    mutationFn: ({ id, nextPublished }: { id: string; nextPublished: boolean }) => {
      setTogglingId(id);
      return apiRequest<PlatformCmsArticleItem>(`/platform/cms/articles/${id}`, {
        method: 'PATCH',
        body: { is_published: nextPublished },
      });
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.nextPublished
          ? 'Artikel berhasil ditayangkan ke halaman /guides.'
          : 'Artikel dipindahkan ke status Draf.',
      );
      invalidateArticleCaches();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengubah status publikasi.')),
    onSettled: () => setTogglingId(null),
  });

  const moderateMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      note,
    }: {
      id: string;
      decision: 'APPROVE' | 'REJECT';
      note?: string;
    }) => {
      if (decision === 'APPROVE') setApprovingId(id);
      return apiRequest<PlatformCmsArticleItem>(`/platform/cms/articles/${id}/moderate`, {
        method: 'POST',
        body: { decision, note: note?.trim() || undefined },
      });
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.decision === 'APPROVE'
          ? 'Artikel disetujui dan langsung diterbitkan ke portal publik /guides.'
          : 'Artikel ditolak dan catatan revisi telah dikirim ke penulis.',
      );
      if (vars.decision === 'REJECT') {
        setRejectTarget(null);
        setRejectNote('');
        setRejectError(null);
      }
      invalidateArticleCaches();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses moderasi artikel.')),
    onSettled: () => setApprovingId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/platform/cms/articles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Artikel panduan berhasil dihapus.');
      invalidateArticleCaches();
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus artikel panduan.'));
    },
  });

  function handleSaveArticle() {
    if (!form) return;
    const keywordsList = form.keywordsCsv
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    const parsed = cmsArticleFormSchema.safeParse({
      slug: form.slug,
      title: form.title,
      summary: form.summary,
      category: form.category,
      speciesTag: form.speciesTag,
      readingMinutes: form.readingMinutes,
      coverImageUrl: form.coverImageUrl,
      targetDiscoverHref: form.targetDiscoverHref,
      targetDiscoverLabel: form.targetDiscoverLabel,
      contentHtml: form.contentHtml,
      faqs: form.faqs,
    });

    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'contentHtml';
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
    }
    if (keywordsList.length > 20) {
      nextErrors.keywordsCsv = 'Maksimal 20 kata kunci SEO per artikel.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      toast.error('Periksa kembali kolom artikel yang masih belum valid.');
      return;
    }

    setFormErrors({});
    saveMutation.mutate(form);
  }

  function handleConfirmReject() {
    if (!rejectTarget) return;
    const trimmed = rejectNote.trim();
    if (trimmed.length < 5) {
      setRejectError('Alasan penolakan atau catatan revisi wajib diisi (minimal 5 karakter).');
      return;
    }
    setRejectError(null);
    moderateMutation.mutate({
      id: rejectTarget.id,
      decision: 'REJECT',
      note: trimmed,
    });
  }

  const openReportsCount = openReportsCountQuery.data ?? 0;
  const hasFilters = Boolean(
    debouncedSearch.trim() ||
      categoryFilter !== 'Semua' ||
      moderationFilter !== 'all' ||
      authorTypeFilter !== 'all',
  );

  return (
    <div className="space-y-5">
      {/* Sub-view Toggle: Daftar & Moderasi Artikel vs Laporan Pembaca */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-1.5">
        <button
          type="button"
          onClick={() => setSubView('articles')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
            subView === 'articles'
              ? 'bg-forest-700 text-white shadow-xs'
              : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
          )}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Daftar &amp; Moderasi Artikel</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('reports')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
            subView === 'reports'
              ? 'bg-forest-700 text-white shadow-xs'
              : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
          )}
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Laporan Pembaca</span>
          {openReportsCount > 0 && (
            <span
              className={cn(
                'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold',
                subView === 'reports'
                  ? 'bg-white/20 text-white'
                  : 'bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-600/20',
              )}
            >
              {openReportsCount}
            </span>
          )}
        </button>
      </div>

      {/* Editor Drawer */}
      <Drawer
        open={Boolean(form)}
        onClose={requestCloseDrawer}
        title={form?.id ? 'Ubah Artikel Panduan' : 'Tulis Artikel Panduan Baru'}
        description="Perubahan langsung tersinkron ke halaman edukasi publik /guides & sitemap SEO."
        size="lg"
        footer={
          form ? (
            <>
              {isDirty && (
                <span className="mr-auto text-xs font-medium text-ochre-700">
                  Perubahan belum disimpan
                </span>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={saveMutation.isPending}
                onClick={requestCloseDrawer}
              >
                Batal
              </Button>
              <Button
                type="button"
                iconLeft={<Save className="h-3.5 w-3.5" aria-hidden="true" />}
                loading={saveMutation.isPending}
                onClick={handleSaveArticle}
              >
                Simpan Artikel
              </Button>
            </>
          ) : undefined
        }
      >
        {form && (
          <PlatformCmsArticleEditor
            form={form}
            errors={formErrors}
            onChange={(next) => {
              setForm(next);
              if (Object.keys(formErrors).length > 0) setFormErrors({});
            }}
          />
        )}
      </Drawer>

      {/* Reject / Request Revision Drawer */}
      <Drawer
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!moderateMutation.isPending) {
            setRejectTarget(null);
            setRejectNote('');
            setRejectError(null);
          }
        }}
        title="Tolak / Minta Revisi Artikel"
        description={rejectTarget ? `Artikel: ${rejectTarget.title}` : undefined}
        size="sm"
        footer={
          rejectTarget ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={moderateMutation.isPending}
                onClick={() => {
                  setRejectTarget(null);
                  setRejectNote('');
                  setRejectError(null);
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                iconLeft={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                loading={moderateMutation.isPending}
                onClick={handleConfirmReject}
              >
                Kirim Penolakan
              </Button>
            </>
          ) : undefined
        }
      >
        {rejectTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-paper/50 p-3.5 text-xs text-ink-soft">
              <p className="font-semibold text-ink">{rejectTarget.title}</p>
              <p className="mt-1">
                Penulis: {rejectTarget.author_name || 'Kontributor'}
                {rejectTarget.author_org_name ? ` · ${rejectTarget.author_org_name}` : ''}
              </p>
            </div>
            <Field
              label="Alasan Penolakan / Catatan Revisi"
              htmlFor="moderate-reject-note"
              required
              hint="Catatan ini akan ditampilkan langsung kepada penulis agar bagian yang perlu diperbaiki jelas."
              error={rejectError ?? undefined}
            >
              <Textarea
                id="moderate-reject-note"
                rows={4}
                maxLength={500}
                placeholder="Contoh: Mohon sertakan sumber medis untuk dosis obat dan lengkapi tanda bahaya IGD sebelum diterbitkan."
                value={rejectNote}
                onChange={(e) => {
                  setRejectNote(e.target.value);
                  if (rejectError) setRejectError(null);
                }}
              />
            </Field>
          </div>
        )}
      </Drawer>

      {subView === 'reports' ? (
        <PlatformCmsArticleReportsPanel />
      ) : (
        <Panel
          title={`Daftar Artikel & Antrean Moderasi (${meta.totalItems})`}
          description="Kelola artikel resmi Pawsnora, kurasi tulisan mitra bisnis & pemilik anabul, serta pantau performa konten /guides."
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
                  placeholder="Cari judul, penulis, bisnis…"
                  className="pl-9"
                />
              </div>
              <Button
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openNewArticle}
              >
                Tulis Artikel Baru
              </Button>
            </div>
          }
        >
          {/* Filter Chips: Status Moderasi, Jenis Penulis, Kategori */}
          <div className="mb-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                Moderasi:
              </span>
              {CMS_ARTICLE_MODERATION_FILTERS.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setModerationFilter(st.value)}
                  className={cn(
                    'touch-press rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    moderationFilter === st.value
                      ? 'border-forest-700 bg-forest-700 text-white'
                      : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                Penulis:
              </span>
              {CMS_ARTICLE_AUTHOR_TYPE_FILTERS.map((at) => (
                <button
                  key={at.value}
                  type="button"
                  onClick={() => setAuthorTypeFilter(at.value)}
                  className={cn(
                    'touch-press rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    authorTypeFilter === at.value
                      ? 'border-forest-700 bg-forest-50 text-forest-900'
                      : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  {at.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                Kategori:
              </span>
              {['Semua', ...CMS_ARTICLE_CATEGORY_OPTIONS.map((c) => c.value)].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    'touch-press rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    categoryFilter === cat
                      ? 'border-forest-700 bg-forest-50 text-forest-900'
                      : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {articlesQuery.isLoading && articles.length === 0 ? (
            <Skeleton className="h-48 w-full" />
          ) : articlesQuery.isError ? (
            <ErrorState error={articlesQuery.error} onRetry={() => void articlesQuery.refetch()} />
          ) : articles.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              title={hasFilters ? 'Artikel tidak ditemukan' : 'Belum ada artikel panduan'}
              description={
                hasFilters
                  ? 'Coba ubah filter moderasi, jenis penulis, kategori, atau kata kunci pencarian.'
                  : 'Tambahkan artikel pertama untuk mulai mengisi portal /guides.'
              }
              compact
            />
          ) : (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {articles.map((art) => {
                  const modStatus = normalizeArticleModerationStatus(
                    art.moderation_status,
                    art.is_published,
                  );
                  const modMeta = ARTICLE_MODERATION_META[modStatus];
                  const authorType = normalizeArticleAuthorType(art.author_type);
                  const authorMeta = ARTICLE_AUTHOR_TYPE_META[authorType];
                  const speciesTag = normalizeArticleSpeciesTag(art.species_tag);
                  const coverSrc = resolveArticleCoverPreviewUrl(art.cover_image_url);
                  const isContributor = authorType !== 'PLATFORM';
                  const canQuickApprove =
                    modStatus === 'PENDING_REVIEW' || (isContributor && modStatus === 'REJECTED');
                  const canQuickReject =
                    modStatus === 'PENDING_REVIEW' ||
                    (isContributor && modStatus === 'PUBLISHED');

                  return (
                    <div
                      key={art.id}
                      className={cn(
                        'flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between',
                        modStatus === 'PENDING_REVIEW'
                          ? 'border-warn-600/35 bg-warn-50/35'
                          : 'border-line bg-paper/35',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {coverSrc && (
                          <img
                            src={coverSrc}
                            alt={art.title}
                            className="hidden h-16 w-24 shrink-0 rounded-lg border border-line object-cover sm:block"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={modMeta.tone}>{modMeta.label}</Badge>
                            <Badge tone={authorMeta.tone}>{authorMeta.label}</Badge>
                            <Badge tone="neutral">{art.category}</Badge>
                            {speciesTag !== 'ALL' && (
                              <Badge tone="forest">
                                <PawPrint className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                {ARTICLE_SPECIES_LABELS[speciesTag]}
                              </Badge>
                            )}
                            <TapInfoPopover
                              label="URL Artikel Panduan"
                              text={`/guides/${art.slug}`}
                              mono
                              className="text-[11px] text-ink-mute"
                            />
                          </div>

                          <p className="mt-1.5 break-words text-sm font-semibold text-ink">
                            {art.title}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft">
                            <span>
                              {art.author_name ? `Penulis: ${art.author_name}` : 'Redaksi Pawsnora'}
                              {art.author_role ? ` (${art.author_role})` : ''}
                            </span>
                            {art.author_org_name && (
                              <span className="inline-flex items-center gap-1 font-medium text-forest-800">
                                <Building2 className="h-3 w-3" aria-hidden="true" />
                                {art.author_org_name}
                                {art.author_branch_name ? ` — ${art.author_branch_name}` : ''}
                                {art.author_branch_city ? `, ${art.author_branch_city}` : ''}
                              </span>
                            )}
                            {authorType === 'PET_PARENT' && art.author_pet_name && (
                              <span>· Anabul: {art.author_pet_name}</span>
                            )}
                            <span>· {art.reading_minutes} menit baca</span>
                            {art.faqs.length > 0 && <span>· {art.faqs.length} FAQ</span>}
                          </div>

                          {((art.views_count ?? 0) > 0 ||
                            (art.likes_count ?? 0) > 0 ||
                            (art.bookmarks_count ?? 0) > 0) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-mute">
                              <span className="inline-flex items-center gap-1">
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                {art.views_count ?? 0} dibaca
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Heart className="h-3 w-3" aria-hidden="true" />
                                {art.likes_count ?? 0} suka
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Bookmark className="h-3 w-3" aria-hidden="true" />
                                {art.bookmarks_count ?? 0} disimpan
                              </span>
                            </div>
                          )}

                          {modStatus === 'REJECTED' && art.moderation_note && (
                            <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-danger-500/30 bg-danger-50/70 px-2.5 py-1.5 text-xs text-danger-600">
                              <AlertTriangle
                                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                <strong className="font-semibold">Catatan Penolakan:</strong>{' '}
                                {art.moderation_note}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                        {canQuickApprove && (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={approvingId === art.id}
                            iconLeft={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() =>
                              moderateMutation.mutate({ id: art.id, decision: 'APPROVE' })
                            }
                          >
                            Setujui &amp; Terbitkan
                          </Button>
                        )}
                        {canQuickReject && (
                          <Button
                            size="sm"
                            variant="danger"
                            iconLeft={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => {
                              setRejectTarget(art);
                              setRejectNote(art.moderation_note ?? '');
                              setRejectError(null);
                            }}
                          >
                            Tolak / Minta Revisi
                          </Button>
                        )}
                        {art.is_published && modStatus === 'PUBLISHED' && (
                          <Link
                            href={`/guides/${art.slug}`}
                            target="_blank"
                            aria-label={`Buka artikel ${art.title}`}
                            className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-deep hover:text-ink"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        )}
                        {!isContributor && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={togglingId === art.id}
                            iconLeft={
                              art.is_published ? (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              )
                            }
                            onClick={() =>
                              togglePublishMutation.mutate({
                                id: art.id,
                                nextPublished: !art.is_published,
                              })
                            }
                          >
                            {art.is_published ? 'Jadikan Draf' : 'Tayangkan'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          iconLeft={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => openEditArticle(art)}
                        >
                          Ubah
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus artikel ${art.title}`}
                          iconLeft={<Trash2 className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />}
                          onClick={() => setPendingDelete(art)}
                        >
                          Hapus
                        </Button>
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
                  pageSizeOptions={[8, 16, 24]}
                  onPageChange={pagination.setPage}
                  onPageSizeChange={pagination.setPageSize}
                  mobileInfinite={{
                    enabled: true,
                    loadedCount: articles.length,
                    isLoadingMore: articlesQuery.isFetching && pagination.page > 1,
                    onLoadMore: () => pagination.setPage(pagination.page + 1),
                  }}
                />
              </div>
            </div>
          )}
        </Panel>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus artikel panduan ini?"
        description={`Artikel "${pendingDelete?.title ?? ''}" akan dihapus permanen dari /guides.`}
        confirmLabel="Ya, hapus artikel"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete.id)}
      />

      <ConfirmDialog
        open={confirmDiscardOpen}
        tone="danger"
        title="Buang perubahan yang belum disimpan?"
        description="Perubahan pada editor artikel panduan belum disimpan. Tutup panel dan buang perubahan?"
        confirmLabel="Ya, buang perubahan"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          setForm(null);
          setInitialSnapshot('');
          setFormErrors({});
        }}
      />
    </div>
  );
}
