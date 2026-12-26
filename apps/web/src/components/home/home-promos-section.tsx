'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Copy, MapPin, Tag } from 'lucide-react';
import Link from 'next/link';
import { formatApproxDistanceKm } from '@/components/public/branch-interactive-map.utils';
import type { PublicPromoVoucher } from '@/components/public/public.types';
import { apiRequest } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function HomePromosSection({ coords }: { coords: { lat: number; lng: number } | null }) {
  const query = useQuery({
    queryKey: ['public', 'home-promos', coords],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: '6' });
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      return (await apiRequest<PublicPromoVoucher[]>(`/public/promos?${qs.toString()}`)).data;
    },
  });

  const promos = query.data ?? [];
  if (query.isLoading || promos.length === 0) {
    return null;
  }

  function copyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      toast.success(`Kode promo ${code} disalin!`);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
      <div className="rounded-2xl border border-forest-200 bg-gradient-to-br from-forest-50 via-white to-paper p-6 sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Etalase Promo Publik Cabang
            </p>
            <h2 className="mt-1 font-display text-2xl tracking-tight text-ink">
              Voucher & promo aktif dari mitra terdekat
            </h2>
          </div>
          <Link
            href="/discover"
            className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
          >
            <span>Lihat semua cabang</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {promos.map((promo) => (
            <div
              key={promo.id}
              className="flex flex-col justify-between rounded-xl border border-line bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink-mute">
                      {promo.branch_name}
                    </p>
                    <h3 className="mt-0.5 text-sm font-semibold text-ink">{promo.name}</h3>
                  </div>
                  <span className="shrink-0 rounded-full bg-forest-50 px-2.5 py-0.5 text-xs font-bold text-forest-800">
                    {promo.discount_type === 'PERCENTAGE' || promo.discount_type === 'PERCENT'
                      ? `${Number(promo.discount_value)}% OFF`
                      : formatMoney(promo.discount_value)}
                  </span>
                </div>
                {(promo.city || promo.distance_km !== null) && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-ink-soft">
                    <MapPin className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                    <span>{promo.city ?? promo.province ?? 'Indonesia'}</span>
                    {promo.distance_km !== null && (
                      <strong className="font-mono text-forest-700">
                        · {formatApproxDistanceKm(promo.distance_km)}
                      </strong>
                    )}
                  </p>
                )}
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => copyCode(promo.code)}
                  className="inline-flex items-center gap-1 rounded-lg border border-dashed border-forest-700 bg-forest-50 px-2.5 py-1 font-mono text-xs font-semibold text-forest-800 hover:bg-forest-100"
                >
                  <span>{promo.code}</span>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                </button>
                <Link
                  href={`/stores/${promo.org_slug}/${promo.branch_code}?promo=${encodeURIComponent(promo.code)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-forest-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-forest-800"
                >
                  <span>Pakai di Toko</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
