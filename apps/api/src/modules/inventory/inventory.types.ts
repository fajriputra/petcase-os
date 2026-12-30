export interface StockMovementLineInput {
  warehouseId: string;
  branchId?: string | null;
  productVariantId: string;
  batchId?: string | null;
  movementType:
    | 'OPENING'
    | 'PURCHASE_RECEIPT'
    | 'SALE'
    | 'DISPENSING'
    | 'CONSUMPTION'
    | 'TRANSFER_OUT'
    | 'TRANSFER_IN'
    | 'ADJUSTMENT'
    | 'RETURN'
    | 'WASTAGE';
  quantityDelta: string;
  unitCost?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  reason?: string | null;
  idempotencyKey?: string | null;
}

export interface PostedStockMovementResult {
  movement_id: string;
  warehouse_id: string;
  product_variant_id: string;
  batch_id: string | null;
  quantity_delta: string;
  balance_after: string;
}

export interface ProductVariantView {
  id: string;
  product_id: string;
  unit_of_measure_id: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  base_unit: string;
  sell_price: string;
  currency_code: string;
  tax_rate_id: string | null;
  reorder_level: string | null;
  is_active: boolean;
  available_stock?: string;
}

export interface ProductView {
  id: string;
  organization_id: string;
  category_id: string | null;
  sku: string;
  name: string;
  kind: string;
  description: string | null;
  image_url: string | null;
  track_batch: boolean;
  track_expiry: boolean;
  is_active: boolean;
  variants: ProductVariantView[];
  created_at: string;
}

export interface WarehouseView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  code: string;
  name: string;
  warehouse_type: string;
  blind_stock_opname: boolean | null;
  is_active: boolean;
  created_at: string;
}

export interface StockBalanceView {
  id: string;
  warehouse_id: string;
  warehouse_branch_id: string | null;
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
  quantity_reserved: string;
  available_quantity: string;
  updated_at: string;
}

export interface StockMovementView {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  product_name: string;
  variant_sku: string;
  variant_name: string;
  base_unit: string;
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

export interface ReverseStockMovementResult {
  original_movement_id: string;
  reversal_movement: PostedStockMovementResult;
}

export interface CorrectStockMovementResult {
  original_movement_id: string;
  reversal_movement: PostedStockMovementResult;
  corrected_movement: PostedStockMovementResult;
}

export interface StockCountLineView {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  batch_id: string | null;
  batch_number: string | null;
  /** Dihilangkan secara eksplisit di wire ketika is_blind_count = true & status DRAFT/IN_PROGRESS */
  system_quantity?: string;
  counted_quantity: string | null;
  variance_quantity?: string | null;
  reason: string | null;
}

export interface StockCountView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  warehouse_id: string;
  warehouse_name: string;
  count_number: string;
  status: string;
  is_blind_count: boolean;
  notes: string | null;
  version: number;
  lines: StockCountLineView[];
  created_at: string;
}

export interface StockTransferLineView {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  source_batch_id: string | null;
  quantity_requested: string;
  quantity_shipped: string;
  quantity_received: string;
  discrepancy_note: string | null;
}

export interface StockTransferView {
  id: string;
  organization_id: string;
  transfer_number: string;
  source_warehouse_id: string;
  source_warehouse_name: string;
  destination_warehouse_id: string;
  destination_warehouse_name: string;
  status: string;
  notes: string | null;
  version: number;
  lines: StockTransferLineView[];
  created_at: string;
}

export interface InventoryFifoWacValuationItemView {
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

export interface InventoryFifoWacValuationSummaryView {
  total_fifo_value: string;
  total_legacy_estimated_value: string;
  grand_total_value: string;
  total_active_layers: number;
}

export interface InventoryFifoWacValuationResponse {
  summary: InventoryFifoWacValuationSummaryView;
  items: InventoryFifoWacValuationItemView[];
}

export interface PostMovementsInTxQueryRow {
  is_zero: boolean;
  is_positive: boolean;
  is_negative: boolean;
  abs_qty_4: string;
  has_layer_qty: boolean;
}

export interface PostMovementsInTxQueryRow2 {
  id: string;
  next_qty: string;
  is_negative: boolean;
}

export interface PostMovementsInTxQueryRow3 {
  id: string;
}

export interface PostMovementsInTxQueryRow4 {
  fallback_cost: string | null;
}

export interface PostMovementsInTxQueryRow5 {
  ok: boolean;
}

export interface PostMovementsInTxQueryRow6 {
  consumed_qty: string;
  unit_cost: string;
  next_need: string;
  is_done: boolean;
}

export interface PostMovementsBatchCheckRow {
  id: string;
  is_recalled: boolean;
  is_expired: boolean;
}

export interface WeightedAvgCostRow {
  avg_cost: string | null;
}

export interface TransferUnitCostRow {
  unit_cost: string | null;
}

export interface ListProductsQueryRow {
  id: string;
  organization_id: string;
  category_id: string | null;
  sku: string;
  name: string;
  kind: string;
  description: string | null;
  image_url: string | null;
  track_batch: boolean;
  track_expiry: boolean;
  is_active: boolean;
  created_at: Date;
}

export interface ListWarehousesQueryRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  code: string;
  name: string;
  warehouse_type: string;
  blind_stock_opname: boolean | null;
  is_active: boolean;
  created_at: Date;
}

