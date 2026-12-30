'use client';

import { RotateCcw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { ALL_STOCK_MOVEMENT_TYPE_OPTIONS } from './inventory.constants';
import type { WarehouseItem } from './inventory.types';

export interface StockMovementsToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  warehouseId: string;
  onWarehouseChange: (value: string) => void;
  warehouses: readonly WarehouseItem[];
  movementType: string;
  onMovementTypeChange: (value: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  productVariantId: string;
  productVariantLabel?: string;
  onClearProductVariant: () => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function StockMovementsToolbar({
  search,
  onSearchChange,
  warehouseId,
  onWarehouseChange,
  warehouses,
  movementType,
  onMovementTypeChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  productVariantId,
  productVariantLabel,
  onClearProductVariant,
  hasActiveFilters,
  onResetFilters,
}: StockMovementsToolbarProps) {
  return (
    <div className="mb-4 space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
        <div className="sm:col-span-2 lg:col-span-4">
          <label
            htmlFor="movements-search"
            className="mb-1 block text-[11px] font-medium text-ink-soft"
          >
            Pencarian
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              id="movements-search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari produk, SKU, batch, gudang, atau alasan…"
              className="pl-9"
              aria-label="Cari kartu mutasi stok"
            />
          </div>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="movements-warehouse"
            className="mb-1 block text-[11px] font-medium text-ink-soft"
          >
            Gudang
          </label>
          <Select
            id="movements-warehouse"
            value={warehouseId}
            onChange={(e) => onWarehouseChange(e.target.value)}
            options={[
              { value: '', label: 'Semua gudang' },
              ...warehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              })),
            ]}
            aria-label="Filter gudang mutasi stok"
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="movements-type"
            className="mb-1 block text-[11px] font-medium text-ink-soft"
          >
            Jenis Mutasi
          </label>
          <Select
            id="movements-type"
            value={movementType}
            onChange={(e) => onMovementTypeChange(e.target.value)}
            options={[...ALL_STOCK_MOVEMENT_TYPE_OPTIONS]}
            aria-label="Filter jenis mutasi stok"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-4">
          <div>
            <label
              htmlFor="movements-date-from"
              className="mb-1 block text-[11px] font-medium text-ink-soft"
            >
              Tanggal Mulai
            </label>
            <Input
              id="movements-date-from"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => onDateFromChange(e.target.value)}
              aria-label="Tanggal mulai"
              title="Tanggal mulai"
            />
          </div>
          <div>
            <label
              htmlFor="movements-date-to"
              className="mb-1 block text-[11px] font-medium text-ink-soft"
            >
              Tanggal Akhir
            </label>
            <Input
              id="movements-date-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => onDateToChange(e.target.value)}
              aria-label="Tanggal akhir"
              title="Tanggal akhir"
            />
          </div>
        </div>
      </div>

      {(productVariantId || hasActiveFilters) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {productVariantId && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-forest-600/25 bg-forest-50 px-2.5 py-1 text-xs font-medium text-forest-800">
                <span>
                  Filter varian:{' '}
                  <strong>{productVariantLabel || `${productVariantId.slice(0, 8)}…`}</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearProductVariant}
                  className="rounded-full p-0.5 text-forest-700 transition-colors hover:bg-forest-100 hover:text-forest-900"
                  aria-label="Hapus filter varian produk"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              iconLeft={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onResetFilters}
            >
              Reset Filter
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
