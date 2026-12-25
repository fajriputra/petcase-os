'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Info, Minus, Plus, ShoppingBag, Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { EMPTY_INDONESIA_REGION } from '@/components/shared/indonesia-region-fields.constants';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { toast } from '@/stores/toast.store';
import {
  FALLBACK_DELIVERY_OPTIONS,
  FALLBACK_PAYMENT_OPTIONS,
  PUBLIC_CHECKOUT_INITIAL,
} from './public.constants';
import { publicCheckoutSchema, type PublicCheckoutValues } from './public.schemas';
import type {
  BranchStorefrontShopTabProps,
  CourierProvider,
  CourierQuoteResult,
  DeliveryMethod,
  PublicProductItem,
  StorefrontOrder,
  StorefrontOrderPaymentInstruction,
  StorefrontPaymentMethod,
} from './public.types';
import { StorefrontOrderCreatedCard } from './storefront-order-created-card';

export function BranchStorefrontShopTab({
  profile,
  products,
  checkoutOptions,
}: BranchStorefrontShopTabProps) {
  const { coords } = useAutoGpsLocation();
  const branchKey = `${profile.org_slug}:${profile.branch_code}`;
  const storedCart = usePublicPreferencesStore((s) => s.storefrontCarts[branchKey]);
  const setBranchCart = usePublicPreferencesStore((s) => s.setBranchCart);
  const clearBranchCart = usePublicPreferencesStore((s) => s.clearBranchCart);
  const cart = storedCart ?? [];
  const [createdOrder, setCreatedOrder] = useState<StorefrontOrder | null>(null);
  const [destRegion, setDestRegion] = useState<IndonesiaRegionValue>({
    ...EMPTY_INDONESIA_REGION,
  });

  const deliveryMethods = useMemo(
    () =>
      checkoutOptions?.delivery_methods?.length
        ? checkoutOptions.delivery_methods
        : FALLBACK_DELIVERY_OPTIONS,
    [checkoutOptions],
  );

  const paymentMethods = useMemo(
    () =>
      checkoutOptions?.payment_methods?.length
        ? checkoutOptions.payment_methods
        : FALLBACK_PAYMENT_OPTIONS,
    [checkoutOptions],
  );

  const defaultDelivery = deliveryMethods[0]!;
  const defaultCourier = defaultDelivery.couriers[0]?.provider ?? 'SELF_PICKUP';
  const defaultPayment = paymentMethods[0]?.method ?? 'PAY_ON_DELIVERY';

  const form = useZodForm(publicCheckoutSchema, {
    ...PUBLIC_CHECKOUT_INITIAL,
    delivery_method: defaultDelivery.method,
    courier_provider: defaultCourier,
    payment_method: defaultPayment,
  });
  const setFormValue = form.setValue;

  // Pastikan pilihan metode pengiriman, kurir, dan pembayaran selalu valid mengikuti konfigurasi cabang
  useEffect(() => {
    const activeDelivery =
      deliveryMethods.find((d) => d.method === form.values.delivery_method) ?? deliveryMethods[0]!;
    if (activeDelivery.method !== form.values.delivery_method) {
      setFormValue('delivery_method', activeDelivery.method);
    }
    const validCourier = activeDelivery.couriers.some(
      (c) => c.provider === form.values.courier_provider,
    );
    if (!validCourier && activeDelivery.couriers[0]) {
      setFormValue('courier_provider', activeDelivery.couriers[0].provider);
    }
  }, [deliveryMethods, form.values.delivery_method, form.values.courier_provider, setFormValue]);

  useEffect(() => {
    const validPayment = paymentMethods.some((p) => p.method === form.values.payment_method);
    if (!validPayment && paymentMethods[0]) {
      setFormValue('payment_method', paymentMethods[0].method);
    }
  }, [paymentMethods, form.values.payment_method, setFormValue]);

  const activeDeliveryObj =
    deliveryMethods.find((d) => d.method === form.values.delivery_method) ?? deliveryMethods[0]!;
  const activeCourierObj =
    activeDeliveryObj.couriers.find((c) => c.provider === form.values.courier_provider) ??
    activeDeliveryObj.couriers[0];
  const activePaymentObj =
    paymentMethods.find((p) => p.method === form.values.payment_method) ?? paymentMethods[0]!;

  const quoteQuery = useQuery({
    queryKey: [
      'public',
      'courier-quote',
      profile.org_slug,
      profile.branch_code,
      form.values.delivery_method,
      form.values.courier_provider,
      coords?.lat ?? null,
      coords?.lng ?? null,
      destRegion.biteshipAreaId,
      destRegion.postalCode,
      cart.length,
    ],
    enabled:
      cart.length > 0 &&
      form.values.delivery_method !== 'PICKUP' &&
      Boolean(form.values.courier_provider),
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiRequest<CourierQuoteResult>('/public/couriers/quote', {
          method: 'POST',
          body: {
            org_slug: profile.org_slug,
            branch_code: profile.branch_code,
            delivery_method: form.values.delivery_method,
            courier_provider: form.values.courier_provider,
            destination_latitude: coords?.lat,
            destination_longitude: coords?.lng,
            destination_area_id: destRegion.biteshipAreaId || undefined,
            destination_postal_code: destRegion.postalCode || undefined,
            weight_grams: Math.max(500, cart.reduce((sum, i) => sum + i.quantity, 0) * 500),
          },
        })
      ).data,
  });

  const checkoutMutation = useMutation({
    mutationFn: (values: PublicCheckoutValues) =>
      apiRequest<StorefrontOrder>('/public/storefront/orders', {
        method: 'POST',
        body: {
          org_slug: profile.org_slug,
          branch_code: profile.branch_code,
          customer_name: values.customer_name,
          customer_phone: values.customer_phone,
          customer_email: values.customer_email || undefined,
          delivery_method: values.delivery_method,
          courier_provider: values.courier_provider,
          payment_method: values.payment_method,
          shipping_address: values.shipping_address || undefined,
          destination_province: destRegion.province || undefined,
          destination_city: destRegion.city || undefined,
          destination_district: destRegion.district || undefined,
          destination_subdistrict: destRegion.subdistrict || undefined,
          destination_postal_code: destRegion.postalCode || undefined,
          destination_biteship_area_id: destRegion.biteshipAreaId || undefined,
          destination_latitude: coords?.lat,
          destination_longitude: coords?.lng,
          notes: values.notes || undefined,
          items: cart.map((c) => ({
            product_variant_id: c.variant_id,
            quantity: String(c.quantity),
          })),
        },
      }),
    onSuccess: (res) => {
      setCreatedOrder(res.data);
      clearBranchCart(branchKey);
      form.reset({
        ...PUBLIC_CHECKOUT_INITIAL,
        delivery_method: defaultDelivery.method,
        courier_provider: defaultCourier,
        payment_method: defaultPayment,
      });
      toast.success(`Pesanan ${res.data.order_number} berhasil dibuat!`);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses pesanan toko online.')),
  });

  const paymentStatusQuery = useQuery({
    queryKey: ['public', 'storefront', 'payment-status', createdOrder?.order_number],
    enabled: Boolean(createdOrder && createdOrder.status === 'PENDING_PAYMENT'),
    refetchInterval: (query) => {
      const st = query.state.data?.order_status;
      return st && st !== 'PENDING_PAYMENT' ? false : 5000;
    },
    queryFn: async () =>
      (
        await apiRequest<{
          order_number: string;
          order_status: string;
          total_amount: string;
          payment_instruction: StorefrontOrderPaymentInstruction | null;
        }>(`/public/storefront/orders/${createdOrder!.order_number}/payment-status`)
      ).data,
  });

  if (!profile.accepts_ecommerce) {
    return (
      <EmptyState
        icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
        title="Toko online cabang belum diaktifkan"
        description="Cabang ini saat ini melayani pembelian langsung di lokasi atau melalui booking layanan."
      />
    );
  }

  function addToCart(product: PublicProductItem) {
    const existing = cart.find((i) => i.variant_id === product.variant_id);
    if (existing) {
      setBranchCart(
        branchKey,
        cart.map((i) =>
          i.variant_id === product.variant_id ? { ...i, quantity: i.quantity + 1 } : i,
        ),
      );
      return;
    }
    setBranchCart(branchKey, [
      ...cart,
      {
        variant_id: product.variant_id,
        product_name: product.product_name,
        variant_name: product.variant_name,
        sku: product.sku,
        sell_price: product.sell_price,
        quantity: 1,
      },
    ]);
  }

  function updateQty(variantId: string, delta: number) {
    setBranchCart(
      branchKey,
      cart
        .map((i) => (i.variant_id === variantId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  }

  const liveOrderStatus = paymentStatusQuery.data?.order_status ?? createdOrder?.status ?? null;
  const livePaymentInstruction =
    paymentStatusQuery.data?.payment_instruction ?? createdOrder?.payment_instruction ?? null;

  const subtotalAmount = cart.reduce(
    (sum, item) => sum + Number(item.sell_price) * item.quantity,
    0,
  );
  const estimatedShipping =
    form.values.delivery_method === 'PICKUP'
      ? 0
      : Number(quoteQuery.data?.total_shipping_fee ?? activeCourierObj?.estimated_fee ?? 0);
  const estimatedEta = quoteQuery.data?.eta_label ?? activeCourierObj?.eta_label ?? '';
  const estimatedGrandTotal = subtotalAmount + estimatedShipping;

  const deliverySelectOptions = deliveryMethods.map((d) => ({
    value: d.method,
    label: d.label,
  }));
  const courierSelectOptions = activeDeliveryObj.couriers.map((c) => {
    const feeVal = Number(c.estimated_fee);
    const feeLabel = feeVal > 0 ? ` · est. ${formatMoney(String(feeVal))}` : ' · Gratis';
    return {
      value: c.provider,
      label: `${c.label}${feeLabel}`,
    };
  });
  const paymentSelectOptions = paymentMethods.map((p) => ({
    value: p.method,
    label: p.label,
  }));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
      <Panel
        title="Katalog produk ritel"
        description="Pilih produk pakan, vitamin, atau perlengkapan hewan sesuai stok aktif cabang ini."
      >
        {products.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada produk ritel ditampilkan"
            description="Cabang belum menambahkan produk ritel aktif untuk etalase online."
            compact
          />
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {products.map((item) => (
              <div
                key={item.variant_id}
                className="flex flex-col justify-between rounded-xl border border-line bg-paper/30 p-4"
              >
                <div>
                  <p className="font-mono text-[11px] text-ink-mute">{item.sku}</p>
                  <h3 className="mt-1 font-medium text-ink">{item.product_name}</h3>
                  <p className="text-xs text-ink-soft">{item.variant_name}</p>
                  <p className="mt-2 font-mono text-sm font-semibold text-forest-800">
                    {formatMoney(item.sell_price)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-xs text-ink-mute">
                    Stok: {Number(item.available_stock).toFixed(0)} {item.base_unit}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => addToCart(item)}>
                    Tambah
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="space-y-4">
        {createdOrder && (
          <StorefrontOrderCreatedCard
            order={createdOrder}
            liveStatus={liveOrderStatus}
            liveInstruction={livePaymentInstruction}
          />
        )}

        <Panel
          title={`Keranjang & Pengiriman (${cart.reduce((s, i) => s + i.quantity, 0)} item)`}
          description="Opsi pengiriman, kurir, dan pembayaran menyesuaikan fasilitas aktif cabang ini."
        >
          {cart.length === 0 ? (
            <p className="mb-4 text-sm text-ink-mute">
              Belum ada produk di keranjang. Klik tombol Tambah pada katalog di samping.
            </p>
          ) : (
            <ul className="mb-4 divide-y divide-line">
              {cart.map((item) => (
                <li
                  key={item.variant_id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{item.product_name}</p>
                    <p className="font-mono text-xs text-ink-mute">
                      {formatMoney(item.sell_price)} × {item.quantity}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQty(item.variant_id, -1)}
                      aria-label="Kurangi jumlah"
                      className="flex h-7 w-7 items-center justify-center rounded border border-line bg-white hover:bg-paper-deep"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.variant_id, 1)}
                      aria-label="Tambah jumlah"
                      className="flex h-7 w-7 items-center justify-center rounded border border-line bg-white hover:bg-paper-deep"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form
            noValidate
            onSubmit={form.handleSubmit((values) => {
              if (cart.length === 0) {
                toast.error('Tambahkan minimal satu produk ke keranjang.');
                return;
              }
              checkoutMutation.mutate(values);
            })}
            className="space-y-4"
          >
            <Field
              label="Nama penerima"
              htmlFor="sf-name"
              required
              error={form.errors.customer_name}
            >
              <Input
                id="sf-name"
                placeholder="Masukkan nama lengkap penerima"
                invalid={Boolean(form.errors.customer_name)}
                value={form.values.customer_name}
                onChange={(e) => form.setValue('customer_name', e.target.value)}
              />
            </Field>
            <Field
              label="Nomor WhatsApp"
              htmlFor="sf-phone"
              required
              error={form.errors.customer_phone}
            >
              <Input
                id="sf-phone"
                placeholder="Contoh: 081234567890"
                invalid={Boolean(form.errors.customer_phone)}
                value={form.values.customer_phone}
                onChange={(e) => form.setValue('customer_phone', e.target.value)}
              />
            </Field>

            <Field
              label="Metode pengiriman"
              htmlFor="sf-method"
              required
              hint={activeDeliveryObj.description}
            >
              <Select
                id="sf-method"
                placeholder="Pilih metode pengiriman…"
                value={form.values.delivery_method}
                options={deliverySelectOptions}
                onChange={(e) => {
                  const method = e.target.value as DeliveryMethod;
                  form.setValue('delivery_method', method);
                  const matched = deliveryMethods.find((d) => d.method === method);
                  const firstCourier = matched?.couriers[0]?.provider ?? 'SELF_PICKUP';
                  form.setValue('courier_provider', firstCourier);
                }}
              />
            </Field>

            <Field
              label="Layanan kurir"
              htmlFor="sf-courier"
              required
              hint={
                activeCourierObj
                  ? `Estimasi tiba: ${estimatedEta}${
                      quoteQuery.data?.mode === 'LIVE' ||
                      activeCourierObj.source === 'BITESHIP_LIVE'
                        ? ' · Tarif & kurir live Biteship'
                        : ''
                    }`
                  : undefined
              }
            >
              <Select
                id="sf-courier"
                placeholder="Pilih layanan kurir…"
                value={form.values.courier_provider}
                options={courierSelectOptions}
                onChange={(e) =>
                  form.setValue('courier_provider', e.target.value as CourierProvider)
                }
              />
            </Field>

            <Field
              label="Metode pembayaran"
              htmlFor="sf-pay"
              required
              hint={activePaymentObj.description}
            >
              <Select
                id="sf-pay"
                placeholder="Pilih metode pembayaran…"
                value={form.values.payment_method}
                options={paymentSelectOptions}
                onChange={(e) =>
                  form.setValue('payment_method', e.target.value as StorefrontPaymentMethod)
                }
              />
            </Field>

            {checkoutOptions &&
              !checkoutOptions.has_dynamic_qris &&
              !checkoutOptions.has_static_qris && (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-paper/55 px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>
                    Cabang ini saat ini menerima pembayaran langsung di lokasi atau saat barang
                    tiba.
                  </span>
                </div>
              )}

            {form.values.delivery_method !== 'PICKUP' && (
              <div className="space-y-3 rounded-xl border border-line bg-paper/40 p-3.5">
                <IndonesiaRegionFields
                  idPrefix="sf-dest"
                  value={destRegion}
                  onChange={setDestRegion}
                />
                <Field
                  label="Detail jalan / nomor rumah / patokan"
                  htmlFor="sf-addr"
                  required
                  error={form.errors.shipping_address}
                >
                  <Textarea
                    id="sf-addr"
                    rows={2}
                    placeholder="Tulis nama jalan, nomor rumah, RT/RW, dan patokan…"
                    invalid={Boolean(form.errors.shipping_address)}
                    value={form.values.shipping_address}
                    onChange={(e) => form.setValue('shipping_address', e.target.value)}
                  />
                </Field>
              </div>
            )}

            <Field label="Catatan pesanan (opsional)" htmlFor="sf-notes">
              <Input
                id="sf-notes"
                placeholder="Contoh: Titip di pos satpam bila tidak di rumah"
                value={form.values.notes}
                onChange={(e) => form.setValue('notes', e.target.value)}
              />
            </Field>

            {cart.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
                <div className="flex justify-between text-ink-soft">
                  <span>Subtotal produk</span>
                  <span className="font-mono text-ink">{formatMoney(String(subtotalAmount))}</span>
                </div>
                <div className="flex justify-between text-ink-soft">
                  <span>
                    Ongkos kirim{' '}
                    {quoteQuery.data?.mode === 'LIVE' ? '(Live Biteship)' : '(Estimasi)'}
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
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              loading={checkoutMutation.isPending}
              disabled={cart.length === 0}
              iconLeft={<Truck className="h-4 w-4" />}
            >
              Buat Pesanan Toko Online
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
