'use client';

import { type ChangeEvent, type FocusEvent, useMemo } from 'react';
import { Combobox } from './combobox';
import { extractOptionsFromChildren } from './combobox.utils';
import type { SelectProps } from './field.types';
import type { SelectOption } from './select.types';

export function Select({
  id,
  name,
  value,
  disabled,
  invalid,
  hasError,
  options,
  placeholder,
  searchPlaceholder,
  noOptionsText,
  pageSize,
  onSearchChange,
  loading,
  hasMore,
  onLoadMore,
  className = '',
  children,
  onChange,
  onBlur,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: SelectProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const currentValue = value === undefined || value === null ? '' : String(value);

  const resolvedOptions = useMemo<SelectOption[]>(() => {
    const base = options ? [...options] : extractOptionsFromChildren(children);
    if (placeholder && !base.some((o) => o.value === '')) {
      return [{ value: '', label: placeholder }, ...base];
    }
    return base;
  }, [options, children, placeholder]);

  return (
    <Combobox
      id={id}
      name={name}
      value={currentValue}
      options={resolvedOptions}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      noOptionsText={noOptionsText}
      pageSize={pageSize}
      onSearchChange={onSearchChange}
      loading={loading}
      hasMore={hasMore}
      onLoadMore={onLoadMore}
      disabled={disabled}
      invalid={isInvalid}
      className={className}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onValueChange={(nextValue) => {
        onChange?.({
          target: { value: nextValue, name: name ?? '' },
          currentTarget: { value: nextValue, name: name ?? '' },
        } as unknown as ChangeEvent<HTMLSelectElement>);
      }}
      onBlur={() => {
        onBlur?.({
          target: { value: currentValue, name: name ?? '' },
          currentTarget: { value: currentValue, name: name ?? '' },
        } as unknown as FocusEvent<HTMLSelectElement>);
      }}
    />
  );
}
