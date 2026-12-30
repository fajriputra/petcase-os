'use client';

import { Bike, Check, Info, MapPin, Store, Truck } from 'lucide-react';
import type { CourierProvider } from '@/components/public/public.types';
import { CurrencyInput, DecimalUnitInput, Field } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import {
  LOCAL_COURIER_CHECKBOX_ITEMS,
  SUPPORTED_COURIER_CHOICES,
} from './ecommerce.constants';
import type { StoreProfileValues } from './ecommerce.schemas';
import type { CourierCatalogEntry } from './ecommerce.types';

interface StoreProfileLogisticsCardProps {
  values: StoreProfileValues;
  errors: Partial<Record<keyof StoreProfileValues, string>>;
  couriers: CourierProvider[];
  courierError: string | null;
  biteshipLive: boolean;
  catalogCouriers: CourierCatalogEntry[];
  canManage: boolean;
  onChange: <K extends keyof StoreProfileValues>(key: K, value: StoreProfileValues[K]) => void;
  onToggleCourier: (code: CourierProvider) => void;
}

export function StoreProfileLogisticsCard({
  values,
  errors,
  couriers,
  courierError,
  biteshipLive,
  catalogCouriers,
  canManage,
  onChange,
  onToggleCourier,
}: StoreProfileLogisticsCardProps) {
  const courierItems = [
    ...LOCAL_COURIER_CHECKBOX_ITEMS.map((item) => ({
      value: item.value,
      label: item.label,
      desc: item.desc,
      kind: item.value === 'SELF_PICKUP' ? ('pickup' as const) : ('branch' as const),
      live: false,
    })),
    ...(catalogCouriers.length > 0
      ? catalogCouriers.map((item) => ({
          value: item.provider.toUpperCase(),
          label: item.service_label,
          desc: item.eta_label,
          kind: 'third_party' as const,
          live: item.live_from_biteship,
        }))
      : SUPPORTED_COURIER_CHOICES.filter(
          (c) => c.value !== 'SELF_PICKUP' && c.value !== 'BRANCH_DRIVER',
        ).map((c) => ({
          value: c.value,
          label: c.label,
          desc: 'Kurir pihak ketiga',
          kind: 'third_party' as const,
          live: false,
        }))),
  ];

  return (
    <Panel
      title="3. Logistik & Kurir Cabang"
      description="Atur jangkauan radius kurir internal, ongkir dasar, serta pilihan metode pengiriman yang tersedia saat pembeli melakukan checkout."
      actions={
        biteshipLive ? (
          <Badge tone="ok">Biteship Terhubung (Tarif Otomatis)</Badge>
        ) : (
          <Badge tone="neutral">{couriers.length} Metode Aktif</Badge>
        )
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Radius layanan kurir cabang (km)"
            htmlFor="sp-rad"
            hint="Rentang 0,5 – 100 km. Alamat di luar radius otomatis diarahkan ke kurir pihak ketiga."
            error={errors.delivery_radius_km}
          >
            <DecimalUnitInput
              id="sp-rad"
              unit="km"
              maxDecimals={2}
              disabled={!canManage}
              invalid={Boolean(errors.delivery_radius_km)}
              placeholder="Contoh: 15"
              value={values.delivery_radius_km}
              onValueChange={(v) => onChange('delivery_radius_km', v)}
            />
          </Field>
          <Field
            label="Ongkir dasar kurir cabang (Rp)"
            htmlFor="sp-fee"
            hint="Nominal Rp 0 – Rp 10.000.000."
            error={errors.base_shipping_fee}
          >
            <CurrencyInput
              id="sp-fee"
              disabled={!canManage}
              invalid={Boolean(errors.base_shipping_fee)}
              placeholder="Contoh: 15000"
              value={values.base_shipping_fee}
              onValueChange={(v) => onChange('base_shipping_fee', v)}
            />
          </Field>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-ink">
              Metode Pengiriman &amp; Kurir yang Didukung
            </p>
            <span className="text-xs text-ink-mute">
              {values.accepts_ecommerce ? 'Wajib pilih minimal 1 metode saat toko online aktif' : 'Opsional'}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {courierItems.map((c) => {
              const selected = couriers.includes(c.value);
              const Icon = c.kind === 'pickup' ? Store : c.kind === 'branch' ? Bike : Truck;
              return (
                <button
                  key={c.value}
                  type="button"
                  disabled={!canManage}
                  onClick={() => onToggleCourier(c.value)}
                  className={cn(
                    'flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-65',
                    selected
                      ? 'border-forest-600 bg-forest-50/55 ring-1 ring-forest-600/25'
                      : 'border-line bg-white hover:border-line-strong hover:bg-paper/50',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        selected
                          ? 'bg-forest-700 text-white'
                          : 'bg-paper text-ink-soft ring-1 ring-line',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{c.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-soft">{c.desc}</p>
                      {c.live && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-ok-50 px-1.5 py-0.5 text-[10px] font-semibold text-ok-600">
                          <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                          Tarif Otomatis
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                      selected
                        ? 'border-forest-700 bg-forest-700 text-white'
                        : 'border-line-strong bg-white text-transparent',
                    )}
                    aria-hidden="true"
                  >
                    <Check className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>

          {courierError && (
            <p role="alert" className="text-xs font-medium text-danger-600">
              {courierError}
            </p>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-forest-200/80 bg-forest-50/45 px-3.5 py-2.5 text-xs text-ink-soft">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <span>
            <strong className="text-ink">Aturan Pembayaran Toko Online:</strong> Metode{' '}
            <strong>Bayar di Lokasi</strong> hanya tersedia khusus untuk pengiriman{' '}
            <strong>Ambil Sendiri di Toko</strong>. Pesanan dengan Kurir Internal Cabang atau Kurir
            Pihak Ketiga mewajibkan pembayaran lunas di muka via QRIS.
          </span>
        </div>
      </div>
    </Panel>
  );
}
