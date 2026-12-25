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

export interface PharmacyPrescriptionsPanelProps {
  orgId: string;
  branchId: string | undefined;
  canAuthorize: boolean;
}

export interface PharmacyExpiryControlledPanelProps {
  orgId: string;
  branchId: string | undefined;
  canReadControlled: boolean;
}

export interface CompoundingFormulaItem {
  id: string;
  code: string;
  name: string;
  dosage_form: string;
  strength_label: string;
  beyond_use_days: number;
}

export interface CompoundingRecordItem {
  id: string;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: string;
  formula_name?: string;
}

export interface PharmacyCompoundingPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

export interface MedAdminItem {
  id: string;
  pet_name: string;
  variant_name: string;
  dose_quantity: string;
  dose_unit: string;
  route: string;
  administered_by_name: string;
  administered_at: string;
  notes: string | null;
}

export interface PharmacyMarTabProps {
  orgId: string;
  branchId: string | undefined;
}
