'use client';

import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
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

const DEFAULT_COMBOBOX_PAGE_SIZE = 10;

/**
 * Komponen pilihan standar Pawsnora berbasis shadcn Popover + Command (`cmdk`).
 * Mendukung infinite scroll otomatis (default 10 opsi per batch), pencarian API ber-debounce,
 * navigasi keyboard, dan status daftar kosong.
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
  pageSize = DEFAULT_COMBOBOX_PAGE_SIZE,
  onSearchChange,
  searchDebounceMs = 350,
  loading = false,
  hasMore = false,
  onLoadMore,
  onOpenChange,
  className,
  popoverClassName,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  onValueChange,
  onBlur,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [selectedCache, setSelectedCache] = useState<{ value: string; label: string } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const didMountSearchRef = useRef(false);

  const isServerSearch = Boolean(onSearchChange);
  const debouncedSearch = useDebouncedValue(searchText, searchDebounceMs);
  const onSearchChangeRef = useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;

  // Kirim kata kunci pencarian ber-debounce ke API ketika mode pencarian server aktif
  useEffect(() => {
    const callback = onSearchChangeRef.current;
    if (!callback) return;
    if (!didMountSearchRef.current) {
      didMountSearchRef.current = true;
      return;
    }
    callback(debouncedSearch.trim());
    setVisibleCount(pageSize);
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [debouncedSearch, pageSize]);

  const selectedOption = options.find((opt) => opt.value === value);
  useEffect(() => {
    if (selectedOption && value !== '') {
      setSelectedCache({ value, label: selectedOption.label });
    } else if (value === '') {
      setSelectedCache(null);
    }
  }, [selectedOption, value]);

  const filteredOptions = useMemo(() => {
    if (isServerSearch || !searchText.trim()) return options;
    const needle = searchText.trim().toLowerCase();
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(needle) || opt.value.toLowerCase().includes(needle),
    );
  }, [options, isServerSearch, searchText]);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [searchText, pageSize, open]);

  const visibleOptions = useMemo(
    () => (isServerSearch ? filteredOptions : filteredOptions.slice(0, visibleCount)),
    [isServerSearch, filteredOptions, visibleCount],
  );

  const hasLocalMore = !isServerSearch && visibleCount < filteredOptions.length;
  const canLoadMore = hasLocalMore || (hasMore && Boolean(onLoadMore));

  // Infinite scroll via IntersectionObserver di dalam daftar popover
  useEffect(() => {
    if (!open || !canLoadMore || loading) return;
    const sentinel = sentinelRef.current;
    const root = listRef.current;
    if (!sentinel || !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (hasLocalMore) {
          setVisibleCount((prev) => Math.min(prev + pageSize, filteredOptions.length));
        } else if (hasMore && onLoadMore && !loading) {
          onLoadMore();
        }
      },
      { root, rootMargin: '60px', threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    open,
    canLoadMore,
    hasLocalMore,
    hasMore,
    onLoadMore,
    loading,
    pageSize,
    filteredOptions.length,
  ]);

  const cachedLabel = selectedCache && selectedCache.value === value ? selectedCache.label : null;
  const displayLabel = selectedOption?.label ?? (value ? cachedLabel : null) ?? placeholder;
  const isPlaceholderShown =
    (!selectedOption && !cachedLabel) ||
    (value === '' && displayLabel.trim().toLowerCase().startsWith('pilih'));
  const isInvalid = Boolean(invalid || ariaInvalid);
  const hasOptions = hasSelectableOptions(options) || isServerSearch || loading;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
    if (!nextOpen) {
      setSearchText('');
      onBlur?.();
    }
  };

  const handleSelect = (nextValue: string, nextLabel: string) => {
    if (nextValue) setSelectedCache({ value: nextValue, label: nextLabel });
    onValueChange?.(nextValue);
    setOpen(false);
    onOpenChange?.(false);
    setSearchText('');
    onBlur?.();
  };

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el || !canLoadMore || loading) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
      if (hasLocalMore) {
        setVisibleCount((prev) => Math.min(prev + pageSize, filteredOptions.length));
      } else if (hasMore && onLoadMore) {
        onLoadMore();
      }
    }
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
            <Command shouldFilter={false}>
              {searchable && (
                <CommandInput
                  value={searchText}
                  onValueChange={setSearchText}
                  placeholder={searchPlaceholder}
                />
              )}
              <CommandList ref={listRef} onScroll={handleListScroll}>
                {loading && visibleOptions.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-ink-mute">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Memuat pilihan…</span>
                  </div>
                ) : visibleOptions.length === 0 ? (
                  <CommandEmpty>{emptyText}</CommandEmpty>
                ) : (
                  <CommandGroup>
                    {visibleOptions.map((opt, idx) => {
                      const isSelected = opt.value === value;
                      return (
                        <CommandItem
                          key={`${opt.value}-${idx}`}
                          value={`${opt.label} ${opt.value}`}
                          disabled={opt.disabled}
                          onSelect={() => handleSelect(opt.value, opt.label)}
                          className={cn(
                            isSelected && 'bg-forest-50/80 font-medium text-forest-900',
                          )}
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
                    {(canLoadMore || loading) && (
                      <div
                        ref={sentinelRef}
                        className="flex items-center justify-center gap-1.5 py-2 text-[11px] text-ink-mute"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            <span>Memuat lebih banyak…</span>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (hasLocalMore) {
                                setVisibleCount((prev) =>
                                  Math.min(prev + pageSize, filteredOptions.length),
                                );
                              } else if (hasMore && onLoadMore) {
                                onLoadMore();
                              }
                            }}
                            className="font-medium text-forest-700 hover:underline"
                          >
                            Gulir untuk memuat opsi lainnya…
                          </button>
                        )}
                      </div>
                    )}
                  </CommandGroup>
                )}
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
