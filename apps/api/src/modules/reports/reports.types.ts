export interface BranchPerformanceRow {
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

export interface ReportsOverviewView {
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
  by_branch: BranchPerformanceRow[];
}

export interface InventoryValuationRow {
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  sku: string;
  product_name: string;
  base_unit: string;
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_available: string;
  unit_sell_price: string;
  estimated_retail_value: string;
}

export interface InventoryValuationSummaryRow {
  total_sku_count: number;
  total_quantity_on_hand: string;
  total_quantity_reserved: string;
  total_quantity_available: string;
  total_retail_value: string;
}

export type ReportExportDataset = 'revenue' | 'inventory' | 'lab' | 'ecommerce';

export interface GetOverviewQueryRow {
  currency_code: string;
  slug: string;
  name: string;
}
