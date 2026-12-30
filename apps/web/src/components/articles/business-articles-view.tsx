'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Building2,
  Edit3,
  ExternalLink,
  Eye,
  Heart,
  PawPrint,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  BUSINESS_ARTICLE_MODERATION_FILTERS,
  BUSINESS_ARTICLE_MODERATION_META,
  BUSINESS_ARTICLE_SPECIES_LABELS,
  normalizeBusinessModerationStatus,
  normalizeBusinessSpeciesTag,
  resolveBusinessCoverPreviewUrl,
} from './articles.constants';
import type {
  BusinessArticleItem,
  BusinessArticleModerationStatus,
  BusinessArticlesViewProps,
  BusinessArticleWorkspaceMeta,
} from './articles.types';
import { BusinessArticleDrawer } from './business-article-drawer';

export function BusinessArticlesView({
  org,
  user,
  activeBranchId,
}: BusinessArticlesViewProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [moderationFilter, setModerationFilter] = useState<'all' | BusinessArticleModerationStatus>(
    'all',
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<BusinessArticleItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BusinessArticleItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);
  const filterKey = `${org.organization_id}|${debouncedSearch}|${moderationFilter}`;
  const pagination = useServerPagination(8, filterKey);

  const metaQuery = useQuery({
    queryKey: ['org-articles', org.organization_id, 'meta'],
    queryFn: async () =>
      (
        await apiRequest<BusinessArticleWorkspaceMeta>('/articles/meta', {
          organizationId: org.organization_id,
        })
      ).data,
    retry: false,
  });

  const articlesQuery = useQuery({
    queryKey: [
      'org-articles',
      org.organization_id,
      'list',
      debouncedSearch,
      moderationFilter,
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
      if (moderationFilter !== 'all') qs.set('moderation_status', moderationFilter);
      return apiRequest<BusinessArticleItem[]>(`/articles?${qs.toString()}`, {
        organizationId: org.organization_id,
      });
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
  const paginationMeta = pagination.resolveMeta(articlesQuery.data?.meta, rawArticles.length);

  function invalidateCaches() {
    void queryClient.invalidateQueries({ queryKey: ['org-articles', org.organization_id] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/articles/${id}`, {
        method: 'DELETE',
        organizationId: org.organization_id,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Artikel berhasil dihapus.');
      invalidateCaches();
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus artikel.'));
    },
  });

  function openNewDrawer() {
    setEditingArticle(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(art: BusinessArticleItem) {
    setEditingArticle(art);
    setDrawerOpen(true);
  }

  const workspaceMeta = metaQuery.data;
  const hasFilters = Boolean(debouncedSearch.trim() || moderationFilter !== 'all');

  return (
    <div className="space-y-5">
      <BusinessArticleDrawer
        open={drawerOpen}
        editingArticle={editingArticle}
        org={org}
        user={user}
        meta={workspaceMeta}
        activeBranchId={activeBranchId}
        onClose={() => {
          setDrawerOpen(false);
          setEditingArticle(null);
        }}
        onSaved={() => {
          setDrawerOpen(false);
          setEditingArticle(null);
          invalidateCaches();
        }}
      />

      {/* Info Status Publikasi Bisnis */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
            <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-ink">Status Publikasi Artikel Bisnis</p>
              <Badge tone={workspaceMeta?.auto_publish_articles ? 'ok' : 'forest'}>
                {workspaceMeta?.auto_publish_articles
                  ? 'Auto-Publish Aktif'
                  : 'Moderasi Kurasi Pawsnora'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-soft">
              {workspaceMeta?.auto_publish_articles
                ? 'Setiap artikel yang diterbitkan langsung tampil di portal publik /guides dengan kartu profil bisnis & cabang Anda.'
                : 'Artikel yang diajukan akan ditinjau tim kurasi Pawsnora sebelum tayang di portal publik /guides.'}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <Button
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={openNewDrawer}
          >
            Tulis Artikel Baru
          </Button>
        </div>
      </div>

      <Panel
        title={`Daftar Artikel Bisnis (${paginationMeta.totalItems})`}
        description="Kelola artikel edukasi yang ditulis tim Anda untuk membangun kepercayaan pemilik anabul di portal /guides."
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, ringkasan, penulis…"
              className="pl-9"
            />
          </div>
        }
      >
        {/* Filter Chips Status Moderasi */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Status:
          </span>
          {BUSINESS_ARTICLE_MODERATION_FILTERS.map((st) => (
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

        {articlesQuery.isLoading && articles.length === 0 ? (
          <Skeleton className="h-48 w-full" />
        ) : articlesQuery.isError ? (
          <ErrorState error={articlesQuery.error} onRetry={() => void articlesQuery.refetch()} />
        ) : articles.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters ? 'Artikel tidak ditemukan' : 'Belum ada artikel edukasi'}
            description={
              hasFilters
                ? 'Coba ubah filter status atau kata kunci pencarian.'
                : 'Mulai tulis panduan kesehatan, grooming, atau perawatan anabul agar bisnis Anda lebih mudah ditemukan pemilik hewan.'
            }
            action={
              !hasFilters ? (
                <Button
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={openNewDrawer}
                >
                  Tulis Artikel Pertama
                </Button>
              ) : undefined
            }
            compact
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              {articles.map((art) => {
                const modStatus = normalizeBusinessModerationStatus(
                  art.moderation_status,
                  art.is_published,
                );
                const modMeta = BUSINESS_ARTICLE_MODERATION_META[modStatus];
                const speciesTag = normalizeBusinessSpeciesTag(art.species_tag);
                const coverSrc = resolveBusinessCoverPreviewUrl(art.cover_image_url);

                return (
                  <div
                    key={art.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between',
                      modStatus === 'REJECTED'
                        ? 'border-danger-500/35 bg-danger-50/25'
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
                          <Badge tone="neutral">{art.category}</Badge>
                          {speciesTag !== 'ALL' && (
                            <Badge tone="forest">
                              <PawPrint className="mr-1 inline h-3 w-3" aria-hidden="true" />
                              {BUSINESS_ARTICLE_SPECIES_LABELS[speciesTag]}
                            </Badge>
                          )}
                        </div>

                        <p className="mt-1.5 break-words text-sm font-semibold text-ink">
                          {art.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-ink-soft">{art.summary}</p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-mute">
                          <span>
                            Penulis: <strong className="font-medium text-ink-soft">{art.author_name || 'Tim Bisnis'}</strong>
                            {art.author_role ? ` (${art.author_role})` : ''}
                          </span>
                          {art.author_branch_name && (
                            <span className="inline-flex items-center gap-1 text-forest-800">
                              <Building2 className="h-3 w-3" aria-hidden="true" />
                              {art.author_branch_name}
                              {art.author_branch_city ? `, ${art.author_branch_city}` : ''}
                            </span>
                          )}
                          <span>· {art.reading_minutes} menit baca</span>
                          <span>· Diperbarui {formatDateTime(art.updated_at, org.timezone)}</span>
                        </div>

                        {modStatus === 'PUBLISHED' && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-mute">
                            <span className="inline-flex items-center gap-1">
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              {art.views_count} dibaca
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Heart className="h-3 w-3" aria-hidden="true" />
                              {art.likes_count} suka
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Bookmark className="h-3 w-3" aria-hidden="true" />
                              {art.bookmarks_count} disimpan
                            </span>
                          </div>
                        )}

                        {modStatus === 'REJECTED' && art.moderation_note && (
                          <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-danger-500/35 bg-danger-50 px-3 py-2 text-xs text-danger-600">
                            <AlertTriangle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              <strong className="font-semibold">Catatan Revisi Tim Moderasi:</strong>{' '}
                              {art.moderation_note}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                      {modStatus === 'PUBLISHED' && (
                        <Link
                          href={`/guides/${art.slug}`}
                          target="_blank"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-forest-800 transition-colors hover:border-forest-700 hover:bg-forest-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lihat di /guides</span>
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        iconLeft={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => openEditDrawer(art)}
                      >
                        {modStatus === 'REJECTED' ? 'Perbaiki' : 'Ubah'}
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
                currentPage={paginationMeta.currentPage}
                totalPages={paginationMeta.totalPages}
                totalItems={paginationMeta.totalItems}
                pageSize={paginationMeta.pageSize}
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

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus artikel edukasi ini?"
        description={`Artikel "${pendingDelete?.title ?? ''}" akan dihapus permanen${
          pendingDelete?.is_published ? ' dan tidak lagi tampil di portal publik /guides' : ''
        }.`}
        confirmLabel="Ya, hapus artikel"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete.id)}
      />
    </div>
  );
}
