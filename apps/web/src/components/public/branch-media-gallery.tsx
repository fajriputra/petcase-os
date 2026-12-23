'use client';

import { ChevronLeft, ChevronRight, ExternalLink, Film, Images, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/panel';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type { BranchGalleryCategory, BranchGalleryPhoto } from './public.types';

const GALLERY_CATEGORY_LABELS: Readonly<Record<BranchGalleryCategory, string>> = {
  EXTERIOR: 'Tampak Depan',
  INTERIOR: 'Area Tunggu',
  GROOMING: 'Ruang Grooming',
  CLINIC: 'Ruang Klinik',
  HOTEL: 'Pet Hotel',
  PRODUCTS: 'Rak Produk',
  TEAM: 'Tim & Dokter',
};

function parseVideoEmbed(url: string | null | undefined): {
  type: 'iframe' | 'mp4' | 'external';
  src: string;
} | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const watchId = parsed.searchParams.get('v');
      if (watchId && /^[a-zA-Z0-9_-]{6,20}$/.test(watchId)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${watchId}` };
      }
      const shortsMatch = parsed.pathname.match(/^\/(shorts|embed)\/([a-zA-Z0-9_-]{6,20})/);
      if (shortsMatch?.[2]) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shortsMatch[2]}` };
      }
    }
    if (host === 'youtu.be') {
      const shortId = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (shortId && /^[a-zA-Z0-9_-]{6,20}$/.test(shortId)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shortId}` };
      }
    }
    if (host === 'vimeo.com') {
      const vimeoId = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (vimeoId && /^\d+$/.test(vimeoId)) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoId}` };
      }
    }
    if (/\.(mp4|webm)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: 'mp4', src: trimmed };
    }
    return { type: 'external', src: trimmed };
  } catch {
    return null;
  }
}

export function BranchMediaGallery({
  branchName,
  photos,
  videoUrl,
}: {
  branchName: string;
  photos: BranchGalleryPhoto[];
  videoUrl?: string | null;
}) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const video = parseVideoEmbed(videoUrl);

  const resolvedPhotos = photos
    .map((photo) => ({
      ...photo,
      resolvedUrl: resolveApiMediaUrl(photo.url),
    }))
    .filter((p): p is BranchGalleryPhoto & { resolvedUrl: string } => Boolean(p.resolvedUrl));

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % Math.max(1, resolvedPhotos.length),
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null
            ? null
            : (prev - 1 + resolvedPhotos.length) % Math.max(1, resolvedPhotos.length),
        );
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightboxIdx, resolvedPhotos.length]);

  if (resolvedPhotos.length === 0 && !video) {
    return null;
  }

  const activePhoto = lightboxIdx !== null ? resolvedPhotos[lightboxIdx] : null;

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Images className="h-4 w-4 text-forest-700" aria-hidden="true" />
          <h2 className="font-display text-lg font-medium text-ink">
            Galeri Fasilitas & Video Profil
          </h2>
        </div>
        <span className="text-xs text-ink-mute">
          {resolvedPhotos.length > 0
            ? `${resolvedPhotos.length} foto lokasi`
            : 'Video profil cabang'}
        </span>
      </div>

      {resolvedPhotos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {resolvedPhotos.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-paper text-left focus:outline-none focus:ring-2 focus:ring-forest-600"
            >
              <img
                src={photo.resolvedUrl}
                alt={photo.caption || `${branchName} — ${GALLERY_CATEGORY_LABELS[photo.category]}`}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2.5 text-white">
                <span className="inline-block rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium">
                  {GALLERY_CATEGORY_LABELS[photo.category] ?? photo.category}
                </span>
                {photo.caption && (
                  <p className="mt-0.5 line-clamp-1 text-xs font-medium">{photo.caption}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {video && (
        <div className="rounded-xl border border-line bg-paper/40 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-ink">
            <Film className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <span>Video Tur Lokasi {branchName}</span>
          </div>
          {video.type === 'iframe' ? (
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              <iframe
                src={video.src}
                title={`Video Profil ${branchName}`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : video.type === 'mp4' ? (
            <video
              src={video.src}
              controls
              playsInline
              className="aspect-video w-full rounded-xl bg-black"
            />
          ) : (
            <a
              href={video.src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-forest-700/30 bg-forest-50 px-4 py-2.5 text-xs font-medium text-forest-800 hover:bg-forest-100"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Tonton Video Profil Cabang</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {activePhoto && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto lokasi"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <Badge tone="forest">
                  {GALLERY_CATEGORY_LABELS[activePhoto.category] ?? activePhoto.category}
                </Badge>
                <span className="text-xs text-white/75">
                  {lightboxIdx + 1} / {resolvedPhotos.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Tutup galeri"
                onClick={() => setLightboxIdx(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative flex flex-1 items-center justify-center bg-black p-2">
              <img
                src={activePhoto.resolvedUrl}
                alt={activePhoto.caption || branchName}
                className="max-h-[70vh] w-auto object-contain"
              />
              {resolvedPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto sebelumnya"
                    onClick={() =>
                      setLightboxIdx(
                        (lightboxIdx - 1 + resolvedPhotos.length) % resolvedPhotos.length,
                      )
                    }
                    className="absolute left-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Foto berikutnya"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % resolvedPhotos.length)}
                    className="absolute right-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
            {activePhoto.caption && (
              <div className="border-t border-white/10 px-4 py-3 text-sm text-white/90">
                {activePhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
