'use client';

import {
  AlertTriangle,
  Banknote,
  Bike,
  Check,
  Clock,
  Info,
  LocateFixed,
  MapPin,
  Minus,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, PhoneInput, Textarea } from '@/components/ui/field';
import { describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { BranchStorefrontCheckoutDrawerProps } from './branch-storefront-checkout-drawer.types';
import type {
  CourierProvider,
  DeliveryMethod,
  PublicCheckoutDeliveryOption,
  PublicCheckoutPaymentOption,
  StorefrontCartEntry,
} from './public.types';
import { StorefrontPromoSelector } from './storefront-promo-selector';

const STOREFRONT_CHECKOUT_FORM_ID = 'storefront-checkout-form';

function StepCardHeader({
  step,
  title,
  action,
}: {
  step: number;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-3">
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-700 font-mono text-xs font-bold text-white shadow-sm">
          {step}
        </span>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
      </div>
      {action}
    </div>
  );
}

function getDeliveryVisual(delivery: PublicCheckoutDeliveryOption): {
  Icon: typeof Store;
  priceBadge: string;
  isFree: boolean;
} {
  if (delivery.method === 'PICKUP') {
    return { Icon: Store, priceBadge: 'Gratis', isFree: true };
  }
  const fees = delivery.couriers
    .map((c) => Number(c.estimated_fee))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const minFee = fees.length > 0 ? Math.min(...fees) : 0;
  const priceBadge = minFee <= 0 ? 'Gratis' : `Mulai ${formatMoney(String(minFee))}`;

  if (delivery.method === 'BRANCH_COURIER') {
    return { Icon: Truck, priceBadge, isFree: minFee <= 0 };
  }
  const hasInstant = delivery.couriers.some((c) =>
    /GOJEK|GOSEND|GRAB|LALAMOVE|INSTANT/i.test(c.provider),
  );
  return {
    Icon: hasInstant ? Bike : Package,
    priceBadge,
    isFree: minFee <= 0,
  };
}

function getPaymentVisual(pay: PublicCheckoutPaymentOption): {
  Icon: typeof QrCode;
  badgeText: string;
  badgeTone: string;
} {
  if (pay.method === 'QRIS_DYNAMIC') {
    return {
      Icon: QrCode,
      badgeText: pay.provider_label ? `Otomatis · ${pay.provider_label}` : 'Verifikasi Otomatis',
      badgeTone: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    };
  }
  if (pay.method === 'QRIS_STATIC') {
    return {
      Icon: QrCode,
      badgeText: 'Unggah Bukti Bayar',
      badgeTone: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    };
  }
  return {
    Icon: Banknote,
    badgeText: 'Bayar di Kasir',
    badgeTone: 'bg-paper-deep text-ink-soft ring-line',
  };
}

function StorefrontCartRowQtyInput({
  item,
  maxStock,
  onSetQty,
}: {
  item: StorefrontCartEntry;
  maxStock: number | null;
  onSetQty: (variantId: string, nextQty: number) => void;
}) {
  const [draft, setDraft] = useState(String(item.quantity));

  useEffect(() => {
    setDraft(String(item.quantity));
  }, [item.quantity]);

  function handleChange(rawValue: string) {
    const digits = rawValue.replace(/[^\d]/g, '');
    if (digits === '') {
      setDraft('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    if (Number.isNaN(parsed)) {
      setDraft('');
      return;
    }
    if (parsed === 0) {
      setDraft('0');
      return;
    }
    if (maxStock !== null && parsed > maxStock) {
      setDraft(String(maxStock));
      onSetQty(item.variant_id, parsed);
      return;
    }
    setDraft(String(parsed));
    onSetQty(item.variant_id, parsed);
  }

  function commitDraft() {
    const trimmed = draft.trim();
    if (trimmed === '') {
      setDraft(String(item.quantity));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(item.quantity));
      return;
    }
    if (parsed <= 0) {
      onSetQty(item.variant_id, 0);
      return;
    }
    if (maxStock !== null && parsed > maxStock) {
      setDraft(String(maxStock));
      onSetQty(item.variant_id, parsed);
      return;
    }
    setDraft(String(parsed));
    if (parsed !== item.quantity) {
      onSetQty(item.variant_id, parsed);
    }
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={`Jumlah ${item.product_name}`}
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(item.quantity));
          e.currentTarget.blur();
        }
      }}
      className="h-8 w-11 border-x border-line bg-white text-center font-mono text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-inset focus:ring-forest-600"
    />
  );
}

