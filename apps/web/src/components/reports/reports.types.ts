export interface BranchPerformanceItem {
  branch_id: string;
  branch_code: string;
  branch_name: string;
  paid_revenue: string;
  operating_expenses: string;
  net_margin: string;
  encounters_count: number;
  storefront_orders_count: number;
  lab_orders_count: number;
}

export interface ReportsOverviewPayload {
  organization_id: string;
  currency_code: string;
  range_from: string;
  range_to: string;
  totals: {
    paid_revenue: string;
    operating_expenses: string;
    net_margin: string;
    invoices_count: number;
    encounters_count: number;
    storefront_orders_count: number;
    storefront_revenue: string;
    lab_orders_count: number;
    active_reservations_count: number;
  };
  by_branch: BranchPerformanceItem[];
}

export interface InventoryValuationItem {
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  sku: string;
  product_name: string;
  base_unit?: string;
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_available: string;
  unit_sell_price: string;
  estimated_retail_value: string;
}

export interface InventoryValuationSummary {
  total_sku_count: number;
  total_quantity_on_hand: string;
  total_quantity_reserved: string;
  total_quantity_available: string;
  total_retail_value: string;
}

export type ReportExportDataset = 'revenue' | 'inventory' | 'lab' | 'ecommerce';

export type ReportsDatePresetId = '7d' | '30d' | 'this-month' | '90d' | 'custom';

export interface ReportBranchOption {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface ReportWarehouseOption {
  id: string;
  code: string;
  name: string;
  branch_id: string | null;
  is_active?: boolean;
}

export interface FifoWacValuationItem {
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  product_name: string;
  base_unit: string;
  stock_on_hand_qty: string;
  layer_remaining_qty: string;
  active_layers_count: number;
  fifo_total_value: string;
  wac_unit_cost: string;
  legacy_unlayered_qty: string;
  legacy_estimated_value: string;
  total_estimated_value: string;
}

export interface FifoWacValuationSummary {
  total_fifo_value: string;
  total_legacy_estimated_value: string;
  grand_total_value: string;
  total_active_layers: number;
}

export interface FifoWacValuationResponse {
  summary: FifoWacValuationSummary;
  items: FifoWacValuationItem[];
}

export interface FifoWacValuationPanelProps {
  orgId: string;
  currencyCode?: string;
}

export interface InventoryValuationPanelProps {
  orgId: string;
  currencyCode?: string;
  branches?: ReportBranchOption[];
}
