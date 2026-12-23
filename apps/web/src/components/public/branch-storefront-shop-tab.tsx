'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Minus, Plus, QrCode, ShoppingBag, Truck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { toast } from '@/stores/toast.store';
import {
  COURIER_OPTIONS_BY_METHOD,
  DELIVERY_METHOD_OPTIONS,
  PUBLIC_CHECKOUT_INITIAL,
  STOREFRONT_PAYMENT_METHOD_OPTIONS,
} from './public.constants';
import { publicCheckoutSchema, type PublicCheckoutValues } from './public.schemas';
import type {
  CourierProvider,
  DeliveryMethod,
  PublicDirectoryBranch,
  PublicProductItem,
  StorefrontOrder,
  StorefrontOrderPaymentInstruction,
  StorefrontPaymentMethod,
} from './public.types';

export function BranchStorefrontShopTab({
  profile,
  products,
}: {
  profile: PublicDirectoryBranch;
  products: PublicProductItem[];
}) {
  const branchKey = `${profile.org_slug}:${profile.branch_code}`;
  const storedCart = usePublicPreferencesStore((s) => s.storefrontCarts[branchKey]);
  const setBranchCart = usePublicPreferencesStore((s) => s.setBranchCart);
  const clearBranchCart = usePublicPreferencesStore((s) => s.clearBranchCart);
  const cart = storedCart ?? [];
  const [createdOrder, setCreatedOrder] = useState<StorefrontOrder | null>(null);
  const form = useZodForm(publicCheckoutSchema, PUBLIC_CHECKOUT_INITIAL);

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
      form.reset(PUBLIC_CHECKOUT_INITIAL);
      toast.success(`Pesanan ${res.data.order_number} berhasil dibuat!`);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memproses pesanan toko online.')),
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

  const liveOrderStatus = paymentStatusQuery.data?.order_status ?? createdOrder?.status ?? null;
  const livePaymentInstruction =
    paymentStatusQuery.data?.payment_instruction ?? createdOrder?.payment_instruction ?? null;

  const courierOptions = COURIER_OPTIONS_BY_METHOD[form.values.delivery_method];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <Panel
        title="Katalog produk ritel"
        description="Pilih produk pakan, vitamin, atau perlengkapan hewan untuk diantar kurir atau diambil di toko."
      >
        {products.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada produk ritel ditampilkan"
            description="Cabang belum menambahkan produk ritel aktif untuk etalase online."
            compact
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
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
          <div className="space-y-3 rounded-2xl border border-forest-700/25 bg-white p-4 shadow-sm">
            <Alert tone="ok">
              Pesanan <strong>{createdOrder.order_number}</strong> berhasil dibuat! Total{' '}
              <strong>{formatMoney(createdOrder.total_amount)}</strong>.
            </Alert>
            {liveOrderStatus === 'PAID' ? (
              <div className="flex items-center gap-2 rounded-xl bg-forest-50 p-3 text-sm font-medium text-forest-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Pembayaran QRIS terverifikasi lunas! Pesanan segera diproses cabang.
              </div>
            ) : livePaymentInstruction &&
              livePaymentInstruction.payment_method !== 'PAY_ON_DELIVERY' ? (
              <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4 text-center">
                <div className="flex items-center justify-center gap-2">
                  <QrCode className="h-4 w-4 text-forest-700" />
                  <p className="text-sm font-semibold text-ink">
                    {livePaymentInstruction.payment_method === 'QRIS_DYNAMIC'
                      ? 'Scan QRIS Dinamis untuk Membayar'
                      : 'Scan QRIS Statis Cabang'}
                  </p>
                </div>
                {livePaymentInstruction.qr_string ? (
                  <div className="flex justify-center">
                    <QrCodeImage
                      value={livePaymentInstruction.qr_string}
                      size={184}
                      alt={`QRIS Pesanan ${createdOrder.order_number}`}
                    />
                  </div>
                ) : livePaymentInstruction.static_qris_url ? (
                  <div className="flex justify-center">
                    <img
                      src={livePaymentInstruction.static_qris_url}
                      alt="QRIS Statis Cabang"
                      className="max-h-56 rounded-lg border border-line bg-white p-2"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-ink-soft">
                    QRIS statis cabang belum diunggah. Hubungi kasir cabang untuk konfirmasi
                    transfer.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <Badge tone="forest">Total {formatMoney(livePaymentInstruction.amount)}</Badge>
                  <Badge tone="warn">Menunggu Pembayaran (Cek Otomatis)</Badge>
                </div>
                {livePaymentInstruction.payment_reference && (
                  <p className="font-mono text-[11px] text-ink-mute">
                    Ref: {livePaymentInstruction.payment_reference}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-soft">
                Simpan nomor pesanan <strong>{createdOrder.order_number}</strong> untuk melacak
                pengiriman di Portal Pelanggan.
              </p>
            )}
          </div>
        )}

        <Panel
          title={`Keranjang & Kurir (${cart.reduce((s, i) => s + i.quantity, 0)} item)`}
          description="Mendukung ambil di toko, kurir cabang, GoSend, GrabExpress, JNE, J&T, dan SiCepat."
        >
          {cart.length === 0 ? (
            <p className="text-sm text-ink-mute">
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
            className="space-y-3.5"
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
            <Field label="Metode pengiriman" htmlFor="sf-method" required>
              <Select
                id="sf-method"
                placeholder="Pilih metode pengiriman…"
                value={form.values.delivery_method}
                options={DELIVERY_METHOD_OPTIONS}
                onChange={(e) => {
                  const method = e.target.value as DeliveryMethod;
                  form.setValue('delivery_method', method);
                  const firstCourier = COURIER_OPTIONS_BY_METHOD[method][0]?.value ?? 'SELF_PICKUP';
                  form.setValue('courier_provider', firstCourier);
                }}
              />
            </Field>
            <Field label="Layanan kurir" htmlFor="sf-courier" required>
              <Select
                id="sf-courier"
                placeholder="Pilih kurir…"
                value={form.values.courier_provider}
                options={courierOptions}
                onChange={(e) =>
                  form.setValue('courier_provider', e.target.value as CourierProvider)
                }
              />
            </Field>
            <Field label="Metode pembayaran" htmlFor="sf-pay" required>
              <Select
                id="sf-pay"
                placeholder="Pilih metode pembayaran…"
                value={form.values.payment_method}
                options={STOREFRONT_PAYMENT_METHOD_OPTIONS}
                onChange={(e) =>
                  form.setValue('payment_method', e.target.value as StorefrontPaymentMethod)
                }
              />
            </Field>
            {form.values.delivery_method !== 'PICKUP' && (
              <Field
                label="Alamat pengiriman lengkap"
                htmlFor="sf-addr"
                required
                error={form.errors.shipping_address}
              >
                <Textarea
                  id="sf-addr"
                  rows={2}
                  placeholder="Tulis jalan, nomor rumah, RT/RW, patokan, dan kode pos…"
                  invalid={Boolean(form.errors.shipping_address)}
                  value={form.values.shipping_address}
                  onChange={(e) => form.setValue('shipping_address', e.target.value)}
                />
              </Field>
            )}
            <Field label="Catatan pesanan (opsional)" htmlFor="sf-notes">
              <Input
                id="sf-notes"
                placeholder="Contoh: Titip di pos satpam bila tidak di rumah"
                value={form.values.notes}
                onChange={(e) => form.setValue('notes', e.target.value)}
              />
            </Field>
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
