'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CodeInput, Input } from '@/components/ui/field';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { PublicPromoVoucher } from './public.types';
import type { StorefrontPromoSelectorProps } from './storefront-promo-selector.types';

/**
 * Widget pemilih & input kode promo/voucher (Checkout Toko Online & Booking 24/7):
 * - Validasi strict case-sensitive langsung ke Backend (misal "ROMO15" != "romo15")
 * - Kode ngacak / tidak ada di cabang / kuota habis ditolak tegas & TIDAK menampilkan pesan klaim palsu
 * - Menangani error jaringan/429 dengan tombol Coba Lagi & Hapus (tidak pernah macet diam-diam)
 * - Daftar "Pilih promo" memakai search + scrollable container + Infinite Scroll DB (deduplikasi id, reset page 1 saat cari)
 */
export function StorefrontPromoSelector({
  orgSlug,
  branchCode,
  promos,
  appliedCode,
  subtotalAmount,
  validation,
  validating,
  validationError = false,
  onRetryValidation,
  mode = 'shop',
  onApplyCode,
  onClearCode,
}: StorefrontPromoSelectorProps) {
  const [manualInput, setManualInput] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [promoSearch, setPromoSearch] = useState('');
  const debouncedPromoSearch = useDebouncedValue(promoSearch.trim(), 280);

  const branchPromosQuery = useInfiniteQuery({
    queryKey: ['public', 'branch-promos-picker', orgSlug, branchCode, debouncedPromoSearch],
    enabled: listOpen,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({
        org_slug: orgSlug,
        branch_code: branchCode,
        page: String(pageParam),
        page_size: '8',
      });
      if (debouncedPromoSearch) qs.set('q', debouncedPromoSearch);
      return apiRequest<PublicPromoVoucher[]>(`/public/promos?${qs.toString()}`);
    },
    getNextPageParam: (lastPage) => {
      const page = lastPage.meta?.page ?? 1;
      const totalPages = lastPage.meta?.total_pages ?? 1;
      return page < totalPages ? page + 1 : undefined;
    },
  });

  const exactApplied = appliedCode.trim();
  const voucherExists = Boolean(validation && (validation.exists ?? validation.valid));
  const isRejectedNotFound = Boolean(
    exactApplied && !validating && !validationError && validation && !voucherExists,
  );
  // Promo diklaim hanya jika benar-benar valid ATAU belum memenuhi minimal belanja (shortfall > 0)
  const isShortfallOnly = Boolean(
    validation &&
      !validation.valid &&
      voucherExists &&
      Number(validation.shortfall_amount ?? 0) > 0,
  );
  const isHardRejected = Boolean(
    exactApplied &&
      !validating &&
      !validationError &&
      validation &&
      !validation.valid &&
      !isShortfallOnly,
  );
  const isClaimed = Boolean(
    exactApplied && !validating && !validationError && validation && (validation.valid || isShortfallOnly),
  );
  const hasDiscount = Boolean(
    validation?.valid && Number(validation.discount_amount ?? 0) > 0 && subtotalAmount > 0,
  );

  // Deduplikasi id agar clamp page > total_pages tidak menimbulkan duplikat key React
  const pickerItems = useMemo(() => {
    const raw =
      branchPromosQuery.data?.pages.flatMap((p) => p.data) ??
      (debouncedPromoSearch ? [] : promos);
    const seen = new Set<string>();
    return raw.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [branchPromosQuery.data, debouncedPromoSearch, promos]);

  const displayPromoCount = debouncedPromoSearch
    ? promos.length
    : (branchPromosQuery.data?.pages[0]?.meta?.total ?? promos.length);

  function handleApplyManual() {
    const exact = manualInput.trim();
    if (!exact) return;
    onApplyCode(exact);
  }

  function handlePickerScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (
      el.scrollHeight - el.scrollTop - el.clientHeight < 64 &&
      branchPromosQuery.hasNextPage &&
      !branchPromosQuery.isFetchingNextPage
    ) {
      void branchPromosQuery.fetchNextPage();
    }
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-forest-200/80 bg-forest-50/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-900">
          <Tag className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          <span>
            {mode === 'booking' ? 'Promo & Voucher Kunjungan' : 'Promo & Voucher Belanja'}
          </span>
        </div>
        {(promos.length > 0 || listOpen) && (
          <button
            type="button"
            onClick={() => setListOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
          >
            <span>Pilih promo ({displayPromoCount})</span>
            {listOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {exactApplied && validationError && !validating ? (
        <div className="space-y-2 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-[11.5px] text-danger-700">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Gagal memverifikasi kode promo <strong className="font-mono">{exactApplied}</strong>{' '}
                (gangguan jaringan/batas permintaan).
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClearCode();
                setManualInput('');
              }}
              aria-label="Hapus promo"
              className="shrink-0 text-danger-600 hover:text-danger-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {onRetryValidation && (
            <button
              type="button"
              onClick={onRetryValidation}
              className="inline-flex items-center gap-1 font-semibold text-danger-800 hover:underline"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Coba verifikasi lagi</span>
            </button>
          )}
        </div>
      ) : isClaimed || (exactApplied && validating) ? (
        <div
          className={cn(
            'rounded-lg border px-3 py-2 text-xs',
            validating
              ? 'border-line bg-white text-ink-soft'
              : validation?.valid
                ? 'border-forest-600/45 bg-white text-forest-900'
                : 'border-warn-600/35 bg-warn-50/80 text-warn-700',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {validating ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-forest-700" />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
              )}
              <span className="truncate font-mono font-semibold">{exactApplied}</span>
              {!validating && validation?.valid && (
                <span className="shrink-0 rounded-full bg-forest-50 px-2 py-0.5 text-[10.5px] font-semibold text-forest-800">
                  {hasDiscount && validation
                    ? `Diklaim · -${formatMoney(validation.discount_amount)}`
                    : 'Promo Diklaim'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                onClearCode();
                setManualInput('');
              }}
              aria-label="Hapus promo terpilih"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-mute hover:bg-paper-deep hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {validating ? (
            <p className="mt-1 text-[11px] text-ink-mute">Memverifikasi kode promo ke cabang…</p>
          ) : mode === 'booking' && validation?.valid ? (
            <p className="mt-1 text-[11px] text-forest-700">
              {validation.name ?? 'Promo cabang'} diklaim &amp; siap diterapkan staf saat kunjungan.
            </p>
          ) : subtotalAmount <= 0 && mode === 'shop' && (validation?.valid || isShortfallOnly) ? (
            <p className="mt-1 text-[11px] text-forest-700">
              Promo <strong>{validation?.name ?? exactApplied}</strong> berhasil diklaim! Tambahkan
              produk ke keranjang agar potongan otomatis dihitung.
            </p>
          ) : hasDiscount && validation?.name ? (
            <p className="mt-1 text-[11px] text-forest-700">
              {validation.name} aktif di pesanan ini.
            </p>
          ) : validation?.reason ? (
            <p className="mt-1 text-[11px] font-medium">{validation.reason}</p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <CodeInput
              mode="promo"
              value={manualInput}
              onValueChange={setManualInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApplyManual();
                }
              }}
              placeholder="Ketik kode promo (peka huruf besar/kecil)…"
              className="h-9 bg-white text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!manualInput.trim() || validating}
              loading={validating}
              onClick={handleApplyManual}
            >
              Terapkan
            </Button>
          </div>

          {(isRejectedNotFound || isHardRejected) && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-[11.5px] text-danger-700">
              <div className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {validation?.reason ||
                    `Kode promo "${exactApplied}" tidak ditemukan di cabang ini (pastikan huruf besar/kecil sesuai).`}
                </span>
              </div>
              <button
                type="button"
                onClick={onClearCode}
                aria-label="Tutup pesan error promo"
                className="shrink-0 text-danger-600 hover:text-danger-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {listOpen && (
        <div className="space-y-2 border-t border-forest-200/70 pt-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={promoSearch}
              onChange={(e) => setPromoSearch(e.target.value)}
              placeholder="Cari kode atau nama promo cabang…"
              className="h-8 bg-white pl-8 pr-8 text-xs"
            />
            {promoSearch && (
              <button
                type="button"
                onClick={() => setPromoSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            onScroll={handlePickerScroll}
            className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5"
          >
            {branchPromosQuery.isLoading ? (
              <div className="flex items-center justify-center gap-1.5 py-6 text-[11px] text-ink-soft">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-forest-700" />
                <span>Memuat promo cabang…</span>
              </div>
            ) : branchPromosQuery.isError ? (
              <div className="py-4 text-center text-[11px] text-danger-600">
                <p>Gagal memuat daftar promo cabang.</p>
                <button
                  type="button"
                  onClick={() => void branchPromosQuery.refetch()}
                  className="mt-1 font-semibold underline"
                >
                  Coba lagi
                </button>
              </div>
            ) : pickerItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-ink-mute">
                Promo tidak ditemukan untuk kata kunci tersebut.
              </p>
            ) : (
              <>
                {pickerItems.map((promo) => {
                  const isSelected = isClaimed && promo.code === exactApplied;
                  const minOrder = Number(promo.min_order_amount ?? 0);
                  const meetsMin = subtotalAmount >= minOrder;
                  return (
                    <button
                      key={promo.id}
                      type="button"
                      onClick={() => {
                        setManualInput('');
                        onApplyCode(promo.code);
                        setListOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                        isSelected
                          ? 'border-forest-700 bg-white text-forest-900 shadow-2xs'
                          : 'border-line bg-white/90 text-ink hover:border-forest-600/50 hover:bg-white',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-forest-800">
                            {promo.code}
                          </span>
                          <span className="text-[11px] font-semibold text-forest-700">
                            {promo.discount_type === 'PERCENTAGE' ||
                            promo.discount_type === 'PERCENT'
                              ? `Diskon ${Number(promo.discount_value)}%`
                              : `Potongan ${formatMoney(promo.discount_value)}`}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-ink-soft">{promo.name}</p>
                        {minOrder > 0 && mode === 'shop' && (
                          <p
                            className={cn(
                              'text-[10px]',
                              meetsMin ? 'text-ok-600' : 'text-ink-mute',
                            )}
                          >
                            Min. belanja {formatMoney(String(minOrder))}
                            {subtotalAmount > 0 && !meetsMin
                              ? ` (kurang ${formatMoney(String(minOrder - subtotalAmount))})`
                              : ''}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold',
                          isSelected
                            ? 'bg-forest-700 text-white'
                            : 'border border-forest-600/40 bg-forest-50 text-forest-800',
                        )}
                      >
                        {isSelected ? 'Dipakai' : 'Pakai'}
                      </span>
                    </button>
                  );
                })}
                {branchPromosQuery.hasNextPage && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      disabled={branchPromosQuery.isFetchingNextPage}
                      onClick={() => void branchPromosQuery.fetchNextPage()}
                      className="text-[11px] font-semibold text-forest-700 hover:underline disabled:opacity-50"
                    >
                      {branchPromosQuery.isFetchingNextPage
                        ? 'Memuat promo lainnya…'
                        : 'Muat promo lainnya'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
