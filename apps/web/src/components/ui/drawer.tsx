'use client';

import { X } from 'lucide-react';
import { useEffect } from 'react';
import { DRAWER_SIZE_CLASSES } from './drawer.constants';
import type { DrawerProps } from './drawer.types';
import { cn } from '@/lib/cn';

export type { DrawerProps } from './drawer.types';

/**
 * Panel formulir responsif:
 * - Mobile (< md): fixed bottom sheet drawer dengan grab-handle dan sudut atas membulat.
 * - Desktop (md+): panel slide-over melayang di sisi kanan dengan header/footer tetap.
 */
export function Drawer({
  open,
  title,
  description,
  onClose,
  footer,
  children,
  size = 'md',
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end">
      <div
        className="absolute inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className={cn(
          'relative flex max-h-[90dvh] w-full animate-slide-up flex-col overflow-hidden rounded-t-2xl border-t border-line bg-white shadow-2xl md:my-3 md:mr-3 md:h-[calc(100dvh-1.5rem)] md:max-h-none md:animate-slide-in-right md:rounded-2xl md:border',
          DRAWER_SIZE_CLASSES[size],
        )}
      >
        {/* Indikator geser bottom-sheet pada layar ponsel */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-line-strong/80" />
        </div>

        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line/80 bg-paper/40 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="drawer-title"
              className="font-display text-lg font-medium leading-snug text-ink sm:text-xl"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-[13px] leading-relaxed text-ink-mute">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink-mute transition-colors hover:border-line hover:bg-white hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">{children}</div>

        {footer && (
          <footer className="flex shrink-0 items-center justify-end gap-2.5 border-t border-line/80 bg-paper/40 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </footer>
        )}
      </aside>
    </div>
  );
}
