'use client';

import { cn } from '@/lib/cn';
import { CONTROL_ERR, CONTROL_OK } from './field.constants';
import type { TextareaProps } from './field.types';

export function Textarea({ invalid, hasError, className, ...props }: TextareaProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  return (
    <textarea
      aria-invalid={isInvalid ? true : undefined}
      className={cn(
        'block w-full rounded-lg border bg-white px-3.5 py-2.5 text-[15px] text-ink placeholder:text-ink-mute/70 transition-all focus:outline-none focus:ring-2 disabled:bg-paper-deep disabled:text-ink-mute',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );
}
