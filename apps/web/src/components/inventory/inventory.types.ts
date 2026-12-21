export interface ProductVariantItem {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  base_unit: string;
  sell_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  kind: string;
  track_batch: boolean;
  track_expiry: boolean;
  is_active: boolean;
  variants: ProductVariantItem[];
}

export interface WarehouseItem {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  warehouse_type: string;
  is_active: boolean;
}

export interface StockBalanceItem {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  product_name: string;
  base_unit: string;
  batch_id: string | null;
  batch_number: string | null;
  expires_at: string | null;
  is_recalled: boolean | null;
  quantity_on_hand: string;
}

export interface StockCountItem {
  id: string;
  warehouse_name: string;
  count_number: string;
  status: string;
  is_blind_count: boolean;
  version: number;
  lines: {
    id: string;
    variant_sku: string;
    variant_name: string;
    batch_number: string | null;
    system_quantity?: string;
    counted_quantity: string | null;
    variance_quantity?: string | null;
  }[];
  created_at: string;
}

export interface SupplierItem {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface PurchaseOrderItem {
  id: string;
  po_number: string;
  supplier_name: string;
  status: string;
  total: string;
  currency_code: string;
  version: number;
  created_at: string;
}

export interface StockReservationRow {
  id: string;
  warehouse_name: string;
  product_name: string;
  sku: string;
  source_type: string;
  source_id: string;
  quantity: string;
  status: 'ACTIVE' | 'CONSUMED' | 'RELEASED' | 'EXPIRED';
  notes: string | null;
  created_at: string;
}
