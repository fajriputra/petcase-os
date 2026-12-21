'use client';

import { cn } from '@/lib/cn';
import { CONTROL_BASE, CONTROL_ERR, CONTROL_OK } from './field.constants';
import type { TextFieldProps } from './field.types';
import { FieldShell } from './field-shell';

export function TextField({
  name,
  label,
  error,
  hint,
  optional,
  suffix,
  className,
  ...props
}: TextFieldProps) {
  return (
    <FieldShell id={name} label={label} error={error} hint={hint} optional={optional}>
      {(aria) => (
        <div className="relative">
          <input
            id={name}
            name={name}
            className={cn(
              CONTROL_BASE,
              error ? CONTROL_ERR : CONTROL_OK,
              suffix && 'pr-11',
              className,
            )}
            {...aria}
            {...props}
          />
          {suffix && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{suffix}</div>
          )}
        </div>
      )}
    </FieldShell>
  );
}
