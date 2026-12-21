'use client';

import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { type ToastTone, useToastStore } from '@/stores/toast.store';
import { TOAST_BOX_STYLES } from './toast.constants';
import { cn } from '@/lib/cn';

function renderToastIcon(tone: ToastTone) {
  if (tone === 'ok') return <CheckCircle2 className="h-4 w-4 text-ok-600" aria-hidden="true" />;
  if (tone === 'danger') {
    return <AlertCircle className="h-4 w-4 text-danger-600" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 text-forest-700" aria-hidden="true" />;
}

/** Notifikasi ringan di kanan bawah; hilang otomatis dan dapat ditutup manual. */
export function ToastViewport() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'danger' ? 'alert' : 'status'}
          className={cn(
            'pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-lg border bg-white px-4 py-3 text-sm text-ink shadow-lg',
            TOAST_BOX_STYLES[t.tone],
          )}
        >
          <span className="mt-0.5 shrink-0">{renderToastIcon(t.tone)}</span>
          <p className="min-w-0 flex-1 leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Tutup notifikasi"
            className="shrink-0 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
