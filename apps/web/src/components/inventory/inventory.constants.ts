import type { CreateProductValues, StockAdjustmentValues } from './inventory.schemas';
import type { InventorySectionId } from './inventory.types';

export interface InventorySectionConfig {
  readonly id: InventorySectionId;
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly permission: string | readonly string[];
  readonly entitlement: string;
}

export const INVENTORY_SECTIONS: readonly InventorySectionConfig[] = [
  {
    id: 'warehouses',
    label: 'Daftar Gudang',
    title: 'Daftar Gudang',
    description: 'Kelola gudang cabang, gudang farmasi, stok bangsal, dan gudang pusat multi-cabang.',
    permission: ['inventory.stock.read', 'inventory.warehouse.manage'] as const,
    entitlement: 'module.inventory',
  },
  {
    id: 'locations',
    label: 'Lokasi Rak & Bin',
    title: 'Lokasi Rak & Bin',
    description: 'Kelola nomor rak, lemari obat, dan chiller penyimpanan pada setiap gudang.',
    permission: ['inventory.stock.read', 'inventory.warehouse.manage'] as const,
    entitlement: 'module.inventory',
  },
  {
    id: 'products',
    label: 'Produk & Varian',
    title: 'Produk & Varian',
    description: 'Kelola katalog produk ritel, obat veteriner, bahan habis pakai, dan pelacakan batch/kedaluwarsa.',
    permission: ['inventory.catalog.read', 'inventory.stock.read'] as const,
    entitlement: 'module.inventory',
  },
  {
    id: 'suppliers',
    label: 'Pemasok (Supplier)',
    title: 'Pemasok (Supplier)',
    description: 'Daftar pemasok resmi, kontak, alamat, dan NPWP untuk kebutuhan pengadaan cabang.',
    permission: [
      'procurement.supplier.manage',
      'procurement.po.manage',
      'procurement.po.approve',
    ] as const,
    entitlement: 'module.procurement',
  },
  {
    id: 'purchase-orders',
    label: 'Purchase Order (PO) & Terima Barang',
    title: 'Purchase Order (PO) & Terima Barang',
    description: 'Buat pesanan pembelian (PO), setujui pengadaan, dan terima barang (GRN) lengkap dengan batch & kedaluwarsa.',
    permission: ['procurement.po.manage', 'procurement.po.approve', 'procurement.receive'] as const,
    entitlement: 'module.procurement',
  },
  {
    id: 'supplier-returns',
    label: 'Retur Pemasok (RTV)',
    title: 'Retur Pemasok (RTV)',
    description: 'Catat pengembalian barang rusak atau mendekati kedaluwarsa ke pemasok dan potong stok secara atomik.',
    permission: 'procurement.receive',
    entitlement: 'module.procurement',
  },
  {
    id: 'stock',
    label: 'Saldo Stok',
    title: 'Saldo Stok',
    description:
      'Pantau saldo stok gudang real-time per produk, varian, dan batch serta lakukan penyesuaian stok.',
    permission: 'inventory.stock.read',
    entitlement: 'module.inventory',
  },
  {
    id: 'movements',
    label: 'Kartu Mutasi Stok',
    title: 'Kartu Mutasi Stok',
    description:
      'Telusuri buku besar pergerakan stok append-only lintas transaksi dan lakukan koreksi atau jurnal pembalik untuk mutasi manual.',
    permission: 'inventory.stock.read',
    entitlement: 'module.inventory',
  },
  {
    id: 'reservations',
    label: 'Reservasi Stok',
    title: 'Reservasi Stok',
    description: 'Pantau dan lepas stok yang ditahan sementara untuk pesanan online, bedah, atau farmasi.',
    permission: 'inventory.stock.read',
    entitlement: 'module.inventory',
  },
  {
    id: 'transfers',
    label: 'Transfer Antar Gudang',
    title: 'Transfer Antar Gudang',
    description: 'Kirim dan terima perpindahan stok antar-gudang atau antar-cabang dengan buku besar Transfer Out/In.',
    permission: ['inventory.stock.read', 'inventory.transfer.manage'] as const,
    entitlement: 'module.inventory',
  },
  {
    id: 'stock-count',
    label: 'Stock Opname',
    title: 'Stock Opname',
    description: 'Kelola perhitungan stok fisik berkala (termasuk mode Blind Opname) dan persetujuan selisih.',
    permission: ['inventory.count.execute', 'inventory.count.approve'] as const,
    entitlement: 'module.inventory',
  },
] as const;

export const WAREHOUSE_TYPE_OPTIONS = [
  { value: 'GENERAL', label: 'Gudang Umum / Ritel Cabang' },
  { value: 'PHARMACY', label: 'Gudang Farmasi Cabang' },
  { value: 'WARD_STOCK', label: 'Stok Bangsal / Rawat Inap' },
  { value: 'CENTRAL', label: 'Gudang Pusat (Multi-Cabang)' },
] as const;

