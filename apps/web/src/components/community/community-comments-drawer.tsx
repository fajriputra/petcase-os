'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Building2,
  CornerDownRight,
  Flag,
  Heart,
  ImagePlus,
  Loader2,
  Pencil,
  Pin,
  Send,
  SmilePlus,
  Stethoscope,
  Trash2,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatRelativeTime, initials } from '@/lib/format';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type {
  CommunityCommentLikeResponse,
  CommunityCommentPinResponse,
  CommunityCommentView,
  CommunityComposerIdentityOption,
  CommunityCreateCommentPayload,
  CommunityIdentitiesResponse,
  CommunityPostView,
  CommunityStickerDef,
  CommunityUploadedImageResponse,
} from './community.types';
import { MAX_COMMUNITY_IMAGE_BYTES } from './community.utils';
import { CommunityMentionTextarea } from './community-mention-textarea';
import { CommunityReportDrawer } from './community-report-drawer';
import { CommunityRichText } from './community-rich-text';
import { CommunityStickerCard } from './community-sticker-artwork';
import { CommunityStickerEmojiPicker } from './community-sticker-emoji-picker';

export interface CommunityCommentsSharedProps {
  post: CommunityPostView;
  isAuthenticated: boolean;
  onHashtagClick?: (tag: string) => void;
  onCommentCountDelta?: (delta: number) => void;
}

interface ReplyTarget {
  parentCommentId: string;
  replyToUserId: string;
  replyToHandle: string;
}

interface CommentComposerBarProps {
  post: CommunityPostView;
  isAuthenticated: boolean;
  replyTarget: ReplyTarget | null;
  onClearReply: () => void;
  onCreated: () => void;
}

