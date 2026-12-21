'use client';

import { AlertCircle } from 'lucide-react';
import type { FieldShellProps } from './field.types';

export function FieldShell({ id, label, error, hint, optional, children }: FieldShellProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        {optional && <span className="text-xs text-ink-mute">Opsional</span>}
      </div>
      {children({ 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-danger-600"
        >
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] leading-snug text-ink-mute">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