export const WAREHOUSE_TYPE_LABELS: Readonly<Record<string, string>> = {
  GENERAL: 'Gudang Umum / Ritel Cabang',
  PHARMACY: 'Gudang Farmasi Cabang',
  WARD_STOCK: 'Stok Bangsal / Rawat Inap',
  CENTRAL: 'Gudang Pusat (Multi-Cabang)',
};

export interface WarehouseTypeGuideItem {
  readonly type: 'GENERAL' | 'PHARMACY' | 'WARD_STOCK' | 'CENTRAL';
  readonly title: string;
  readonly codePrefix: string;
  readonly summary: string;
}

export const WAREHOUSE_TYPE_GUIDES: readonly WarehouseTypeGuideItem[] = [
  {
    type: 'GENERAL',
    title: 'Umum / Ritel',
    codePrefix: 'WH-RTL-...',
    summary:
      'Stok penjualan petshop, pakan, aksesori, grooming, dan toko online pada cabang aktif.',
  },
  {
    type: 'PHARMACY',
    title: 'Farmasi',
    codePrefix: 'WH-FRM-...',
    summary:
      'Penyimpanan obat resep, vaksin, dan bahan medis farmasi dengan pelacakan batch & FEFO.',
  },
  {
    type: 'WARD_STOCK',
    title: 'Stok Bangsal',
    codePrefix: 'WH-BGS-...',
    summary:
      'Stok operasional cepat untuk rawat inap, ICU, ruang bedah, dan administrasi obat (MAR).',
  },
  {
    type: 'CENTRAL',
    title: 'Gudang Pusat',
    codePrefix: 'WH-PST-...',
    summary:
      'Stok induk lintas-cabang (tidak terikat satu cabang) untuk distribusi via Transfer Antar Gudang.',
  },
] as const;

export const BLIND_OPNAME_OVERRIDE_OPTIONS = [
  { value: 'DEFAULT', label: 'Ikuti Pengaturan Organisasi' },
  { value: 'ENABLED', label: 'Selalu Mode Blind Opname' },
  { value: 'DISABLED', label: 'Tampilkan Stok Sistem (Non-Blind)' },
] as const;

export const PRODUCT_KIND_OPTIONS = [
  { value: 'RETAIL', label: 'Produk Ritel / Petshop' },
  { value: 'DRUG', label: 'Obat Veteriner' },
  { value: 'CONSUMABLE', label: 'Bahan Habis Pakai (BHP)' },
  { value: 'SERVICE', label: 'Jasa / Layanan (Non-Stok)' },
] as const;

export const STOCK_MOVEMENT_TYPE_OPTIONS = [
  { value: 'OPENING', label: 'Saldo awal' },
  { value: 'ADJUSTMENT', label: 'Penyesuaian stok' },
  { value: 'WASTAGE', label: 'Rusak / susut' },
  { value: 'RETURN', label: 'Pengembalian barang' },
] as const;

export const STOCK_MOVEMENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  OPENING: 'Saldo Awal',
  PURCHASE_RECEIPT: 'Penerimaan (GRN)',
  SALE: 'Penjualan',
  DISPENSING: 'Penyerahan Obat',
  CONSUMPTION: 'Pemakaian Klinis',
  TRANSFER_OUT: 'Transfer Keluar',
  TRANSFER_IN: 'Transfer Masuk',
  ADJUSTMENT: 'Penyesuaian',
  RETURN: 'Retur',
  WASTAGE: 'Rusak / Susut',
};

export const ALL_STOCK_MOVEMENT_TYPE_OPTIONS = [
  { value: '', label: 'Semua jenis mutasi' },
  { value: 'OPENING', label: 'Saldo Awal' },
  { value: 'PURCHASE_RECEIPT', label: 'Penerimaan (GRN)' },
  { value: 'SALE', label: 'Penjualan' },
  { value: 'DISPENSING', label: 'Penyerahan Obat' },
  { value: 'CONSUMPTION', label: 'Pemakaian Klinis' },
  { value: 'TRANSFER_OUT', label: 'Transfer Keluar' },
  { value: 'TRANSFER_IN', label: 'Transfer Masuk' },
  { value: 'ADJUSTMENT', label: 'Penyesuaian' },
  { value: 'RETURN', label: 'Retur' },
  { value: 'WASTAGE', label: 'Rusak / Susut' },
] as const;

export const MANUAL_REVERSIBLE_MOVEMENT_TYPES = new Set<string>([
  'OPENING',
  'ADJUSTMENT',
  'WASTAGE',
  'RETURN',
]);

export const PRODUCT_CREATE_INITIAL: CreateProductValues = {
  sku: '',
  name: '',
  kind: 'RETAIL',
  category_id: '',
  unit_of_measure_id: '',
  tax_rate_id: '',
  base_unit: 'PCS',
  sell_price: '0',
  image_url: '',
  track_batch: false,
  track_expiry: false,
};

export const STOCK_ADJUSTMENT_INITIAL: StockAdjustmentValues = {
  warehouse_id: '',
  product_variant_id: '',
  batch_id: '',
  movement_type: 'OPENING',
  quantity_delta: '',
  reason: '',
};