function CommentComposerBar({
  post,
  isAuthenticated,
  replyTarget,
  onClearReply,
  onCreated,
}: CommentComposerBarProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState('');
  const [selectedSticker, setSelectedSticker] = useState<CommunityStickerDef | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [selectedIdentityKey, setSelectedIdentityKey] = useState<string>('PERSONAL');

  const identitiesQuery = useQuery<CommunityIdentitiesResponse>({
    queryKey: ['community', 'me', 'identities'],
    enabled: isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => (await apiRequest<CommunityIdentitiesResponse>('/community/me/identities')).data,
  });

  const identities = identitiesQuery.data?.identities ?? [];
  const keyOf = (opt: CommunityComposerIdentityOption) =>
    opt.identity === 'BUSINESS' ? `BUSINESS:${opt.branch_id ?? ''}` : 'PERSONAL';
  const activeIdentity = useMemo(
    () => identities.find((i) => keyOf(i) === selectedIdentityKey) ?? identities[0] ?? null,
    [identities, selectedIdentityKey],
  );

  const createMutation = useMutation({
    mutationFn: (payload: CommunityCreateCommentPayload) =>
      apiRequest<CommunityCommentView>(`/community/posts/${post.id}/comments`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      setText('');
      setSelectedSticker(null);
      setPhotoUrl(null);
      onClearReply();
      onCreated();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim komentar.'));
    },
  });

  if (post.comments_policy === 'DISABLED') {
    return (
      <div className="w-full rounded-xl border border-line bg-paper-deep/70 px-3.5 py-2.5 text-center text-xs font-medium text-ink-soft">
        Komentar dinonaktifkan oleh penulis pada postingan ini.
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
        <p className="text-xs text-ink-soft">Masuk untuk ikut berkomentar & kirim stiker hewan.</p>
        <Link
          href={`/auth/login?next=${encodeURIComponent(`/community/post/${post.id}`)}`}
          className="inline-flex h-8 shrink-0 items-center rounded-lg bg-forest-700 px-3 text-xs font-semibold text-white hover:bg-forest-800"
        >
          Masuk
        </Link>
      </div>
    );
  }

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Foto komentar harus berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_COMMUNITY_IMAGE_BYTES) {
      toast.error('Ukuran foto komentar maksimal 5 MB.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<CommunityUploadedImageResponse>('/community/media/upload-image', {
        method: 'POST',
        body: { data_url: dataUrl, purpose: 'COMMENT' },
      });
      setPhotoUrl(res.data.url);
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah foto komentar.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current;
    if (!el) {
      setText((prev) => `${prev}${emoji}`.slice(0, 1500));
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`.slice(0, 1500);
    setText(next);
    window.requestAnimationFrame(() => {
      const pos = Math.min(next.length, start + emoji.length);
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSend = () => {
    if (createMutation.isPending || uploadingPhoto) return;
    const trimmed = text.trim();
    if (!trimmed && !selectedSticker && !photoUrl) {
      toast.info('Tulis komentar, pilih stiker hewan, atau unggah foto terlebih dahulu.');
      return;
    }
    createMutation.mutate({
      parent_comment_id: replyTarget?.parentCommentId ?? null,
      reply_to_user_id: replyTarget?.replyToUserId ?? null,
      author_identity: activeIdentity?.identity ?? 'PERSONAL',
      organization_id:
        activeIdentity?.identity === 'BUSINESS' ? activeIdentity.organization_id : null,
      branch_id: activeIdentity?.identity === 'BUSINESS' ? activeIdentity.branch_id : null,
      content: trimmed || undefined,
      sticker_id: selectedSticker?.id ?? null,
      photo_url: photoUrl ?? null,
    });
  };

  const resolvedPhotoUrl = resolveApiMediaUrl(photoUrl);

  return (
    <div className="w-full space-y-2">
      {/* Indikator membalas */}
      {replyTarget && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-forest-50 px-3 py-1.5 text-xs text-forest-800">
          <span className="truncate">
            Membalas <strong className="font-semibold">@{replyTarget.replyToHandle}</strong>
          </span>
          <button
            type="button"
            onClick={onClearReply}
            aria-label="Batalkan balasan"
            className="rounded p-0.5 text-forest-700 hover:bg-forest-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Pengalih identitas komentar bila dokter/staf bisnis */}
      {identities.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="shrink-0 text-[11px] font-medium text-ink-mute">Sebagai:</span>
          {identities.map((opt) => {
            const key = keyOf(opt);
            const active = activeIdentity ? keyOf(activeIdentity) === key : false;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedIdentityKey(key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep',
                )}
              >
                {opt.identity === 'BUSINESS' ? (
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <User className="h-3 w-3" aria-hidden="true" />
                )}
                <span className="max-w-[140px] truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Preview Stiker & Foto Komentar yang dipilih */}
      {(selectedSticker || resolvedPhotoUrl) && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-white p-2">
          {selectedSticker && (
            <div className="relative">
              <CommunityStickerCard stickerId={selectedSticker.id} sticker={selectedSticker} size="sm" />
              <button
                type="button"
                onClick={() => setSelectedSticker(null)}
                aria-label="Hapus stiker terpilih"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white shadow-xs hover:bg-danger-600"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          {resolvedPhotoUrl && (
            <div className="relative">
              <img
                src={resolvedPhotoUrl}
                alt="Lampiran foto komentar"
                className="h-16 w-16 rounded-xl border border-line object-cover"
              />
              <button
                type="button"
                onClick={() => setPhotoUrl(null)}
                aria-label="Hapus foto komentar"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white shadow-xs hover:bg-danger-600"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Input utama + Stiker/Emoji + Foto + Kirim */}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <CommunityMentionTextarea
            textareaRef={inputRef}
            value={text}
            onChange={setText}
            rows={2}
            maxLength={1500}
            mentionsEnabled={isAuthenticated}
            dropdownPlacement="top"
            onSubmitShortcut={handleSend}
            ariaLabel="Tulis komentar"
            placeholder={
              replyTarget
                ? `Balas @${replyTarget.replyToHandle}… (ketik @ untuk sebut akun)`
                : 'Tulis komentar hangat, tips, atau sebut @akun…'
            }
            className="min-h-[44px] py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 pb-0.5">
          <CommunityStickerEmojiPicker
            showStickers
            selectedStickerId={selectedSticker?.id ?? null}
            onSelectSticker={(sticker) => setSelectedSticker(sticker)}
            onSelectEmoji={insertEmoji}
            align="end"
            side="top"
            trigger={
              <button
                type="button"
                title="Stiker Hewan & Emoji"
                aria-label="Pilih stiker hewan atau emoji"
                className={cn(
                  'touch-press inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors',
                  selectedSticker
                    ? 'border-forest-600 bg-forest-50 text-forest-800'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                <SmilePlus className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />

          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handlePhotoUpload}
          />
          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={() => photoInputRef.current?.click()}
            title="Unggah foto komentar (maks 1 foto)"
            aria-label="Unggah foto komentar"
            className={cn(
              'touch-press inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors disabled:opacity-50',
              photoUrl
                ? 'border-forest-600 bg-forest-50 text-forest-800'
                : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
            )}
          >
            {uploadingPhoto ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <Button
            size="md"
            variant="primary"
            loading={createMutation.isPending}
            disabled={uploadingPhoto}
            onClick={handleSend}
            aria-label="Kirim komentar"
            className="h-10 px-3.5"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

interface CommentListBodyProps extends CommunityCommentsSharedProps {
  enabled: boolean;
  onReplyClick: (target: ReplyTarget) => void;
}

function CommentListBody({
  post,
  isAuthenticated,
  enabled,
  onHashtagClick,
  onCommentCountDelta,
  onReplyClick,
}: CommentListBodyProps) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CommunityCommentView | null>(null);
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLightboxImage(null);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [lightboxImage]);

  const commentsQuery = useQuery({
    queryKey: ['public', 'community', 'comments', post.id, page],
    enabled,
    staleTime: 15_000,
    queryFn: async () => {
      const res = await apiRequest<CommunityCommentView[]>(
        `/public/community/posts/${post.id}/comments?page=${page}&page_size=20`,
      );
      return {
        items: Array.isArray(res.data) ? res.data : [],
        meta: res.meta,
      };
    },
  });

  const refreshComments = () => {
    void qc.invalidateQueries({ queryKey: ['public', 'community', 'comments', post.id] });
    void qc.invalidateQueries({ queryKey: ['public', 'community', 'posts'] });
    void qc.invalidateQueries({ queryKey: ['public', 'community', 'post', post.id] });
  };

  const likeMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest<CommunityCommentLikeResponse>(`/community/comments/${commentId}/like`, {
        method: 'POST',
      }),
    onSuccess: () => refreshComments(),
    onError: (err) => {
      toast.error(describeApiError(err, 'Masuk terlebih dahulu untuk menyukai komentar.'));
    },
  });

  const pinMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest<CommunityCommentPinResponse>(
        `/community/posts/${post.id}/comments/${commentId}/pin`,
        { method: 'POST' },
      ),
    onSuccess: (res) => {
      toast.success(res.data.is_pinned ? 'Komentar disematkan di atas.' : 'Sematan komentar dilepas.');
      refreshComments();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengubah sematan komentar.'));
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiRequest(`/community/comments/${id}`, { method: 'PATCH', body: { content } }),
    onSuccess: () => {
      toast.success('Komentar berhasil diperbarui.');
      setEditingId(null);
      setEditingText('');
      refreshComments();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui komentar.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest(`/community/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Komentar dihapus.');
      setDeleteTarget(null);
      onCommentCountDelta?.(-1);
      refreshComments();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus komentar.'));
    },
  });

  const renderCommentItem = (comment: CommunityCommentView, isReply: boolean) => {
    const photoSrc = resolveApiMediaUrl(comment.photo_url);
    const isEditing = editingId === comment.id;
    const isBusiness = comment.author_identity === 'BUSINESS';

    return (
      <article
        key={comment.id}
        className={cn(
          'rounded-2xl border p-3.5 transition-colors',
          comment.is_vet_answer
            ? 'border-forest-300 bg-forest-50/55 shadow-2xs'
            : comment.is_pinned
              ? 'border-amber-200 bg-amber-50/45'
              : isReply
                ? 'border-line/80 bg-paper/45'
                : 'border-line bg-white',
        )}
      >
        {/* Badges sorotan Pinned & Jawaban Dokter */}
        {(comment.is_pinned || comment.is_vet_answer) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {comment.is_pinned && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                <Pin className="h-3 w-3" aria-hidden="true" />
                <span>Disematkan</span>
              </span>
            )}
            {comment.is_vet_answer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-forest-700 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                <Stethoscope className="h-3 w-3" aria-hidden="true" />
                <span>Jawaban Dokter Hewan Terverifikasi</span>
              </span>
            )}
          </div>
        )}

        {/* Header Penulis */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href={`/community/u/${encodeURIComponent(comment.author_handle)}`}
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                comment.is_vet_answer
                  ? 'bg-forest-700 text-white'
                  : isBusiness
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-paper-deep text-ink',
              )}
            >
              {initials(comment.author_name) || 'U'}
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                <Link
                  href={`/community/u/${encodeURIComponent(comment.author_handle)}`}
                  className="truncate text-xs font-semibold text-ink hover:text-forest-700 hover:underline"
                >
                  {comment.author_name}
                </Link>
                {comment.is_vet_answer && (
                  <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                )}
                {isBusiness && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-sky-200">
                    ✓ Mitra
                  </span>
                )}
                <span className="text-[11px] text-ink-mute">@{comment.author_handle}</span>
              </div>
              <p className="text-[11px] text-ink-mute">
                {comment.author_role ? `${comment.author_role} · ` : ''}
                {formatRelativeTime(comment.created_at)}
              </p>
            </div>
          </div>
        </div>

        {/* Label Membalas @handle */}
        {isReply && comment.reply_to_handle && (
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700">
            <CornerDownRight className="h-3 w-3" aria-hidden="true" />
            <span>
              Membalas{' '}
              <Link
                href={`/community/u/${encodeURIComponent(comment.reply_to_handle)}`}
                className="font-semibold hover:underline"
              >
                @{comment.reply_to_handle}
              </Link>
            </span>
          </p>
        )}

        {/* Isi Komentar / Mode Edit */}
        <div className="mt-2 space-y-2.5">
          {isEditing ? (
            <div className="space-y-2">
              <textarea
                rows={2}
                maxLength={1500}
                value={editingText}
                onChange={(e) => setEditingText(e.target.value)}
                className="w-full resize-none rounded-xl border border-forest-500 bg-white px-3 py-2 text-xs text-ink focus:outline-none sm:text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditingId(null);
                    setEditingText('');
                  }}
                >
                  Batal
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={editMutation.isPending}
                  onClick={() => {
                    if (!editingText.trim()) return;
                    editMutation.mutate({ id: comment.id, content: editingText.trim() });
                  }}
                >
                  Simpan
                </Button>
              </div>
            </div>
          ) : (
            comment.content && (
              <CommunityRichText
                text={comment.content}
                onHashtagClick={onHashtagClick}
                className="text-xs sm:text-[13.5px]"
              />
            )
          )}

          {/* Stiker Hewan Besar */}
          {comment.sticker_id && (
            <div className="pt-0.5">
              <CommunityStickerCard stickerId={comment.sticker_id} size="md" />
            </div>
          )}

          {/* Foto Komentar */}
          {photoSrc && (
            <button
              type="button"
              onClick={() => setLightboxImage(photoSrc)}
              className="block overflow-hidden rounded-xl border border-line bg-paper-deep transition-opacity hover:opacity-95"
            >
              <img
                src={photoSrc}
                alt="Foto komentar"
                className="max-h-56 w-auto max-w-full rounded-xl object-cover"
              />
            </button>
          )}
        </div>

        {/* Bar Aksi Komentar */}
        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-ink-soft">
          <button
            type="button"
            disabled={likeMutation.isPending}
            onClick={() => {
              if (!isAuthenticated) {
                toast.info('Masuk terlebih dahulu untuk menyukai komentar.');
                return;
              }
              likeMutation.mutate(comment.id);
            }}
            className={cn(
              'inline-flex items-center gap-1 transition-colors hover:text-rose-600',
              comment.viewer_liked && 'font-semibold text-rose-600',
            )}
          >
            <Heart
              className={cn('h-3.5 w-3.5', comment.viewer_liked && 'fill-current')}
              aria-hidden="true"
            />
            <span>Suka{comment.likes_count > 0 ? ` (${comment.likes_count})` : ''}</span>
          </button>

          {post.comments_policy !== 'DISABLED' && (
            <button
              type="button"
              onClick={() =>
                onReplyClick({
                  parentCommentId: comment.parent_comment_id ?? comment.id,
                  replyToUserId: comment.author_user_id,
                  replyToHandle: comment.author_handle,
                })
              }
              className="transition-colors hover:text-forest-700"
            >
              Balas
            </button>
          )}

          {!isReply && post.viewer_is_author && (
            <button
              type="button"
              disabled={pinMutation.isPending}
              onClick={() => pinMutation.mutate(comment.id)}
              className="inline-flex items-center gap-1 transition-colors hover:text-amber-700"
            >
              <Pin className="h-3 w-3" aria-hidden="true" />
              <span>{comment.is_pinned ? 'Lepas Sematan' : 'Sematkan'}</span>
            </button>
          )}

          {comment.viewer_can_edit && !isEditing && (
            <button
              type="button"
              onClick={() => {
                setEditingId(comment.id);
                setEditingText(comment.content);
              }}
              className="inline-flex items-center gap-1 transition-colors hover:text-ink"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}

          {comment.viewer_can_delete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(comment)}
              className="inline-flex items-center gap-1 transition-colors hover:text-danger-600"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          )}

          {isAuthenticated && !comment.viewer_can_edit && (
            <button
              type="button"
              onClick={() => setReportTargetId(comment.id)}
              className="inline-flex items-center gap-1 transition-colors hover:text-danger-600"
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              <span>Laporkan</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  const items = commentsQuery.data?.items ?? [];
  const totalPages = commentsQuery.data?.meta?.total_pages ?? 1;

  return (
    <>
      {commentsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          title="Belum ada komentar"
          description={
            post.comments_policy === 'DISABLED'
              ? 'Penulis menonaktifkan kolom komentar pada postingan ini.'
              : 'Jadilah yang pertama menyapa, berbagi tips, atau kirim stiker anabul lucu!'
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((comment) => (
            <div key={comment.id} className="space-y-2">
              {renderCommentItem(comment, false)}
              {comment.replies && comment.replies.length > 0 && (
                <div className="ml-5 space-y-2 border-l-2 border-line pl-3 sm:ml-8 sm:pl-4">
                  {comment.replies.map((reply) => renderCommentItem(reply, true))}
                </div>
              )}
            </div>
          ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </Button>
              <span className="text-xs font-medium tabular-nums text-ink-soft">
                Halaman {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus komentar ini?"
        description="Komentar beserta balasannya akan dihapus secara permanen dari diskusi ini."
        confirmLabel="Ya, Hapus Komentar"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />

      <CommunityReportDrawer
        open={Boolean(reportTargetId)}
        target={reportTargetId ? { type: 'COMMENT', id: reportTargetId } : null}
        onClose={() => setReportTargetId(null)}
      />

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-ink/85 p-4 backdrop-blur-xs animate-fade-in"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Tutup pratinjau foto"
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Pratinjau foto komentar"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

/**
 * Panel komentar inline penuh — digunakan di halaman detail `/community/post/[id]`
 * agar komentar langsung terbuka tanpa perlu klik drawer.
 */
export function CommunityInlineCommentsSection({
  post,
  isAuthenticated,
  onHashtagClick,
  onCommentCountDelta,
}: CommunityCommentsSharedProps) {
  const qc = useQueryClient();
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [localDelta, setLocalDelta] = useState(0);

  useEffect(() => {
    setLocalDelta(0);
  }, [post.id, post.comments_count]);

  const applyDelta = (delta: number) => {
    if (onCommentCountDelta) {
      onCommentCountDelta(delta);
    } else {
      setLocalDelta((prev) => prev + delta);
    }
  };

  const displayCommentsCount = Math.max(0, post.comments_count + localDelta);

  return (
    <section
      id="community-comments-section"
      className="overflow-hidden rounded-2xl border border-line bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-line bg-paper/55 px-5 py-3.5">
        <h2 className="font-display text-base font-semibold text-ink sm:text-lg">
          Diskusi & Komentar ({displayCommentsCount})
        </h2>
        <span className="text-xs text-ink-mute">2-level · Stiker & Foto aktif</span>
      </div>

      <div className="p-4 sm:p-5">
        <CommentListBody
          post={post}
          isAuthenticated={isAuthenticated}
          enabled
          onHashtagClick={onHashtagClick}
          onCommentCountDelta={applyDelta}
          onReplyClick={setReplyTarget}
        />
      </div>

      <div className="sticky bottom-0 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur-sm sm:px-5">
        <CommentComposerBar
          post={post}
          isAuthenticated={isAuthenticated}
          replyTarget={replyTarget}
          onClearReply={() => setReplyTarget(null)}
          onCreated={() => {
            applyDelta(1);
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'comments', post.id] });
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'post', post.id] });
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'posts'] });
          }}
        />
      </div>
    </section>
  );
}

