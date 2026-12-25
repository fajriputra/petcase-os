export type StockReservationSource = 'ECOMMERCE_ORDER' | 'SURGERY' | 'DISPENSING' | 'MANUAL';
export type StockReservationStatus = 'ACTIVE' | 'CONSUMED' | 'RELEASED' | 'EXPIRED';

export interface StockReservationView {
  id: string;
  branch_id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  product_name: string;
  sku: string;
  source_type: StockReservationSource;
  source_id: string;
  quantity: string;
  status: StockReservationStatus;
  notes: string | null;
  expires_at: string | null;
  released_at: string | null;
  created_at: string;
}

export interface WarehouseBranchCheckRow {
  id: string;
  branch_id: string | null;
}

export interface CreateQueryRow {
  on_hand: string;
  reserved: string;
  net_available: string;
  is_insufficient: boolean;
}

export interface CreateQueryRow2 {
  id: string;
}

export interface ReleaseQueryRow {
  id: string;
  branch_id: string;
}
