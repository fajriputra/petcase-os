export interface AiAssistItem {
  id: string;
  assist_kind: string;
  input_summary: string;
  draft_output: string;
  model_label: string;
  review_status: 'DRAFT' | 'APPROVED' | 'REJECTED';
  created_at: string;
}

export interface DemandForecastItem {
  id: string;
  warehouse_name: string | null;
  product_name: string | null;
  sku: string | null;
  avg_daily_usage: string;
  current_stock: string;
  days_of_cover: string;
  recommended_reorder_qty: string;
  lead_time_days: number;
}

export interface SupplierEdiItem {
  id: string;
  supplier_name: string | null;
  direction: string;
  message_type: string;
  document_number: string;
  status: string;
  created_at: string;
}
