'use client';

import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { type ToastTone, useToastStore } from '@/stores/toast.store';
import { TOAST_BOX_STYLES } from './toast.constants';

function renderToastIcon(tone: ToastTone) {
  if (tone === 'ok') return <CheckCircle2 className="h-4 w-4 text-ok-600" aria-hidden="true" />;
  if (tone === 'danger') {
    return <AlertCircle className="h-4 w-4 text-danger-600" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 text-forest-700" aria-hidden="true" />;
}

/**
 * Notifikasi toast mengambang yang otomatis naik di atas Bottom Navbar pada layar seluler
 * dan menetap di pojok kanan bawah pada desktop.
 */
export function ToastViewport() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[120] flex flex-col items-center gap-2 px-4 py-2 lg:bottom-0 lg:items-end lg:p-4"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'danger' ? 'alert' : 'status'}
          className={cn(
            'pointer-events-auto flex w-full max-w-sm animate-scale-in items-start gap-3 rounded-xl border bg-white/95 px-4 py-3 text-sm text-ink shadow-lg backdrop-blur-sm',
            TOAST_BOX_STYLES[t.tone],
          )}
        >
          <span className="mt-0.5 shrink-0">{renderToastIcon(t.tone)}</span>
          <p className="min-w-0 flex-1 leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Tutup notifikasi"
            className="touch-press shrink-0 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
