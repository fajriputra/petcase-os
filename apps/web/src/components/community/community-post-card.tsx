'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PawPrint,
  Pencil,
  Pin,
  Repeat2,
  Share2,
  ShieldAlert,
  Stethoscope,
  Store,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatRelativeTime, initials } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import {
  COMMUNITY_CASE_STATUS_MAP,
  COMMUNITY_CATEGORY_MAP,
  COMMUNITY_REACTION_LIST,
  COMMUNITY_REACTION_MAP,
} from './community.constants';
import type {
  CommunityBookmarkToggleResponse,
  CommunityCaseStatus,
  CommunityPollView,
  CommunityPostView,
  CommunityReactionToggleResponse,
  CommunityReactionType,
} from './community.types';
import {
  buildCommunityPostAbsoluteUrl,
  buildWhatsAppPostShareUrl,
  formatDurationSeconds,
  formatRemainingPollTime,
} from './community.utils';
import { CommunityRichText } from './community-rich-text';

export interface CommunityPostCardProps {
  post: CommunityPostView;
  isAuthenticated: boolean;
  /** True bila ditampilkan di `/community/post/[id]` (klik komentar menggulir ke bawah). */
  isDetailView?: boolean;
  onHashtagClick?: (tag: string) => void;
  onOpenComments?: (post: CommunityPostView) => void;
  onOpenRepost?: (post: CommunityPostView) => void;
  onOpenEdit?: (post: CommunityPostView) => void;
  onOpenReport?: (post: CommunityPostView) => void;
  onOpenPetCard?: (post: CommunityPostView) => void;
  onDeleted?: (postId: string) => void;
}

/**
 * Kartu postingan Komunitas Pawsnora — ramah hewan, kaya fitur (5 reaksi, polling live,
 * blur medis interaktif, kartu Hewan Hilang/Adopsi 1-klik, lightbox foto + video <30s, repost).
 */
