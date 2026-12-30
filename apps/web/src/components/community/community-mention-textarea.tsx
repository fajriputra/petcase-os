'use client';

import { useQuery } from '@tanstack/react-query';
import { AtSign, Building2, Loader2, User } from 'lucide-react';
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import type { CommunityMentionOption } from './community.types';

interface ActiveMentionToken {
  start: number;
  end: number;
  query: string;
}

function findActiveMention(text: string, caret: number): ActiveMentionToken | null {
  const before = text.slice(0, caret);
  const match = /(?:^|\s)@([a-zA-Z0-9_]{0,24})$/.exec(before);
  if (!match) return null;
  const query = match[1] ?? '';
  const atPos = before.lastIndexOf('@');
  if (atPos < 0) return null;
  return {
    start: atPos,
    end: caret,
    query,
  };
}

export interface CommunityMentionTextareaProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  /** Hanya aktifkan query autocomplete saat pengguna sudah masuk agar tidak memicu 401. */
  mentionsEnabled?: boolean;
  /** Posisi dropdown autocomplete (`bottom` untuk composer, `top` untuk bar komentar bawah). */
  dropdownPlacement?: 'top' | 'bottom';
  className?: string;
  ariaLabel?: string;
  onSubmitShortcut?: () => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

/**
 * Textarea cerdas Komunitas Pawsnora yang mendeteksi ketikan `@...` dan menampilkan
 * saran autocomplete langsung dari `GET /community/mentions/search`.
 */
export function CommunityMentionTextarea({
  value,
  onChange,
  placeholder,
  rows = 3,
  maxLength = 3000,
  disabled = false,
  mentionsEnabled = true,
  dropdownPlacement = 'bottom',
  className,
  ariaLabel,
  onSubmitShortcut,
  textareaRef: externalRef,
}: CommunityMentionTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = externalRef ?? internalRef;

  const [activeMention, setActiveMention] = useState<ActiveMentionToken | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const debouncedQuery = useDebouncedValue(activeMention?.query ?? '', 220);

  const mentionQuery = useQuery<CommunityMentionOption[]>({
    queryKey: ['community', 'mentions', debouncedQuery],
    enabled: mentionsEnabled && activeMention !== null,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<CommunityMentionOption[]>(
        `/community/mentions/search?q=${encodeURIComponent(debouncedQuery)}`,
      );
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const options = mentionQuery.data ?? [];

  useEffect(() => {
    setHighlightedIndex(0);
  }, [debouncedQuery, options.length]);

  const syncMentionState = useCallback(
    (nextText: string, caret: number) => {
      if (!mentionsEnabled) {
        setActiveMention(null);
        return;
      }
      setActiveMention(findActiveMention(nextText, caret));
    },
    [mentionsEnabled],
  );

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    onChange(nextVal);
    syncMentionState(nextVal, e.target.selectionStart ?? nextVal.length);
  };

  const applyMention = useCallback(
    (option: CommunityMentionOption) => {
      if (!activeMention) return;
      const before = value.slice(0, activeMention.start);
      const after = value.slice(activeMention.end);
      const insertion = `@${option.handle} `;
      const nextValue = `${before}${insertion}${after}`.slice(0, maxLength);
      onChange(nextValue);
      setActiveMention(null);

      const nextCaret = Math.min(nextValue.length, before.length + insertion.length);
      window.requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCaret, nextCaret);
        }
      });
    },
    [activeMention, value, maxLength, onChange, inputRef],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (activeMention && options.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const chosen = options[highlightedIndex] ?? options[0];
        if (chosen) {
          e.preventDefault();
          applyMention(chosen);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveMention(null);
        return;
      }
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && onSubmitShortcut) {
      e.preventDefault();
      onSubmitShortcut();
    }
  };

  const showDropdown =
    mentionsEnabled && activeMention !== null && (mentionQuery.isFetching || options.length > 0);

  return (
    <div className="relative w-full">
      <textarea
        ref={inputRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onClick={(e) => {
          const target = e.currentTarget;
          syncMentionState(target.value, target.selectionStart ?? target.value.length);
        }}
        onBlur={() => {
          window.setTimeout(() => setActiveMention(null), 160);
        }}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(
          'w-full resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-mute transition-colors focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20 disabled:cursor-not-allowed disabled:bg-paper-deep/60',
          className,
        )}
      />

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Saran mention akun"
          className={cn(
            'absolute left-0 right-0 z-50 max-h-56 overflow-y-auto rounded-xl border border-line-strong bg-white p-1.5 shadow-xl animate-fade-in',
            dropdownPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
          )}
        >
          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-mute">
            <span className="inline-flex items-center gap-1">
              <AtSign className="h-3 w-3 text-forest-700" aria-hidden="true" />
              <span>Sebut akun atau mitra</span>
            </span>
            {mentionQuery.isFetching && (
              <Loader2 className="h-3 w-3 animate-spin text-forest-700" aria-hidden="true" />
            )}
          </div>

          {options.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-ink-mute">Mencari akun yang cocok…</p>
          ) : (
            options.map((opt, idx) => {
              const isBranch = opt.kind === 'BRANCH';
              const active = idx === highlightedIndex;
              return (
                <button
                  key={`${opt.kind}-${opt.id}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyMention(opt);
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                    active ? 'bg-forest-50 text-forest-900' : 'text-ink hover:bg-paper',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                      isBranch
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-forest-100 text-forest-800',
                    )}
                  >
                    {initials(opt.display_name) || (isBranch ? 'M' : 'U')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{opt.display_name}</p>
                    <p className="truncate text-[11px] text-ink-mute">@{opt.handle}</p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                      isBranch
                        ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                        : 'bg-paper-deep text-ink-soft',
                    )}
                  >
                    {isBranch ? (
                      <>
                        <Building2 className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Mitra</span>
                      </>
                    ) : (
                      <>
                        <User className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Anggota</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
