'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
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
import {
  CMS_ARTICLE_CATEGORY_OPTIONS,
  CMS_ARTICLE_STATUS_FILTERS,
  createEmptyCmsArticleForm,
} from './platform-console.constants';
import type { CmsArticleFormState, PlatformCmsArticleItem } from './platform-console.types';
import { articleToFormState } from './platform-console.utils';
import { cmsArticleFormSchema } from './platform.schemas';

export function PlatformCmsArticlesTab() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<CmsArticleFormState | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PlatformCmsArticleItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

  const debouncedSearch = useDebouncedValue(search, 300);
  const filterKey = `${debouncedSearch}|${categoryFilter}|${statusFilter}`;
  const pagination = useServerPagination(6, filterKey);

  const isDirty = useMemo(
    () => Boolean(form) && JSON.stringify(form) !== initialSnapshot,
    [form, initialSnapshot],
  );
  useUnsavedChangesWarning(isDirty);

  const articlesQuery = useQuery({
    queryKey: [
      'platform',
      'cms',
      'articles',
      debouncedSearch,
      categoryFilter,
      statusFilter,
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
      if (categoryFilter !== 'Semua') qs.set('category', categoryFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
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
      const sections = state.sections.map((s) => {
        const paragraphs = s.paragraphs.map((p) => p.trim()).filter(Boolean);
        const checklist = s.checklist.map((c) => c.trim()).filter(Boolean);
        return {
          heading: s.heading.trim(),
          paragraphs,
          ...(checklist.length > 0 ? { checklist } : {}),
        };
      });
      const faqs = state.faqs.map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      }));

      const payload = {
        slug: state.slug.trim() || undefined,
        title: state.title.trim(),
        summary: state.summary.trim(),
        category: state.category,
        reading_minutes: Math.max(1, Number(state.readingMinutes) || 5),
        cover_image_url: state.coverImageUrl.trim() || null,
        target_discover_href: state.targetDiscoverHref.trim() || '/discover',
        target_discover_label: state.targetDiscoverLabel.trim() || 'Cari Mitra Terdekat',
        recommended_business_type: state.recommendedBusinessType,
        keywords,
        sections,
        faqs,
        author_name: state.authorName.trim() || null,
        author_role: state.authorRole.trim() || null,
        author_org_slug: state.authorOrgSlug.trim() || null,
        author_branch_code: state.authorBranchCode.trim() || null,
        is_published: state.isPublished,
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
    onSuccess: () => {
      toast.success('Artikel panduan berhasil disimpan & otomatis tersinkron ke /guides.');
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
      readingMinutes: form.readingMinutes,
      coverImageUrl: form.coverImageUrl,
      targetDiscoverHref: form.targetDiscoverHref,
      targetDiscoverLabel: form.targetDiscoverLabel,
      sections: form.sections,
      faqs: form.faqs,
    });

    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'sections';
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

  return (
    <div className="space-y-5">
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

      <Panel
        title={`Daftar Artikel Panduan (/guides) (${meta.totalItems})`}
        description="Kelola artikel edukasi SEO, gambar sampul, struktur bagian, FAQ, dan atribusi dokter mitra."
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
                placeholder="Cari judul, slug, kategori…"
                className="pl-9"
              />
            </div>
            <Button
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={openNewArticle}
            >
              Tulis Artikel Baru
            </Button>
          </div>
        }
      >
        {/* Filter Chips Kategori & Status */}
        <div className="mb-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Status:
            </span>
            {CMS_ARTICLE_STATUS_FILTERS.map((st) => (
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
            title={
              debouncedSearch.trim() || categoryFilter !== 'Semua' || statusFilter !== 'all'
                ? 'Artikel tidak ditemukan'
                : 'Belum ada artikel panduan'
            }
            description={
              debouncedSearch.trim() || categoryFilter !== 'Semua' || statusFilter !== 'all'
                ? 'Coba ubah filter status, kategori, atau kata kunci pencarian.'
                : 'Tambahkan artikel pertama untuk mulai mengisi portal /guides.'
            }
            compact
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {articles.map((art) => (
                <div
                  key={art.id}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {art.cover_image_url && (
                      <img
                        src={art.cover_image_url}
                        alt={art.title}
                        className="hidden h-14 w-20 shrink-0 rounded-lg border border-line object-cover sm:block"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={art.is_published ? 'ok' : 'neutral'}>
                          {art.is_published ? 'Tayang' : 'Draf'}
                        </Badge>
                        <Badge tone="forest">{art.category}</Badge>
                        <TapInfoPopover
                          label="URL Artikel Panduan"
                          text={`/guides/${art.slug}`}
                          mono
                          className="text-[11px] text-ink-mute"
                        />
                      </div>
                      <p className="mt-1 break-words text-sm font-semibold text-ink">{art.title}</p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {art.author_name ? `Penulis: ${art.author_name}` : 'Redaksi Pawsnora'} ·{' '}
                        {art.reading_minutes} menit baca · {art.sections.length} bagian
                        {art.faqs.length > 0 ? ` · ${art.faqs.length} FAQ` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {art.is_published && (
                      <Link
                        href={`/guides/${art.slug}`}
                        target="_blank"
                        aria-label={`Buka artikel ${art.title}`}
                        className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-deep hover:text-ink"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={togglingId === art.id}
                      iconLeft={
                        art.is_published ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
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
                    <Button
                      size="sm"
                      variant="secondary"
                      iconLeft={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditArticle(art)}
                    >
                      Ubah
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus artikel ${art.title}`}
                      iconLeft={<Trash2 className="h-3.5 w-3.5 text-clay-600" />}
                      onClick={() => setPendingDelete(art)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[6, 12, 24]}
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
