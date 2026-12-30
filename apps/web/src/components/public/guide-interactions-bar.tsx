'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Check,
  Copy,
  Flag,
  Heart,
  LogIn,
  MessageCircle,
  Share2,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Textarea } from '@/components/ui/field';
import {
  ApiClientError,
  apiRequest,
  clearBrowserSessionHint,
  describeApiError,
  hasBrowserSessionHint,
} from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { GUIDE_REPORT_REASON_OPTIONS } from './guides.constants';
import type { GuideReportReason, PublicCmsArticle } from './guides.types';

export interface GuideInteractionsBarProps {
  slug: string;
  title: string;
  initialLikesCount: number;
  initialBookmarksCount: number;
  initialLiked?: boolean;
  initialBookmarked?: boolean;
}

export function GuideInteractionsBar({
  slug,
  title,
  initialLikesCount,
  initialBookmarksCount,
  initialLiked = false,
  initialBookmarked = false,
}: GuideInteractionsBarProps) {
  const qc = useQueryClient();
  const [hasSession, setHasSession] = useState(false);
  const [liked, setLiked] = useState(initialLiked);
  const [likesCount, setLikesCount] = useState(initialLikesCount);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [bookmarksCount, setBookmarksCount] = useState(initialBookmarksCount);
  const [loginPromptAction, setLoginPromptAction] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<GuideReportReason>('MISINFORMASI_MEDIS');
  const [reportDetails, setReportDetails] = useState('');

  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const userMutatedRef = useRef(false);

  const loginHref = `/auth/login?next=${encodeURIComponent(`/guides/${slug}`)}`;

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
  }, []);

  // Sinkronisasi status viewer_liked & viewer_bookmarked untuk pengguna yang sudah masuk
  const viewerStateQuery = useQuery({
    queryKey: ['public', 'guide-viewer-state', slug],
    enabled: hasSession,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      (await apiRequest<PublicCmsArticle>(`/public/cms/articles/${encodeURIComponent(slug)}`)).data,
  });

  useEffect(() => {
    if (!viewerStateQuery.data || userMutatedRef.current) return;
    if (viewerStateQuery.data.viewer_liked !== undefined) {
      setLiked(Boolean(viewerStateQuery.data.viewer_liked));
    }
    if (viewerStateQuery.data.viewer_bookmarked !== undefined) {
      setBookmarked(Boolean(viewerStateQuery.data.viewer_bookmarked));
    }
    if (typeof viewerStateQuery.data.likes_count === 'number') {
      setLikesCount(viewerStateQuery.data.likes_count);
    }
    if (typeof viewerStateQuery.data.bookmarks_count === 'number') {
      setBookmarksCount(viewerStateQuery.data.bookmarks_count);
    }
  }, [viewerStateQuery.data]);

  useEffect(() => {
    if (!shareOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target as Node)) {
        setShareOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [shareOpen]);

  const requireLoginOrProceed = (actionLabel: string): boolean => {
    if (!hasSession) {
      setLoginPromptAction(actionLabel);
      toast.info(`Masuk ke akun Pawsnora untuk ${actionLabel}.`);
      return false;
    }
    setLoginPromptAction(null);
    return true;
  };

  const likeMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ liked: boolean; likes_count: number }>(
        `/guides/${encodeURIComponent(slug)}/like`,
        { method: 'POST', body: {} },
      ),
    onMutate: () => {
      userMutatedRef.current = true;
      const prevLiked = liked;
      const prevCount = likesCount;
      const nextLiked = !prevLiked;
      setLiked(nextLiked);
      setLikesCount(Math.max(0, prevCount + (nextLiked ? 1 : -1)));
      return { prevLiked, prevCount };
    },
    onSuccess: (res) => {
      setLiked(res.data.liked);
      setLikesCount(res.data.likes_count);
      void qc.invalidateQueries({ queryKey: ['public', 'cms-articles-paged'] });
    },
    onError: (err, _vars, ctx) => {
      if (ctx) {
        setLiked(ctx.prevLiked);
        setLikesCount(ctx.prevCount);
      }
      if (err instanceof ApiClientError && err.isUnauthenticated) {
        clearBrowserSessionHint();
        setHasSession(false);
        setLoginPromptAction('menyukai panduan ini');
        toast.info('Sesi Anda telah berakhir. Silakan masuk kembali untuk menyukai panduan.');
        return;
      }
      toast.error(describeApiError(err, 'Gagal memperbarui tanda suka.'));
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ bookmarked: boolean; bookmarks_count: number }>(
        `/guides/${encodeURIComponent(slug)}/bookmark`,
        { method: 'POST', body: {} },
      ),
    onMutate: () => {
      userMutatedRef.current = true;
      const prevBookmarked = bookmarked;
      const prevCount = bookmarksCount;
      const nextBookmarked = !prevBookmarked;
      setBookmarked(nextBookmarked);
      setBookmarksCount(Math.max(0, prevCount + (nextBookmarked ? 1 : -1)));
      return { prevBookmarked, prevCount };
    },
    onSuccess: (res) => {
      setBookmarked(res.data.bookmarked);
      setBookmarksCount(res.data.bookmarks_count);
      toast.success(
        res.data.bookmarked
          ? 'Panduan disimpan ke daftar Artikel Tersimpan di Portal Anabul.'
          : 'Panduan dihapus dari daftar simpan Anda.',
      );
      void qc.invalidateQueries({ queryKey: ['portal', 'me', 'bookmarks'] });
    },
    onError: (err, _vars, ctx) => {
      if (ctx) {
        setBookmarked(ctx.prevBookmarked);
        setBookmarksCount(ctx.prevCount);
      }
      if (err instanceof ApiClientError && err.isUnauthenticated) {
        clearBrowserSessionHint();
        setHasSession(false);
        setLoginPromptAction('menyimpan panduan ini');
        toast.info('Sesi Anda telah berakhir. Silakan masuk kembali untuk menyimpan panduan.');
        return;
      }
      toast.error(describeApiError(err, 'Gagal memperbarui daftar simpan.'));
    },
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ id: string; status: string }>(`/guides/${encodeURIComponent(slug)}/report`, {
        method: 'POST',
        body: {
          reason: reportReason,
          ...(reportDetails.trim() ? { details: reportDetails.trim() } : {}),
        },
      }),
    onSuccess: () => {
      toast.success('Terima kasih. Laporan Anda telah dikirim untuk ditinjau tim moderasi.');
      setReportOpen(false);
      setReportDetails('');
      setReportReason('MISINFORMASI_MEDIS');
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.isUnauthenticated) {
        clearBrowserSessionHint();
        setHasSession(false);
        setReportOpen(false);
        setLoginPromptAction('melaporkan artikel ini');
        toast.info('Silakan masuk kembali sebelum mengirim laporan artikel.');
        return;
      }
      toast.error(describeApiError(err, 'Gagal mengirim laporan artikel.'));
    },
  });

  const resolveShareUrl = () => {
    if (typeof window !== 'undefined' && window.location?.href) {
      return window.location.href;
    }
    return `https://pawsnora.com/guides/${slug}`;
  };

  const handleCopyLink = async () => {
    const url = resolveShareUrl();
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedLink(true);
      toast.success('Tautan panduan berhasil disalin.');
      setShareOpen(false);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error('Tidak dapat menyalin tautan secara otomatis.');
    }
  };

  const handleShareWhatsapp = () => {
    const url = resolveShareUrl();
    const message = `${title}\n\nBaca panduan lengkapnya di Pawsnora:\n${url}`;
    const waHref = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waHref, '_blank', 'noopener,noreferrer');
    setShareOpen(false);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Tombol Suka */}
          <button
            type="button"
            disabled={likeMutation.isPending}
            aria-pressed={liked}
            onClick={() => {
              if (!requireLoginOrProceed('menyukai panduan ini')) return;
              likeMutation.mutate();
            }}
            className={cn(
              'touch-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-60',
              liked
                ? 'border-danger-500/35 bg-danger-50 text-danger-600'
                : 'border-line-strong bg-white text-ink-soft hover:border-danger-500/40 hover:text-ink',
            )}
          >
            <Heart
              className={cn('h-3.5 w-3.5', liked && 'fill-danger-500 text-danger-500')}
              aria-hidden="true"
            />
            <span>{liked ? 'Disukai' : 'Suka'}</span>
            <span className="tabular-nums rounded-full bg-paper-deep/90 px-1.5 py-0.5 text-[11px] font-medium text-ink">
              {likesCount}
            </span>
          </button>

          {/* Tombol Simpan / Bookmark */}
          <button
            type="button"
            disabled={bookmarkMutation.isPending}
            aria-pressed={bookmarked}
            onClick={() => {
              if (!requireLoginOrProceed('menyimpan panduan ini')) return;
              bookmarkMutation.mutate();
            }}
            className={cn(
              'touch-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-60',
              bookmarked
                ? 'border-forest-600/40 bg-forest-50 text-forest-800'
                : 'border-line-strong bg-white text-ink-soft hover:border-forest-600/50 hover:text-ink',
            )}
          >
            <Bookmark
              className={cn('h-3.5 w-3.5', bookmarked && 'fill-forest-700 text-forest-700')}
              aria-hidden="true"
            />
            <span>{bookmarked ? 'Tersimpan' : 'Simpan'}</span>
            <span className="tabular-nums rounded-full bg-paper-deep/90 px-1.5 py-0.5 text-[11px] font-medium text-ink">
              {bookmarksCount}
            </span>
          </button>

          {/* Tombol Bagikan */}
          <div ref={shareMenuRef} className="relative">
            <button
              type="button"
              aria-expanded={shareOpen}
              aria-haspopup="menu"
              onClick={() => setShareOpen((prev) => !prev)}
              className="touch-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-xs font-semibold text-ink-soft transition-colors hover:border-forest-600/50 hover:text-ink"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedLink ? 'Tautan Disalin' : 'Bagikan'}</span>
            </button>

            {shareOpen && (
              <div
                role="menu"
                className="absolute left-0 top-11 z-30 w-56 animate-scale-in rounded-xl border border-line bg-white p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCopyLink()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-paper"
                >
                  <Copy className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Salin Tautan Artikel</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleShareWhatsapp}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-ok-50/70"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
                  <span>Bagikan ke WhatsApp</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tombol Laporkan */}
        <button
          type="button"
          onClick={() => {
            if (!requireLoginOrProceed('melaporkan artikel ini')) return;
            setReportOpen(true);
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-mute transition-colors hover:bg-danger-50/70 hover:text-danger-600"
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Laporkan Artikel</span>
        </button>
      </div>

      {/* Prompt Login Ramah untuk Pengunjung Belum Masuk */}
      {loginPromptAction && !hasSession && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50/70 px-3.5 py-2.5 text-xs text-forest-900">
          <span>
            Masuk ke akun Pawsnora Anda untuk <strong>{loginPromptAction}</strong>.
          </span>
          <Link
            href={loginHref}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Masuk Sekarang</span>
          </Link>
        </div>
      )}

      {/* Drawer Fixed-Footer Laporan Artikel */}
      <Drawer
        open={reportOpen}
        onClose={() => {
          if (!reportMutation.isPending) setReportOpen(false);
        }}
        title="Laporkan Artikel"
        description="Bantu tim editorial Pawsnora menjaga keamanan dan akurasi panduan perawatan hewan."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={reportMutation.isPending}
              onClick={() => setReportOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              loading={reportMutation.isPending}
              loadingText="Mengirim…"
              iconLeft={<Flag className="h-4 w-4" />}
              onClick={() => reportMutation.mutate()}
            >
              Kirim Laporan
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-line bg-paper/55 p-3.5 text-xs text-ink-soft">
            <p className="font-semibold text-ink">Artikel yang dilaporkan:</p>
            <p className="mt-0.5 line-clamp-2">{title}</p>
          </div>

          <fieldset className="space-y-2.5">
            <legend className="text-[13px] font-medium text-ink">
              Pilih Alasan Pelaporan <span className="text-danger-600">*</span>
            </legend>
            <div className="space-y-2">
              {GUIDE_REPORT_REASON_OPTIONS.map((opt) => {
                const selected = reportReason === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                      selected
                        ? 'border-forest-700 bg-forest-50/50 ring-1 ring-forest-700/20'
                        : 'border-line bg-white hover:border-line-strong hover:bg-paper/40',
                    )}
                  >
                    <input
                      type="radio"
                      name="guide-report-reason"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setReportReason(opt.value)}
                      className="mt-0.5 h-4 w-4 accent-forest-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{opt.label}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                        {opt.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field
            label="Detail Tambahan (Opsional)"
            htmlFor="guide-report-details"
            hint={`${reportDetails.length}/500 karakter — jelaskan bagian mana yang perlu diperiksa tim moderasi.`}
          >
            <Textarea
              id="guide-report-details"
              rows={4}
              maxLength={500}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Contoh: Dosis obat yang ditulis pada paragraf kedua tidak sesuai standar dokter hewan…"
            />
          </Field>
        </div>
      </Drawer>
    </div>
  );
}
