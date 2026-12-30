'use client';

import { Printer, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';

interface ClinicalPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  printLabel?: string;
  onPrint: () => void;
  children: ReactNode;
}

/**
 * Modal pratinjau dokumen klinis A4 yang bersih dan dapat langsung dicetak.
 */
export function ClinicalPreviewModal({
  open,
  onClose,
  title,
  subtitle,
  printLabel = 'Cetak Kertas A4',
  onPrint,
  children,
}: ClinicalPreviewModalProps) {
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

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 animate-fade-in bg-ink/50 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clinical-preview-title"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-paper/60 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="clinical-preview-title"
              className="font-display text-lg font-semibold text-ink sm:text-xl"
            >
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink-mute transition-colors hover:border-line hover:bg-white hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-paper/30 p-5 sm:p-6">{children}</div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-line bg-white px-5 py-3.5 sm:px-6">
          <Button type="button" variant="ghost" onClick={onClose}>
            Tutup
          </Button>
          <Button type="button" onClick={onPrint}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {printLabel}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
