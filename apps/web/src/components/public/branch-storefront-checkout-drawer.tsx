'use client';

import {
  AlertTriangle,
  CreditCard,
  Info,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import type { BranchStorefrontCheckoutDrawerProps } from './branch-storefront-checkout-drawer.types';
import type {
  CourierProvider,
  DeliveryMethod,
  StorefrontCartEntry,
  StorefrontPaymentMethod,
} from './public.types';
import { StorefrontPromoSelector } from './storefront-promo-selector';

const STOREFRONT_CHECKOUT_FORM_ID = 'storefront-checkout-form';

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
 * Slide-over Checkout Drawer Toko Online Cabang dengan fixed bottom footer:
 * - Daftar item keranjang (stepper - [input qty manual] + dan tombol hapus)
 * - Seksi terkelompok rapi: Data Penerima, Pengiriman & Alamat Wilayah Berjenjang, Metode Pembayaran,
 *   Promo & Voucher, Ringkasan Biaya, serta Persetujuan Legal
 */
export function BranchStorefrontCheckoutDrawer({
  open,
  onClose,
  profile,
  promos,
  checkoutOptions,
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
  deliverySelectOptions,
  courierSelectOptions,
  paymentSelectOptions,
  activeDeliveryObj,
  activeCourierObj,
  activePaymentObj,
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
      description={`Selesaikan pesanan Anda di ${profile.branch_name}. Opsi pengiriman & pembayaran menyesuaikan fasilitas cabang.`}
      onClose={onClose}
      footer={
        cart.length > 0 ? (
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-left">
              <p className="text-[11px] font-medium text-ink-mute">Estimasi Total</p>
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
                iconLeft={<Truck className="h-4 w-4" />}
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
          {/* 1. Daftar Item Keranjang */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Item Belanja ({cart.length} produk · {totalCartQty} item)
              </p>
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-medium text-danger-600 hover:underline"
              >
                Kosongkan keranjang
              </button>
            </div>

            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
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
                        className="rounded-lg p-1.5 text-ink-mute transition-colors hover:bg-danger-50 hover:text-danger-600"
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
          </section>

          {/* 2. Data Penerima */}
          <section className="space-y-3.5 rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <UserRound className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Data Penerima</span>
            </div>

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
                <Input
                  id="sf-phone"
                  placeholder="Contoh: 081234567890"
                  invalid={Boolean(errors.customer_phone)}
                  value={values.customer_phone}
                  onChange={(e) => onChangeField('customer_phone', e.target.value)}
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
          </section>

          {/* 3. Pengiriman & Alamat Wilayah Berjenjang */}
          <section className="space-y-3.5 rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <Truck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Pengiriman &amp; Alamat</span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field
                label="Metode pengiriman"
                htmlFor="sf-method"
                required
                hint={activeDeliveryObj.description}
              >
                <Select
                  id="sf-method"
                  placeholder="Pilih metode pengiriman…"
                  value={values.delivery_method}
                  options={deliverySelectOptions}
                  onChange={(e) => onSelectDeliveryMethod(e.target.value as DeliveryMethod)}
                />
              </Field>

              <Field
                label="Layanan kurir"
                htmlFor="sf-courier"
                required
                hint={
                  activeCourierObj
                    ? `Estimasi tiba: ${estimatedEta}${
                        quoteData?.mode === 'LIVE' ||
                        activeCourierObj.source === 'BITESHIP_LIVE'
                          ? ' · Tarif kurir otomatis'
                          : ''
                      }`
                    : undefined
                }
              >
                <Select
                  id="sf-courier"
                  placeholder="Pilih layanan kurir…"
                  value={values.courier_provider}
                  options={courierSelectOptions}
                  onChange={(e) =>
                    onChangeField('courier_provider', e.target.value as CourierProvider)
                  }
                />
              </Field>
            </div>

            {values.delivery_method === 'BRANCH_COURIER' && !coords && (
              <div className="space-y-2 rounded-xl border border-warn-500/45 bg-warn-50/75 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-warn-800">
                <div className="flex items-start gap-2">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-600"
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
              <div className="flex items-start gap-2 rounded-xl border border-danger-500/45 bg-danger-50/75 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-danger-800">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-600"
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

          {/* 4. Metode Pembayaran */}
          <section className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <CreditCard className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Metode Pembayaran</span>
            </div>

            <Field
              label="Pilih metode pembayaran"
              htmlFor="sf-pay"
              required
              hint={
                activePaymentObj?.description ??
                'Bayar di Lokasi hanya tersedia untuk Ambil Sendiri di Toko.'
              }
            >
              <Select
                id="sf-pay"
                placeholder="Pilih metode pembayaran…"
                disabled={courierBlockedByMissingQris}
                value={activePaymentObj ? (values.payment_method ?? '') : ''}
                options={paymentSelectOptions}
                onChange={(e) =>
                  onSelectPaymentMethod(e.target.value as StorefrontPaymentMethod)
                }
              />
            </Field>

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
              <div className="flex items-start gap-2 rounded-xl border border-warn-500/45 bg-warn-50/75 px-3 py-2.5 text-[11.5px] leading-relaxed text-warn-800">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-600"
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
          </section>

          {/* 5. Promo & Voucher */}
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

          {/* 6. Ringkasan Biaya */}
          <section className="space-y-1.5 rounded-xl border border-line bg-paper/45 p-4 text-xs">
            <div className="flex justify-between text-ink-soft">
              <span>Subtotal produk ({totalCartQty} item)</span>
              <span className="font-mono text-ink">{formatMoney(String(subtotalAmount))}</span>
            </div>
            {validatedDiscountAmount > 0 && (
              <div className="flex justify-between text-forest-700">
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
            <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
              <span>Estimasi total</span>
              <span className="font-mono text-forest-800">
                {formatMoney(String(estimatedGrandTotal))}
              </span>
            </div>
          </section>

          {/* 7. Legal Consent */}
          <LegalConsentCheckbox
            id="storefront-legal-consent"
            checked={consentAccepted}
            error={consentError}
            contextLabel="Saya menyetujui data penerima & pengiriman diproses cabang dan kurir sesuai"
            onChange={onConsentChange}
          />
        </form>
      )}
    </Drawer>
  );
}