export function CommunityPostCard({
  post,
  isAuthenticated,
  isDetailView = false,
  onHashtagClick,
  onOpenComments,
  onOpenRepost,
  onOpenEdit,
  onOpenReport,
  onOpenPetCard,
  onDeleted,
}: CommunityPostCardProps) {
  const qc = useQueryClient();

  // Optimistic / live local overrides synced from mutations
  const [reactionState, setReactionState] = useState<{
    viewerReaction: CommunityReactionType | null;
    count: number;
    breakdown: Record<CommunityReactionType, number>;
  } | null>(null);
  const [bookmarkState, setBookmarkState] = useState<{
    bookmarked: boolean;
    count: number;
  } | null>(null);
  const [pollOverride, setPollOverride] = useState<CommunityPollView | null>(null);
  const [caseStatusOverride, setCaseStatusOverride] = useState<CommunityCaseStatus | null>(null);
  const [pinnedOverride, setPinnedOverride] = useState<boolean | null>(null);

  const [medicalRevealed, setMedicalRevealed] = useState(false);
  const [reactionPopoverOpen, setReactionPopoverOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Sinkronisasi / reset state override lokal saat post berganti atau server refetch selesai
  useEffect(() => {
    setReactionState(null);
    setBookmarkState(null);
    setPollOverride(null);
    setCaseStatusOverride(null);
    setPinnedOverride(null);
    setMedicalRevealed(false);
    setLightboxIndex(null);
  }, [post.id]);

  useEffect(() => {
    setReactionState(null);
  }, [post.viewer_reaction, post.reactions_count]);

  useEffect(() => {
    setBookmarkState(null);
  }, [post.viewer_bookmarked, post.bookmarks_count]);

  useEffect(() => {
    setPollOverride(null);
  }, [post.poll?.total_votes, post.poll?.viewer_voted_option_id, post.poll?.is_expired]);

  useEffect(() => {
    setCaseStatusOverride(null);
  }, [post.case_status]);

  useEffect(() => {
    setPinnedOverride(null);
  }, [post.is_pinned]);

  const activeViewerReaction = reactionState ? reactionState.viewerReaction : post.viewer_reaction;
  const activeReactionsCount = reactionState ? reactionState.count : post.reactions_count;
  const activeBreakdown = reactionState ? reactionState.breakdown : post.reaction_breakdown;
  const activeBookmarked = bookmarkState ? bookmarkState.bookmarked : post.viewer_bookmarked;
  const activeBookmarksCount = bookmarkState ? bookmarkState.count : post.bookmarks_count;
  const activePoll = pollOverride ?? post.poll;
  const activeCaseStatus = caseStatusOverride ?? post.case_status;
  const activePinned = pinnedOverride ?? post.is_pinned;

  const categoryMeta = COMMUNITY_CATEGORY_MAP[post.category];
  const avatarSrc = resolveApiMediaUrl(post.author_avatar_url);
  const imageItems = post.media.filter(
    (m) => m.media_type === 'IMAGE' && Boolean(resolveApiMediaUrl(m.url)),
  );
  const activeLightboxItem = lightboxIndex !== null ? imageItems[lightboxIndex] : null;
  const activeLightboxSrc = activeLightboxItem ? resolveApiMediaUrl(activeLightboxItem.url) : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowLeft' && imageItems.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + imageItems.length) % imageItems.length,
        );
      } else if (e.key === 'ArrowRight' && imageItems.length > 1) {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % imageItems.length));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIndex, imageItems.length]);

  const invalidateCommunity = () => {
    void qc.invalidateQueries({ queryKey: ['public', 'community'] });
  };

  const reactMutation = useMutation({
    mutationFn: (reactionType: CommunityReactionType) =>
      apiRequest<CommunityReactionToggleResponse>(`/community/posts/${post.id}/react`, {
        method: 'POST',
        body: { reaction_type: reactionType },
      }),
    onSuccess: (res) => {
      setReactionState({
        viewerReaction: res.data.viewer_reaction,
        count: res.data.reactions_count,
        breakdown: res.data.reaction_breakdown,
      });
      setReactionPopoverOpen(false);
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Masuk terlebih dahulu untuk memberi reaksi.'));
    },
  });

  const voteMutation = useMutation({
    mutationFn: (optionId: string) =>
      apiRequest<CommunityPollView>(`/community/posts/${post.id}/vote`, {
        method: 'POST',
        body: { option_id: optionId },
      }),
    onSuccess: (res) => {
      if (res.data) setPollOverride(res.data);
      toast.success('Suara Anda telah dicatat!');
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim suara polling.'));
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: () =>
      apiRequest<CommunityBookmarkToggleResponse>(`/community/posts/${post.id}/bookmark`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setBookmarkState({
        bookmarked: res.data.bookmarked,
        count: res.data.bookmarks_count,
      });
      toast.success(
        res.data.bookmarked ? 'Disimpan ke daftar Tersimpan.' : 'Dihapus dari Tersimpan.',
      );
      invalidateCommunity();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Masuk terlebih dahulu untuk menyimpan postingan.'));
    },
  });

  const caseStatusMutation = useMutation({
    mutationFn: (nextStatus: CommunityCaseStatus) =>
      apiRequest<CommunityPostView>(`/community/posts/${post.id}`, {
        method: 'PATCH',
        body: { case_status: nextStatus },
      }),
    onSuccess: (res) => {
      setCaseStatusOverride(res.data.case_status);
      toast.success('Status kasus berhasil diperbarui!');
      invalidateCommunity();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui status kasus.'));
    },
  });

  const pinMutation = useMutation({
    mutationFn: (nextPin: boolean) =>
      apiRequest<CommunityPostView>(`/community/posts/${post.id}`, {
        method: 'PATCH',
        body: { is_pinned: nextPin },
      }),
    onSuccess: (res) => {
      setPinnedOverride(res.data.is_pinned);
      setMenuOpen(false);
      toast.success(
        res.data.is_pinned
          ? 'Postingan disematkan di puncak profil Anda.'
          : 'Sematan postingan dilepas.',
      );
      invalidateCommunity();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengubah sematan postingan.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/community/posts/${post.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDeleteOpen(false);
      toast.success('Postingan berhasil dihapus.');
      invalidateCommunity();
      onDeleted?.(post.id);
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus postingan.'));
    },
  });

  const blockMutation = useMutation({
    mutationFn: () => apiRequest(`/community/block/${post.author_user_id}`, { method: 'POST' }),
    onSuccess: () => {
      setConfirmBlockOpen(false);
      toast.success(`@${post.author_handle} telah diblokir dari linimasa Anda.`);
      invalidateCommunity();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memblokir pengguna.'));
    },
  });

  const handleCopyLink = async () => {
    const url = buildCommunityPostAbsoluteUrl(post.id);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Tautan postingan disalin ke papan klip.');
    } catch {
      toast.info(url);
    }
    setShareOpen(false);
    setMenuOpen(false);
  };

  const handleRequireAuth = (actionLabel: string): boolean => {
    if (isAuthenticated) return true;
    toast.info(`Masuk terlebih dahulu untuk ${actionLabel}.`);
    return false;
  };

  const activeReactionSummary = COMMUNITY_REACTION_LIST.filter(
    (r) => (activeBreakdown[r.type] ?? 0) > 0,
  );
  const currentReactionMeta = activeViewerReaction
    ? COMMUNITY_REACTION_MAP[activeViewerReaction]
    : null;

  const caseMeta = activeCaseStatus ? COMMUNITY_CASE_STATUS_MAP[activeCaseStatus] : null;
  const shouldBlurMedia = post.is_sensitive_medical && !medicalRevealed;

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-xs transition-shadow hover:shadow-sm">
      {/* Strip Disematkan */}
      {activePinned && (
        <div className="flex items-center gap-1.5 border-b border-amber-200/70 bg-amber-50/70 px-4 py-1.5 text-[11px] font-semibold text-amber-900">
          <Pin className="h-3 w-3" aria-hidden="true" />
          <span>Postingan Disematkan</span>
        </div>
      )}

      <div className="p-4 sm:p-5">
        {/* Header Kartu */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <Link
              href={`/community/u/${encodeURIComponent(post.author_handle)}`}
              className="touch-press shrink-0"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={post.author_name}
                  className="h-11 w-11 rounded-full border border-line object-cover"
                />
              ) : (
                <div
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold shadow-2xs',
                    post.is_verified_business
                      ? 'bg-sky-100 text-sky-800 ring-1 ring-sky-200'
                      : post.is_verified_vet
                        ? 'bg-forest-700 text-white'
                        : 'bg-forest-50 text-forest-800 ring-1 ring-forest-200/80',
                  )}
                >
                  {initials(post.author_name) || 'PA'}
                </div>
              )}
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={`/community/u/${encodeURIComponent(post.author_handle)}`}
                  className="truncate text-sm font-semibold text-ink hover:text-forest-700 hover:underline"
                >
                  {post.author_name}
                </Link>

                {post.is_verified_vet && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2 py-0.5 text-[10px] font-semibold text-forest-800 ring-1 ring-inset ring-forest-200">
                    <Stethoscope className="h-3 w-3" aria-hidden="true" />
                    <span>Dokter Hewan</span>
                  </span>
                )}

                {post.is_verified_business &&
                  (post.author_store_href ? (
                    <Link
                      href={post.author_store_href}
                      className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200 transition-colors hover:bg-sky-100"
                      title="Kunjungi halaman cabang resmi"
                    >
                      <BadgeCheck className="h-3 w-3 text-sky-600" aria-hidden="true" />
                      <span>Mitra Resmi</span>
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200">
                      <BadgeCheck className="h-3 w-3 text-sky-600" aria-hidden="true" />
                      <span>Mitra Resmi</span>
                    </span>
                  ))}
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-mute">
                <Link
                  href={`/community/u/${encodeURIComponent(post.author_handle)}`}
                  className="hover:text-forest-700 hover:underline"
                >
                  @{post.author_handle}
                </Link>
                <span aria-hidden="true">·</span>
                <Link
                  href={`/community/post/${post.id}`}
                  className="hover:text-ink hover:underline"
                >
                  {formatRelativeTime(post.created_at)}
                </Link>
                {post.author_role && !post.is_verified_business && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{post.author_role}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={cn(
                'hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex',
                categoryMeta.pillClass,
              )}
            >
              <span>{categoryMeta.emoji}</span>
              <span>{categoryMeta.shortLabel}</span>
            </span>

            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Menu opsi postingan"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-52 p-1.5">
                {post.viewer_is_author && (
                  <>
                    <button
                      type="button"
                      disabled={pinMutation.isPending}
                      onClick={() => pinMutation.mutate(!activePinned)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-paper"
                    >
                      <Pin className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      <span>{activePinned ? 'Lepas Sematan' : 'Sematkan di Profil'}</span>
                    </button>
                    {onOpenEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenEdit(post);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-paper"
                      >
                        <Pencil className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                        <span>Edit Postingan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDeleteOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-600 hover:bg-danger-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Hapus Postingan</span>
                    </button>
                    <div className="my-1 border-t border-line" />
                  </>
                )}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-paper"
                >
                  <Copy className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                  <span>Salin Tautan</span>
                </button>

                {!post.viewer_is_author && isAuthenticated && (
                  <>
                    {onOpenReport && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenReport(post);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-600 hover:bg-danger-50"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Laporkan Postingan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmBlockOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-600 hover:bg-danger-50"
                    >
                      <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Blokir @{post.author_handle}</span>
                    </button>
                  </>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </header>

        {/* Chip Kategori (mobile) + Chip Anabul + Lokasi Kota + Cabang */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:hidden',
              categoryMeta.pillClass,
            )}
          >
            <span>{categoryMeta.emoji}</span>
            <span>{categoryMeta.shortLabel}</span>
          </span>

          {post.pet_tag && (
            <button
              type="button"
              onClick={() => onOpenPetCard?.(post)}
              className="touch-press inline-flex items-center gap-1.5 rounded-full border border-forest-200 bg-forest-50/75 px-2.5 py-0.5 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-100"
            >
              <PawPrint className="h-3 w-3 shrink-0 text-forest-700" aria-hidden="true" />
              <span>
                {post.pet_tag.name} · {post.pet_tag.species}
                {post.pet_tag.breed ? ` ${post.pet_tag.breed}` : ''}
              </span>
            </button>
          )}

          {post.city_label && (
            <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink-soft ring-1 ring-inset ring-line">
              <MapPin className="h-3 w-3 text-clay-600" aria-hidden="true" />
              <span>{post.city_label}</span>
            </span>
          )}

          {post.tagged_branch_name &&
            (post.tagged_branch_href ? (
              <Link
                href={post.tagged_branch_href}
                className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200 hover:bg-sky-100"
              >
                <Store className="h-3 w-3" aria-hidden="true" />
                <span>{post.tagged_branch_name}</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
                <Store className="h-3 w-3" aria-hidden="true" />
                <span>{post.tagged_branch_name}</span>
              </span>
            ))}
        </div>

        {/* Kartu Terstruktur: HEWAN_HILANG atau ADOPSI */}
        {(post.category === 'HEWAN_HILANG' || post.category === 'ADOPSI') && caseMeta && (
          <div className={cn('mt-3.5 rounded-xl border p-3.5', caseMeta.panelClass)}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide',
                  caseMeta.badgeClass,
                )}
              >
                {activeCaseStatus === 'SUDAH_KETEMU' || activeCaseStatus === 'SUDAH_DIADOPSI' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{caseMeta.label}</span>
              </span>

              {post.viewer_is_author && (
                <button
                  type="button"
                  disabled={caseStatusMutation.isPending}
                  onClick={() => caseStatusMutation.mutate(caseMeta.nextStatus)}
                  className="touch-press inline-flex items-center gap-1 rounded-lg border border-line-strong bg-white px-2.5 py-1 text-[11px] font-semibold text-ink shadow-2xs transition-colors hover:bg-paper-deep disabled:opacity-50"
                >
                  <span>{caseMeta.toggleLabel}</span>
                </button>
              )}
            </div>

            {post.structured_meta && post.category === 'HEWAN_HILANG' && (
              <dl className="mt-2.5 grid gap-1.5 text-xs sm:grid-cols-2">
                {post.structured_meta.last_seen_area && (
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-ink-mute">
                      Lokasi Terakhir
                    </dt>
                    <dd className="font-medium text-ink">{post.structured_meta.last_seen_area}</dd>
                  </div>
                )}
                {post.structured_meta.last_seen_date && (
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-ink-mute">Tanggal</dt>
                    <dd className="font-medium text-ink">{post.structured_meta.last_seen_date}</dd>
                  </div>
                )}
                {post.structured_meta.pet_traits && (
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-semibold uppercase text-ink-mute">
                      Ciri-Ciri Khusus
                    </dt>
                    <dd className="text-ink-soft">{post.structured_meta.pet_traits}</dd>
                  </div>
                )}
                {post.structured_meta.contact_note && (
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-semibold uppercase text-ink-mute">
                      Kontak Penemu
                    </dt>
                    <dd className="font-medium text-forest-800">
                      {post.structured_meta.contact_note}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {post.structured_meta && post.category === 'ADOPSI' && (
              <div className="mt-2.5 space-y-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  {post.structured_meta.adoption_age && (
                    <span className="rounded-lg bg-white/90 px-2.5 py-1 font-medium text-ink ring-1 ring-line">
                      Usia: <strong>{post.structured_meta.adoption_age}</strong>
                    </span>
                  )}
                  {post.structured_meta.adoption_gender && (
                    <span className="rounded-lg bg-white/90 px-2.5 py-1 font-medium text-ink ring-1 ring-line">
                      Kelamin: <strong>{post.structured_meta.adoption_gender}</strong>
                    </span>
                  )}
                  {post.structured_meta.adoption_sterilized !== null &&
                    post.structured_meta.adoption_sterilized !== undefined && (
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 font-medium text-ink ring-1 ring-line">
                        Steril:{' '}
                        <strong>
                          {post.structured_meta.adoption_sterilized ? 'Sudah ✓' : 'Belum'}
                        </strong>
                      </span>
                    )}
                  {post.structured_meta.adoption_vaccinated !== null &&
                    post.structured_meta.adoption_vaccinated !== undefined && (
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 font-medium text-ink ring-1 ring-line">
                        Vaksin:{' '}
                        <strong>
                          {post.structured_meta.adoption_vaccinated ? 'Sudah ✓' : 'Belum'}
                        </strong>
                      </span>
                    )}
                </div>
                {post.structured_meta.contact_note && (
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-ink-mute">
                      Kontak Calon Adopter
                    </p>
                    <p className="font-medium text-forest-800">
                      {post.structured_meta.contact_note}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Caption dengan auto-link #hashtag & @mention */}
        {post.content && (
          <div className="mt-3">
            <CommunityRichText text={post.content} onHashtagClick={onHashtagClick} />
          </div>
        )}

        {/* Media Grid (Foto + Video Pendek) + Overlay Blur Medis */}
        {post.media.length > 0 && (
          <div className="relative mt-3.5 overflow-hidden rounded-2xl border border-line bg-paper-deep/50">
            <div
              className={cn(
                'grid gap-1 transition-all duration-300',
                post.media.length === 1
                  ? 'grid-cols-1'
                  : post.media.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3',
                shouldBlurMedia && 'pointer-events-none select-none blur-2xl scale-105',
              )}
            >
              {post.media.map((m) => {
                const mediaSrc = resolveApiMediaUrl(m.url);
                if (!mediaSrc) return null;
                if (m.media_type === 'VIDEO') {
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        'relative bg-ink',
                        post.media.length > 1 ? 'col-span-2 sm:col-span-3' : '',
                      )}
                    >
                      <video
                        src={mediaSrc}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-h-[440px] w-full object-contain"
                      />
                      {m.duration_seconds && (
                        <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-ink/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                          {formatDurationSeconds(m.duration_seconds)}
                        </span>
                      )}
                    </div>
                  );
                }

                const imgIdx = imageItems.findIndex((item) => item.id === m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLightboxIndex(imgIdx >= 0 ? imgIdx : 0)}
                    className={cn(
                      'group relative block overflow-hidden bg-paper-deep text-left focus-visible:outline-none',
                      post.media.length === 1 ? 'max-h-[460px]' : 'aspect-square',
                    )}
                  >
                    <img
                      src={mediaSrc}
                      alt={m.alt_text ?? `Foto dari ${post.author_name}`}
                      loading="lazy"
                      className={cn(
                        'h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]',
                        post.media.length === 1 && 'max-h-[460px]',
                      )}
                    />
                  </button>
                );
              })}
            </div>

            {/* Overlay Sensor Medis */}
            {shouldBlurMedia && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-ink/55 p-6 text-center text-white backdrop-blur-md">
                <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">Konten Medis Sensitif</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/85">
                  Foto atau video ini ditandai penulis karena menampilkan kondisi klinis atau luka
                  hewan.
                </p>
                <button
                  type="button"
                  onClick={() => setMedicalRevealed(true)}
                  className="touch-press mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-ink shadow-md transition-colors hover:bg-paper"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tampilkan Foto/Video Medis</span>
                </button>
              </div>
            )}

            {post.is_sensitive_medical && medicalRevealed && (
              <button
                type="button"
                onClick={() => setMedicalRevealed(false)}
                className="absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-ink/75 px-3 py-1 text-[11px] font-medium text-white hover:bg-ink"
              >
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                <span>Sembunyikan lagi</span>
              </button>
            )}
          </div>
        )}

        {/* Kartu Polling Interaktif */}
        {activePoll && (
          <div className="mt-3.5 rounded-2xl border border-line bg-paper/45 p-4">
            <p className="text-sm font-semibold text-ink">{activePoll.question}</p>
            <div className="mt-3 space-y-2">
              {activePoll.options.map((opt) => {
                const isVoted = activePoll.viewer_voted_option_id === opt.id;
                const showResults = Boolean(
                  activePoll.viewer_voted_option_id || activePoll.is_expired,
                );
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={activePoll.is_expired || voteMutation.isPending}
                    onClick={() => {
                      if (!handleRequireAuth('memberikan suara polling')) return;
                      voteMutation.mutate(opt.id);
                    }}
                    className={cn(
                      'relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all disabled:cursor-default',
                      isVoted
                        ? 'border-forest-600 bg-white text-forest-900 ring-1 ring-forest-600/20'
                        : 'border-line bg-white text-ink hover:border-forest-400',
                    )}
                  >
                    {showResults && (
                      <div
                        style={{ width: `${opt.percentage}%` }}
                        className={cn(
                          'pointer-events-none absolute inset-y-0 left-0 transition-all duration-500',
                          isVoted ? 'bg-forest-100/90' : 'bg-paper-deep/90',
                        )}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5 font-semibold">
                      {isVoted && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {showResults && (
                      <span className="relative z-10 shrink-0 tabular-nums text-[11px] font-semibold text-ink-soft">
                        {opt.percentage}% ({opt.votes_count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-ink-mute">
              {activePoll.total_votes} suara ·{' '}
              {formatRemainingPollTime(activePoll.ends_at, activePoll.is_expired)}
            </p>
          </div>
        )}

        {/* Kartu Kutipan Repost */}
        {post.repost_of && (
          <Link
            href={`/community/post/${post.repost_of.id}`}
            className="mt-3.5 block rounded-2xl border border-line bg-paper/50 p-3.5 transition-colors hover:border-forest-300 hover:bg-paper"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Repeat2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span className="font-semibold text-ink">{post.repost_of.author_name}</span>
              <span className="text-ink-mute">@{post.repost_of.author_handle}</span>
              <span className="text-ink-mute">· {formatRelativeTime(post.repost_of.created_at)}</span>
            </div>
            {post.repost_of.content && (
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-soft">
                {post.repost_of.content}
              </p>
            )}
            {post.repost_of.media.length > 0 && (
              <div className="mt-2 flex gap-2">
                {post.repost_of.media.slice(0, 2).map((m) => {
                  const src = resolveApiMediaUrl(m.url);
                  if (!src) return null;
                  return m.media_type === 'IMAGE' ? (
                    <img
                      key={m.id}
                      src={src}
                      alt="Media kutipan"
                      className="h-20 w-24 rounded-lg border border-line object-cover"
                    />
                  ) : (
                    <span
                      key={m.id}
                      className="inline-flex items-center rounded-lg bg-ink/85 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      🎥 Video pendek
                    </span>
                  );
                })}
              </div>
            )}
          </Link>
        )}

        {/* Ringkasan Reaksi Aktif */}
        {activeReactionSummary.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            {activeReactionSummary.map((r) => (
              <button
                key={r.type}
                type="button"
                disabled={reactMutation.isPending}
                onClick={() => {
                  if (!handleRequireAuth('memberikan reaksi')) return;
                  reactMutation.mutate(r.type);
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors',
                  activeViewerReaction === r.type
                    ? r.activeClass
                    : 'border-line bg-paper/70 text-ink-soft hover:bg-paper-deep',
                )}
                title={r.label}
              >
                <span>{r.emoji}</span>
                <span>{activeBreakdown[r.type]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bar Aksi Bawah */}
      <footer className="flex items-center justify-between gap-1 border-t border-line bg-paper/35 px-2.5 py-2 sm:px-4">
        {/* 5 Reaksi Cepat */}
        <Popover open={reactionPopoverOpen} onOpenChange={setReactionPopoverOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'touch-press inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors sm:px-3',
                currentReactionMeta
                  ? 'bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-200'
                  : 'text-ink-soft hover:bg-white hover:text-ink',
              )}
            >
              <span className="text-sm leading-none">
                {currentReactionMeta ? currentReactionMeta.emoji : '🐾'}
              </span>
              <span className="hidden sm:inline">
                {currentReactionMeta ? currentReactionMeta.label : 'Reaksi'}
              </span>
              {activeReactionsCount > 0 && (
                <span className="tabular-nums text-[11px]">{activeReactionsCount}</span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" className="w-auto p-1.5">
            <div className="flex items-center gap-1">
              {COMMUNITY_REACTION_LIST.map((r) => {
                const isSelected = activeViewerReaction === r.type;
                return (
                  <button
                    key={r.type}
                    type="button"
                    disabled={reactMutation.isPending}
                    onClick={() => {
                      if (!handleRequireAuth('memberikan reaksi')) return;
                      reactMutation.mutate(r.type);
                    }}
                    className={cn(
                      'touch-press flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 transition-all hover:-translate-y-0.5 hover:bg-paper',
                      isSelected && 'bg-forest-50 ring-1 ring-forest-300',
                    )}
                    title={r.label}
                  >
                    <span className="text-lg leading-none">{r.emoji}</span>
                    <span className="text-[10px] font-semibold text-ink-soft">{r.label}</span>
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Komentar */}
        <button
          type="button"
          onClick={() => {
            if (isDetailView) {
              document
                .getElementById('community-comments-section')
                ?.scrollIntoView({ behavior: 'smooth' });
            } else {
              onOpenComments?.(post);
            }
          }}
          className="touch-press inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-white hover:text-ink sm:px-3"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Komentar</span>
          {post.comments_count > 0 && (
            <span className="tabular-nums text-[11px]">{post.comments_count}</span>
          )}
        </button>

        {/* Repost / Kutip */}
        <button
          type="button"
          onClick={() => {
            if (!handleRequireAuth('membagikan ulang postingan')) return;
            onOpenRepost?.(post);
          }}
          className="touch-press inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-white hover:text-forest-800 sm:px-3"
        >
          <Repeat2 className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Repost</span>
          {post.reposts_count > 0 && (
            <span className="tabular-nums text-[11px]">{post.reposts_count}</span>
          )}
        </button>

        {/* Simpan (Bookmark) */}
        <button
          type="button"
          disabled={bookmarkMutation.isPending}
          onClick={() => {
            if (!handleRequireAuth('menyimpan postingan')) return;
            bookmarkMutation.mutate();
          }}
          className={cn(
            'touch-press inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors sm:px-3',
            activeBookmarked
              ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
              : 'text-ink-soft hover:bg-white hover:text-ink',
          )}
          aria-label={activeBookmarked ? 'Hapus dari tersimpan' : 'Simpan postingan'}
        >
          <Bookmark
            className={cn('h-4 w-4', activeBookmarked && 'fill-current')}
            aria-hidden="true"
          />
          <span className="hidden md:inline">{activeBookmarked ? 'Tersimpan' : 'Simpan'}</span>
          {activeBookmarksCount > 0 && (
            <span className="tabular-nums text-[11px]">{activeBookmarksCount}</span>
          )}
        </button>

        {/* Bagikan (Salin Tautan & WhatsApp) */}
        <Popover open={shareOpen} onOpenChange={setShareOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Bagikan postingan"
              className="touch-press inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-white hover:text-ink sm:px-3"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Bagikan</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" side="top" className="w-48 p-1.5">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-paper"
            >
              <Copy className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Salin Tautan</span>
            </button>
            <a
              href={buildWhatsAppPostShareUrl(post)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShareOpen(false)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-paper"
            >
              <Share2 className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
              <span>Bagikan ke WhatsApp</span>
            </a>
          </PopoverContent>
        </Popover>
      </footer>

      {/* Konfirmasi Hapus Postingan */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Hapus postingan ini?"
        description="Postingan beserta media dan polling di dalamnya akan dihapus dari Komunitas Pawsnora."
        confirmLabel="Ya, Hapus Postingan"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />

      {/* Konfirmasi Blokir Pengguna */}
      <ConfirmDialog
        open={confirmBlockOpen}
        title={`Blokir @${post.author_handle}?`}
        description="Anda tidak akan melihat postingan maupun komentar dari pengguna ini lagi di linimasa Komunitas Pawsnora."
        confirmLabel="Ya, Blokir Pengguna"
        tone="danger"
        loading={blockMutation.isPending}
        onCancel={() => setConfirmBlockOpen(false)}
        onConfirm={() => blockMutation.mutate()}
      />

      {/* Lightbox Foto */}
      {lightboxIndex !== null &&
        activeLightboxItem &&
        activeLightboxSrc &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-[130] flex items-center justify-center bg-ink/90 p-4 backdrop-blur-xs animate-fade-in"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Tutup pratinjau foto"
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>

            {imageItems.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : (prev - 1 + imageItems.length) % imageItems.length,
                    );
                  }}
                  aria-label="Foto sebelumnya"
                  className="absolute left-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % imageItems.length,
                    );
                  }}
                  aria-label="Foto berikutnya"
                  className="absolute right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <img
              src={activeLightboxSrc}
              alt={activeLightboxItem.alt_text ?? `Foto ${lightboxIndex + 1}`}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            />

            {imageItems.length > 1 && (
              <span className="absolute bottom-5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                {lightboxIndex + 1} / {imageItems.length}
              </span>
            )}
          </div>,
          document.body,
        )}
    </article>
  );
}
