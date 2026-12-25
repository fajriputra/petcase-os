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
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_available: string;
  unit_sell_price: string;
  estimated_retail_value: string;
}

export type ReportExportDataset = 'revenue' | 'inventory' | 'lab' | 'ecommerce';

export interface FifoWacValuationItem {
  product_variant_id: string;
  sku: string;
  product_name: string;
  warehouse_name: string;
  remaining_qty: string;
  fifo_total_value: string;
  weighted_average_unit_cost: string;
  active_layers_count: number;
}

export interface FifoWacValuationSummary {
  total_fifo_value?: string;
  total_wac_value?: string;
  items?: FifoWacValuationItem[];
}

export interface FifoWacValuationPanelProps {
  orgId: string;
}
