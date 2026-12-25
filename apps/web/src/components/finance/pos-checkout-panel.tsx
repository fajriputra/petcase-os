'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, QrCode, ShoppingBag, ShoppingCart, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ProductItem, WarehouseItem } from '@/components/inventory/inventory.types';
import { parseAvailableStock } from '@/components/shared/stock-status-badge.utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { POS_PAYMENT_METHOD_OPTIONS } from './finance.constants';
import type {
  CartRow,
  CompletedSaleReceipt,
  MemberQrLookup,
  PosCheckoutOptions,
  PosCheckoutPanelProps,
  PosPaymentOption,
} from './finance.types';
import { PosProductTile } from './pos-product-tile';
import type { PosCatalogVariantItem } from './pos-product-tile.types';
import { PosReceiptPanel } from './pos-receipt-panel';

export function PosCheckoutPanel({ orgId, branchId }: PosCheckoutPanelProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [warehouseId, setWarehouseId] = useState('');
  const [selectedPayCode, setSelectedPayCode] = useState('CASH');
  const [voucherCode, setVoucherCode] = useState('');
  const [memberQrInput, setMemberQrInput] = useState('');
  const [activeMember, setActiveMember] = useState<MemberQrLookup | null>(null);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [receipt, setReceipt] = useState<CompletedSaleReceipt | null>(null);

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
      setMemberQrInput('');
      toast.success(
        `Member ${m.full_name} (${m.tier_name}${m.discount_percent > 0 ? ` · Diskon ${m.discount_percent}%` : ''}) terpilih.`,
      );
    },
    onError: (e) => toast.error(describeApiError(e, 'Kartu member QR tidak ditemukan.')),
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, branchId ?? 'all', 'warehouses'],
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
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

  const catalogPagination = useServerPagination(8, `${debouncedSearch.trim()}|${activeWhId}`);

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

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiRequest<CompletedSaleReceipt>('/sales/complete', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `pos-${branchId}-${Date.now()}`,
        body: {
          warehouse_id: activeWhId,
          customer_id: activeMember?.customer_id || undefined,
          payment_method: activePaymentOption.payment_method,
          qris_mode: activePaymentOption.qris_mode ?? undefined,
          voucher_code: voucherCode.trim() || undefined,
          lines: cart.map((c) => ({ product_variant_id: c.variantId, quantity: String(c.qty) })),
        },
      }),
    onSuccess: (res) => {
      toast.success(`Transaksi ${res.data.sale_number} selesai!`);
      setReceipt(res.data);
      setCart([]);
      setVoucherCode('');
      setActiveMember(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyelesaikan transaksi POS.')),
  });

  const catalogVariants = useMemo<PosCatalogVariantItem[]>(
    () =>
      (productsQuery.data?.data.items ?? []).flatMap((p) =>
        p.variants.map((v) => ({
          variantId: v.id,
          sku: v.sku,
          name: `${p.name} — ${v.name}`,
          price: v.sell_price,
          baseUnit: v.base_unit,
          imageUrl: p.image_url ?? null,
          availableStock:
            v.available_stock !== undefined ? parseAvailableStock(v.available_stock) : null,
        })),
      ),
    [productsQuery.data?.data.items],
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
        },
      ];
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-start">
      <Panel title={`Katalog produk POS (${catalogMeta.totalItems})`} className="print:hidden">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Cari nama produk atau pindai SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-0 flex-1"
          />
          <Select
            placeholder="Pilih gudang sumber pos…"
            value={activeWhId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="w-full sm:w-48"
            aria-label="Gudang sumber POS"
          >
            {branchWarehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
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
          <div className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {catalogVariants.map((v) => (
                <PosProductTile
                  key={v.variantId}
                  variant={v}
                  inCartQty={cart.find((c) => c.variantId === v.variantId)?.qty ?? 0}
                  onAdd={addToCart}
                />
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={catalogMeta.currentPage}
                totalPages={catalogMeta.totalPages}
                totalItems={catalogMeta.totalItems}
                pageSize={catalogMeta.pageSize}
                pageSizeOptions={[8, 16, 24]}
                onPageChange={catalogPagination.setPage}
                onPageSizeChange={catalogPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <Panel title="Keranjang & pembayaran" className="print:hidden">
          {cart.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-mute">
              Klik produk di sebelah kiri untuk menambahkan ke keranjang kasir.
            </p>
          ) : (
            <div className="space-y-4">
              <ul className="divide-y divide-line text-sm">
                {cart.map((c) => (
                  <li key={c.variantId} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <div className="font-medium text-ink">{c.name}</div>
                      <div className="text-xs text-ink-mute">
                        {c.qty} × {formatMoney(c.price)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setCart((p) => p.filter((x) => x.variantId !== c.variantId))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>

              <div className="rounded-lg border border-line bg-paper/45 p-3 space-y-2">
                <p className="text-xs font-semibold text-ink">
                  Kartu Member QR & Diskon Level Otomatis
                </p>
                {activeMember ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest-200 bg-forest-50/60 px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-forest-900">
                        {activeMember.full_name} ·{' '}
                        <Badge tone="forest">{activeMember.tier_name}</Badge>
                      </p>
                      <p className="text-forest-800">
                        {activeMember.loyalty_points_balance} poin
                        {activeMember.discount_percent > 0
                          ? ` · Diskon otomatis ${activeMember.discount_percent}%`
                          : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveMember(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Pindai / ketik PCO-MBR-XXXX atau kode pelanggan…"
                      value={memberQrInput}
                      onChange={(e) => setMemberQrInput(e.target.value)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={memberLookupMutation.isPending}
                      disabled={!memberQrInput.trim()}
                      iconLeft={<QrCode className="h-3.5 w-3.5" />}
                      onClick={() => memberLookupMutation.mutate(memberQrInput)}
                    >
                      Cek QR
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  placeholder="Pilih metode pembayaran pos…"
                  value={selectedPayCode}
                  onChange={(e) => setSelectedPayCode(e.target.value)}
                  aria-label="Metode pembayaran POS"
                >
                  {paymentOptions.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="Kode voucher (opsional)"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                />
              </div>

              {checkoutOptionsQuery.data &&
                !checkoutOptionsQuery.data.has_dynamic_qris &&
                !checkoutOptionsQuery.data.has_static_qris && (
                  <div className="flex items-start gap-2 rounded-lg border border-line bg-paper/55 px-3 py-2 text-[11px] text-ink-soft">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                      aria-hidden="true"
                    />
                    <span>
                      Opsi QRIS otomatis muncul setelah Anda menghubungkan Midtrans/Xendit di menu{' '}
                      <strong>Integrasi</strong> atau mengunggah QRIS Statis di menu{' '}
                      <strong>Cabang</strong>.
                    </span>
                  </div>
                )}

              <Button
                className="w-full"
                disabled={!activeWhId}
                loading={checkoutMutation.isPending}
                onClick={() => checkoutMutation.mutate()}
              >
                <ShoppingCart className="h-4 w-4" />
                Bayar &amp; Selesaikan
              </Button>
            </div>
          )}
        </Panel>

        {receipt && <PosReceiptPanel receipt={receipt} />}
      </div>
    </div>
  );
}
