'use client';

import { cn } from '@/lib/cn';
import { CONTROL_BASE, CONTROL_ERR, CONTROL_OK } from './field.constants';
import type { InputProps } from './field.types';

export function Input({ invalid, hasError, className, ...props }: InputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  return (
    <input
      aria-invalid={isInvalid ? true : undefined}
      className={cn(CONTROL_BASE, isInvalid ? CONTROL_ERR : CONTROL_OK, className)}
      {...props}
    />
  );
}
