export type InventorySectionId =
  | 'warehouses'
  | 'locations'
  | 'products'
  | 'suppliers'
  | 'purchase-orders'
  | 'supplier-returns'
  | 'stock'
  | 'movements'
  | 'reservations'
  | 'transfers'
  | 'stock-count';

export interface ProductVariantItem {
  id: string;
  product_id?: string;
  unit_of_measure_id?: string | null;
  tax_rate_id?: string | null;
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
  category_id?: string | null;
  sku: string;
  name: string;
  kind: string;
  description?: string | null;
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
  blind_stock_opname?: boolean | null;
  is_active: boolean;
}

export interface WarehouseLocationItem {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface StockBalanceItem {
  id: string;
  warehouse_id: string;
  warehouse_branch_id?: string | null;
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
  quantity_reserved?: string;
  available_quantity?: string;
}

export interface StockAdjustmentPreset {
  warehouseId?: string;
  productVariantId?: string;
  batchId?: string;
}

export interface StockMovementItem {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  product_name?: string;
  variant_sku: string;
  variant_name: string;
  base_unit?: string;
  batch_id: string | null;
  batch_number: string | null;
  movement_type: string;
  quantity_delta: string;
  unit_cost: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
  is_reversed: boolean;
  occurred_at: string;
}

export interface StockCountLineItem {
  id: string;
  product_variant_id?: string;
  variant_sku: string;
  variant_name: string;
  batch_id?: string | null;
  batch_number: string | null;
  system_quantity?: string;
  counted_quantity: string | null;
  variance_quantity?: string | null;
  reason?: string | null;
}

export interface StockCountItem {
  id: string;
  warehouse_id?: string;
  warehouse_name: string;
  count_number: string;
  status: string;
  is_blind_count: boolean;
  notes?: string | null;
  version: number;
  lines: StockCountLineItem[];
  created_at: string;
}

export interface SupplierItem {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address?: string | null;
  tax_id?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface PurchaseOrderLineItem {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  quantity_ordered: string;
  quantity_received: string;
  unit_cost: string;
  tax_amount: string;
  line_total: string;
}

export interface PurchaseOrderItem {
  id: string;
  supplier_id?: string;
  po_number: string;
  supplier_name: string;
  status: string;
  subtotal?: string;
  tax_total?: string;
  total: string;
  currency_code: string;
  expected_at?: string | null;
  notes?: string | null;
  version: number;
  lines?: PurchaseOrderLineItem[];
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
  warehouses?: WarehouseItem[];
  canExecute: boolean;
  canApprove: boolean;
}

export interface StockTransferLineItem {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  source_batch_id?: string | null;
  quantity_requested: string;
  quantity_shipped?: string;
  quantity_received?: string;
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
  lines: StockTransferLineItem[];
}

export interface StockTransfersTabProps {
  orgId: string;
  canManage: boolean;
}

export interface ProcurementTabProps {
  orgId: string;
  branchId: string | undefined;
  canManageSuppliers: boolean;
  canManagePo?: boolean;
  canApprovePo: boolean;
  canReceive?: boolean;
}

export interface SupplierRef {
  id: string;
  name: string;
}

export interface SupplierReturnLineItem {
  id: string;
  product_variant_id: string;
  variant_sku?: string;
  variant_name: string;
  product_batch_id?: string | null;
  quantity: string;
  unit_cost: string;
  reason?: string | null;
}

export interface SupplierReturnItem {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  supplier_id: string;
  supplier_name: string;
  purchase_order_id?: string | null;
  return_number: string;
  status: string;
  reason: string;
  created_at: string;
  lines: SupplierReturnLineItem[];
}

export interface SupplierReturnsPanelProps {
  orgId: string;
  branchId: string | undefined;
  suppliers?: SupplierRef[];
  canReceive: boolean;
  canReadSuppliers?: boolean;
}
