'use client';

import type { ChangeEvent, FocusEvent } from 'react';
import { Combobox } from './combobox';
import type { SelectFieldProps } from './field.types';
import { FieldShell } from './field-shell';

export function SelectField({
  name,
  label,
  error,
  hint,
  optional,
  options,
  placeholder,
  searchPlaceholder,
  noOptionsText,
  pageSize,
  onSearchChange,
  loading,
  hasMore,
  onLoadMore,
  value,
  disabled,
  className = '',
  onChange,
  onBlur,
  'aria-label': ariaLabel,
}: SelectFieldProps) {
  const currentValue = value === undefined || value === null ? '' : String(value);

  return (
    <FieldShell id={name} label={label} error={error} hint={hint} optional={optional}>
      {(aria) => (
        <Combobox
          id={name}
          name={name}
          value={currentValue}
          options={options}
          placeholder={placeholder}
          searchPlaceholder={searchPlaceholder}
          noOptionsText={noOptionsText}
          pageSize={pageSize}
          onSearchChange={onSearchChange}
          loading={loading}
          hasMore={hasMore}
          onLoadMore={onLoadMore}
          disabled={disabled}
          invalid={Boolean(error)}
          className={className}
          aria-label={ariaLabel}
          aria-describedby={aria['aria-describedby']}
          aria-invalid={aria['aria-invalid']}
          onValueChange={(nextValue) => {
            onChange?.({
              target: { value: nextValue, name },
              currentTarget: { value: nextValue, name },
            } as unknown as ChangeEvent<HTMLSelectElement>);
          }}
          onBlur={() => {
            onBlur?.({
              target: { value: currentValue, name },
              currentTarget: { value: currentValue, name },
            } as unknown as FocusEvent<HTMLSelectElement>);
          }}
        />
      )}
    </FieldShell>
  );
}
