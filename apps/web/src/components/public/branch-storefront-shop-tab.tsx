'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Search, ShoppingBag, ShoppingCart, Tag, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EMPTY_INDONESIA_REGION } from '@/components/shared/indonesia-region-fields.constants';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { useStorefrontOrderPaymentRealtime } from '@/hooks/use-storefront-order-payment-realtime';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { toast } from '@/stores/toast.store';
import { BranchStorefrontCheckoutDrawer } from './branch-storefront-checkout-drawer';
import { StorefrontProductCard } from './branch-storefront-product-card';
import {
  FALLBACK_DELIVERY_OPTIONS,
  FALLBACK_PAYMENT_OPTIONS,
  PUBLIC_CHECKOUT_INITIAL,
} from './public.constants';
import { publicCheckoutSchema, type PublicCheckoutValues } from './public.schemas';
import type {
  BranchStorefrontShopTabProps,
  CourierQuoteResult,
  DeliveryMethod,
  PublicProductItem,
  PublicVoucherValidationResult,
  StorefrontOrder,
  StorefrontOrderPaymentInstruction,
  StorefrontPaymentMethod,
} from './public.types';
import { PublicLocationPickerDialog } from './public-location-picker-dialog';
import {
  type ActiveOrderSummaryView,
  StorefrontActiveOrderBanner,
  StorefrontOrderPaymentModal,
} from './storefront-order-created-card';

const ACTIVE_ORDER_TTL_MS = 24 * 60 * 60 * 1000;

