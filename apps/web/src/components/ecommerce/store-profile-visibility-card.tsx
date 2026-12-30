'use client';

import {
  AlertTriangle,
  Award,
  CalendarCheck2,
  Eye,
  QrCode,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { CheckboxField, CurrencyInput, Field, PercentInput } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { StoreProfileValues } from './ecommerce.schemas';

interface StoreProfileVisibilityCardProps {
  values: StoreProfileValues;
  errors: Partial<Record<keyof StoreProfileValues, string>>;
  canManage: boolean;
  isFeatured: boolean;
  featuredTagline: string | null;
  onChange: <K extends keyof StoreProfileValues>(key: K, value: StoreProfileValues[K]) => void;
}

const SAMPLE_SERVICE_PRICE = 150_000;

export function StoreProfileVisibilityCard({
  values,
  errors,
  canManage,
  isFeatured,
  featuredTagline,
  onChange,
}: StoreProfileVisibilityCardProps) {
  const showUnlistedWarning =
    !values.is_listed && (values.accepts_online_booking || values.accepts_ecommerce);

  const dpNum = Number(values.booking_deposit_value || 0);
  const previewDpAmount =
    values.require_booking_deposit && Number.isFinite(dpNum) && dpNum > 0
      ? values.booking_deposit_type === 'PERCENTAGE'
        ? Math.min(SAMPLE_SERVICE_PRICE, Math.round((SAMPLE_SERVICE_PRICE * Math.min(100, dpNum)) / 100))
        : Math.min(SAMPLE_SERVICE_PRICE, dpNum)
      : 0;

  return (
    <Panel
      title="1. Visibilitas Publik & Booking Hybrid DP"
      description="Kendalikan apakah cabang tampil di direktori publik Pawsnora, menerima booking 24/7, membuka etalase toko, dan mengatur aturan DP booking online."
    >
      <div className="space-y-5">
        {/* 3 Status Switch Cards */}
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              key: 'is_listed' as const,
              name: 'sp-listed',
              icon: Eye,
              label: 'Tampilkan di Direktori Publik',
              description: 'Muncul di pencarian /discover, peta lokasi, dan /emergency.',
              checked: values.is_listed,
            },
            {
              key: 'accepts_online_booking' as const,
              name: 'sp-booking',
              icon: CalendarCheck2,
              label: 'Terima Booking Online 24/7',
              description: 'Pemilik hewan dapat memesan jadwal layanan langsung.',
              checked: values.accepts_online_booking,
            },
            {
              key: 'accepts_ecommerce' as const,
              name: 'sp-ecom',
              icon: ShoppingBag,
              label: 'Aktifkan Belanja Toko Online',
              description: 'Buka katalog produk ritel & checkout pengiriman kurir.',
              checked: values.accepts_ecommerce,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className={cn(
                  'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-all',
                  item.checked
                    ? 'border-forest-600/45 bg-forest-50/45 shadow-2xs'
                    : 'border-line bg-paper/35',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-lg',
                      item.checked
                        ? 'bg-forest-700 text-white'
                        : 'bg-white text-ink-mute ring-1 ring-line',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <Badge tone={item.checked ? 'ok' : 'neutral'}>
                    {item.checked ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
                <CheckboxField
                  name={item.name}
                  label={item.label}
                  description={item.description}
                  disabled={!canManage}
                  checked={item.checked}
                  onChange={(e) => onChange(item.key, e.target.checked)}
                />
              </div>
            );
          })}
        </div>

        {/* Warning Banner saat Direktori Publik nonaktif namun fitur publik masih menyala */}
        {showUnlistedWarning && (
          <div className="flex items-start gap-2.5 rounded-xl border border-warn-500/45 bg-warn-50/80 px-4 py-3 text-xs leading-relaxed text-warn-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Cabang sedang disembunyikan dari Direktori Publik</p>
              <p className="mt-0.5 text-ink-soft">
                Fitur Booking Online atau Toko Online tidak dapat diakses pelanggan selama{' '}
                <strong>Tampilkan di Direktori Publik</strong> masih nonaktif. Aktifkan visibilitas
                publik bila ingin mulai menerima kunjungan dan pesanan online.
              </p>
            </div>
          </div>
        )}

        {/* Pengaturan DP Booking Online (Mode Hybrid — Default OFF) */}
        <div className="space-y-4 rounded-xl border border-line bg-paper/35 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span
                className={cn(
                  'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                  values.require_booking_deposit
                    ? 'bg-forest-700 text-white'
                    : 'bg-white text-ink-soft ring-1 ring-line',
                )}
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-ink">
                    Pengaturan DP Booking Online (Opsional / Mode Hybrid)
                  </p>
                  <Badge tone={values.require_booking_deposit ? 'forest' : 'neutral'}>
                    {values.require_booking_deposit ? 'DP QRIS Aktif' : 'Bayar di Klinik (Default)'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Secara bawaan pelanggan cukup memesan jadwal dan membayar di klinik setelah
                  layanan selesai. Aktifkan DP QRIS bila cabang ingin mewajibkan uang muka untuk
                  mencegah batal mendadak (no-show).
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-white px-3.5 py-2.5">
            <CheckboxField
              name="sp-require-booking-dp"
              label="Wajibkan DP Booking Online via QRIS Statis Cabang"
              description="Jika nonaktif, booking langsung masuk tanpa kewajiban transfer uang muka."
              disabled={!canManage || !values.accepts_online_booking}
              checked={values.require_booking_deposit}
              onChange={(e) => onChange('require_booking_deposit', e.target.checked)}
            />
          </div>

          {values.require_booking_deposit && (
            <div className="grid gap-4 rounded-xl border border-forest-200 bg-white p-4 md:grid-cols-12">
              <div className="space-y-2 md:col-span-5">
                <p className="text-xs font-semibold text-ink">Skema Perhitungan DP</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'FIXED' as const, label: 'Nominal Tetap (Rp)' },
                    { value: 'PERCENTAGE' as const, label: 'Persentase (%)' },
                  ].map((opt) => {
                    const active = values.booking_deposit_type === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!canManage}
                        onClick={() => {
                          onChange('booking_deposit_type', opt.value);
                          if (opt.value === 'PERCENTAGE' && Number(values.booking_deposit_value) > 100) {
                            onChange('booking_deposit_value', '30');
                          } else if (opt.value === 'FIXED' && Number(values.booking_deposit_value) <= 100) {
                            onChange('booking_deposit_value', '50000');
                          }
                        }}
                        className={cn(
                          'rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                          active
                            ? 'border-forest-700 bg-forest-700 text-white'
                            : 'border-line bg-paper/50 text-ink-soft hover:bg-paper-deep hover:text-ink',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-3">
                <Field
                  label={
                    values.booking_deposit_type === 'PERCENTAGE'
                      ? 'Persentase DP (1–100%)'
                      : 'Nominal DP (Rp)'
                  }
                  htmlFor="sp-dp-val"
                  error={errors.booking_deposit_value}
                >
                  {values.booking_deposit_type === 'PERCENTAGE' ? (
                    <PercentInput
                      id="sp-dp-val"
                      disabled={!canManage}
                      invalid={Boolean(errors.booking_deposit_value)}
                      placeholder="30"
                      value={values.booking_deposit_value}
                      onValueChange={(v) => onChange('booking_deposit_value', v)}
                    />
                  ) : (
                    <CurrencyInput
                      id="sp-dp-val"
                      disabled={!canManage}
                      invalid={Boolean(errors.booking_deposit_value)}
                      placeholder="50000"
                      value={values.booking_deposit_value}
                      onValueChange={(v) => onChange('booking_deposit_value', v)}
                    />
                  )}
                </Field>
              </div>

              <div className="flex flex-col justify-center rounded-xl border border-forest-200/80 bg-forest-50/55 px-3.5 py-2.5 text-xs md:col-span-4">
                <span className="inline-flex items-center gap-1 font-semibold text-forest-900">
                  <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  Pratinjau Live DP Booking
                </span>
                <p className="mt-1 text-[11px] text-ink-soft">
                  Contoh layanan {formatMoney(String(SAMPLE_SERVICE_PRICE))} → DP wajib:{' '}
                  <strong className="font-mono text-forest-900">
                    {formatMoney(String(previewDpAmount))}
                  </strong>
                </p>
                <p className="mt-0.5 text-[10.5px] text-ink-mute">
                  Sisa {formatMoney(String(Math.max(0, SAMPLE_SERVICE_PRICE - previewDpAmount)))}{' '}
                  dibayar di klinik saat selesai.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Status Mitra Unggulan (Baca Saja) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn-500/35 bg-warn-50/40 px-4 py-3">
          <div className="flex items-center gap-2 text-xs">
            <Award className="h-4 w-4 shrink-0 text-warn-700" aria-hidden="true" />
            <div>
              <span className="font-semibold text-warn-900">Status Mitra Unggulan:</span>{' '}
              <span className="text-ink-soft">
                {isFeatured
                  ? `Cabang diprioritaskan di direktori kota${featuredTagline ? ` · "${featuredTagline}"` : ''}.`
                  : 'Standar — slot promosi prioritas dikelola oleh tim Pawsnora.'}
              </span>
            </div>
          </div>
          <Badge tone={isFeatured ? 'ochre' : 'neutral'}>
            {isFeatured ? 'Aktif Unggulan' : 'Standar'}
          </Badge>
        </div>
      </div>
    </Panel>
  );
}
