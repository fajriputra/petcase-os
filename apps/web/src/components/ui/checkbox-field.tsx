'use client';

import { cn } from '@/lib/cn';
import type { CheckboxFieldProps } from './field.types';

export function CheckboxField({
  name,
  label,
  description,
  error,
  className,
  ...props
}: CheckboxFieldProps) {
  return (
    <div>
      <label
        htmlFor={name}
        className="flex cursor-pointer items-start gap-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
      >
        <input
          id={name}
          name={name}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-error` : undefined}
          className={cn(
            'mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-forest-700 disabled:cursor-not-allowed',
            error && 'ring-2 ring-danger-500/40',
            className,
          )}
          {...props}
        />
        <span className="text-sm leading-snug text-ink">
          {label}
          {description && (
            <span className="mt-0.5 block text-[13px] text-ink-mute">{description}</span>
          )}
        </span>
      </label>
      {error && (
        <p id={`${name}-error`} role="alert" className="mt-1.5 text-[13px] text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
