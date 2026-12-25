'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { LegalConsentCheckboxProps } from './legal-consent-checkbox.types';

export function LegalConsentCheckbox({
  id,
  checked,
  onChange,
  error,
  contextLabel,
  className,
}: LegalConsentCheckboxProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className={cn(
          'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed transition-colors',
          error
            ? 'border-rose-300 bg-rose-50/50 text-ink'
            : checked
              ? 'border-forest-300 bg-forest-50/40 text-ink'
              : 'border-line bg-paper/45 text-ink-soft hover:border-line-strong',
        )}
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error) || undefined}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong text-forest-700 focus:ring-forest-600"
        />
        <span>
          {contextLabel ? `${contextLabel} ` : 'Saya telah membaca dan menyetujui '}
          <Link
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-forest-700 underline underline-offset-2 hover:text-forest-900"
          >
            Kebijakan Privasi
          </Link>{' '}
          serta{' '}
          <Link
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-forest-700 underline underline-offset-2 hover:text-forest-900"
          >
            Syarat &amp; Ketentuan
          </Link>{' '}
          Pawsnora.
        </span>
      </label>
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