/**
 * Slide-over Checkout Drawer 3-Langkah Visual dengan fixed bottom footer:
 * 1. Ringkasan Keranjang & Promo
 * 2. Data Penerima & Pengiriman (kartu radio ikon interaktif + sub-kurir)
 * 3. Metode Pembayaran & Total (kartu radio QRIS / Bayar di Lokasi + ringkasan & persetujuan)
 */
export function BranchStorefrontCheckoutDrawer({
  open,
  onClose,
  profile,
  promos,
  checkoutOptions,
  isLoggedInAutofilled = false,
  cart,
  totalCartQty,
  stockMap,
  onClearCart,
  onRemoveItem,
  onDecrementItem,
  onIncrementItem,
  onSetItemQty,
  values,
  errors,
  onChangeField,
  onSelectDeliveryMethod,
  onSelectPaymentMethod,
  deliveryMethods,
  availablePaymentMethods,
  activeDeliveryObj,
  activeCourierObj,
  podAutoSwitchedNotice,
  courierBlockedByMissingQris,
  coords,
  locating,
  onRequestGps,
  onOpenLocationPicker,
  quoteData,
  quoteError,
  isQuoteError,
  estimatedEta,
  destRegion,
  onDestRegionChange,
  activePromoCode,
  voucherValidation,
  voucherValidating,
  voucherValidationError,
  onRetryVoucherValidation,
  onApplyPromoCode,
  onClearPromoCode,
  subtotalAmount,
  validatedDiscountAmount,
  estimatedShipping,
  estimatedGrandTotal,
  consentAccepted,
  consentError,
  onConsentChange,
  checkoutPending,
  onSubmitForm,
}: BranchStorefrontCheckoutDrawerProps) {
  return (
    <Drawer
      open={open}
      size="lg"
      title={`Keranjang & Checkout (${totalCartQty})`}
      description={`Selesaikan pesanan Anda di ${profile.branch_name} dalam 3 langkah mudah.`}
      onClose={onClose}
      footer={
        cart.length > 0 ? (
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-left">
              <div className="flex items-center gap-2">
                <p className="text-[11px] font-medium text-ink-mute">Estimasi Total</p>
                {validatedDiscountAmount > 0 && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                    Hemat {formatMoney(String(validatedDiscountAmount))}
                  </span>
                )}
              </div>
              <p className="font-mono text-lg font-bold leading-tight text-forest-800">
                {formatMoney(String(estimatedGrandTotal))}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={checkoutPending}
                onClick={onClose}
              >
                Tambah Produk
              </Button>
              <Button
                type="submit"
                form={STOREFRONT_CHECKOUT_FORM_ID}
                loading={checkoutPending}
                disabled={cart.length === 0 || courierBlockedByMissingQris}
                iconLeft={<ShoppingCart className="h-4 w-4" />}
              >
                Buat Pesanan
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={onClose}>
            Tambah Produk
          </Button>
        )
      }
    >
      {cart.length === 0 ? (
        <EmptyState
          compact
          icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
          title="Keranjang belanja masih kosong"
          description="Pilih produk dari katalog ritel cabang ini untuk mulai memesan."
        />
      ) : (
        <form
          id={STOREFRONT_CHECKOUT_FORM_ID}
          noValidate
          onSubmit={onSubmitForm}
          className="space-y-5"
        >
          {/* LANGKAH 1: Ringkasan Keranjang & Promo */}
          <section className="space-y-4 rounded-2xl border border-line bg-paper/40 p-4">
            <StepCardHeader
              step={1}
              title={`Ringkasan Keranjang & Promo (${cart.length} produk · ${totalCartQty} item)`}
              action={
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Kosongkan keranjang
                </button>
              }
            />

            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {cart.map((item) => {
                const maxStock = stockMap.has(item.variant_id)
                  ? (stockMap.get(item.variant_id) ?? null)
                  : null;
                const atMax = maxStock !== null && item.quantity >= maxStock;
                const lineTotal = Number(item.sell_price) * item.quantity;
                const cleanVariant = item.variant_name?.trim() ?? '';
                const showVariant =
                  Boolean(cleanVariant) &&
                  cleanVariant.toLowerCase() !== item.product_name.trim().toLowerCase() &&
                  !['standar', 'standard', 'default'].includes(cleanVariant.toLowerCase());

                return (
                  <li key={item.variant_id} className="space-y-2.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug text-ink">
                          {item.product_name}
                        </p>
                        {showVariant && (
                          <p className="text-xs text-ink-soft">{cleanVariant}</p>
                        )}
                        <p className="mt-0.5 font-mono text-xs text-ink-mute">
                          {formatMoney(item.sell_price)} / unit
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.product_name}`}
                        onClick={() => onRemoveItem(item.variant_id)}
                        className="rounded-lg p-1.5 text-ink-mute transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-line bg-paper/40">
                        <button
                          type="button"
                          aria-label={`Kurangi jumlah ${item.product_name}`}
                          onClick={() => onDecrementItem(item.variant_id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-l-lg text-ink transition-colors hover:bg-white"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <StorefrontCartRowQtyInput
                          item={item}
                          maxStock={maxStock}
                          onSetQty={onSetItemQty}
                        />
                        <button
                          type="button"
                          aria-label={`Tambah jumlah ${item.product_name}`}
                          disabled={atMax}
                          onClick={() => onIncrementItem(item.variant_id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-r-lg text-ink transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <span className="whitespace-nowrap font-mono text-sm font-bold text-forest-800">
                        {formatMoney(String(lineTotal))}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            <StorefrontPromoSelector
              orgSlug={profile.org_slug}
              branchCode={profile.branch_code}
              promos={promos}
              appliedCode={activePromoCode}
              subtotalAmount={subtotalAmount}
              validation={voucherValidation}
              validating={voucherValidating}
              validationError={voucherValidationError}
              onRetryValidation={onRetryVoucherValidation}
              onApplyCode={onApplyPromoCode}
              onClearCode={onClearPromoCode}
            />
          </section>

          {/* LANGKAH 2: Data Penerima & Pengiriman */}
          <section className="space-y-4 rounded-2xl border border-line bg-paper/40 p-4">
            <StepCardHeader
              step={2}
              title="Data Penerima & Pengiriman"
              action={
                isLoggedInAutofilled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Terisi dari akun
                  </span>
                ) : undefined
              }
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field
                label="Nama penerima"
                htmlFor="sf-name"
                required
                error={errors.customer_name}
              >
                <Input
                  id="sf-name"
                  placeholder="Masukkan nama lengkap penerima"
                  invalid={Boolean(errors.customer_name)}
                  value={values.customer_name}
                  onChange={(e) => onChangeField('customer_name', e.target.value)}
                />
              </Field>
              <Field
                label="Nomor WhatsApp"
                htmlFor="sf-phone"
                required
                error={errors.customer_phone}
              >
                <PhoneInput
                  id="sf-phone"
                  placeholder="Contoh: 081234567890"
                  invalid={Boolean(errors.customer_phone)}
                  value={values.customer_phone}
                  onValueChange={(v) => onChangeField('customer_phone', v)}
                />
              </Field>
            </div>

            <Field
              label="Email penerima (opsional)"
              htmlFor="sf-email"
              hint="Untuk menerima konfirmasi & update resi otomatis via email."
              error={errors.customer_email}
            >
              <Input
                id="sf-email"
                type="email"
                placeholder="contoh@email.com"
                invalid={Boolean(errors.customer_email)}
                value={values.customer_email}
                onChange={(e) => onChangeField('customer_email', e.target.value)}
              />
            </Field>

            {/* Kartu Radio Ikon Metode Pengiriman */}
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-ink">
                Metode pengiriman <span className="text-rose-600">*</span>
              </p>
              <div
                role="radiogroup"
                aria-label="Pilih metode pengiriman"
                className="grid gap-2.5"
              >
                {deliveryMethods.map((delivery) => {
                  const isSelected = values.delivery_method === delivery.method;
                  const { Icon, priceBadge, isFree } = getDeliveryVisual(delivery);
                  return (
                    <button
                      key={delivery.method}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => onSelectDeliveryMethod(delivery.method as DeliveryMethod)}
                      className={cn(
                        'touch-press flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
                        isSelected
                          ? 'border-forest-700 bg-forest-50/75 ring-2 ring-forest-600/20'
                          : 'border-line bg-white hover:border-forest-500/60 hover:bg-paper/40',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                          isSelected
                            ? 'bg-forest-700 text-white shadow-sm'
                            : 'bg-paper-deep text-forest-800',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">{delivery.label}</span>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ring-1 ring-inset',
                              isFree
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                : 'bg-paper-deep text-ink ring-line',
                            )}
                          >
                            {priceBadge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                          {delivery.description}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          isSelected
                            ? 'border-forest-700 bg-forest-700 text-white'
                            : 'border-line-strong bg-white',
                        )}
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pemilih Layanan Sub-Kurir (bila lebih dari 1 layanan seperti Biteship) */}
            {activeDeliveryObj.couriers.length > 1 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-ink">
                    Pilih layanan kurir <span className="text-rose-600">*</span>
                  </p>
                  <span className="text-[11px] text-ink-mute">
                    {activeDeliveryObj.couriers.length} opsi tersedia
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Pilih layanan kurir"
                  className="grid max-h-60 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2"
                >
                  {activeDeliveryObj.couriers.map((courier) => {
                    const isSelected = values.courier_provider === courier.provider;
                    const feeVal = Number(courier.estimated_fee);
                    const liveEta =
                      isSelected && quoteData?.eta_label ? quoteData.eta_label : courier.eta_label;
                    const liveFee =
                      isSelected && quoteData?.total_shipping_fee
                        ? Number(quoteData.total_shipping_fee)
                        : feeVal;

                    return (
                      <button
                        key={courier.provider}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() =>
                          onChangeField('courier_provider', courier.provider as CourierProvider)
                        }
                        className={cn(
                          'touch-press flex flex-col justify-between gap-2 rounded-xl border p-3 text-left transition-all',
                          isSelected
                            ? 'border-forest-700 bg-white ring-2 ring-forest-600/20'
                            : 'border-line bg-white/90 hover:border-forest-500/50 hover:bg-white',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold leading-snug text-ink">
                            {courier.label}
                          </span>
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                              isSelected
                                ? 'border-forest-700 bg-forest-700 text-white'
                                : 'border-line-strong bg-white',
                            )}
                            aria-hidden="true"
                          >
                            {isSelected && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md bg-paper px-2 py-0.5 text-[10.5px] font-medium text-ink-soft">
                            <Clock className="h-3 w-3 text-forest-700" aria-hidden="true" />
                            <span>{liveEta || 'Estimasi reguler'}</span>
                          </span>
                          <span className="font-mono text-xs font-bold text-forest-800">
                            {liveFee > 0 ? formatMoney(String(liveFee)) : 'Gratis'}
                          </span>
                        </div>

                        {(courier.source === 'BITESHIP_LIVE' ||
                          (isSelected && quoteData?.mode === 'LIVE')) && (
                          <span className="w-fit rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                            Tarif kurir otomatis
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : activeCourierObj ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-ink-soft">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                  <span>
                    <strong className="text-ink">{activeCourierObj.label}</strong>
                    {estimatedEta ? ` · ${estimatedEta}` : ''}
                  </span>
                </div>
                <span className="font-mono font-semibold text-forest-800">
                  {estimatedShipping === 0 ? 'Gratis' : formatMoney(String(estimatedShipping))}
                </span>
              </div>
            ) : null}

            {values.delivery_method === 'BRANCH_COURIER' && !coords && (
              <div className="space-y-2 rounded-xl border border-amber-400/55 bg-amber-50/85 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                <div className="flex items-start gap-2">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>
                    Koordinat lokasi tujuan belum aktif.{' '}
                    {profile.delivery_radius_km
                      ? `Kurir cabang melayani jarak maksimal ${profile.delivery_radius_km} km. `
                      : ''}
                    Aktifkan lokasi GPS atau pilih pin alamat agar jarak jangkauan kurir cabang
                    dapat diverifikasi, atau pilih kurir pihak ketiga.
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 pl-5">
                  <button
                    type="button"
                    disabled={locating}
                    onClick={onRequestGps}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-forest-700 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-forest-800 disabled:opacity-60"
                  >
                    <LocateFixed className="h-3 w-3" aria-hidden="true" />
                    <span>{locating ? 'Mendeteksi…' : 'Aktifkan GPS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLocationPicker}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[11px] font-semibold text-ink transition-colors hover:bg-paper"
                  >
                    <MapPin className="h-3 w-3 text-forest-700" aria-hidden="true" />
                    <span>Pilih Pin Alamat</span>
                  </button>
                </div>
              </div>
            )}

            {values.delivery_method === 'BRANCH_COURIER' && coords && isQuoteError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/50 bg-rose-50/85 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-rose-800">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <span>
                  {describeApiError(
                    quoteError,
                    'Alamat berada di luar jangkauan kurir cabang. Pilih kurir pihak ketiga.',
                  )}
                </span>
              </div>
            )}

            {values.delivery_method !== 'PICKUP' && (
              <div className="space-y-3 rounded-xl border border-line bg-white p-3.5">
                <IndonesiaRegionFields
                  idPrefix="sf-dest"
                  value={destRegion}
                  onChange={onDestRegionChange}
                />
                <Field
                  label="Detail jalan / nomor rumah / patokan"
                  htmlFor="sf-addr"
                  required
                  error={errors.shipping_address}
                >
                  <Textarea
                    id="sf-addr"
                    rows={2}
                    placeholder="Tulis nama jalan, nomor rumah, RT/RW, dan patokan…"
                    invalid={Boolean(errors.shipping_address)}
                    value={values.shipping_address ?? ''}
                    onChange={(e) => onChangeField('shipping_address', e.target.value)}
                  />
                </Field>
              </div>
            )}

            <Field label="Catatan pesanan (opsional)" htmlFor="sf-notes">
              <Input
                id="sf-notes"
                placeholder="Contoh: Titip di pos satpam bila tidak di rumah"
                value={values.notes ?? ''}
                onChange={(e) => onChangeField('notes', e.target.value)}
              />
            </Field>
          </section>

          {/* LANGKAH 3: Metode Pembayaran & Total */}
          <section className="space-y-4 rounded-2xl border border-line bg-paper/40 p-4">
            <StepCardHeader step={3} title="Metode Pembayaran & Total" />

            {/* Kartu Radio Ikon Metode Pembayaran */}
            {!courierBlockedByMissingQris && availablePaymentMethods.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-ink">
                  Pilih metode pembayaran <span className="text-rose-600">*</span>
                </p>
                <div
                  role="radiogroup"
                  aria-label="Pilih metode pembayaran"
                  className="grid gap-2.5"
                >
                  {availablePaymentMethods.map((pay) => {
                    const isSelected = values.payment_method === pay.method;
                    const { Icon, badgeText, badgeTone } = getPaymentVisual(pay);
                    return (
                      <button
                        key={pay.method}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => onSelectPaymentMethod(pay.method)}
                        className={cn(
                          'touch-press flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
                          isSelected
                            ? 'border-forest-700 bg-forest-50/75 ring-2 ring-forest-600/20'
                            : 'border-line bg-white hover:border-forest-500/60 hover:bg-paper/40',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                            isSelected
                              ? 'bg-forest-700 text-white shadow-sm'
                              : 'bg-paper-deep text-forest-800',
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-ink">{pay.label}</span>
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset',
                                badgeTone,
                              )}
                            >
                              {badgeText}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                            {pay.description}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                            isSelected
                              ? 'border-forest-700 bg-forest-700 text-white'
                              : 'border-line-strong bg-white',
                          )}
                          aria-hidden="true"
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(podAutoSwitchedNotice || values.delivery_method !== 'PICKUP') &&
              !courierBlockedByMissingQris && (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[11.5px] leading-relaxed text-ink-soft">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>
                    Bayar di Lokasi hanya tersedia untuk Ambil Sendiri di Toko. Pengiriman kurir
                    menggunakan pembayaran QRIS di muka.
                  </span>
                </div>
              )}

            {courierBlockedByMissingQris && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/55 bg-amber-50/85 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span>
                  Cabang ini belum mengaktifkan QRIS untuk pengantaran kurir. Pilih metode{' '}
                  <strong>Ambil Sendiri di Toko</strong> untuk menggunakan pembayaran di lokasi.
                </span>
              </div>
            )}

            {checkoutOptions &&
              !checkoutOptions.has_dynamic_qris &&
              !checkoutOptions.has_static_qris &&
              values.delivery_method === 'PICKUP' && (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-[11.5px] leading-relaxed text-ink-soft">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>
                    Cabang ini saat ini menerima pembayaran langsung di kasir saat ambil sendiri di
                    toko.
                  </span>
                </div>
              )}

            {/* Rincian Biaya */}
            <div className="space-y-2 rounded-xl border border-line bg-white p-4 text-xs">
              <div className="flex justify-between text-ink-soft">
                <span>Subtotal produk ({totalCartQty} item)</span>
                <span className="font-mono text-ink">{formatMoney(String(subtotalAmount))}</span>
              </div>
              {validatedDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon promo ({activePromoCode})</span>
                  <span className="font-mono font-semibold">
                    -{formatMoney(String(validatedDiscountAmount))}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-ink-soft">
                <span>
                  Ongkos kirim{' '}
                  {quoteData?.mode === 'LIVE' ? '(Tarif Otomatis)' : '(Estimasi)'}
                </span>
                <span className="font-mono text-ink">
                  {estimatedShipping === 0 ? 'Gratis' : formatMoney(String(estimatedShipping))}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
                <span>Estimasi total bayar</span>
                <span className="font-mono text-base font-bold text-forest-800">
                  {formatMoney(String(estimatedGrandTotal))}
                </span>
              </div>
            </div>

            {/* Persetujuan Legal */}
            <LegalConsentCheckbox
              id="storefront-legal-consent"
              checked={consentAccepted}
              error={consentError}
              contextLabel="Saya menyetujui data penerima & pengiriman diproses cabang dan kurir sesuai"
              onChange={onConsentChange}
            />
          </section>
        </form>
      )}
    </Drawer>
  );
}