export function BranchStorefrontShopTab({
  profile,
  products,
  promos = [],
  selectedPromoCode,
  onSelectPromoCode,
  checkoutOptions,
}: BranchStorefrontShopTabProps) {
  const isMobile = useIsMobile();
  const {
    coords,
    locationLabel,
    locating,
    requestLocation,
    setManualLocation,
    clearGps,
  } = useAutoGpsLocation();
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [checkoutDrawerOpen, setCheckoutDrawerOpen] = useState(false);
  const branchKey = `${profile.org_slug}:${profile.branch_code}`;
  const storedCart = usePublicPreferencesStore((s) => s.storefrontCarts[branchKey]);
  const setBranchCart = usePublicPreferencesStore((s) => s.setBranchCart);
  const clearBranchCart = usePublicPreferencesStore((s) => s.clearBranchCart);
  const persistedOrderRef = usePublicPreferencesStore((s) => s.activeStorefrontOrders[branchKey]);
  const setActiveStorefrontOrder = usePublicPreferencesStore((s) => s.setActiveStorefrontOrder);
  const clearActiveStorefrontOrder = usePublicPreferencesStore((s) => s.clearActiveStorefrontOrder);
  const cart = storedCart ?? [];
  const [productSearch, setProductSearch] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const debouncedProductSearch = useDebouncedValue(productSearch, 300);
  const [createdOrder, setCreatedOrder] = useState<StorefrontOrder | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [destRegion, setDestRegion] = useState<IndonesiaRegionValue>({
    ...EMPTY_INDONESIA_REGION,
  });
  const [localPromoCode, setLocalPromoCode] = useState('');
  // Pertahankan huruf besar/kecil persis (strict case-sensitive: "ROMO15" != "romo15")
  const activePromoCode = (selectedPromoCode ?? localPromoCode).trim();
  const handlePromoCodeChange = (next: string) => {
    const clean = next.trim();
    if (onSelectPromoCode) {
      onSelectPromoCode(clean);
    } else {
      setLocalPromoCode(clean);
    }
  };

  const productFilterKey = `${debouncedProductSearch.trim()}|${inStockOnly ? '1' : '0'}`;
  const productPagination = useServerPagination(12, productFilterKey);

  const productsQuery = useQuery({
    queryKey: [
      'public',
      'branch-products',
      profile.org_slug,
      profile.branch_code,
      debouncedProductSearch.trim(),
      inStockOnly,
      productPagination.page,
      productPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(productPagination.page),
        page_size: String(productPagination.pageSize),
      });
      if (debouncedProductSearch.trim()) qs.set('q', debouncedProductSearch.trim());
      if (inStockOnly) qs.set('in_stock_only', 'true');
      return apiRequest<PublicProductItem[]>(
        `/public/branches/${profile.org_slug}/${profile.branch_code}/products?${qs.toString()}`,
      );
    },
  });

  const rawProducts =
    productsQuery.data?.data ??
    (debouncedProductSearch || inStockOnly ? [] : products.slice(0, productPagination.pageSize));
  const pagedProducts = useMobileAccumulatedRows(rawProducts, {
    page: productPagination.page,
    filterKey: productFilterKey,
    isMobile,
    isPlaceholderData: productsQuery.isPlaceholderData,
    getKey: (p) => p.variant_id,
  });
  const productMeta = productPagination.resolveMeta(
    productsQuery.data?.meta,
    debouncedProductSearch || inStockOnly ? rawProducts.length : products.length,
  );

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
  const defaultFilteredPayments = paymentMethods.filter((p) =>
    p.allowed_delivery_methods
      ? p.allowed_delivery_methods.includes(defaultDelivery.method)
      : p.method !== 'PAY_ON_DELIVERY' || defaultDelivery.method === 'PICKUP',
  );
  const defaultPayment =
    defaultFilteredPayments[0]?.method ?? paymentMethods[0]?.method ?? 'PAY_ON_DELIVERY';

  const form = useZodForm(publicCheckoutSchema, {
    ...PUBLIC_CHECKOUT_INITIAL,
    delivery_method: defaultDelivery.method,
    courier_provider: defaultCourier,
    payment_method: defaultPayment,
  });
  const setFormValue = form.setValue;
  const [podAutoSwitchedNotice, setPodAutoSwitchedNotice] = useState(false);

  const availablePaymentMethods = useMemo(
    () =>
      paymentMethods.filter((p) =>
        p.allowed_delivery_methods
          ? p.allowed_delivery_methods.includes(form.values.delivery_method)
          : p.method !== 'PAY_ON_DELIVERY' || form.values.delivery_method === 'PICKUP',
      ),
    [paymentMethods, form.values.delivery_method],
  );

  // Pastikan pilihan metode pengiriman, kurir, dan pembayaran selalu valid mengikuti konfigurasi cabang & aturan 3×2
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
    const validPayment = availablePaymentMethods.some(
      (p) => p.method === form.values.payment_method,
    );
    if (!validPayment && availablePaymentMethods[0]) {
      if (
        form.values.payment_method === 'PAY_ON_DELIVERY' &&
        form.values.delivery_method !== 'PICKUP'
      ) {
        setPodAutoSwitchedNotice(true);
      }
      setFormValue('payment_method', availablePaymentMethods[0].method);
    }
  }, [
    availablePaymentMethods,
    form.values.delivery_method,
    form.values.payment_method,
    setFormValue,
  ]);

  const activeDeliveryObj =
    deliveryMethods.find((d) => d.method === form.values.delivery_method) ?? deliveryMethods[0]!;
  const activeCourierObj =
    activeDeliveryObj.couriers.find((c) => c.provider === form.values.courier_provider) ??
    activeDeliveryObj.couriers[0];
  const activePaymentObj =
    availablePaymentMethods.find((p) => p.method === form.values.payment_method) ??
    availablePaymentMethods[0] ??
    null;

  const debouncedPostalCode = useDebouncedValue(destRegion.postalCode, 350);
  const debouncedPhone = useDebouncedValue(form.values.customer_phone, 400);
  const totalCartQty = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalAmount = cart.reduce(
    (sum, item) => sum + Number(item.sell_price) * item.quantity,
    0,
  );
  const debouncedSubtotalKey = useDebouncedValue(subtotalAmount.toFixed(2), 250);

  // Validasi langsung ke BE kapan pun kode diisi (meski keranjang masih kosong) agar kode ngacak/salah huruf langsung ditolak
  const voucherValidationQuery = useQuery({
    queryKey: [
      'public',
      'storefront-voucher-validate',
      profile.org_slug,
      profile.branch_code,
      activePromoCode,
      debouncedSubtotalKey,
      debouncedPhone.trim(),
    ],
    enabled: Boolean(activePromoCode),
    staleTime: 15_000,
    queryFn: async () =>
      (
        await apiRequest<PublicVoucherValidationResult>('/public/storefront/voucher/validate', {
          method: 'POST',
          body: {
            org_slug: profile.org_slug,
            branch_code: profile.branch_code,
            voucher_code: activePromoCode,
            subtotal_amount: Number(debouncedSubtotalKey).toFixed(4),
            customer_phone: debouncedPhone.trim() || undefined,
          },
        })
      ).data,
  });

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
      debouncedPostalCode,
      totalCartQty,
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
            destination_postal_code: debouncedPostalCode || undefined,
            weight_grams: Math.max(500, totalCartQty * 500),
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
          voucher_code:
            activePromoCode && voucherValidationQuery.data?.valid ? activePromoCode : undefined,
          items: cart.map((c) => ({
            product_variant_id: c.variant_id,
            quantity: String(c.quantity),
          })),
        },
      }),
    onSuccess: (res) => {
      setCheckoutDrawerOpen(false);
      setCreatedOrder(res.data);
      setPaymentModalOpen(true);
      const createdPayMethod =
        res.data.payment_instruction?.payment_method ??
        form.values.payment_method ??
        'PAY_ON_DELIVERY';
      if (createdPayMethod !== 'PAY_ON_DELIVERY') {
        setActiveStorefrontOrder(branchKey, {
          orderNumber: res.data.order_number,
          totalAmount: res.data.total_amount,
          deliveryMethod: res.data.delivery_method,
          paymentMethod: createdPayMethod,
          voucherCode: res.data.voucher_code ?? null,
          discountAmount: res.data.discount_amount ?? null,
          savedAt: Date.now(),
        });
      } else {
        clearActiveStorefrontOrder(branchKey);
      }
      clearBranchCart(branchKey);
      handlePromoCodeChange('');
      setConsentAccepted(false);
      setConsentError(null);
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

  // Pulihkan pesanan aktif dari localStorage setelah F5/refresh (bila < 24 jam)
  const freshPersistedOrder =
    persistedOrderRef && Date.now() - persistedOrderRef.savedAt < ACTIVE_ORDER_TTL_MS
      ? persistedOrderRef
      : null;

  const activeOrderSummary: ActiveOrderSummaryView | null = createdOrder
    ? {
        orderNumber: createdOrder.order_number,
        customerPhone: createdOrder.customer_phone,
        totalAmount: createdOrder.total_amount,
        deliveryMethod: createdOrder.delivery_method,
        paymentMethod: createdOrder.payment_instruction?.payment_method ?? 'PAY_ON_DELIVERY',
        voucherCode: createdOrder.voucher_code ?? null,
        discountAmount: createdOrder.discount_amount ?? null,
      }
    : freshPersistedOrder
      ? {
          orderNumber: freshPersistedOrder.orderNumber,
          totalAmount: freshPersistedOrder.totalAmount,
          deliveryMethod: freshPersistedOrder.deliveryMethod,
          paymentMethod: freshPersistedOrder.paymentMethod,
          voucherCode: freshPersistedOrder.voucherCode ?? null,
          discountAmount: freshPersistedOrder.discountAmount ?? null,
        }
      : null;

  const trackedOrderNumber = activeOrderSummary?.orderNumber;

  const paymentStatusQuery = useQuery({
    queryKey: ['public', 'storefront', 'payment-status', trackedOrderNumber],
    enabled: Boolean(
      trackedOrderNumber &&
        (createdOrder
          ? createdOrder.status === 'PENDING_PAYMENT'
          : Boolean(freshPersistedOrder)),
    ),
    refetchInterval: (query) => {
      const st = query.state.data?.order_status;
      return st && st !== 'PENDING_PAYMENT' ? false : 20_000;
    },
    queryFn: async () =>
      (
        await apiRequest<{
          order_number: string;
          order_status: string;
          total_amount: string;
          payment_instruction: StorefrontOrderPaymentInstruction | null;
        }>(`/public/storefront/orders/${trackedOrderNumber!}/payment-status`)
      ).data,
  });

  // Bersihkan otomatis dari localStorage bila pesanan kedaluwarsa/dibatalkan/selesai saat modal tidak dibuka
  useEffect(() => {
    if (!persistedOrderRef) return;
    if (Date.now() - persistedOrderRef.savedAt >= ACTIVE_ORDER_TTL_MS) {
      clearActiveStorefrontOrder(branchKey);
      return;
    }
    const fetchedStatus = paymentStatusQuery.data?.order_status;
    if (
      !paymentModalOpen &&
      !createdOrder &&
      (fetchedStatus === 'COMPLETED' || fetchedStatus === 'CANCELLED')
    ) {
      clearActiveStorefrontOrder(branchKey);
    }
  }, [
    branchKey,
    clearActiveStorefrontOrder,
    createdOrder,
    paymentModalOpen,
    paymentStatusQuery.data?.order_status,
    persistedOrderRef,
  ]);

  // Tutup stream SSE segera begitu status live berubah dari PENDING_PAYMENT (mencegah kebocoran koneksi)
  const isOrderPendingPayment = Boolean(
    trackedOrderNumber &&
      (paymentStatusQuery.data?.order_status ?? createdOrder?.status ?? 'PENDING_PAYMENT') ===
        'PENDING_PAYMENT',
  );
  useStorefrontOrderPaymentRealtime(trackedOrderNumber, isOrderPendingPayment);

  const stockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) map.set(p.variant_id, parseAvailableStock(p.available_stock));
    for (const p of pagedProducts) map.set(p.variant_id, parseAvailableStock(p.available_stock));
    return map;
  }, [products, pagedProducts]);

  if (!profile.accepts_ecommerce) {
    return (
      <EmptyState
        framed
        icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
        title="Toko online cabang belum diaktifkan"
        description="Cabang ini saat ini melayani pembelian langsung di lokasi atau melalui booking layanan."
      />
    );
  }

  function addToCart(product: PublicProductItem) {
    const maxStock = parseAvailableStock(product.available_stock);
    if (maxStock <= 0) {
      toast.error(`Stok "${product.product_name}" saat ini habis di cabang ini.`);
      return;
    }
    const existing = cart.find((i) => i.variant_id === product.variant_id);
    if (existing) {
      if (existing.quantity >= maxStock) {
        toast.error(`Jumlah maksimal sesuai stok cabang (${maxStock} ${product.base_unit}).`);
        return;
      }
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

  function decrementCartItem(variantId: string) {
    setBranchCart(
      branchKey,
      cart
        .map((i) => (i.variant_id === variantId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0),
    );
  }

  function incrementCartItem(variantId: string) {
    const maxStock = stockMap.get(variantId);
    setBranchCart(
      branchKey,
      cart.map((i) => {
        if (i.variant_id !== variantId) return i;
        const next = i.quantity + 1;
        if (typeof maxStock === 'number' && next > maxStock) {
          toast.error(`Stok cabang tersisa ${maxStock}.`);
          return i;
        }
        return { ...i, quantity: next };
      }),
    );
  }

  function setCartQuantity(product: PublicProductItem, rawQty: number) {
    const normalized = Math.max(0, Math.floor(rawQty));
    if (normalized <= 0) {
      setBranchCart(
        branchKey,
        cart.filter((i) => i.variant_id !== product.variant_id),
      );
      return;
    }
    const maxStock = parseAvailableStock(product.available_stock);
    if (maxStock <= 0) {
      toast.error(`Stok "${product.product_name}" saat ini habis di cabang ini.`);
      setBranchCart(
        branchKey,
        cart.filter((i) => i.variant_id !== product.variant_id),
      );
      return;
    }
    let nextQty = normalized;
    if (normalized > maxStock) {
      nextQty = maxStock;
      toast.error(`Jumlah maksimal sesuai stok cabang (${maxStock} ${product.base_unit}).`);
    }
    const exists = cart.some((i) => i.variant_id === product.variant_id);
    if (exists) {
      setBranchCart(
        branchKey,
        cart.map((i) => (i.variant_id === product.variant_id ? { ...i, quantity: nextQty } : i)),
      );
    } else {
      setBranchCart(branchKey, [
        ...cart,
        {
          variant_id: product.variant_id,
          product_name: product.product_name,
          variant_name: product.variant_name,
          sku: product.sku,
          sell_price: product.sell_price,
          quantity: nextQty,
        },
      ]);
    }
  }

  function setCartRowQuantity(variantId: string, rawQty: number) {
    const normalized = Math.max(0, Math.floor(rawQty));
    if (normalized <= 0) {
      setBranchCart(
        branchKey,
        cart.filter((i) => i.variant_id !== variantId),
      );
      return;
    }
    const maxStock = stockMap.get(variantId);
    let nextQty = normalized;
    if (typeof maxStock === 'number' && normalized > maxStock) {
      nextQty = maxStock;
      toast.error(`Stok cabang tersisa ${maxStock}.`);
    }
    setBranchCart(
      branchKey,
      cart.map((i) => (i.variant_id === variantId ? { ...i, quantity: nextQty } : i)),
    );
  }

  function removeCartItem(variantId: string) {
    setBranchCart(
      branchKey,
      cart.filter((i) => i.variant_id !== variantId),
    );
  }

  const liveOrderStatus =
    paymentStatusQuery.data?.order_status ??
    createdOrder?.status ??
    (freshPersistedOrder ? 'PENDING_PAYMENT' : null);
  const livePaymentInstruction =
    paymentStatusQuery.data?.payment_instruction ?? createdOrder?.payment_instruction ?? null;

  function handleDismissActiveOrder() {
    setPaymentModalOpen(false);
    setCreatedOrder(null);
    clearActiveStorefrontOrder(branchKey);
  }

  const validatedDiscountAmount =
    activePromoCode && voucherValidationQuery.data?.valid
      ? Number(voucherValidationQuery.data.discount_amount ?? 0)
      : 0;
  const estimatedShipping =
    form.values.delivery_method === 'PICKUP'
      ? 0
      : Number(quoteQuery.data?.total_shipping_fee ?? activeCourierObj?.estimated_fee ?? 0);
  const estimatedEta = quoteQuery.data?.eta_label ?? activeCourierObj?.eta_label ?? '';
  const estimatedGrandTotal =
    Math.max(0, subtotalAmount - validatedDiscountAmount) + estimatedShipping;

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
  const paymentSelectOptions = availablePaymentMethods.map((p) => ({
    value: p.method,
    label: p.label,
  }));
  const courierBlockedByMissingQris =
    form.values.delivery_method !== 'PICKUP' && availablePaymentMethods.length === 0;

  function handleSelectDeliveryMethod(method: DeliveryMethod) {
    if (method === 'PICKUP') {
      setPodAutoSwitchedNotice(false);
    } else if (form.values.payment_method === 'PAY_ON_DELIVERY') {
      setPodAutoSwitchedNotice(true);
    }
    form.setValue('delivery_method', method);
    const matched = deliveryMethods.find((d) => d.method === method);
    const firstCourier = matched?.couriers[0]?.provider ?? 'SELF_PICKUP';
    form.setValue('courier_provider', firstCourier);
  }

  function handleSelectPaymentMethod(method: StorefrontPaymentMethod) {
    setPodAutoSwitchedNotice(false);
    form.setValue('payment_method', method);
  }

  const handleCheckoutSubmit = form.handleSubmit((values) => {
    if (cart.length === 0) {
      toast.error('Tambahkan minimal satu produk ke keranjang.');
      return;
    }
    if (activePromoCode) {
      if (voucherValidationQuery.isFetching) {
        toast.info('Sedang memverifikasi promo, tunggu sebentar lalu coba lagi.');
        return;
      }
      if (!voucherValidationQuery.data?.valid) {
        toast.error(
          voucherValidationQuery.data?.reason ??
            'Kode promo belum memenuhi syarat. Hapus promo atau tambahkan produk terlebih dahulu.',
        );
        return;
      }
    }
    if (!consentAccepted) {
      setConsentError(
        'Centang persetujuan pemrosesan data & ketentuan layanan sebelum membuat pesanan.',
      );
      return;
    }
    setConsentError(null);
    checkoutMutation.mutate(values);
  });

  return (
    <div id="storefront-checkout-panel" className={cn('space-y-5', cart.length > 0 ? 'pb-24' : '')}>
      {activeOrderSummary && !paymentModalOpen && (
        <StorefrontActiveOrderBanner
          order={activeOrderSummary}
          liveStatus={liveOrderStatus}
          hasUploadedProof={Boolean(livePaymentInstruction?.payment_proof_url)}
          onOpenModal={() => setPaymentModalOpen(true)}
          onDismiss={handleDismissActiveOrder}
        />
      )}

      {activeOrderSummary && (
        <StorefrontOrderPaymentModal
          open={paymentModalOpen}
          order={activeOrderSummary}
          liveStatus={liveOrderStatus}
          liveInstruction={livePaymentInstruction}
          onCloseTemporary={() => setPaymentModalOpen(false)}
          onFinishAndDismiss={handleDismissActiveOrder}
          onProofUploaded={(updated) => setCreatedOrder(updated)}
        />
      )}

      {/* Katalog Produk Ritel 1 Kolom Penuh Lega */}
      <Panel
        title={`Katalog Produk Ritel (${productMeta.totalItems})`}
        description="Pilih produk pakan, vitamin, atau perlengkapan hewan sesuai stok aktif cabang ini."
        actions={
          <Button
            type="button"
            size="sm"
            variant={cart.length > 0 ? 'primary' : 'secondary'}
            iconLeft={<ShoppingCart className="h-4 w-4" />}
            onClick={() => setCheckoutDrawerOpen(true)}
          >
            Keranjang &amp; Checkout ({totalCartQty})
          </Button>
        }
      >
        {/* Toolbar Pencarian & Filter Stok */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Cari nama produk atau varian…"
              className="pl-9"
            />
          </div>
          <div className="w-fit rounded-lg border border-line bg-paper/50 px-3 py-1.5">
            <CheckboxField
              name="storefront-in-stock-only"
              label="Hanya stok tersedia"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
            />
          </div>
        </div>

        {/* Banner Ringkas Promo Terpilih (bila pengguna klik "Pakai" dari daftar promo cabang) */}
        {activePromoCode && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50/70 px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-forest-900">
              <Tag className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
              <span className="truncate">
                Promo aktif:{' '}
                <strong className="font-mono font-semibold">{activePromoCode}</strong>
                {voucherValidationQuery.isFetching
                  ? ' · Memeriksa…'
                  : voucherValidationQuery.data?.valid && validatedDiscountAmount > 0
                    ? ` · Hemat ${formatMoney(String(validatedDiscountAmount))}`
                    : voucherValidationQuery.data?.reason
                      ? ` · ${voucherValidationQuery.data.reason}`
                      : ''}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCheckoutDrawerOpen(true)}
                  className="font-semibold text-forest-800 hover:underline"
                >
                  Lihat di Checkout
                </button>
              )}
              <button
                type="button"
                aria-label="Hapus kode promo aktif"
                onClick={() => handlePromoCodeChange('')}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-mute hover:bg-white hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {productsQuery.isLoading && pagedProducts.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : productsQuery.isError ? (
          <ErrorState error={productsQuery.error} onRetry={() => void productsQuery.refetch()} />
        ) : productMeta.totalItems === 0 && !debouncedProductSearch.trim() && !inStockOnly ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada produk ritel ditampilkan"
            description="Cabang belum menambahkan produk ritel aktif untuk etalase online."
            compact
          />
        ) : pagedProducts.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Produk tidak ditemukan"
            description={
              inStockOnly
                ? 'Tidak ada produk dengan stok tersedia yang cocok. Nonaktifkan filter stok atau ubah kata kunci.'
                : 'Coba ubah kata kunci pencarian produk.'
            }
            compact
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pagedProducts.map((item) => {
                const inCartQty = cart.find((c) => c.variant_id === item.variant_id)?.quantity ?? 0;
                return (
                  <StorefrontProductCard
                    key={item.variant_id}
                    item={item}
                    cartQuantity={inCartQty}
                    branchPhone={profile.phone}
                    onAddToCart={addToCart}
                    onDecrementCart={decrementCartItem}
                    onSetCartQuantity={setCartQuantity}
                  />
                );
              })}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={productMeta.currentPage}
                totalPages={productMeta.totalPages}
                totalItems={productMeta.totalItems}
                pageSize={productMeta.pageSize}
                pageSizeOptions={[6, 12, 24]}
                onPageChange={productPagination.setPage}
                onPageSizeChange={productPagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: pagedProducts.length,
                  isLoadingMore: productsQuery.isFetching && productPagination.page > 1,
                  onLoadMore: () => productPagination.setPage(productPagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Sticky Floating Bottom Checkout Bar */}
      {cart.length > 0 && (
        <div className="sticky bottom-4 z-30">
          <div className="mx-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-700/30 bg-forest-900 px-4 py-3.5 text-paper shadow-xl sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <ShoppingCart className="h-5 w-5 text-paper" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-paper/80">
                  {cart.length} produk · {totalCartQty} item di keranjang
                  {activePromoCode && voucherValidationQuery.data?.valid
                    ? ` · Promo ${activePromoCode}`
                    : ''}
                </p>
                <p className="font-mono text-lg font-bold leading-tight text-white">
                  {formatMoney(String(Math.max(0, subtotalAmount - validatedDiscountAmount)))}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="border-0 bg-white font-semibold text-forest-900 hover:bg-paper"
              iconRight={<ArrowRight className="h-4 w-4" />}
              onClick={() => setCheckoutDrawerOpen(true)}
            >
              Lanjut Checkout
            </Button>
          </div>
        </div>
      )}

      {/* Slide-Over Checkout Drawer */}
      <BranchStorefrontCheckoutDrawer
        open={checkoutDrawerOpen}
        onClose={() => {
          if (!checkoutMutation.isPending && !locationPickerOpen) {
            setCheckoutDrawerOpen(false);
          }
        }}
        profile={profile}
        promos={promos}
        checkoutOptions={checkoutOptions}
        cart={cart}
        totalCartQty={totalCartQty}
        stockMap={stockMap}
        onClearCart={() => clearBranchCart(branchKey)}
        onRemoveItem={removeCartItem}
        onDecrementItem={decrementCartItem}
        onIncrementItem={incrementCartItem}
        onSetItemQty={setCartRowQuantity}
        values={form.values}
        errors={form.errors}
        onChangeField={form.setValue}
        onSelectDeliveryMethod={handleSelectDeliveryMethod}
        onSelectPaymentMethod={handleSelectPaymentMethod}
        deliverySelectOptions={deliverySelectOptions}
        courierSelectOptions={courierSelectOptions}
        paymentSelectOptions={paymentSelectOptions}
        activeDeliveryObj={activeDeliveryObj}
        activeCourierObj={activeCourierObj}
        activePaymentObj={activePaymentObj}
        podAutoSwitchedNotice={podAutoSwitchedNotice}
        courierBlockedByMissingQris={courierBlockedByMissingQris}
        coords={coords}
        locating={locating}
        onRequestGps={() =>
          requestLocation({
            successMessage: 'Lokasi aktif. Jarak pengiriman kurir cabang otomatis dihitung.',
          })
        }
        onOpenLocationPicker={() => setLocationPickerOpen(true)}
        quoteData={quoteQuery.data}
        quoteError={quoteQuery.error}
        isQuoteError={quoteQuery.isError}
        estimatedEta={estimatedEta}
        destRegion={destRegion}
        onDestRegionChange={setDestRegion}
        activePromoCode={activePromoCode}
        voucherValidation={voucherValidationQuery.data ?? null}
        voucherValidating={voucherValidationQuery.isFetching}
        voucherValidationError={voucherValidationQuery.isError}
        onRetryVoucherValidation={() => void voucherValidationQuery.refetch()}
        onApplyPromoCode={handlePromoCodeChange}
        onClearPromoCode={() => handlePromoCodeChange('')}
        subtotalAmount={subtotalAmount}
        validatedDiscountAmount={validatedDiscountAmount}
        estimatedShipping={estimatedShipping}
        estimatedGrandTotal={estimatedGrandTotal}
        consentAccepted={consentAccepted}
        consentError={consentError}
        onConsentChange={(next) => {
          setConsentAccepted(next);
          if (next) setConsentError(null);
        }}
        checkoutPending={checkoutMutation.isPending}
        onSubmitForm={handleCheckoutSubmit}
      />

      <PublicLocationPickerDialog
        open={locationPickerOpen}
        coords={coords}
        locationLabel={locationLabel}
        locating={locating}
        onClose={() => setLocationPickerOpen(false)}
        onRequestGps={() =>
          requestLocation({
            successMessage: 'Lokasi aktif. Jarak pengiriman kurir cabang otomatis dihitung.',
          })
        }
        onConfirmManual={(nextCoords, label) => {
          setManualLocation(nextCoords, label);
          toast.success(`Pin lokasi tujuan ditetapkan ke ${label}.`);
        }}
        onClear={() => {
          clearGps();
          toast.success('Koordinat lokasi tujuan dihapus.');
        }}
      />
    </div>
  );
}
