import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Panel({
  title,
  description,
  actions,
  children,
  flush = false,
  className = '',
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Hilangkan padding isi (untuk tabel / daftar penuh lebar). */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-xl border border-line/90 bg-white shadow-[0_1px_2px_rgba(23,33,29,0.04)]',
        className,
      )}
    >
      {(title || actions) && (
        <header className="flex flex-col gap-3 border-b border-line/80 bg-paper/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-[17px] font-medium leading-tight text-ink sm:text-[19px]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 text-[13px] leading-relaxed text-ink-mute">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? '' : 'p-4 sm:p-5'}>{children}</div>
    </section>
  );
}
