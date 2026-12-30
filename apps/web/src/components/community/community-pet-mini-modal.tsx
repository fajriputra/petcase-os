'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, PawPrint, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/lib/api-client';
import { formatRelativeTime } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { COMMUNITY_CATEGORY_MAP } from './community.constants';
import type { CommunityPetTag, CommunityPostView } from './community.types';

export interface CommunityPetMiniModalProps {
  open: boolean;
  petTag: CommunityPetTag | null;
  ownerName: string;
  ownerHandle: string;
  onClose: () => void;
}

/**
 * Modal Kartu Publik Mini Anabul: menampilkan info publik anabul & momen komunitasnya
 * tanpa data medis sensitif (privasi terjaga).
 */
export function CommunityPetMiniModal({
  open,
  petTag,
  ownerName,
  ownerHandle,
  onClose,
}: CommunityPetMiniModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const petId = petTag?.pet_id ?? null;

  const momentsQuery = useQuery<CommunityPostView[]>({
    queryKey: ['public', 'community', 'pet-moments', petId],
    enabled: open && Boolean(petId),
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiRequest<CommunityPostView[]>(
        `/public/community/posts?pet_id=${encodeURIComponent(petId!)}&page_size=6`,
      );
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  if (!open || !petTag || !mounted) return null;

  const petPhoto = resolveApiMediaUrl(petTag.photo_url);

  return createPortal(
    <div className="fixed inset-0 z-[105] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pet-mini-title"
        className="relative z-10 flex max-h-[85dvh] w-full max-w-md animate-sheet-up flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-2xl sm:animate-scale-in sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line bg-gradient-to-r from-forest-50/90 via-paper to-amber-50/60 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {petPhoto ? (
              <img
                src={petPhoto}
                alt={petTag.name}
                className="h-12 w-12 shrink-0 rounded-2xl border border-line object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-forest-700 text-white shadow-xs">
                <PawPrint className="h-6 w-6" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h2 id="pet-mini-title" className="truncate font-display text-lg font-semibold text-ink">
                {petTag.name}
              </h2>
              <p className="truncate text-xs font-medium text-ink-soft">
                {[petTag.species, petTag.breed, petTag.age_label].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kartu anabul"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-white hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex items-center justify-between rounded-xl border border-line bg-paper/65 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="text-[11px] text-ink-mute">Pemilik / Penulis</p>
              <p className="truncate font-semibold text-ink">{ownerName}</p>
            </div>
            <Link
              href={`/community/u/${encodeURIComponent(ownerHandle)}`}
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-forest-700 ring-1 ring-line transition-colors hover:bg-forest-50"
            >
              <span>@{ownerHandle}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-forest-200/80 bg-forest-50/60 px-3 py-2 text-[11px] leading-relaxed text-forest-900">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
            <span>
              Kartu publik mini ini hanya menampilkan momen komunitas yang dibagikan secara terbuka —
              tanpa rekam medis atau data pribadi sensitif.
            </span>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Momen Publik {petTag.name}
            </p>

            {!petId ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-paper/45 px-4 py-5 text-center text-xs text-ink-soft">
                Anabul ini ditandai secara manual pada postingan. Kunjungi profil{' '}
                <Link
                  href={`/community/u/${encodeURIComponent(ownerHandle)}`}
                  onClick={onClose}
                  className="font-semibold text-forest-700 hover:underline"
                >
                  @{ownerHandle}
                </Link>{' '}
                untuk melihat cerita lainnya.
              </div>
            ) : momentsQuery.isLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : (momentsQuery.data ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong bg-paper/45 px-4 py-5 text-center text-xs text-ink-mute">
                Belum ada momen publik lainnya yang menandai {petTag.name}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(momentsQuery.data ?? []).map((post) => {
                  const firstImg = post.media.find((m) => m.media_type === 'IMAGE');
                  const thumb = resolveApiMediaUrl(firstImg?.url);
                  const cat = COMMUNITY_CATEGORY_MAP[post.category];
                  return (
                    <Link
                      key={post.id}
                      href={`/community/post/${post.id}`}
                      onClick={onClose}
                      className="flex items-start gap-3 rounded-xl border border-line bg-white p-3 transition-colors hover:border-forest-300 hover:bg-paper/40"
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={firstImg?.alt_text ?? petTag.name}
                          className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[10px] font-semibold text-ink-soft">
                            {cat.emoji} {cat.shortLabel}
                          </span>
                          <span className="text-[11px] text-ink-mute">
                            {formatRelativeTime(post.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink">
                          {post.content || 'Momen foto/video anabul'}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
