'use client';

import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DRAWER_SIZE_CLASSES } from './drawer.constants';
import type { DrawerProps } from './drawer.types';
import { cn } from '@/lib/cn';

export type { DrawerProps } from './drawer.types';

/**
 * Panel aksi slide-over full axis-Y (100dvh) yang dirender melalui Portal langsung ke `document.body`
 * pada lapisan paling atas (`z-[100]`) agar tidak pernah terpotong atau tertimpa topbar/sidebar.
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end">
      <div
        className="fixed inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className={cn(
          'relative z-10 flex h-full w-full animate-slide-in-right flex-col overflow-hidden border-l border-line bg-white shadow-2xl',
          DRAWER_SIZE_CLASSES[size],
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-paper px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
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

        <div className="min-h-0 flex-1 overflow-y-auto bg-white px-5 py-5 sm:px-6 sm:py-6">
          {children}
        </div>

        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-line bg-paper px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  );
}