export interface ListBalancesQueryRow {
  id: string;
  warehouse_id: string;
  warehouse_branch_id: string | null;
  warehouse_name: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  product_name: string;
  base_unit: string;
  batch_id: string | null;
  batch_number: string | null;
  expires_at: Date | null;
  is_recalled: boolean | null;
  quantity_on_hand: string;
  quantity_reserved: string;
  available_quantity: string;
  updated_at: Date;
}

export interface ListMovementsQueryRow {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  product_name: string;
  variant_sku: string;
  variant_name: string;
  base_unit: string;
  batch_id: string | null;
  batch_number: string | null;
  movement_type: string;
  quantity_delta: string;
  unit_cost: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
  is_reversed: boolean;
  occurred_at: Date;
}

export interface StockMovementDetailRow {
  id: string;
  branch_id: string | null;
  warehouse_id: string;
  product_variant_id: string;
  batch_id: string | null;
  movement_type: StockMovementLineInput['movementType'];
  quantity_delta: string;
  negated_delta: string;
  unit_cost: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
}

export interface VariantTrackingInfoRow {
  variant_id: string;
  variant_name: string;
  product_id: string;
  product_name: string;
  track_batch: boolean;
  track_expiry: boolean;
}

export interface AvailableStockCheckRow {
  available_qty: string;
  on_hand_qty: string;
  reserved_qty: string;
}

export interface CreateStockCountQueryRow {
  blind_stock_opname: boolean;
}

export interface CreateStockCountQueryRow2 {
  product_variant_id: string;
  batch_id: string | null;
  quantity_on_hand: string;
}

export interface UpdateStockCountLinesQueryRow {
  status: string;
  branch_id: string | null;
}

export interface SubmitStockCountQueryRow {
  status: string;
  version: number;
  branch_id: string | null;
}

export interface ApproveStockCountQueryRow {
  id: string;
  branch_id: string | null;
  warehouse_id: string;
  count_number: string;
  status: string;
  version: number;
}

export interface ApproveStockCountQueryRow2 {
  product_variant_id: string;
  batch_id: string | null;
  variance_quantity: string | null;
  is_non_zero: boolean;
}

export interface ShipStockTransferQueryRow {
  id: string;
  transfer_number: string;
  source_warehouse_id: string;
  status: string;
  version: number;
}

export interface ShipStockTransferQueryRow2 {
  id: string;
  product_variant_id: string;
  source_batch_id: string | null;
  quantity_requested: string;
}

export interface ReceiveStockTransferQueryRow {
  id: string;
  transfer_number: string;
  source_warehouse_id: string;
  destination_warehouse_id: string;
  status: string;
  version: number;
}

export interface ReceiveStockTransferQueryRow2 {
  id: string;
  product_variant_id: string;
  source_batch_id: string | null;
  quantity_shipped: string;
}

export interface ReceiveStockTransferQueryRow3 {
  batch_number: string;
  manufactured_at: Date | null;
  expires_at: Date | null;
  is_recalled: boolean;
}

export interface AssertWarehouseAccessibleInTxQueryRow {
  id: string;
  branch_id: string | null;
  blind_stock_opname: boolean | null;
  is_active: boolean;
}

export interface LoadStockCountInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  warehouse_id: string;
  warehouse_name: string;
  count_number: string;
  status: string;
  is_blind_count: boolean;
  notes: string | null;
  version: number;
  created_at: Date;
}

export interface LoadStockCountInTxQueryRow2 {
  id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  batch_id: string | null;
  batch_number: string | null;
  system_quantity: string;
  counted_quantity: string | null;
  variance_quantity: string | null;
  reason: string | null;
}

export interface WarehouseLocationView {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface WarehouseLocationRow {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: Date;
}

export interface LoadStockTransferInTxQueryRow {
  id: string;
  organization_id: string;
  transfer_number: string;
  source_warehouse_id: string;
  source_warehouse_name: string;
  destination_warehouse_id: string;
  destination_warehouse_name: string;
  status: string;
  notes: string | null;
  version: number;
  created_at: Date;
}
