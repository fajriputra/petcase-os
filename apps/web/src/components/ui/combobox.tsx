'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { COMBOBOX_SIZE_CLASSES } from './combobox.constants';
import type { ComboboxProps } from './combobox.types';
import { hasSelectableOptions } from './combobox.utils';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './command';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/**
 * Komponen pilihan standar PetCare OS berbasis shadcn Popover + Command (`cmdk`).
 * Mendukung pencarian tanpa border fokus aktif, navigasi keyboard, dan status daftar kosong.
 */
export function Combobox({
  id,
  name,
  value = '',
  options,
  placeholder = 'Pilih opsi…',
  searchPlaceholder = 'Cari pilihan…',
  emptyText = 'Pilihan tidak ditemukan.',
  noOptionsText = 'Belum ada pilihan tersedia.',
  disabled = false,
  invalid = false,
  size = 'md',
  align = 'start',
  searchable = true,
  className,
  popoverClassName,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  onValueChange,
  onBlur,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? placeholder;
  const isPlaceholderShown =
    !selectedOption ||
    (value === '' && selectedOption.label.trim().toLowerCase().startsWith('pilih'));
  const isInvalid = Boolean(invalid || ariaInvalid);
  const hasOptions = hasSelectableOptions(options);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      onBlur?.();
    }
  };

  const handleSelect = (nextValue: string) => {
    onValueChange?.(nextValue);
    setOpen(false);
    onBlur?.();
  };

  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            aria-invalid={isInvalid ? true : undefined}
            disabled={disabled}
            className={cn(
              'inline-flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition-all focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-paper-deep disabled:text-ink-mute',
              COMBOBOX_SIZE_CLASSES[size],
              isInvalid
                ? 'border-danger-500 bg-danger-50/40 hover:border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
                : 'border-line-strong hover:border-ink-mute focus:border-forest-600 focus:ring-forest-600/20',
              className,
            )}
          >
            <span className={cn('truncate', isPlaceholderShown ? 'text-ink-mute/85' : 'text-ink')}>
              {displayLabel}
            </span>
            <ChevronsUpDown
              className="h-4 w-4 shrink-0 text-ink-mute opacity-75"
              aria-hidden="true"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align={align}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={popoverClassName}
        >
          {hasOptions ? (
            <Command>
              {searchable && <CommandInput placeholder={searchPlaceholder} />}
              <CommandList>
                <CommandEmpty>{emptyText}</CommandEmpty>
                <CommandGroup>
                  {options.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    return (
                      <CommandItem
                        key={`${opt.value}-${idx}`}
                        value={`${opt.label} ${opt.value}`}
                        disabled={opt.disabled}
                        onSelect={() => handleSelect(opt.value)}
                        className={cn(isSelected && 'bg-forest-50/80 font-medium text-forest-900')}
                      >
                        <Check
                          className={cn(
                            'h-4 w-4 shrink-0 text-forest-700 transition-opacity',
                            isSelected ? 'opacity-100' : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{opt.label}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          ) : (
            <div className="px-4 py-6 text-center text-xs text-ink-mute">{noOptionsText}</div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
