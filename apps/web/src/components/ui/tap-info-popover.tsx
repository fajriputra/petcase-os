'use client';

import * as Popover from '@radix-ui/react-popover';
import { Check, Copy, Info } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import type { TapInfoPopoverProps } from './tap-info-popover.types';

/**
 * Pengganti hover tooltip yang ramah layar sentuh (mobile & desktop):
 * ketuk/klik teks panjang yang terpotong untuk membuka balon detail utuh + tombol Salin.
 */
export function TapInfoPopover({
  text,
  label,
  clampLines = 1,
  copyable = true,
  mono = false,
  className,
}: TapInfoPopoverProps) {
  const [copied, setCopied] = useState(false);

  const clampClass =
    clampLines === 3 ? 'line-clamp-3' : clampLines === 2 ? 'line-clamp-2' : 'line-clamp-1';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Teks disalin ke papan klip.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Gagal menyalin teks.');
    }
  };

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          title={text}
          className={cn(
            'group inline-flex max-w-full items-start gap-1 text-left underline decoration-line-strong decoration-dotted underline-offset-2 transition-colors hover:text-forest-800 hover:decoration-forest-600 focus-visible:outline-none',
            mono ? 'font-mono' : '',
            className,
          )}
        >
          <span className={cn('min-w-0 break-words', clampClass)}>{text}</span>
          <Info
            className="mt-0.5 h-3 w-3 shrink-0 text-ink-mute opacity-75 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onClick={(e) => e.stopPropagation()}
          className="z-[130] max-w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-white p-3 text-xs text-ink shadow-xl animate-fade-in"
        >
          {label && (
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
              {label}
            </p>
          )}
          <p
            className={cn(
              'break-words leading-relaxed text-ink',
              mono ? 'font-mono text-[11px]' : '',
            )}
          >
            {text}
          </p>
          {copyable && (
            <div className="mt-2.5 flex justify-end border-t border-line/70 pt-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="touch-press inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-line-strong bg-paper/60 px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-paper-deep"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-ok-600" aria-hidden="true" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>
          )}
          <Popover.Arrow className="fill-white" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
