export interface SupplierView {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  tax_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PurchaseOrderLineView {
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

export interface PurchaseOrderView {
  id: string;
  organization_id: string;
  branch_id: string;
  supplier_id: string;
  supplier_name: string;
  po_number: string;
  status: string;
  currency_code: string;
  subtotal: string;
  tax_total: string;
  total: string;
  expected_at: string | null;
  notes: string | null;
  version: number;
  lines: PurchaseOrderLineView[];
  created_at: string;
}

export interface GoodsReceiptView {
  id: string;
  branch_id: string;
  warehouse_id: string;
  supplier_id: string;
  purchase_order_id: string | null;
  receipt_number: string;
  status: string;
  received_at: string;
  lines: {
    id: string;
    product_variant_id: string;
    product_batch_id: string | null;
    batch_number: string | null;
    expires_at: string | null;
    quantity_received: string;
    unit_cost: string;
  }[];
}

export interface ListSuppliersQueryRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  tax_id: string | null;
  is_active: boolean;
  created_at: Date;
}

export interface ListPurchaseOrdersQueryRow {
  id: string;
}

export interface ApprovePurchaseOrderQueryRow {
  branch_id: string;
  status: string;
  version: number;
}

export interface ReceivePurchaseOrderQueryRow {
  id: string;
  branch_id: string;
  supplier_id: string;
  po_number: string;
  status: string;
}

export interface ReceivePurchaseOrderQueryRow2 {
  id: string;
  branch_id: string | null;
  warehouse_type?: string;
}

export interface ReceivePurchaseOrderQueryRow3 {
  id: string;
  received_at: Date;
}

export interface ReceivePurchaseOrderQueryRow4 {
  id: string;
  product_variant_id: string;
  unit_cost: string;
  exceeds: boolean;
  product_name: string;
  track_batch: boolean;
  track_expiry: boolean;
}

export interface ReceivePurchaseOrderQueryRow5 {
  remaining: string;
}

export interface SupplierReturnLineView {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  product_batch_id: string | null;
  quantity: string;
  unit_cost: string;
  reason: string | null;
}

export interface SupplierReturnView {
  id: string;
  branch_id: string;
  warehouse_id: string;
  warehouse_name: string;
  supplier_id: string;
  supplier_name: string;
  purchase_order_id: string | null;
  return_number: string;
  status: string;
  reason: string;
  lines: SupplierReturnLineView[];
  created_at: string;
}

export interface SupplierReturnRow {
  id: string;
  branch_id: string;
  warehouse_id: string;
  warehouse_name: string;
  supplier_id: string;
  supplier_name: string;
  purchase_order_id: string | null;
  return_number: string;
  status: string;
  reason: string;
  created_at: Date;
}

export interface ShipSupplierReturnRow {
  id: string;
  branch_id: string;
  warehouse_id: string;
  return_number: string;
  status: string;
}

export interface LoadPoInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  supplier_id: string;
  supplier_name: string;
  po_number: string;
  status: string;
  currency_code: string;
  subtotal: string;
  tax_total: string;
  total: string;
  expected_at: Date | null;
  notes: string | null;
  version: number;
  created_at: Date;
}
