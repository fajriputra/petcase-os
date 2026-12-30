export type PharmacySectionId =
  | 'profiles'
  | 'interactions'
  | 'prescriptions'
  | 'formulas'
  | 'compounding'
  | 'mar'
  | 'fefo'
  | 'controlled';

export interface DrugProfileItem {
  id: string;
  product_id: string;
  product_name: string;
  product_sku?: string;
  generic_name: string;
  active_ingredient?: string | null;
  dosage_form: string;
  strength_description: string | null;
  is_prescription_required: boolean;
  is_controlled_substance: boolean;
  controlled_schedule_code?: string | null;
  storage_requirements?: string | null;
}

export interface DrugInteractionItem {
  id: string;
  drug_profile_a_id?: string;
  drug_a_generic_name: string;
  drug_profile_b_id?: string;
  drug_b_generic_name: string;
  severity: string;
  clinical_guidance: string;
  requires_override: boolean;
  is_active?: boolean;
}

export interface PrescriptionItemLine {
  id: string;
  product_id?: string;
  product_name: string;
  product_variant_id?: string | null;
  variant_name?: string | null;
  instructions: string;
  dosage_notes?: string | null;
  quantity_prescribed: string;
  quantity_dispensed: string;
}

export interface PrescriptionListItem {
  id: string;
  prescription_number?: string;
  branch_id?: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name: string;
  owner_name?: string | null;
  encounter_id: string;
  prescribed_by?: string;
  prescriber_name?: string | null;
  status: string;
  version: number;
  expires_at?: string | null;
  notes: string | null;
  items: PrescriptionItemLine[];
  created_at: string;
}

export interface DrugBatchFefoItem {
  id: string;
  batch_id?: string;
  warehouse_id?: string;
  warehouse_name: string;
  product_variant_id?: string;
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

export interface CompoundingFormulaItem {
  id: string;
  code: string;
  name: string;
  dosage_form: string;
  strength_label: string;
  ingredients_json?: unknown;
  beyond_use_days: number;
  instructions?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface CompoundingRecordItem {
  id: string;
  formula_id?: string;
  formula_code?: string;
  formula_name?: string;
  pet_id?: string | null;
  pet_name?: string | null;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: string;
  notes?: string | null;
  created_at?: string;
}

export interface MedAdminItem {
  id: string;
  pet_id?: string;
  pet_name: string;
  prescription_id?: string | null;
  product_variant_id?: string;
  variant_name: string;
  source_warehouse_id: string | null;
  warehouse_name?: string | null;
  dose_quantity: string;
  dose_unit: string;
  route: string;
  administered_by_name: string;
  administered_at: string;
  notes: string | null;
}

export interface MarStockBalanceEntry {
  id: string;
  warehouse_id: string;
  product_variant_id: string;
  base_unit: string;
  batch_id: string | null;
  batch_number: string | null;
  quantity_on_hand: string;
  quantity_reserved?: string;
}

export interface DraftPrescriptionItem {
  key: string;
  productSelection: string;
  quantity_prescribed: string;
  instructions: string;
  dosage_notes: string;
}

export interface DraftPrescriptionItemError {
  productSelection?: string;
  quantity_prescribed?: string;
  instructions?: string;
  dosage_notes?: string;
}

export interface PharmacyPrescriptionDrawerProps {
  open: boolean;
  editingRx: PrescriptionListItem | null;
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  onClose: () => void;
  onSaved: (isEdit: boolean) => void;
}

export interface PharmacyFormulaDrawerProps {
  open: boolean;
  editingFormula: CompoundingFormulaItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onSaved: (isEdit: boolean) => void;
}

export interface PharmacyCompoundingCreateDrawerProps {
  open: boolean;
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canCreateRecord: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export interface PharmacyCompoundingEditDrawerProps {
  record: CompoundingRecordItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onUpdated: () => void;
}

export interface PharmacyMarCreateDrawerProps {
  open: boolean;
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  onClose: () => void;
  onCreated: () => void;
}

export interface PharmacyMarEditDrawerProps {
  record: MedAdminItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onUpdated: () => void;
}

export interface PharmacyProfilesPanelProps {
  orgId: string;
}

export interface PharmacyInteractionsPanelProps {
  orgId: string;
}

export interface PharmacyPrescriptionsPanelProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchName?: string;
  currentUserName?: string;
  canCreate: boolean;
  canAuthorize: boolean;
}

export interface PharmacyFormulasPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManageFormulas: boolean;
}

export interface PharmacyCompoundingPanelProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canCreateRecord: boolean;
}

export interface PharmacyMarTabProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}

export interface PharmacyFefoPanelProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}

export interface PharmacyControlledPanelProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchName?: string;
}
