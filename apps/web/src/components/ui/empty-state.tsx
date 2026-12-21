import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
}

/**
 * Tampilan kosong terstandar untuk seluruh modul & fitur PetCare OS.
 * Menggunakan latar hangat `bg-paper-deep/55` yang selaras di seluruh halaman & tabel.
 */
export function EmptyState({ title, description, action, icon, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong/80 bg-paper-deep/55 px-6 text-center',
        compact ? 'py-8' : 'py-12',
      )}
    >
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700 ring-1 ring-forest-200/80 shadow-xs">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <p className="font-display text-lg font-medium text-ink">{title}</p>
      {description && (
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-ink-mute">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
