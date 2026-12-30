'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bookmark,
  BookmarkX,
  BookOpen,
  Clock,
  ExternalLink,
  Eye,
  FileEdit,
  Heart,
  ImagePlus,
  Loader2,
  MailCheck,
  PenSquare,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { legacySectionsToHtml, readFileAsDataUrl } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { GuideAuthorAttribution } from './guide-author-attribution';
import {
  getModerationStatusMeta,
  getSpeciesLabel,
  GUIDE_SPECIES_OPTIONS,
  PET_PARENT_ALLOWED_CATEGORIES,
  resolveSafeGuideUrl,
} from './guides.constants';
import {
  type GuideSpeciesTag,
  mapCmsArticleToGuide,
  type PublicCmsArticle,
} from './guides.types';
import type { PortalArticlesTabProps, PortalPetSummaryItem } from './portal.types';

type ArticlesSubTab = 'mine' | 'bookmarks';

function formatPetOptionLabel(pet: PortalPetSummaryItem): string {
  const detail = pet.breed_name?.trim()
    ? `${pet.species_name} ${pet.breed_name.trim()}`
    : pet.species_name;
  return `${pet.name} (${detail})`;
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function PortalArticlesTab({
  enabled,
  emailVerified,
  pets,
}: PortalArticlesTabProps) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<ArticlesSubTab>('mine');

  // Pagination terpisah untuk masing-masing sub-tab
  const myPagination = useServerPagination(8, 'portal-my-articles');
  const bookmarkPagination = useServerPagination(8, 'portal-my-bookmarks');

  // State Drawer Editor Artikel
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<PublicCmsArticle | null>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<string>(PET_PARENT_ALLOWED_CATEGORIES[0] ?? 'Cerita & Pengalaman');
  const [speciesTag, setSpeciesTag] = useState<GuideSpeciesTag>('ALL');
  const [selectedPetPreset, setSelectedPetPreset] = useState('');
  const [authorPetName, setAuthorPetName] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [contentJson, setContentJson] = useState<Record<string, unknown> | null>(null);
  const [contentHtml, setContentHtml] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [pendingAction, setPendingAction] = useState<'DRAFT' | 'SUBMIT' | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  // State ConfirmDialog Hapus Artikel
  const [deleteTarget, setDeleteTarget] = useState<PublicCmsArticle | null>(null);

  const metaQuery = useQuery({
    queryKey: ['portal', 'me', 'articles', 'meta'],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (await apiRequest<{ allowed_categories: string[] }>('/portal/me/articles/meta')).data,
  });

  const allowedCategories = useMemo(() => {
    const fromApi = metaQuery.data?.allowed_categories;
    return fromApi && fromApi.length > 0 ? fromApi : [...PET_PARENT_ALLOWED_CATEGORIES];
  }, [metaQuery.data]);

  const categoryOptions = useMemo(
    () => allowedCategories.map((c) => ({ value: c, label: c })),
    [allowedCategories],
  );

  const petPresetOptions = useMemo(
    () =>
      pets.map((p) => {
        const formatted = formatPetOptionLabel(p);
        return { value: formatted, label: formatted };
      }),
    [pets],
  );

  const myArticlesQuery = useQuery({
    queryKey: ['portal', 'me', 'articles', myPagination.page, myPagination.pageSize],
    enabled: enabled && subTab === 'mine',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(myPagination.page),
        page_size: String(myPagination.pageSize),
      });
      return apiRequest<PublicCmsArticle[]>(`/portal/me/articles?${qs.toString()}`);
    },
  });

  const bookmarksQuery = useQuery({
    queryKey: ['portal', 'me', 'bookmarks', bookmarkPagination.page, bookmarkPagination.pageSize],
    enabled: enabled && subTab === 'bookmarks',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(bookmarkPagination.page),
        page_size: String(bookmarkPagination.pageSize),
      });
      return apiRequest<PublicCmsArticle[]>(`/guides/me/bookmarks?${qs.toString()}`);
    },
  });

  const resetForm = () => {
    setEditingArticle(null);
    setTitle('');
    setSummary('');
    setCategory(allowedCategories[0] ?? 'Cerita & Pengalaman');
    setSpeciesTag('ALL');
    setSelectedPetPreset('');
    setAuthorPetName('');
    setCoverImageUrl(null);
    setContentJson(null);
    setContentHtml('');
    setKeywordsText('');
    setPendingAction(null);
  };

  const openCreateDrawer = () => {
    if (!emailVerified) {
      toast.info('Verifikasi email akun Anda terlebih dahulu sebelum menulis artikel.');
      return;
    }
    resetForm();
    setDrawerOpen(true);
  };

  const openEditDrawer = (art: PublicCmsArticle) => {
    if (!emailVerified) {
      toast.info('Verifikasi email akun Anda terlebih dahulu sebelum mengubah artikel.');
      return;
    }
    setEditingArticle(art);
    setTitle(art.title);
    setSummary(art.summary);
    setCategory(
      allowedCategories.includes(art.category)
        ? art.category
        : (allowedCategories[0] ?? 'Cerita & Pengalaman'),
    );
    const upperSpecies = (art.species_tag ?? 'ALL').toUpperCase() as GuideSpeciesTag;
    setSpeciesTag(
      ['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'].includes(upperSpecies)
        ? upperSpecies
        : 'ALL',
    );
    const petNameVal = art.author_pet_name ?? '';
    setAuthorPetName(petNameVal);
    setSelectedPetPreset(
      petPresetOptions.some((o) => o.value === petNameVal) ? petNameVal : '',
    );
    setCoverImageUrl(art.cover_image_url ?? null);
    setContentJson(art.content_json ?? null);
    setContentHtml(
      art.content_html?.trim() ||
        (Array.isArray(art.sections) && art.sections.length > 0
          ? legacySectionsToHtml(art.sections)
          : ''),
    );
    setKeywordsText(Array.isArray(art.keywords) ? art.keywords.join(', ') : '');
    setPendingAction(null);
    setDrawerOpen(true);
  };

  const handleCoverSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Format gambar sampul harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran gambar sampul maksimal 5 MB.');
      return;
    }
    setUploadingCover(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ url: string }>('/guides/media/upload', {
        method: 'POST',
        body: { data_url: dataUrl, purpose: 'COVER' },
      });
      setCoverImageUrl(res.data.url);
      toast.success('Gambar sampul berhasil diunggah.');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah gambar sampul.'));
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const saveArticleMutation = useMutation({
    mutationFn: async (submitAction: 'DRAFT' | 'SUBMIT') => {
      const cleanKeywords = keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 15);

      const payload = {
        title: title.trim(),
        summary: summary.trim(),
        category,
        species_tag: speciesTag,
        cover_image_url: coverImageUrl || null,
        author_pet_name: authorPetName.trim() || null,
        ...(contentJson ? { content_json: contentJson } : {}),
        content_html: contentHtml,
        keywords: cleanKeywords,
        submit_action: submitAction,
      };

      if (editingArticle) {
        return apiRequest<PublicCmsArticle>(`/portal/me/articles/${editingArticle.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }
      return apiRequest<PublicCmsArticle>('/portal/me/articles', {
        method: 'POST',
        body: payload,
      });
    },
    onMutate: (submitAction) => {
      setPendingAction(submitAction);
    },
    onSuccess: (_res, submitAction) => {
      toast.success(
        submitAction === 'DRAFT'
          ? 'Draf artikel berhasil disimpan.'
          : 'Artikel berhasil diajukan untuk moderasi tim editorial Pawsnora.',
      );
      setDrawerOpen(false);
      resetForm();
      void qc.invalidateQueries({ queryKey: ['portal', 'me', 'articles'] });
      void qc.invalidateQueries({ queryKey: ['public', 'cms-articles-paged'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan artikel.'));
    },
    onSettled: () => {
      setPendingAction(null);
    },
  });

  const handleSubmitArticle = (submitAction: 'DRAFT' | 'SUBMIT') => {
    if (title.trim().length < 5) {
      toast.error('Judul artikel minimal 5 karakter.');
      return;
    }
    if (summary.trim().length < 10) {
      toast.error('Ringkasan artikel minimal 10 karakter.');
      return;
    }
    if (!category) {
      toast.error('Pilih kategori artikel terlebih dahulu.');
      return;
    }
    if (stripHtmlTags(contentHtml).length < 20) {
      toast.error('Isi artikel minimal 20 karakter teks agar bermanfaat bagi pembaca.');
      return;
    }
    saveArticleMutation.mutate(submitAction);
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/portal/me/articles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Artikel berhasil dihapus.');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['portal', 'me', 'articles'] });
      void qc.invalidateQueries({ queryKey: ['public', 'cms-articles-paged'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus artikel.'));
    },
  });

  const removeBookmarkMutation = useMutation({
    mutationFn: (slug: string) =>
      apiRequest<{ bookmarked: boolean }>(`/guides/${encodeURIComponent(slug)}/bookmark`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: () => {
      toast.success('Artikel dihapus dari daftar simpanan Anda.');
      void qc.invalidateQueries({ queryKey: ['portal', 'me', 'bookmarks'] });
      void qc.invalidateQueries({ queryKey: ['public', 'guide-viewer-state'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus artikel dari simpanan.'));
    },
  });

  const myArticles = myArticlesQuery.data?.data ?? [];
  const myMeta = myPagination.resolveMeta(myArticlesQuery.data?.meta, myArticles.length);

  const bookmarkedArticles = bookmarksQuery.data?.data ?? [];
  const bookmarkMeta = bookmarkPagination.resolveMeta(
    bookmarksQuery.data?.meta,
    bookmarkedArticles.length,
  );

  const safeCoverPreview = resolveSafeGuideUrl(coverImageUrl);

  return (
    <div className="space-y-4">
      {/* Header Sub-Tab & Tombol Tulis Artikel */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-line bg-paper/55 p-1">
          <button
            type="button"
            onClick={() => setSubTab('mine')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
              subTab === 'mine'
                ? 'bg-white text-forest-800 shadow-2xs'
                : 'text-ink-soft hover:text-ink',
            )}
          >
            <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Artikel Tulisan Saya</span>
            {myArticlesQuery.data && (
              <span className="rounded-full bg-paper-deep px-1.5 py-0.5 text-[11px] tabular-nums text-ink">
                {myMeta.totalItems}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bookmarks')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
              subTab === 'bookmarks'
                ? 'bg-white text-forest-800 shadow-2xs'
                : 'text-ink-soft hover:text-ink',
            )}
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Artikel Tersimpan</span>
            {bookmarksQuery.data && (
              <span className="rounded-full bg-paper-deep px-1.5 py-0.5 text-[11px] tabular-nums text-ink">
                {bookmarkMeta.totalItems}
              </span>
            )}
          </button>
        </div>

        <Button
          type="button"
          disabled={!emailVerified}
          iconLeft={<PenSquare className="h-4 w-4" />}
          onClick={openCreateDrawer}
        >
          Tulis Artikel Baru
        </Button>
      </div>

      {/* Info Verifikasi Email (bila belum terverifikasi) */}
      {!emailVerified && (
        <Alert tone="info">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <MailCheck className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <span>Verifikasi Email Diperlukan untuk Menulis Artikel</span>
            </p>
            <p className="text-xs leading-relaxed text-ink-soft">
              Akun Anda belum menyelesaikan verifikasi email. Periksa kotak masuk atau folder spam
              Anda untuk menekan tautan verifikasi agar bisa menulis cerita perawatan anabul,
              mengunggah gambar sampul, dan mengajukan moderasi. Anda tetap dapat membaca daftar
              Artikel Tersimpan di sini.
            </p>
          </div>
        </Alert>
      )}

      {/* SUB-TAB 1: ARTIKEL TULISAN SAYA */}
      {subTab === 'mine' && (
        <div className="space-y-4">
          {myArticlesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : myArticlesQuery.isError ? (
            <ErrorState
              error={myArticlesQuery.error}
              onRetry={() => void myArticlesQuery.refetch()}
            />
          ) : myArticles.length === 0 ? (
            <EmptyState
              framed
              icon={<PenSquare className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada artikel yang Anda tulis"
              description="Bagikan pengalaman merawat anabul, tips harian, atau ulasan perawatan yang bermanfaat bagi pemilik hewan lain di Pawsnora."
              action={
                emailVerified ? (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<PenSquare className="h-3.5 w-3.5" />}
                    onClick={openCreateDrawer}
                  >
                    Tulis Artikel Pertama
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {myArticles.map((art) => {
                const statusMeta = getModerationStatusMeta(art.moderation_status);
                const coverThumb = resolveSafeGuideUrl(art.cover_image_url);
                const isPublished = art.moderation_status === 'PUBLISHED' && art.is_published;
                const isRejected = art.moderation_status === 'REJECTED';
                const showSpecies = Boolean(art.species_tag && art.species_tag !== 'ALL');

                return (
                  <article
                    key={art.id}
                    className="rounded-xl border border-line bg-paper/35 p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      {coverThumb && (
                        <img
                          src={coverThumb}
                          alt={art.title}
                          className="h-32 w-full shrink-0 rounded-lg border border-line object-cover sm:h-24 sm:w-36"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          <Badge tone="forest">{art.category}</Badge>
                          {showSpecies && (
                            <Badge tone="neutral">{getSpeciesLabel(art.species_tag)}</Badge>
                          )}
                          {art.author_pet_name && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-amber-50/80 px-2 py-0.5 text-[11px] font-medium text-amber-950">
                              <span aria-hidden="true">🐾</span>
                              <span>{art.author_pet_name}</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="font-display text-lg font-medium leading-snug text-ink">
                            {art.title}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-soft">
                            {art.summary}
                          </p>
                        </div>

                        {isRejected && art.moderation_note && (
                          <div className="flex items-start gap-2 rounded-lg border border-danger-500/30 bg-danger-50 px-3 py-2.5 text-xs text-danger-600">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <div>
                              <p className="font-semibold">Catatan Tim Moderasi (Perlu Revisi):</p>
                              <p className="mt-0.5 leading-relaxed">{art.moderation_note}</p>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-mute">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {art.reading_minutes} menit baca
                            </span>
                            <span>Diperbarui {formatDateTime(art.updated_at)}</span>
                            {isPublished && (
                              <>
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  {art.views_count ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Heart className="h-3.5 w-3.5 text-danger-500/80" aria-hidden="true" />
                                  {art.likes_count ?? 0}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isPublished && (
                              <Link
                                href={`/guides/${art.slug}`}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-forest-200 bg-forest-50 px-2.5 text-xs font-semibold text-forest-800 hover:bg-forest-100"
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Lihat Artikel</span>
                              </Link>
                            )}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={!emailVerified}
                              iconLeft={<FileEdit className="h-3.5 w-3.5" />}
                              onClick={() => openEditDrawer(art)}
                              className="!h-8 !px-2.5 !text-xs"
                            >
                              {isRejected ? 'Revisi' : 'Edit'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                              onClick={() => setDeleteTarget(art)}
                              className="!h-8 !px-2.5 !text-xs text-danger-600 hover:bg-danger-50"
                            >
                              Hapus
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {myMeta.totalItems > myMeta.pageSize && (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  <TablePagination
                    currentPage={myMeta.currentPage}
                    totalPages={myMeta.totalPages}
                    totalItems={myMeta.totalItems}
                    pageSize={myMeta.pageSize}
                    pageSizeOptions={[8, 16]}
                    onPageChange={myPagination.setPage}
                    onPageSizeChange={myPagination.setPageSize}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: ARTIKEL TERSIMPAN (BOOKMARK) */}
      {subTab === 'bookmarks' && (
        <div className="space-y-4">
          {bookmarksQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : bookmarksQuery.isError ? (
            <ErrorState
              error={bookmarksQuery.error}
              onRetry={() => void bookmarksQuery.refetch()}
            />
          ) : bookmarkedArticles.length === 0 ? (
            <EmptyState
              framed
              icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada artikel tersimpan"
              description="Tekan tombol Simpan pada halaman panduan mana pun agar mudah dibaca kembali kapan saja di sini."
              action={
                <Link
                  href="/guides"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-700 px-3.5 text-xs font-semibold text-white hover:bg-forest-800"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Jelajahi Panduan</span>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {bookmarkedArticles.map((raw) => {
                const guide = mapCmsArticleToGuide(raw);
                const coverThumb = resolveSafeGuideUrl(guide.coverImageUrl);
                const showSpecies = Boolean(guide.speciesTag && guide.speciesTag !== 'ALL');

                return (
                  <article
                    key={guide.slug}
                    className="rounded-xl border border-line bg-paper/35 p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      {coverThumb && (
                        <Link
                          href={`/guides/${guide.slug}`}
                          className="block h-32 w-full shrink-0 overflow-hidden rounded-lg border border-line sm:h-24 sm:w-36"
                        >
                          <img
                            src={coverThumb}
                            alt={guide.title}
                            className="h-full w-full object-cover"
                          />
                        </Link>
                      )}

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                            {guide.category}
                          </Badge>
                          {showSpecies && (
                            <Badge tone="neutral">{getSpeciesLabel(guide.speciesTag)}</Badge>
                          )}
                        </div>

                        <div>
                          <h3 className="font-display text-lg font-medium leading-snug text-ink">
                            <Link
                              href={`/guides/${guide.slug}`}
                              className="hover:text-forest-700 hover:underline"
                            >
                              {guide.title}
                            </Link>
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-soft">
                            {guide.summary}
                          </p>
                        </div>

                        <GuideAuthorAttribution guide={guide} compact />

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                          <div className="flex items-center gap-3 text-[11px] text-ink-mute">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {guide.readingMinutes} mnt
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Heart className="h-3.5 w-3.5 text-danger-500/80" aria-hidden="true" />
                              {guide.likesCount ?? 0}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/guides/${guide.slug}`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-forest-700 px-3 text-xs font-semibold text-white hover:bg-forest-800"
                            >
                              <span>Baca Panduan</span>
                            </Link>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={removeBookmarkMutation.isPending}
                              iconLeft={<BookmarkX className="h-3.5 w-3.5" />}
                              onClick={() => removeBookmarkMutation.mutate(guide.slug)}
                              className="!h-8 !px-2.5 !text-xs text-ink-soft hover:text-danger-600"
                            >
                              Hapus Simpan
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {bookmarkMeta.totalItems > bookmarkMeta.pageSize && (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  <TablePagination
                    currentPage={bookmarkMeta.currentPage}
                    totalPages={bookmarkMeta.totalPages}
                    totalItems={bookmarkMeta.totalItems}
                    pageSize={bookmarkMeta.pageSize}
                    pageSizeOptions={[8, 16]}
                    onPageChange={bookmarkPagination.setPage}
                    onPageSizeChange={bookmarkPagination.setPageSize}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* DRAWER FIXED-FOOTER TULIS / EDIT ARTIKEL */}
      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saveArticleMutation.isPending) setDrawerOpen(false);
        }}
        title={editingArticle ? 'Edit Artikel Saya' : 'Tulis Artikel Baru'}
        description="Bagikan cerita, tips harian, atau pengalaman perawatan anabul Anda. Artikel akan ditinjau tim Pawsnora sebelum terbit."
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saveArticleMutation.isPending}
              onClick={() => setDrawerOpen(false)}
            >
              Batal
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={saveArticleMutation.isPending || uploadingCover}
                loading={saveArticleMutation.isPending && pendingAction === 'DRAFT'}
                loadingText="Menyimpan…"
                iconLeft={<Save className="h-4 w-4" />}
                onClick={() => handleSubmitArticle('DRAFT')}
              >
                Simpan Draf
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={saveArticleMutation.isPending || uploadingCover}
                loading={saveArticleMutation.isPending && pendingAction === 'SUBMIT'}
                loadingText="Mengajukan…"
                iconLeft={<Send className="h-4 w-4" />}
                onClick={() => handleSubmitArticle('SUBMIT')}
              >
                Ajukan Moderasi
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {editingArticle?.moderation_status === 'REJECTED' && editingArticle.moderation_note && (
            <Alert tone="danger">
              <div>
                <p className="font-semibold">Catatan Perbaikan dari Tim Moderasi</p>
                <p className="mt-0.5 text-xs leading-relaxed">{editingArticle.moderation_note}</p>
              </div>
            </Alert>
          )}

          {editingArticle?.moderation_status === 'PUBLISHED' && (
            <Alert tone="info">
              <p className="text-xs leading-relaxed">
                Artikel ini sudah terbit. Menyimpan perubahan akan memasukkannya kembali ke antrean{' '}
                <strong>Menunggu Moderasi</strong> sebelum tayang kembali di halaman Panduan.
              </p>
            </Alert>
          )}

          <Field
            label="Judul Artikel"
            htmlFor="portal-article-title"
            required
            hint={`${title.length}/200 karakter — buat judul yang jelas dan menarik untuk pemilik anabul lain.`}
          >
            <Input
              id="portal-article-title"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pengalaman Menitipkan Kucing Persia di Pet Hotel Selama 5 Hari"
            />
          </Field>

          <Field
            label="Ringkasan Singkat"
            htmlFor="portal-article-summary"
            required
            hint={`${summary.length}/600 karakter — tampil sebagai cuplikan pada daftar panduan.`}
          >
            <Textarea
              id="portal-article-summary"
              rows={3}
              maxLength={600}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Tuliskan inti cerita atau manfaat utama panduan Anda dalam 1–2 kalimat…"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Kategori"
              htmlFor="portal-article-category"
              required
              hint="Kategori medis & darurat khusus dokter hewan dan mitra klinik."
            >
              <Select
                id="portal-article-category"
                value={category}
                options={categoryOptions}
                onChange={(e) => setCategory(e.target.value)}
              />
            </Field>

            <Field
              label="Jenis Hewan / Spesies"
              htmlFor="portal-article-species"
              hint="Membantu pembaca memfilter panduan sesuai hewan peliharaannya."
            >
              <Select
                id="portal-article-species"
                value={speciesTag}
                options={GUIDE_SPECIES_OPTIONS}
                onChange={(e) => setSpeciesTag(e.target.value as GuideSpeciesTag)}
              />
            </Field>
          </div>

          {/* Pemilih Anabul Opsional */}
          <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
            <p className="text-xs font-semibold text-amber-950">
              🐾 Tampilkan Chip Anabul Anda (Opsional)
            </p>
            {petPresetOptions.length > 0 && (
              <Field
                label="Pilih dari Anabul Terdaftar di Portal"
                htmlFor="portal-article-pet-preset"
              >
                <Select
                  id="portal-article-pet-preset"
                  value={selectedPetPreset}
                  placeholder="Pilih anabul terdaftar…"
                  options={petPresetOptions}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSelectedPetPreset(nextVal);
                    if (nextVal) setAuthorPetName(nextVal);
                  }}
                />
              </Field>
            )}
            <Field
              label="Label Anabul pada Atribusi Penulis"
              htmlFor="portal-article-pet-name"
              hint="Akan tampil sebagai lencana hangat di samping nama Anda (maks 120 karakter)."
            >
              <Input
                id="portal-article-pet-name"
                maxLength={120}
                value={authorPetName}
                onChange={(e) => setAuthorPetName(e.target.value)}
                placeholder="Contoh: Milo · Kucing Persia"
              />
            </Field>
          </div>

          {/* Unggah Gambar Sampul */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-medium text-ink">
                Gambar Sampul Artikel (Opsional)
              </label>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleCoverSelected(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploadingCover}
                iconLeft={
                  uploadingCover ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => coverInputRef.current?.click()}
              >
                {uploadingCover
                  ? 'Mengunggah…'
                  : safeCoverPreview
                    ? 'Ganti Gambar Sampul'
                    : 'Unggah Gambar Sampul'}
              </Button>
            </div>
            <p className="text-xs text-ink-mute">
              Format JPG, PNG, atau WebP maksimal 5 MB. Rasio lanskap 16:9 disarankan.
            </p>
            {safeCoverPreview && (
              <div className="relative overflow-hidden rounded-xl border border-line bg-paper/50">
                <img
                  src={safeCoverPreview}
                  alt="Pratinjau sampul artikel"
                  className="max-h-52 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setCoverImageUrl(null)}
                  aria-label="Hapus gambar sampul"
                  className="absolute right-2.5 top-2.5 inline-flex h-8 items-center gap-1 rounded-lg bg-ink/80 px-2.5 text-xs font-medium text-white backdrop-blur-xs hover:bg-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hapus Sampul</span>
                </button>
              </div>
            )}
          </div>

          {/* Editor Rich Text */}
          <Field
            label="Isi Artikel"
            required
            hint="Gunakan subjudul, daftar poin, checklist, atau sisipkan foto agar mudah dibaca."
          >
            <RichTextEditor
              key={editingArticle ? editingArticle.id : 'create-new-article'}
              valueJson={contentJson}
              valueHtml={contentHtml}
              uploadEndpoint="/guides/media/upload"
              placeholder="Ceritakan pengalaman atau tips perawatan anabul Anda secara lengkap di sini…"
              onChange={({ json, html }) => {
                setContentJson(json);
                setContentHtml(html);
              }}
            />
          </Field>

          <Field
            label="Kata Kunci / Tag Pencarian (Opsional)"
            htmlFor="portal-article-keywords"
            hint="Pisahkan dengan koma, maksimal 15 kata kunci."
          >
            <Input
              id="portal-article-keywords"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              placeholder="Contoh: kucing persia, tips grooming, pet hotel"
            />
          </Field>
        </div>
      </Drawer>

      {/* DIALOG KONFIRMASI HAPUS ARTIKEL */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Artikel Ini?"
        description={
          deleteTarget
            ? `Artikel "${deleteTarget.title}" akan dihapus permanen dan tidak dapat dikembalikan.`
            : ''
        }
        confirmLabel="Ya, Hapus Artikel"
        cancelLabel="Batal"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
