'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Search, ShoppingBag, ShoppingCart, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProductItem, WarehouseItem } from '@/components/inventory/inventory.types';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import { usePosOfflineStore } from '@/stores/pos-offline.store';
import { toast } from '@/stores/toast.store';
import { POS_PAYMENT_METHOD_OPTIONS } from './finance.constants';
import type {
  AppliedVoucherInfo,
  CartRow,
  CompletedSaleReceipt,
  MemberQrLookup,
  PosCheckoutOptions,
  PosCheckoutPanelProps,
  PosPaymentOption,
} from './finance.types';
import { PosCartDrawer } from './pos-cart-drawer';
import { PosProductTile } from './pos-product-tile';
import type { PosCatalogVariantItem } from './pos-product-tile.types';
import { PosReceiptPanel } from './pos-receipt-panel';

export function PosCheckoutPanel({
  orgId,
  branchId,
  canUseLoyalty = false,
}: PosCheckoutPanelProps) {
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [warehouseId, setWarehouseId] = useState('');
  const [selectedPayCode, setSelectedPayCode] = useState('CASH');

  // Pelanggan & Member QR
  const [memberQrInput, setMemberQrInput] = useState('');
  const [activeMember, setActiveMember] = useState<MemberQrLookup | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedCustomerLabel, setSelectedCustomerLabel] = useState<string | null>(null);

  // Voucher real-time (case-sensitive)
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucherInfo | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const lastVoucherSigRef = useRef<string>('');

  // Keranjang, Tunai & Struk
  const [cart, setCart] = useState<CartRow[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [receipt, setReceipt] = useState<CompletedSaleReceipt | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSearch('');
    setWarehouseId('');
    setCart([]);
    setCartOpen(false);
    setVoucherInput('');
    setAppliedVoucher(null);
    setVoucherError(null);
    lastVoucherSigRef.current = '';
    setActiveMember(null);
    setSelectedCustomerId(null);
    setSelectedCustomerLabel(null);
    setMemberQrInput('');
    setCashReceivedInput('');
    setReceipt(null);
  }, [branchId]);

  useEffect(() => {
    if (!canUseLoyalty) {
      setActiveMember(null);
      setMemberQrInput('');
      setAppliedVoucher(null);
      setVoucherInput('');
      setVoucherError(null);
      lastVoucherSigRef.current = '';
    }
  }, [canUseLoyalty]);

  // ESC tutup modal struk
  useEffect(() => {
    if (!receipt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReceipt(null);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [receipt]);

  const checkoutOptionsQuery = useQuery({
    queryKey: ['finance', orgId, branchId, 'pos-checkout-options'],
    enabled: Boolean(branchId),
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiRequest<PosCheckoutOptions>('/sales/checkout-options', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const paymentOptions = useMemo<PosPaymentOption[]>(() => {
    const live = checkoutOptionsQuery.data?.payment_methods;
    if (live && live.length > 0) return live;
    return POS_PAYMENT_METHOD_OPTIONS.filter((o) => o.value !== 'QRIS').map((o) => ({
      code: o.value,
      payment_method: o.value as PosPaymentOption['payment_method'],
      qris_mode: null,
      label: o.label,
      description: '',
    }));
  }, [checkoutOptionsQuery.data?.payment_methods]);

  useEffect(() => {
    if (!paymentOptions.some((o) => o.code === selectedPayCode) && paymentOptions[0]) {
      setSelectedPayCode(paymentOptions[0].code);
    }
  }, [paymentOptions, selectedPayCode]);

  const activePaymentOption =
    paymentOptions.find((o) => o.code === selectedPayCode) ?? paymentOptions[0]!;

  const activeCustomerId = activeMember?.customer_id ?? selectedCustomerId;

  const memberLookupMutation = useMutation({
    mutationFn: async (token: string) =>
      (
        await apiRequest<MemberQrLookup>(
          `/loyalty/member-card/${encodeURIComponent(token.trim())}`,
          {
            organizationId: orgId,
          },
        )
      ).data,
    onSuccess: (m) => {
      setActiveMember(m);
      setSelectedCustomerId(m.customer_id);
      setSelectedCustomerLabel(m.full_name);
      setMemberQrInput('');
      toast.success(
        `Member ${m.full_name} (${m.tier_name}${m.discount_percent > 0 ? ` · Diskon ${m.discount_percent}%` : ''}) terpilih.`,
      );
    },
    onError: (e) => toast.error(describeApiError(e, 'Kartu member QR tidak ditemukan.')),
  });

  async function handleSelectCustomerFromCombobox(customerId: string, label: string) {
    setSelectedCustomerId(customerId);
    setSelectedCustomerLabel(label);
    if (!canUseLoyalty) {
      setActiveMember(null);
      toast.success(`Pelanggan ${label} terpilih.`);
      return;
    }
    try {
      const res = await apiRequest<MemberQrLookup>(
        `/loyalty/member-card/${encodeURIComponent(customerId)}`,
        { organizationId: orgId },
      );
      setActiveMember(res.data);
      toast.success(
        `Pelanggan ${res.data.full_name} (${res.data.tier_name}${res.data.discount_percent > 0 ? ` · Diskon ${res.data.discount_percent}%` : ''}) terpilih.`,
      );
    } catch {
      // Tetap gunakan pelanggan terpilih meski modul loyalitas tidak aktif
      setActiveMember(null);
      toast.success(`Pelanggan ${label} terpilih.`);
    }
  }

  function clearCustomer() {
    setActiveMember(null);
    setSelectedCustomerId(null);
    setSelectedCustomerLabel(null);
  }

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, branchId ?? 'all', 'warehouses'],
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const branchWarehouses = useMemo(() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return all;
    const matched = all.filter((w) => !w.branch_id || w.branch_id === branchId);
    return matched.length > 0 ? matched : all;
  }, [warehousesQuery.data, branchId]);

  const activeWhId =
    (warehouseId && branchWarehouses.some((w) => w.id === warehouseId) ? warehouseId : '') ||
    branchWarehouses[0]?.id ||
    '';

  const catalogPagination = useServerPagination(12, `${debouncedSearch.trim()}|${activeWhId}`);

  const productsQuery = useQuery({
    queryKey: [
      'products',
      orgId,
      'pos',
      debouncedSearch.trim(),
      activeWhId,
      catalogPagination.page,
      catalogPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(catalogPagination.page),
        page_size: String(catalogPagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (activeWhId) qs.set('warehouse_id', activeWhId);
      return apiRequest<{ items: ProductItem[] }>(`/products?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const taxRatesQuery = useQuery({
    queryKey: ['catalogs', orgId, 'tax-rates', 'pos'],
    enabled: Boolean(orgId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await apiRequest<
        Array<{
          id: string;
          rate_percent: string;
          is_inclusive: boolean;
          is_active: boolean;
          effective_from: string;
          effective_until: string | null;
        }>
      >('/catalogs/tax-rates?page=1&page_size=100', { organizationId: orgId });
      return extractList<{
        id: string;
        rate_percent: string;
        is_inclusive: boolean;
        is_active: boolean;
        effective_from: string;
        effective_until: string | null;
      }>(res.data);
    },
  });

  const activeTaxRateMap = useMemo(() => {
    const map = new Map<string, { ratePercent: number; isInclusive: boolean }>();
    const today = new Date().toISOString().slice(0, 10);
    for (const tr of taxRatesQuery.data ?? []) {
      if (!tr.is_active) continue;
      const from = (tr.effective_from || '').slice(0, 10);
      const until = tr.effective_until ? tr.effective_until.slice(0, 10) : null;
      if (from && from > today) continue;
      if (until && until < today) continue;
      const rate = Number(tr.rate_percent);
      if (Number.isFinite(rate) && rate > 0) {
        map.set(tr.id, { ratePercent: rate, isInclusive: Boolean(tr.is_inclusive) });
      }
    }
    return map;
  }, [taxRatesQuery.data]);

  const totalUnits = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const subtotalEstimate = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.price) * item.qty, 0),
    [cart],
  );
  const voucherDiscountEstimate = useMemo(
    () => (appliedVoucher ? Math.min(subtotalEstimate, Math.max(0, Number(appliedVoucher.discount_applied))) : 0),
    [appliedVoucher, subtotalEstimate],
  );
  const afterVoucherEstimate = Math.max(0, subtotalEstimate - voucherDiscountEstimate);
  const memberDiscountEstimate = useMemo(() => {
    if (!activeMember || activeMember.discount_percent <= 0) return 0;
    return Math.round(afterVoucherEstimate * (activeMember.discount_percent / 100));
  }, [activeMember, afterVoucherEstimate]);
  const totalDiscountEstimate = Math.min(
    subtotalEstimate,
    voucherDiscountEstimate + memberDiscountEstimate,
  );
  const { taxEstimate, exclusiveTaxEstimate } = useMemo(() => {
    if (subtotalEstimate <= 0 || activeTaxRateMap.size === 0) {
      return { taxEstimate: 0, exclusiveTaxEstimate: 0 };
    }
    let totalTax = 0;
    let totalExclTax = 0;
    for (const item of cart) {
      if (!item.taxRateId) continue;
      const tr = activeTaxRateMap.get(item.taxRateId);
      if (!tr) continue;
      const gross = Number(item.price) * item.qty;
      const shareDiscount =
        subtotalEstimate > 0 ? (totalDiscountEstimate * gross) / subtotalEstimate : 0;
      const net = Math.max(0, gross - shareDiscount);
      if (tr.isInclusive) {
        const inclTax = Math.round((net * tr.ratePercent) / (100 + tr.ratePercent));
        totalTax += inclTax;
      } else {
        const exclTax = Math.round((net * tr.ratePercent) / 100);
        totalTax += exclTax;
        totalExclTax += exclTax;
      }
    }
    return { taxEstimate: totalTax, exclusiveTaxEstimate: totalExclTax };
  }, [cart, activeTaxRateMap, subtotalEstimate, totalDiscountEstimate]);
  const grandTotalEstimate = Math.max(
    0,
    afterVoucherEstimate - memberDiscountEstimate + exclusiveTaxEstimate,
  );

  const validateVoucherMutation = useMutation({
    mutationFn: async (params: { code: string; subtotal: number; customerId: string | null }) =>
      (
        await apiRequest<AppliedVoucherInfo>('/promos/vouchers/validate', {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {
            code: params.code,
            order_subtotal: params.subtotal.toFixed(4),
            customer_id: params.customerId || undefined,
            branch_id: branchId || undefined,
          },
        })
      ).data,
    onSuccess: (res, vars) => {
      lastVoucherSigRef.current = `${res.code}|${vars.subtotal}|${vars.customerId ?? ''}|${branchId ?? ''}`;
      setAppliedVoucher(res);
      setVoucherError(null);
      toast.success(
        `Voucher ${res.code} diterapkan (-${formatMoney(res.discount_applied)}).`,
      );
    },
    onError: (err) => {
      setAppliedVoucher(null);
      const msg = describeApiError(err, 'Kode voucher tidak valid atau tidak memenuhi syarat.');
      setVoucherError(msg);
    },
  });

  // Re-validasi otomatis saat subtotal / pelanggan berubah agar potongan voucher selalu akurat
  const appliedCode = appliedVoucher?.code ?? null;
  useEffect(() => {
    if (!canUseLoyalty || !appliedCode) return;
    if (subtotalEstimate <= 0) {
      setAppliedVoucher(null);
      lastVoucherSigRef.current = '';
      return;
    }
    const sig = `${appliedCode}|${subtotalEstimate}|${activeCustomerId ?? ''}|${branchId ?? ''}`;
    if (sig === lastVoucherSigRef.current) return;
    let cancelled = false;
    lastVoucherSigRef.current = sig;
    void apiRequest<AppliedVoucherInfo>('/promos/vouchers/validate', {
      method: 'POST',
      organizationId: orgId,
      branchId,
      body: {
        code: appliedCode,
        order_subtotal: subtotalEstimate.toFixed(4),
        customer_id: activeCustomerId || undefined,
        branch_id: branchId || undefined,
      },
    })
      .then((res) => {
        if (!cancelled) {
          setAppliedVoucher(res.data);
          setVoucherError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAppliedVoucher(null);
          setVoucherError(
            describeApiError(err, 'Voucher tidak lagi memenuhi syarat untuk keranjang ini.'),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canUseLoyalty, appliedCode, subtotalEstimate, activeCustomerId, branchId, orgId]);

  function handleApplyVoucher() {
    if (!canUseLoyalty) return;
    const trimmed = voucherInput.trim();
    if (!trimmed || subtotalEstimate <= 0) return;
    setVoucherError(null);
    validateVoucherMutation.mutate({
      code: trimmed,
      subtotal: subtotalEstimate,
      customerId: activeCustomerId,
    });
  }

  function handleClearVoucher() {
    setAppliedVoucher(null);
    setVoucherInput('');
    setVoucherError(null);
    lastVoucherSigRef.current = '';
  }

  const cashReceivedNum = useMemo(() => {
    const cleaned = cashReceivedInput.replace(/[^\d.]/g, '');
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [cashReceivedInput]);

  const isCashInsufficient =
    activePaymentOption.payment_method === 'CASH' &&
    cashReceivedInput.trim() !== '' &&
    cashReceivedNum < grandTotalEstimate;

  function buildCheckoutPayload() {
    const effectiveVoucherCode = canUseLoyalty
      ? appliedVoucher?.code || (!voucherError ? voucherInput.trim() : '')
      : '';
    const includeCashReceived =
      activePaymentOption.payment_method === 'CASH' &&
      cashReceivedInput.trim() !== '' &&
      cashReceivedNum >= grandTotalEstimate;
    return {
      warehouse_id: activeWhId,
      customer_id: activeCustomerId || undefined,
      payment_method: activePaymentOption.payment_method,
      qris_mode: activePaymentOption.qris_mode ?? undefined,
      voucher_code: effectiveVoucherCode || undefined,
      cash_received: includeCashReceived ? cashReceivedNum.toFixed(4) : undefined,
      lines: cart.map((c) => ({ product_variant_id: c.variantId, quantity: String(c.qty) })),
    };
  }

  function resetCheckoutState() {
    setCart([]);
    setVoucherInput('');
    setAppliedVoucher(null);
    setVoucherError(null);
    lastVoucherSigRef.current = '';
    clearCustomer();
    setCashReceivedInput('');
    setCartOpen(false);
  }

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiRequest<CompletedSaleReceipt>('/sales/complete', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `pos-${branchId}-${Date.now()}`,
        body: buildCheckoutPayload(),
      }),
    onSuccess: (res) => {
      toast.success(`Transaksi ${res.data.sale_number} selesai!`);
      resetCheckoutState();
      setReceipt(res.data);
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['products', orgId, 'pos'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyelesaikan transaksi POS.')),
  });

  function handleCheckout() {
    if (!activeWhId || !branchId || cart.length === 0 || isCashInsufficient) return;
    if (typeof window !== 'undefined' && !window.navigator.onLine) {
      const payload = buildCheckoutPayload();
      usePosOfflineStore.getState().enqueue({
        organization_id: orgId,
        branch_id: branchId,
        customer_label: activeMember?.full_name ?? selectedCustomerLabel ?? 'Pelanggan Walk-In',
        total_estimate: String(grandTotalEstimate),
        payload,
      });
      resetCheckoutState();
      toast.info(
        'Koneksi sedang offline — transaksi disimpan di antrean lokal dan dapat disinkronkan saat internet kembali.',
      );
      return;
    }
    checkoutMutation.mutate();
  }

  const catalogVariants = useMemo<PosCatalogVariantItem[]>(
    () =>
      extractList<ProductItem>(productsQuery.data?.data).flatMap((p) =>
        p.variants.map((v) => ({
          variantId: v.id,
          sku: v.sku,
          name:
            p.variants.length > 1 &&
            !['standar', 'standard', 'default'].includes(v.name.trim().toLowerCase()) &&
            v.name.trim().toLowerCase() !== p.name.trim().toLowerCase()
              ? `${p.name} — ${v.name}`
              : p.name,
          price: v.sell_price,
          baseUnit: v.base_unit,
          imageUrl: p.image_url ?? null,
          availableStock:
            v.available_stock !== undefined ? parseAvailableStock(v.available_stock) : null,
          taxRateId: v.tax_rate_id ?? null,
        })),
      ),
    [productsQuery.data?.data],
  );

  const catalogMeta = catalogPagination.resolveMeta(
    productsQuery.data?.meta,
    catalogVariants.length,
  );

  function addToCart(v: PosCatalogVariantItem) {
    if (v.availableStock !== null && v.availableStock <= 0) {
      toast.error(`Stok "${v.name}" habis pada gudang yang dipilih.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.variantId === v.variantId);
      if (idx >= 0) {
        const currentQty = prev[idx]!.qty;
        if (v.availableStock !== null && currentQty >= v.availableStock) {
          toast.error(`Stok tersedia di gudang hanya ${v.availableStock} ${v.baseUnit}.`);
          return prev;
        }
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          variantId: v.variantId,
          sku: v.sku,
          name: v.name,
          price: v.price,
          qty: 1,
          maxStock: v.availableStock,
          taxRateId: v.taxRateId ?? null,
        },
      ];
    });
  }

  function decrementCartItem(variantId: string) {
    setCart((prev) =>
      prev
        .map((c) => (c.variantId === variantId ? { ...c, qty: c.qty - 1 } : c))
        .filter((c) => c.qty > 0),
    );
  }

  function incrementCartItem(item: CartRow) {
    if (item.maxStock !== null && item.maxStock !== undefined && item.qty >= item.maxStock) {
      toast.error(`Stok tersedia di gudang hanya ${item.maxStock}.`);
      return;
    }
    setCart((prev) =>
      prev.map((c) => (c.variantId === item.variantId ? { ...c, qty: c.qty + 1 } : c)),
    );
  }

  function setCartVariantQty(v: PosCatalogVariantItem, rawQty: number) {
    const normalized = Math.max(0, Math.floor(rawQty));
    if (normalized <= 0) {
      setCart((prev) => prev.filter((c) => c.variantId !== v.variantId));
      return;
    }
    if (v.availableStock !== null && v.availableStock <= 0) {
      toast.error(`Stok "${v.name}" habis pada gudang yang dipilih.`);
      setCart((prev) => prev.filter((c) => c.variantId !== v.variantId));
      return;
    }
    let nextQty = normalized;
    if (v.availableStock !== null && normalized > v.availableStock) {
      nextQty = v.availableStock;
      toast.error(`Stok tersedia di gudang hanya ${v.availableStock} ${v.baseUnit}.`);
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.variantId === v.variantId);
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, qty: nextQty, maxStock: v.availableStock } : c,
        );
      }
      return [
        ...prev,
        {
          variantId: v.variantId,
          sku: v.sku,
          name: v.name,
          price: v.price,
          qty: nextQty,
          maxStock: v.availableStock,
          taxRateId: v.taxRateId ?? null,
        },
      ];
    });
  }

  function setCartRowQty(item: CartRow, rawQty: number) {
    const normalized = Math.max(0, Math.floor(rawQty));
    if (normalized <= 0) {
      setCart((prev) => prev.filter((c) => c.variantId !== item.variantId));
      return;
    }
    let nextQty = normalized;
    if (item.maxStock !== null && item.maxStock !== undefined && normalized > item.maxStock) {
      nextQty = item.maxStock;
      toast.error(`Stok tersedia di gudang hanya ${item.maxStock}.`);
    }
    setCart((prev) =>
      prev.map((c) => (c.variantId === item.variantId ? { ...c, qty: nextQty } : c)),
    );
  }

  const showQrisHint = Boolean(
    checkoutOptionsQuery.data &&
      !checkoutOptionsQuery.data.has_dynamic_qris &&
      !checkoutOptionsQuery.data.has_static_qris,
  );

  return (
    <div className={cn('space-y-6', cart.length > 0 ? 'pb-24' : '')}>
      {/* Katalog Produk 1 Kolom Penuh Lega */}
      <Panel
        title={`Katalog Produk POS (${catalogMeta.totalItems})`}
        description="Klik kartu produk untuk menambahkan ke keranjang belanja, atur jumlah cepat langsung dari kartu, lalu selesaikan pembayaran."
        className="print:hidden"
        actions={
          <Button
            type="button"
            size="sm"
            variant={cart.length > 0 ? 'primary' : 'secondary'}
            iconLeft={<ShoppingCart className="h-4 w-4" />}
            onClick={() => setCartOpen(true)}
          >
            Keranjang ({totalUnits})
          </Button>
        }
      >
        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              placeholder="Cari nama produk atau pindai barcode…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Pilih gudang sumber POS…"
            value={activeWhId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="w-full sm:w-64"
            aria-label="Gudang sumber POS"
          >
            {branchWarehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </Select>
        </div>

        {catalogVariants.length === 0 ? (
          <EmptyState
            compact
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Tidak ada produk yang cocok"
            description="Coba ubah kata kunci pencarian atau tambahkan produk di menu Inventaris."
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {catalogVariants.map((v) => (
                <PosProductTile
                  key={v.variantId}
                  variant={v}
                  inCartQty={cart.find((c) => c.variantId === v.variantId)?.qty ?? 0}
                  onAdd={addToCart}
                  onDecrement={decrementCartItem}
                  onSetQty={setCartVariantQty}
                />
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={catalogMeta.currentPage}
                totalPages={catalogMeta.totalPages}
                totalItems={catalogMeta.totalItems}
                pageSize={catalogMeta.pageSize}
                pageSizeOptions={[12, 24, 36]}
                onPageChange={catalogPagination.setPage}
                onPageSizeChange={catalogPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Sticky Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="sticky bottom-20 z-30 lg:bottom-4 print:hidden">
          <div className="mx-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-700/30 bg-forest-900 px-4 py-3.5 text-paper shadow-xl sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <ShoppingCart className="h-5 w-5 text-paper" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-paper/80">
                  {cart.length} produk · {totalUnits} item di keranjang
                  {activeMember ? ` · Member ${activeMember.tier_name}` : ''}
                  {appliedVoucher ? ` · Voucher ${appliedVoucher.code}` : ''}
                </p>
                <p className="font-mono text-lg font-bold leading-tight text-white">
                  {formatMoney(String(grandTotalEstimate))}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="border-0 bg-white font-semibold text-forest-900 hover:bg-paper"
              iconRight={<ArrowRight className="h-4 w-4" />}
              onClick={() => setCartOpen(true)}
            >
              Buka Keranjang &amp; Bayar
            </Button>
          </div>
        </div>
      )}

      {/* Slide-Over Cart & Checkout Drawer */}
      <PosCartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        orgId={orgId}
        canUseLoyalty={canUseLoyalty}
        cart={cart}
        totalUnits={totalUnits}
        subtotalEstimate={subtotalEstimate}
        voucherDiscountEstimate={voucherDiscountEstimate}
        memberDiscountEstimate={memberDiscountEstimate}
        taxEstimate={taxEstimate}
        grandTotalEstimate={grandTotalEstimate}
        onClearCart={() => setCart([])}
        onRemoveItem={(variantId) =>
          setCart((prev) => prev.filter((item) => item.variantId !== variantId))
        }
        onDecrementItem={decrementCartItem}
        onIncrementItem={incrementCartItem}
        onSetItemQty={setCartRowQty}
        activeMember={activeMember}
        selectedCustomerLabel={selectedCustomerLabel}
        onSelectCustomerId={(id, label) => void handleSelectCustomerFromCombobox(id, label)}
        onClearCustomer={clearCustomer}
        memberQrInput={memberQrInput}
        onMemberQrInputChange={setMemberQrInput}
        onLookupMemberQr={(token) => {
          if (canUseLoyalty) memberLookupMutation.mutate(token);
        }}
        memberLookupPending={memberLookupMutation.isPending}
        voucherInput={voucherInput}
        onVoucherInputChange={(val) => {
          setVoucherInput(val);
          if (voucherError) setVoucherError(null);
        }}
        appliedVoucher={appliedVoucher}
        voucherError={voucherError}
        voucherValidating={validateVoucherMutation.isPending}
        onApplyVoucher={handleApplyVoucher}
        onClearVoucher={handleClearVoucher}
        paymentOptions={paymentOptions}
        activePaymentOption={activePaymentOption}
        onSelectPaymentCode={setSelectedPayCode}
        showQrisHint={showQrisHint}
        cashReceivedInput={cashReceivedInput}
        onCashReceivedChange={setCashReceivedInput}
        isCashInsufficient={isCashInsufficient}
        canCheckout={Boolean(activeWhId && cart.length > 0)}
        checkoutPending={checkoutMutation.isPending}
        onCheckout={handleCheckout}
      />

      {/* Modal Struk Penjualan */}
      {receipt &&
        mounted &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div
              className="fixed inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
              aria-hidden="true"
              onClick={() => setReceipt(null)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-receipt-modal-title"
              className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="pos-receipt-modal-title" className="font-display text-xl text-ink">
                  Struk Penjualan
                </h2>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  aria-label="Tutup struk"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-mute hover:bg-paper hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <PosReceiptPanel receipt={receipt} embedded onNewSale={() => setReceipt(null)} />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
