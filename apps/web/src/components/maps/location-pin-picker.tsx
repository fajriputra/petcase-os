'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { type UIEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { LocationPinPickerCanvas } from './location-pin-picker-canvas';
import type { LocationPinPickerProps } from './location-pin-picker.types';
import { formatCompactLocationLabel } from './map-label.utils';
import type { GeocodeSearchResult, GeoPoint, ReverseGeocodeResult } from './map.types';

/**
 * Pemilih titik lokasi peta interaktif (search alamat + cocokkan alamat form + GPS perangkat + drag pin).
 * Digunakan pada formulir cabang (Dashboard Bisnis) maupun pemilih lokasi manual pengguna publik.
 */
export function LocationPinPicker({
  value,
  label,
  onChange,
  disabled = false,
  suggestedAddressQuery: _suggestedAddressQuery,
  heightClassName,
  allowClear = false,
  title = 'Titik Koordinat Peta (GPS & Kurir Instan)',
  description = 'Tentukan lokasi persis pada peta agar cabang muncul akurat di pencarian GPS terdekat dan dapat menghitung ongkir kurir instan.',
}: LocationPinPickerProps) {
  const [searchText, setSearchText] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingLabel, setResolvingLabel] = useState(false);
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(label?.trim() || null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const lastAutoResolvedRef = useRef<string>('');

  const debouncedSearch = useDebouncedValue(searchText, 350);

  useEffect(() => {
    if (label?.trim()) {
      setResolvedLabel(label.trim());
    }
  }, [label]);

  // Tutup dropdown pencarian saat pengguna mengetuk luar kotak atau menekan Escape
  useEffect(() => {
    if (!showDropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDropdown(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showDropdown]);

  // Reverse-geocode otomatis saat komponen menerima koordinat tanpa label nama daerah yang jelas
  useEffect(() => {
    if (!value) {
      lastAutoResolvedRef.current = '';
      setResolvedLabel(null);
      return;
    }
    const key = `${value.lat.toFixed(4)}:${value.lng.toFixed(4)}`;
    if (lastAutoResolvedRef.current === key) return;
    lastAutoResolvedRef.current = key;

    const existing = label?.trim() ?? '';
    const hasReadableLabel =
      existing.length > 0 && !/^(?:(?:Koordinat|Pin)\s+)?-?\d+(?:\.\d+)?\s*,/i.test(existing);
    if (hasReadableLabel) {
      setResolvedLabel(existing);
      return;
    }

    let cancelled = false;
    void apiRequest<ReverseGeocodeResult>(`/public/geo/reverse?lat=${value.lat}&lng=${value.lng}`)
      .then((res) => {
        if (
          !cancelled &&
          res.data?.label &&
          !/^(?:(?:Koordinat|Pin)\s+)?-?\d+(?:\.\d+)?\s*,/i.test(res.data.label.trim())
        ) {
          setResolvedLabel(res.data.label);
        }
      })
      .catch(() => {
        // pertahankan label yang sudah ada
      });
    return () => {
      cancelled = true;
    };
  }, [value, label]);

  const searchQuery = useInfiniteQuery({
    queryKey: [
      'public',
      'geo',
      'search',
      debouncedSearch,
      value ? `${value.lat.toFixed(2)}:${value.lng.toFixed(2)}` : 'id',
    ],
    enabled: !disabled && debouncedSearch.trim().length >= 2,
    initialPageParam: 1,
    staleTime: 5 * 60_000,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({
        q: debouncedSearch.trim(),
        page: String(pageParam),
        page_size: '10',
      });
      if (value) {
        qs.set('lat', value.lat.toFixed(5));
        qs.set('lng', value.lng.toFixed(5));
      }
      return apiRequest<GeocodeSearchResult[]>(`/public/geo/search?${qs.toString()}`);
    },
    getNextPageParam: (lastPage) => {
      const page = lastPage.meta.page ?? 1;
      const totalPages = lastPage.meta.total_pages ?? 1;
      return page < totalPages ? page + 1 : undefined;
    },
  });

  const resolvePoint = useCallback(
    async (point: GeoPoint, presetLabel?: string) => {
      lastAutoResolvedRef.current = `${point.lat.toFixed(4)}:${point.lng.toFixed(4)}`;
      onChange(point, null);
      if (presetLabel) {
        setResolvedLabel(presetLabel);
        setResolvingLabel(false);
      } else {
        setResolvingLabel(true);
      }
      try {
        const res = await apiRequest<ReverseGeocodeResult>(
          `/public/geo/reverse?lat=${point.lat}&lng=${point.lng}`,
        );
        const nextLabel = presetLabel ?? res.data.label;
        setResolvedLabel(nextLabel);
        onChange(point, { ...res.data, label: nextLabel });
      } catch {
        // tetap pertahankan koordinat yang sudah dipilih
      } finally {
        setResolvingLabel(false);
      }
    },
    [onChange],
  );

  const handleUseDeviceGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Peramban tidak mendukung deteksi GPS.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const pt: GeoPoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        void resolvePoint(pt);
        toast.success('Titik GPS perangkat berhasil ditempatkan di peta.');
      },
      () => {
        setLocating(false);
        toast.error('Gagal membaca GPS perangkat. Anda bisa ketuk peta atau cari alamat.');
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }, [resolvePoint]);

  // const handleMatchFromAddress = useCallback(async () => {
  //   const query = (suggestedAddressQuery ?? '').trim();
  //   if (query.length < 3) {
  //     toast.error('Isi alamat jalan atau pilih kota/kecamatan terlebih dahulu.');
  //     return;
  //   }
  //   setAutoMatching(true);
  //   try {
  //     const res = await apiRequest<GeocodeSearchResult[]>(  
  //       `/public/geo/search?q=${encodeURIComponent(query)}&limit=1`,
  //     );
  //     const best = res.data[0];
  //     if (!best) {
  //       toast.error('Alamat belum ditemukan otomatis. Coba cari patokan terdekat di kolom peta.');
  //       return;
  //     }
  //     const pt: GeoPoint = {
  //       lat: Number(best.lat.toFixed(6)),
  //       lng: Number(best.lng.toFixed(6)),
  //     };
  //     await resolvePoint(pt, formatCompactLocationLabel(best));
  //     toast.success('Pin peta berhasil disesuaikan dengan alamat cabang.');
  //   } catch {
  //     toast.error('Gagal mencocokkan koordinat alamat saat ini.');
  //   } finally {
  //     setAutoMatching(false);
  //   }
  // }, [suggestedAddressQuery, resolvePoint]);

  const results = useMemo(
    () => searchQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [searchQuery.data],
  );

  const handleDropdownScroll = useCallback(
    (e: UIEvent<HTMLDivElement>) => {
      if (!searchQuery.hasNextPage || searchQuery.isFetchingNextPage) return;
      const el = e.currentTarget;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
        void searchQuery.fetchNextPage();
      }
    },
    [searchQuery],
  );

  return (
    <div className="space-y-3 rounded-xl border border-line bg-paper/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">{title}</p>
          <p className="mt-0.5 text-xs text-ink-soft">{description}</p>
        </div>
        {allowClear && value && !disabled && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            iconLeft={<X className="h-3.5 w-3.5" />}
            onClick={() => {
              setResolvedLabel(null);
              onChange(null, null);
            }}
          >
            Hapus Pin
          </Button>
        )}
      </div>

      {!disabled && (
        <div className="relative z-20 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div ref={searchBoxRef} className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={searchText}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setSearchText(e.target.value);
                setShowDropdown(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length > 0) {
                  e.preventDefault();
                  const first = results[0]!;
                  setShowDropdown(false);
                  setSearchText(first.label);
                  void resolvePoint(
                    { lat: Number(first.lat.toFixed(6)), lng: Number(first.lng.toFixed(6)) },
                    formatCompactLocationLabel(first),
                  );
                }
              }}
              placeholder="Cari nama jalan, komplek, kecamatan, atau landmark…"
              className="pl-9 pr-9"
            />
            {searchQuery.isFetching ? (
              <Loader2
                className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-ink-mute"
                aria-hidden="true"
              />
            ) : searchText.length > 0 ? (
              <button
                type="button"
                aria-label="Hapus pencarian alamat"
                onClick={() => {
                  setSearchText('');
                  setShowDropdown(false);
                }}
                className="absolute right-2.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-mute hover:bg-paper-deep hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}

            {showDropdown && searchText.trim().length >= 2 && (
              <div
                onScroll={handleDropdownScroll}
                className="absolute left-0 right-0 top-full z-[1100] mt-1 max-h-60 overflow-y-auto rounded-xl border border-line-strong bg-white p-1 shadow-xl"
              >
                {(searchQuery.isLoading ||
                  (searchQuery.isFetching && !searchQuery.isFetchingNextPage && results.length === 0) ||
                  searchText.trim() !== debouncedSearch.trim()) ? (
                  <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-mute">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-forest-700" aria-hidden="true" />
                    <span>Mencari lokasi…</span>
                  </div>
                ) : searchQuery.isError ? (
                  <p className="px-3 py-2.5 text-xs text-danger-600">
                    Gagal memuat saran lokasi. Coba lagi sebentar.
                  </p>
                ) : results.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-ink-mute">
                    Lokasi tidak ditemukan. Coba kata kunci nama jalan, perumahan, atau kecamatan.
                  </p>
                ) : (
                  <>
                    {results.map((item, idx) => (
                      <button
                        key={`${item.lat}-${item.lng}-${idx}`}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setShowDropdown(false);
                          setSearchText(item.label);
                          void resolvePoint(
                            { lat: Number(item.lat.toFixed(6)), lng: Number(item.lng.toFixed(6)) },
                            formatCompactLocationLabel(item),
                          );
                        }}
                        className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-forest-50/70"
                      >
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-ink">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-ink-mute">
                            {item.sublabel}
                          </span>
                        </span>
                      </button>
                    ))}
                    {searchQuery.isFetchingNextPage && (
                      <div className="flex items-center justify-center gap-1.5 py-2 text-[11px] text-ink-mute">
                        <Loader2 className="h-3 w-3 animate-spin text-forest-700" aria-hidden="true" />
                        <span>Memuat lokasi lainnya…</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* {suggestedAddressQuery !== undefined && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={autoMatching}
                iconLeft={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => void handleMatchFromAddress()}
              >
                Cocokkan Alamat
              </Button>
            )} */}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={locating}
              iconLeft={<Crosshair className="h-3.5 w-3.5" />}
              onClick={handleUseDeviceGps}
            >
              GPS Saya
            </Button>
          </div>
        </div>
      )}

      <LocationPinPickerCanvas
        value={value}
        disabled={disabled}
        heightClassName={heightClassName}
        onSelect={(pt) => void resolvePoint(pt)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5 text-ink">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
          <span className="truncate font-medium">
            {value
              ? resolvingLabel
                ? 'Mendeteksi nama lokasi…'
                : (resolvedLabel ?? (label?.trim() || 'Titik koordinat aktif di peta'))
              : 'Belum ada titik peta yang dipilih'}
          </span>
        </div>
        {value && (
          <span className="shrink-0 font-mono text-[11px] text-ink-mute tabular-nums">
            {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          </span>
        )}
      </div>
    </div>
  );
}
