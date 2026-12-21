export interface PrescriptionListItem {
  id: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string;
  status: string;
  version: number;
  notes: string | null;
  items: {
    id: string;
    product_name: string;
    instructions: string;
    quantity_prescribed: string;
    quantity_dispensed: string;
  }[];
  created_at: string;
}

export interface DrugBatchFefoItem {
  id: string;
  warehouse_name: string;
  variant_sku: string;
  variant_name: string;
  batch_number: string;
  expires_at: string | null;
  is_recalled: boolean;
  quantity_on_hand: string;
}

export interface ControlledLogItem {
  id: string;
  variant_name: string;
  batch_number: string | null;
  action_type: string;
  quantity_delta: string;
  balance_after: string;
  occurred_at: string;
}
