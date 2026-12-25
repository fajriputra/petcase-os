import type { CreateProductValues, StockAdjustmentValues } from './inventory.schemas';

export const INVENTORY_TABS = [
  {
    id: 'products',
    label: 'Produk & Varian',
    permission: ['inventory.catalog.read', 'inventory.stock.read'] as const,
  },
  { id: 'stock', label: 'Saldo & Pergerakan', permission: 'inventory.stock.read' },
  {
    id: 'warehouses',
    label: 'Gudang & Rak',
    permission: ['inventory.stock.read', 'inventory.warehouse.manage'] as const,
  },
  {
    id: 'transfers',
    label: 'Pindah Stok',
    permission: ['inventory.stock.read', 'inventory.transfer.manage'] as const,
  },
  { id: 'reservations', label: 'Reservasi Stok', permission: 'inventory.stock.read' },
  {
    id: 'opname',
    label: 'Opname Stok',
    permission: ['inventory.count.execute', 'inventory.count.approve'] as const,
  },
  {
    id: 'procurement',
    label: 'Pengadaan & Pemasok',
    permission: [
      'procurement.po.manage',
      'procurement.po.approve',
      'procurement.receive',
      'procurement.supplier.manage',
    ] as const,
    entitlement: 'module.procurement',
  },
] as const;

export type InventoryTabId = (typeof INVENTORY_TABS)[number]['id'];

export const PRODUCT_KIND_OPTIONS = [
  { value: 'RETAIL', label: 'Produk Ritel / Petshop' },
  { value: 'DRUG', label: 'Obat Veteriner' },
  { value: 'CONSUMABLE', label: 'Bahan Habis Pakai (BHP)' },
] as const;

export const STOCK_MOVEMENT_TYPE_OPTIONS = [
  { value: 'OPENING', label: 'Saldo awal' },
  { value: 'ADJUSTMENT', label: 'Penyesuaian stok' },
  { value: 'WASTAGE', label: 'Rusak / susut' },
  { value: 'RETURN', label: 'Pengembalian barang' },
] as const;

export const PRODUCT_CREATE_INITIAL: CreateProductValues = {
  sku: '',
  name: '',
  kind: 'RETAIL',
  base_unit: 'PCS',
  sell_price: '0',
  image_url: '',
  track_batch: false,
  track_expiry: false,
};

export const STOCK_ADJUSTMENT_INITIAL: StockAdjustmentValues = {
  warehouse_id: '',
  product_variant_id: '',
  movement_type: 'OPENING',
  quantity_delta: '',
  reason: '',
};
