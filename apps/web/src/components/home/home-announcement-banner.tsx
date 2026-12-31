'use client';

import { ArrowRight, Megaphone, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import type { PlatformAnnouncementTone } from '@/lib/cms-site-config.types';

const BANNER_TONE_STYLES: Readonly<
  Record<
    PlatformAnnouncementTone,
    {
      wrapper: string;
      badge: string;
      title: string;
      richText: string;
      plainText: string;
      cta: string;
      close: string;
    }
  >
> = {
  forest: {
    wrapper: 'border-b border-forest-800 bg-forest-900 text-paper',
    badge: 'bg-forest-700/80 text-forest-100 ring-1 ring-forest-500/40',
    title: 'text-paper',
    richText:
      '!text-xs sm:!text-sm !leading-snug !text-paper/85 [&_strong]:!text-paper [&_a]:!text-forest-200 [&_p]:!m-0 [&>*+*]:!mt-1',
    plainText: 'text-paper/85',
    cta: 'bg-paper text-forest-900 hover:bg-forest-50',
    close: 'text-paper/75 hover:bg-paper/10 hover:text-paper',
  },
  warn: {
    wrapper: 'border-b border-warn-600/25 bg-warn-50 text-ink',
    badge: 'bg-warn-600/15 text-warn-600 ring-1 ring-warn-600/25',
    title: 'text-ink',
    richText:
      '!text-xs sm:!text-sm !leading-snug !text-ink-soft [&_a]:!text-warn-600 [&_p]:!m-0 [&>*+*]:!mt-1',
    plainText: 'text-ink-soft',
    cta: 'bg-warn-600 text-white hover:bg-warn-600/90',
    close: 'text-ink-mute hover:bg-warn-600/10 hover:text-ink',
  },
  info: {
    wrapper: 'border-b border-sky-200 bg-sky-50 text-ink',
    badge: 'bg-sky-100 text-sky-800 ring-1 ring-sky-300/60',
    title: 'text-ink',
    richText:
      '!text-xs sm:!text-sm !leading-snug !text-ink-soft [&_a]:!text-sky-700 [&_p]:!m-0 [&>*+*]:!mt-1',
    plainText: 'text-ink-soft',
    cta: 'bg-sky-700 text-white hover:bg-sky-800',
    close: 'text-ink-mute hover:bg-sky-200/60 hover:text-ink',
  },
};

function isSafeAnnouncementHref(href: string): boolean {
  return href.startsWith('/') || href.startsWith('https://') || href.startsWith('http://');
}

export function HomeAnnouncementBanner() {
  const siteConfig = usePublicSiteConfig();
  const [dismissed, setDismissed] = useState(false);

  const banner = siteConfig.data?.announcement_banner;
  if (dismissed || !banner || !banner.is_active || !banner.show_on_web) {
    return null;
  }

  const title = banner.title?.trim() ?? '';
  const richHtml = banner.message_rich?.html?.trim() ?? '';
  const plainMessage = banner.message?.trim() ?? '';
  if (!title && !richHtml && !plainMessage) {
    return null;
  }

  const tone: PlatformAnnouncementTone =
    banner.tone === 'warn' || banner.tone === 'info' ? banner.tone : 'forest';
  const styles = BANNER_TONE_STYLES[tone];

  const ctaLabel = banner.cta_label?.trim() ?? '';
  const ctaHref = banner.cta_href?.trim() ?? '';
  const showCta = Boolean(ctaLabel && ctaHref && isSafeAnnouncementHref(ctaHref));
  const isExternalCta = ctaHref.startsWith('http://') || ctaHref.startsWith('https://');

  return (
    <div role="region" aria-label="Pengumuman Pawsnora" className={cn('w-full', styles.wrapper)}>
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-2.5 sm:items-center sm:px-6">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1">
          {banner.badge?.trim() && (
            <span
              className={cn(
                'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
                styles.badge,
              )}
            >
              <Megaphone className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{banner.badge.trim()}</span>
            </span>
          )}

          <div className="min-w-0 flex-1 text-xs leading-snug sm:text-sm">
            {title && <p className={cn('font-semibold', styles.title)}>{title}</p>}
            {richHtml ? (
              <RichTextRenderer html={richHtml} className={styles.richText} />
            ) : plainMessage ? (
              <p className={cn(styles.plainText, title && 'mt-0.5')}>{plainMessage}</p>
            ) : null}
          </div>

          {showCta &&
            (isExternalCta ? (
              <a
                href={ctaHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'touch-press inline-flex h-8 w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors',
                  styles.cta,
                )}
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <Link
                href={ctaHref}
                className={cn(
                  'touch-press inline-flex h-8 w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors',
                  styles.cta,
                )}
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            ))}
        </div>

        <button
          type="button"
          aria-label="Tutup pengumuman"
          onClick={() => setDismissed(true)}
          className={cn(
            'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
            styles.close,
          )}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
