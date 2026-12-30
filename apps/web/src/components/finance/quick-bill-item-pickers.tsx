'use client';

import { useQuery } from '@tanstack/react-query';
import { Loader2, Package, Plus, Search, Stethoscope } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import type {
  QuickBillCatalogProduct,
  QuickBillCatalogService,
} from './quick-bill.types';

export interface PickedBillingLine {
  description: string;
  quantity: string;
  unit_price: string;
  source_tag?: string;
}

interface QuickBillItemPickersProps {
  orgId: string;
  branchId: string | undefined;
  disabled?: boolean;
  onPickLine: (line: PickedBillingLine) => void;
  onAddCustomLine: () => void;
}

function formatNumericInputString(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return '0';
  return Number.isInteger(num) ? String(num) : String(num);
}

function buildProductVariantLabel(productName: string, variantName: string): string {
  const vNorm = variantName.trim().toLowerCase();
  const pNorm = productName.trim().toLowerCase();
  if (!vNorm || vNorm === 'standar' || vNorm === 'standard' || vNorm === 'default' || vNorm === pNorm) {
    return productName.trim();
  }
  return `${productName.trim()} — ${variantName.trim()}`;
}

export function QuickBillItemPickers({
  orgId,
  branchId,
  disabled = false,
  onPickLine,
  onAddCustomLine,
}: QuickBillItemPickersProps) {
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState('');
  const debouncedServiceSearch = useDebouncedValue(serviceSearch, 250);

  const [productOpen, setProductOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const debouncedProductSearch = useDebouncedValue(productSearch, 250);

  const servicesQuery = useQuery({
    queryKey: ['quick-bill', 'catalog-services', orgId, debouncedServiceSearch.trim()],
    enabled: serviceOpen && Boolean(orgId),
    retry: false,
    queryFn: async () => {
      const qs = new URLSearchParams({ page: '1', page_size: '25' });
      if (debouncedServiceSearch.trim()) qs.set('q', debouncedServiceSearch.trim());
      const res = await apiRequest<QuickBillCatalogService[] | { items: QuickBillCatalogService[] }>(
        `/catalogs/services?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return extractList<QuickBillCatalogService>(res.data).filter((s) => s.is_active);
    },
  });

  const productsQuery = useQuery({
    queryKey: ['quick-bill', 'catalog-products', orgId, debouncedProductSearch.trim()],
    enabled: productOpen && Boolean(orgId),
    retry: false,
    queryFn: async () => {
      const qs = new URLSearchParams({ page: '1', page_size: '25' });
      if (debouncedProductSearch.trim()) qs.set('q', debouncedProductSearch.trim());
      const res = await apiRequest<QuickBillCatalogProduct[] | { items: QuickBillCatalogProduct[] }>(
        `/products?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return extractList<QuickBillCatalogProduct>(res.data).filter((p) => p.is_active);
    },
  });

  const flatVariants = useMemo(() => {
    const products = productsQuery.data ?? [];
    const list: Array<{
      id: string;
      label: string;
      sku: string;
      sellPrice: string;
      currencyCode: string;
      kind: string;
    }> = [];
    for (const product of products) {
      for (const variant of product.variants ?? []) {
        if (!variant.is_active) continue;
        list.push({
          id: variant.id,
          label: buildProductVariantLabel(product.name, variant.name),
          sku: variant.sku,
          sellPrice: variant.sell_price,
          currencyCode: variant.currency_code || 'IDR',
          kind: product.kind,
        });
      }
    }
    return list;
  }, [productsQuery.data]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Picker Layanan */}
      <Popover
        open={serviceOpen}
        onOpenChange={(next) => {
          setServiceOpen(next);
          if (!next) setServiceSearch('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled}
            iconLeft={<Stethoscope className="h-3.5 w-3.5 text-forest-700" />}
          >
            Tambah Layanan
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0 sm:w-96">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-ink-mute" aria-hidden="true" />
            <input
              type="text"
              value={serviceSearch}
              onChange={(e) => setServiceSearch(e.target.value)}
              placeholder="Cari layanan klinik / grooming…"
              className="w-full bg-transparent text-xs text-ink placeholder:text-ink-mute focus:outline-none"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5">
            {servicesQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-ink-mute">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat katalog layanan…</span>
              </div>
            ) : servicesQuery.isError ? (
              <p className="px-3 py-4 text-center text-xs text-ink-mute">
                Katalog layanan tidak dapat dimuat. Gunakan tombol <strong>+ Baris Kustom</strong>.
              </p>
            ) : (servicesQuery.data?.length ?? 0) === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-ink-mute">
                Layanan tidak ditemukan.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {servicesQuery.data!.map((svc) => (
                  <li key={svc.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPickLine({
                          description: svc.name,
                          quantity: '1',
                          unit_price: formatNumericInputString(svc.default_price),
                          source_tag: 'SERVICE',
                        });
                        setServiceOpen(false);
                        setServiceSearch('');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-forest-50/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink">{svc.name}</p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-ink-mute">{svc.code}</span>
                          <Badge tone="neutral" className="px-1.5 py-0 text-[10px]">
                            {formatEnumLabel(svc.category)}
                          </Badge>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-forest-800">
                        {formatMoney(svc.default_price, svc.currency_code)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Picker Produk / Obat */}
      <Popover
        open={productOpen}
        onOpenChange={(next) => {
          setProductOpen(next);
          if (!next) setProductSearch('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled}
            iconLeft={<Package className="h-3.5 w-3.5 text-forest-700" />}
          >
            Tambah Produk
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0 sm:w-96">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-ink-mute" aria-hidden="true" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Cari produk, obat, atau SKU…"
              className="w-full bg-transparent text-xs text-ink placeholder:text-ink-mute focus:outline-none"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5">
            {productsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-ink-mute">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat katalog produk…</span>
              </div>
            ) : productsQuery.isError ? (
              <p className="px-3 py-4 text-center text-xs text-ink-mute">
                Katalog produk tidak dapat dimuat. Gunakan tombol <strong>+ Baris Kustom</strong>.
              </p>
            ) : flatVariants.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-ink-mute">
                Produk tidak ditemukan.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {flatVariants.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPickLine({
                          description: item.label,
                          quantity: '1',
                          unit_price: formatNumericInputString(item.sellPrice),
                          source_tag: 'PRODUCT',
                        });
                        setProductOpen(false);
                        setProductSearch('');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-forest-50/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink">{item.label}</p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-ink-mute">{item.sku}</span>
                          <Badge tone="neutral" className="px-1.5 py-0 text-[10px]">
                            {formatEnumLabel(item.kind)}
                          </Badge>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-forest-800">
                        {formatMoney(item.sellPrice, item.currencyCode)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Baris Kustom */}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        iconLeft={<Plus className="h-3.5 w-3.5" />}
        onClick={onAddCustomLine}
      >
        Baris Kustom
      </Button>
    </div>
  );
}
