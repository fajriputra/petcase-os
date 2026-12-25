export interface ProductVariantItem {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  base_unit: string;
  sell_price: string;
  currency_code: string;
  is_active: boolean;
  available_stock?: string;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  kind: string;
  image_url?: string | null;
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

export interface ProductImageFieldProps {
  orgId: string;
  value: string;
  productName?: string;
  error?: string;
  onChange: (nextUrl: string) => void;
}

export interface StockCountTabProps {
  orgId: string;
  branchId: string | undefined;
  warehouses: WarehouseItem[];
  canExecute: boolean;
  canApprove: boolean;
}

export interface StockTransferItem {
  id: string;
  transfer_number: string;
  source_warehouse_id: string;
  source_warehouse_name: string;
  destination_warehouse_id: string;
  destination_warehouse_name: string;
  status: string;
  notes: string | null;
  version: number;
  created_at: string;
  lines: Array<{
    id: string;
    variant_sku: string;
    variant_name: string;
    quantity_requested: string;
  }>;
}

export interface StockTransfersTabProps {
  orgId: string;
  canManage: boolean;
}

export interface ProcurementTabProps {
  orgId: string;
  branchId: string | undefined;
  canManageSuppliers: boolean;
  canApprovePo: boolean;
}

export interface SupplierRef {
  id: string;
  name: string;
}

export interface SupplierReturnItem {
  id: string;
  return_number: string;
  warehouse_name: string;
  supplier_name: string;
  status: string;
  reason: string;
  created_at: string;
  lines: Array<{ id: string; variant_name: string; quantity: string }>;
}

export interface SupplierReturnsPanelProps {
  orgId: string;
  branchId: string | undefined;
  suppliers: SupplierRef[];
  canReceive: boolean;
}
