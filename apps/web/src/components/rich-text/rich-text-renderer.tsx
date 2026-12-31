'use client';

import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import type { RichTextRendererProps } from './rich-text.types';
import { injectHeadingIdsAndExtractToc, legacySectionsToHtml } from './rich-text.utils';

export function RichTextRenderer({
  html,
  legacySections,
  compact = false,
  inline = false,
  className,
  onHeadingsResolved,
}: RichTextRendererProps) {
  const [lightboxSrc, setLightboxSrc] = useState<{ src: string; alt: string } | null>(null);

  const effectiveHtml = useMemo(() => {
    const trimmed = (html ?? '').trim();
    if (trimmed) return trimmed;
    if (legacySections && legacySections.length > 0) {
      return legacySectionsToHtml(legacySections);
    }
    return '';
  }, [html, legacySections]);

  const { htmlWithIds, headings } = useMemo(
    () => injectHeadingIdsAndExtractToc(effectiveHtml),
    [effectiveHtml],
  );

  useEffect(() => {
    onHeadingsResolved?.(headings);
  }, [headings, onHeadingsResolved]);

  useEffect(() => {
    if (!lightboxSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  if (!htmlWithIds) return null;

  return (
    <>
      <div
        className={cn(
          'pawsnora-prose',
          compact &&
            !inline &&
            '!text-sm !leading-relaxed [&>*+*]:!mt-1.5 [&_p]:!my-1 [&_p:first-child]:!mt-0 [&_p:last-child]:!mb-0 [&_ul]:!my-1 [&_ol]:!my-1 [&_li]:!mt-0.5',
          inline &&
            '!text-inherit !leading-relaxed [&>*+*]:!mt-1 [&_p]:!m-0 [&_ul]:!my-1 [&_ol]:!my-1',
          className,
        )}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (target && target.tagName === 'IMG') {
            const img = target as HTMLImageElement;
            if (img.src) {
              setLightboxSrc({ src: img.src, alt: img.alt || 'Gambar artikel' });
            }
          }
        }}
        dangerouslySetInnerHTML={{ __html: htmlWithIds }}
      />

      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau gambar artikel"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            aria-label="Tutup pratinjau gambar"
            onClick={() => setLightboxSrc(null)}
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink shadow-md hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
          <figure
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
          >
            <img
              src={lightboxSrc.src}
              alt={lightboxSrc.alt}
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
            {lightboxSrc.alt && (
              <figcaption className="px-3 py-2 text-center text-xs text-ink-soft">
                {lightboxSrc.alt}
              </figcaption>
            )}
          </figure>
        </div>
      )}
    </>
  );
}
