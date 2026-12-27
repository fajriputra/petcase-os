'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Copy, Loader2, MapPin, Search, Tag, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatApproxDistanceKm } from '@/components/public/branch-interactive-map.utils';
import type { PublicPromoVoucher } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';

interface StorefrontPromosModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Bila diisi, hanya memuat promo aktif cabang tertentu (Gambar 1). */
  orgSlug?: string;
  branchCode?: string;
  /** Bila diisi, mengurutkan promo terdekat dari koordinat pengguna (Gambar 3). */
  coords?: { lat: number; lng: number } | null;
  selectedPromoCode?: string;
  onApplyPromo?: (code: string) => void;
}

export function StorefrontPromosModal({
  open,
  onClose,
  title,
  subtitle,
  orgSlug,
  branchCode,
  coords,
  selectedPromoCode,
  onApplyPromo,
}: StorefrontPromosModalProps) {
  const [searchText, setSearchText] = useState('');
  const debouncedQ = useDebouncedValue(searchText.trim(), 300);

  useEffect(() => {
    if (!open) {
      setSearchText('');
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Query otomatis reset ke page 1 setiap kata kunci `debouncedQ` berubah
  const promosQuery = useInfiniteQuery({
    queryKey: ['public', 'promos-modal', orgSlug ?? 'ALL', branchCode ?? 'ALL', debouncedQ, coords],
    enabled: open,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({
        page: String(pageParam),
        page_size: '12',
      });
      if (orgSlug) qs.set('org_slug', orgSlug);
      if (branchCode) qs.set('branch_code', branchCode);
      if (debouncedQ) qs.set('q', debouncedQ);
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      return apiRequest<PublicPromoVoucher[]>(`/public/promos?${qs.toString()}`);
    },
    getNextPageParam: (lastPage) => {
      const page = lastPage.meta?.page ?? 1;
      const totalPages = lastPage.meta?.total_pages ?? 1;
      return page < totalPages ? page + 1 : undefined;
    },
  });

  const items = useMemo(() => {
    const raw = promosQuery.data?.pages.flatMap((p) => p.data) ?? [];
    const seen = new Set<string>();
    return raw.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [promosQuery.data]);
  const totalCount = promosQuery.data?.pages[0]?.meta?.total ?? items.length;

  if (!open || typeof document === 'undefined') return null;

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (
      el.scrollHeight - el.scrollTop - el.clientHeight < 140 &&
      promosQuery.hasNextPage &&
      !promosQuery.isFetchingNextPage
    ) {
      void promosQuery.fetchNextPage();
    }
  }

  function copyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      toast.success(`Kode promo ${code} disalin (perhatikan huruf besar/kecil saat menempel).`);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-ink">
                {title} ({totalCount})
              </h2>
            </div>
            {subtitle && <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar promo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-ink-mute hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-line bg-white/80 px-5 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari kode promo, nama voucher, atau nama cabang…"
              className="bg-white pl-9 pr-9"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div onScroll={handleScroll} className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {promosQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin text-forest-700" />
              <span>Memuat daftar promo aktif…</span>
            </div>
          ) : promosQuery.isError ? (
            <div className="rounded-xl border border-danger-200 bg-danger-50 p-6 text-center">
              <p className="text-sm font-semibold text-danger-700">Gagal memuat daftar promo</p>
              <p className="mt-1 text-xs text-danger-600">
                Terjadi kendala koneksi saat mengambil data voucher aktif.
              </p>
              <div className="mt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void promosQuery.refetch()}
                >
                  Coba Lagi
                </Button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-white p-8 text-center">
              <p className="text-sm font-semibold text-ink">Promo tidak ditemukan</p>
              <p className="mt-1 text-xs text-ink-soft">
                Coba ubah kata kunci pencarian Anda untuk melihat voucher aktif lainnya.
              </p>
            </div>
          ) : (
            <>
              {items.map((promo) => {
                const isApplied = Boolean(selectedPromoCode && selectedPromoCode === promo.code);
                return (
                  <div
                    key={promo.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 transition-colors',
                      isApplied ? 'border-forest-700 ring-1 ring-forest-600/20' : 'border-line',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      {!orgSlug && (
                        <p className="truncate text-[11px] font-medium text-ink-mute">
                          {promo.branch_name}
                          {promo.city ? ` · ${promo.city}` : ''}
                          {promo.distance_km !== null
                            ? ` · ${formatApproxDistanceKm(promo.distance_km)}`
                            : ''}
                        </p>
                      )}
                      <p className="truncate text-sm font-semibold text-ink">{promo.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-forest-700">
                          {promo.discount_type === 'PERCENTAGE' || promo.discount_type === 'PERCENT'
                            ? `Diskon ${Number(promo.discount_value)}%`
                            : `Potongan ${formatMoney(promo.discount_value)}`}
                        </span>
                        {Number(promo.min_order_amount ?? 0) > 0 && (
                          <span className="text-ink-mute">
                            · Min. {formatMoney(promo.min_order_amount ?? '0')}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded border border-dashed border-forest-600/50 bg-forest-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
                          {promo.code}
                        </span>
                      </div>
                      {!orgSlug && promo.city && promo.distance_km === null && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink-mute">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>{promo.city}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyCode(promo.code)}
                        title={`Salin kode ${promo.code}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper/50 text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {onApplyPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyPromo(promo.code);
                            onClose();
                          }}
                          className={cn(
                            'inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors',
                            isApplied
                              ? 'bg-forest-700 text-white'
                              : 'border border-forest-700 bg-forest-50 text-forest-800 hover:bg-forest-100',
                          )}
                        >
                          {isApplied && <Check className="h-3.5 w-3.5" />}
                          <span>{isApplied ? 'Dipakai' : 'Pakai'}</span>
                        </button>
                      ) : (
                        <Link
                          href={`/stores/${encodeURIComponent(promo.org_slug)}/${encodeURIComponent(promo.branch_code)}?promo=${encodeURIComponent(promo.code)}`}
                          onClick={onClose}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-forest-700 px-3 text-xs font-semibold text-white hover:bg-forest-800"
                        >
                          <span>Pakai di Toko</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}

              {promosQuery.hasNextPage && (
                <div className="pt-2 text-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={promosQuery.isFetchingNextPage}
                    onClick={() => void promosQuery.fetchNextPage()}
                  >
                    Muat Promo Lainnya
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
