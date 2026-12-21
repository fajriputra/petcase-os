'use client';

import { AlertCircle } from 'lucide-react';
import type { FieldProps } from './field.types';

export function Field({ label, htmlFor, required, error, hint, children }: FieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
          {label}
          {required && <span className="ml-0.5 text-danger-600">*</span>}
        </label>
      </div>
      {children}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-danger-600"
        >
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p
          id={htmlFor ? `${htmlFor}-hint` : undefined}
          className="mt-1.5 text-[13px] leading-snug text-ink-mute"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
