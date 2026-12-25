'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Edit3, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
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
import { toast } from '@/stores/toast.store';
import { PlatformCmsArticleEditor } from './platform-cms-article-editor';
import { EMPTY_CMS_ARTICLE_FORM } from './platform-console.constants';
import type { CmsArticleFormState, PlatformCmsArticleItem } from './platform-console.types';
import { articleToFormState, textToFaqs, textToSections } from './platform-console.utils';

export function PlatformCmsArticlesTab() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CmsArticleFormState | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(6, debouncedSearch);

  const articlesQuery = useQuery({
    queryKey: [
      'platform',
      'cms',
      'articles',
      debouncedSearch,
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
      return apiRequest<PlatformCmsArticleItem[]>(`/platform/cms/articles?${qs.toString()}`);
    },
    retry: false,
  });

  const rawArticles = articlesQuery.data?.data ?? [];
  const articles = useMobileAccumulatedRows(rawArticles, {
    page: pagination.page,
    filterKey: debouncedSearch,
    isMobile,
    isPlaceholderData: articlesQuery.isPlaceholderData,
    getKey: (a) => a.id,
  });
  const meta = pagination.resolveMeta(articlesQuery.data?.meta, rawArticles.length);

  const saveMutation = useMutation({
    mutationFn: (state: CmsArticleFormState) => {
      const payload = {
        slug: state.slug.trim() || undefined,
        title: state.title.trim(),
        summary: state.summary.trim(),
        category: state.category,
        reading_minutes: Math.max(1, Number(state.readingMinutes) || 5),
        target_discover_href: state.targetDiscoverHref.trim() || '/discover',
        target_discover_label: state.targetDiscoverLabel.trim() || 'Cari Mitra Terdekat',
        recommended_business_type: state.recommendedBusinessType,
        keywords: state.keywordsCsv
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        sections: textToSections(state.bodyMarkdown),
        faqs: textToFaqs(state.faqText),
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
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan artikel panduan.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/platform/cms/articles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Artikel panduan berhasil dihapus.');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus artikel panduan.')),
  });

  return (
    <div className="space-y-5">
      {form && (
        <PlatformCmsArticleEditor
          form={form}
          saving={saveMutation.isPending}
          onChange={setForm}
          onCancel={() => setForm(null)}
          onSave={() => saveMutation.mutate(form)}
        />
      )}

      <Panel
        title={`Daftar Artikel Panduan (/guides) (${meta.totalItems})`}
        description="Kelola artikel edukasi SEO & atribusi dokter mitra tanpa perlu deploy ulang kode."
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
              onClick={() => setForm({ ...EMPTY_CMS_ARTICLE_FORM })}
            >
              Tulis Artikel Baru
            </Button>
          </div>
        }
      >
        {articlesQuery.isLoading && articles.length === 0 ? (
          <Skeleton className="h-48 w-full" />
        ) : articlesQuery.isError ? (
          <ErrorState error={articlesQuery.error} onRetry={() => void articlesQuery.refetch()} />
        ) : articles.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title={debouncedSearch.trim() ? 'Artikel tidak ditemukan' : 'Belum ada artikel panduan'}
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian judul, slug, atau kategori.'
                : 'Tambahkan artikel pertama untuk mulai mengisi portal /guides.'
            }
            compact={Boolean(debouncedSearch.trim())}
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {articles.map((art) => (
                <div
                  key={art.id}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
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
                      {art.reading_minutes} menit baca
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {art.is_published && (
                      <Link
                        href={`/guides/${art.slug}`}
                        target="_blank"
                        className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-deep hover:text-ink"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      iconLeft={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => setForm(articleToFormState(art))}
                    >
                      Ubah
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconLeft={<Trash2 className="h-3.5 w-3.5 text-clay-600" />}
                      loading={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(art.id)}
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
    </div>
  );
}