export interface CommunityCommentsDrawerProps {
  open: boolean;
  post: CommunityPostView | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onHashtagClick?: (tag: string) => void;
  onCommentCountDelta?: (delta: number) => void;
}

/**
 * Fixed-footer `<Drawer>` komentar 2-level untuk kartu postingan di feed & profil.
 */
export function CommunityCommentsDrawer({
  open,
  post,
  isAuthenticated,
  onClose,
  onHashtagClick,
  onCommentCountDelta,
}: CommunityCommentsDrawerProps) {
  const qc = useQueryClient();
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [localDelta, setLocalDelta] = useState(0);

  useEffect(() => {
    setLocalDelta(0);
  }, [post?.id, post?.comments_count]);

  if (!post) return null;

  const applyDelta = (delta: number) => {
    if (onCommentCountDelta) {
      onCommentCountDelta(delta);
    } else {
      setLocalDelta((prev) => prev + delta);
    }
  };

  const displayCommentsCount = Math.max(0, post.comments_count + localDelta);

  return (
    <Drawer
      open={open}
      onClose={() => {
        setReplyTarget(null);
        onClose();
      }}
      title={`Komentar (${displayCommentsCount})`}
      description={`Diskusi pada postingan ${post.author_name} (@${post.author_handle})`}
      size="md"
      footer={
        <CommentComposerBar
          post={post}
          isAuthenticated={isAuthenticated}
          replyTarget={replyTarget}
          onClearReply={() => setReplyTarget(null)}
          onCreated={() => {
            applyDelta(1);
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'comments', post.id] });
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'posts'] });
            void qc.invalidateQueries({ queryKey: ['public', 'community', 'post', post.id] });
          }}
        />
      }
    >
      <CommentListBody
        post={post}
        isAuthenticated={isAuthenticated}
        enabled={open}
        onHashtagClick={(tag) => {
          onClose();
          onHashtagClick?.(tag);
        }}
        onCommentCountDelta={applyDelta}
        onReplyClick={setReplyTarget}
      />
    </Drawer>
  );
}
