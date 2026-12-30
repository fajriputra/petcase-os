export type AiAssistKind = 'SOAP_DRAFT' | 'DISCHARGE_SUMMARY' | 'ADMIN_REPLY' | 'CLINICAL_SUMMARY';
export type AiReviewStatus = 'DRAFT' | 'APPROVED' | 'REJECTED';
export type EdiMessageDirection = 'OUTBOUND' | 'INBOUND';
export type EdiMessageType = 'PO_OUTBOUND' | 'ASN_INBOUND' | 'INVOICE_INBOUND';

export interface AiAssistLogView {
  id: string;
  assist_kind: AiAssistKind;
  target_resource_type: string | null;
  target_resource_id: string | null;
  input_summary: string;
  prompt_hash: string;
  draft_output: string;
  model_label: string;
  review_status: AiReviewStatus;
  requested_by_user_id: string;
  requested_by_name: string | null;
  reviewed_by_user_id: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface DemandForecastView {
  id: string;
  warehouse_id: string;
  warehouse_name: string | null;
  product_variant_id: string;
  product_name: string | null;
  sku: string | null;
  lookback_days: number;
  avg_daily_usage: string;
  current_stock: string;
  days_of_cover: string;
  recommended_reorder_qty: string;
  lead_time_days: number;
  computed_at: string;
}

export interface ForecastWarehouseOption {
  id: string;
  code: string;
  name: string;
}

export interface SupplierEdiMessageView {
  id: string;
  supplier_id: string;
  supplier_name: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  direction: EdiMessageDirection;
  message_type: EdiMessageType;
  document_number: string;
  payload: Record<string, unknown>;
  status: string;
  created_at: string;
}

export interface EligibleEdiPurchaseOrderView {
  id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string;
  status: string;
  currency_code: string;
  total: string;
  expected_at: string | null;
  created_at: string;
}

export interface EdiSupplierOption {
  id: string;
  code: string;
  name: string;
}

export interface ComputeDemandForecastsQueryRow {
  warehouse_id: string;
  product_variant_id: string;
  current_stock: string;
  total_outflow: string;
}

export interface IngestSupplierEdiQueryRow {
  name: string;
}
