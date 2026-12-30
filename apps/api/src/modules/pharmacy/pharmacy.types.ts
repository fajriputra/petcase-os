export interface DrugProfileView {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  generic_name: string;
  active_ingredient: string | null;
  dosage_form: string;
  strength_description: string | null;
  is_prescription_required: boolean;
  is_controlled_substance: boolean;
  controlled_schedule_code: string | null;
  storage_requirements: string | null;
}

export interface DrugInteractionRuleView {
  id: string;
  drug_profile_a_id: string;
  drug_a_generic_name: string;
  drug_profile_b_id: string;
  drug_b_generic_name: string;
  severity: string;
  clinical_guidance: string;
  requires_override: boolean;
  is_active: boolean;
}

export interface MedicationAdministrationView {
  id: string;
  pet_id: string;
  pet_name: string;
  prescription_id: string | null;
  product_variant_id: string;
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

export interface ListMedicationAdministrationsQueryRow {
  id: string;
  pet_id: string;
  pet_name: string;
  prescription_id: string | null;
  product_variant_id: string;
  variant_name: string;
  source_warehouse_id: string | null;
  warehouse_name: string | null;
  dose_quantity: string;
  dose_unit: string;
  route: string;
  administered_by_name: string;
  administered_at: Date;
  notes: string | null;
}

export interface PrescriptionItemView {
  id: string;
  product_id: string;
  product_name: string;
  product_variant_id: string | null;
  instructions: string;
  dosage_notes: string | null;
  quantity_prescribed: string;
  quantity_dispensed: string;
}

export interface PrescriptionView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string;
  status: string;
  prescribed_by: string;
  reviewed_by: string | null;
  authorized_at: string | null;
  expires_at: string | null;
  notes: string | null;
  version: number;
  items: PrescriptionItemView[];
  created_at: string;
}

export interface DispensingItemView {
  id: string;
  prescription_item_id: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  product_batch_id: string | null;
  batch_number: string | null;
  quantity: string;
}

export interface DispensingView {
  id: string;
  organization_id: string;
  branch_id: string;
  warehouse_id: string;
  prescription_id: string;
  status: string;
  dispensed_by: string;
  confirmed_at: string | null;
  version: number;
  items: DispensingItemView[];
  created_at: string;
}

export interface ControlledMedicineLogView {
  id: string;
  branch_id: string;
  warehouse_id: string;
  product_variant_id: string;
  variant_name: string;
  product_batch_id: string | null;
  batch_number: string | null;
  action_type: string;
  quantity_delta: string;
  balance_after: string;
  reference_type: string | null;
  reference_id: string | null;
  actor_user_id: string;
  witness_name: string | null;
  notes: string | null;
  occurred_at: string;
}

export interface MedicationRecallView {
  id: string;
  product_variant_id: string;
  variant_name: string;
  product_batch_id: string | null;
  batch_number: string;
  recall_reason: string;
  authority_ref: string | null;
  issued_at: string;
  resolved_at: string | null;
}

export interface DrugBatchFefoView {
  id: string;
  batch_id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  batch_number: string;
  expires_at: string | null;
  is_recalled: boolean;
  quantity_on_hand: string;
}

export interface CompoundingFormulaView {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  dosage_form: string;
  strength_label: string;
  ingredients_json: unknown;
  beyond_use_days: number;
  instructions: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CompoundingRecordView {
  id: string;
  organization_id: string;
  branch_id: string;
  formula_id: string;
  formula_code: string;
  formula_name: string;
  pet_id: string | null;
  pet_name: string | null;
  prescription_id: string | null;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: string;
  prepared_by_user_id: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface CreateDrugProfileQueryRow {
  name: string;
}

export interface CreateDrugProfileProductRow {
  name: string;
  sku: string;
}

export interface CreateDrugProfileQueryRow2 {
  id: string;
  product_id: string;
  generic_name: string;
  active_ingredient: string | null;
  dosage_form: string;
  strength_description: string | null;
  is_prescription_required: boolean;
  is_controlled_substance: boolean;
  controlled_schedule_code: string | null;
  storage_requirements: string | null;
}

export interface LockDrugProfileForDeleteRow {
  id: string;
  product_id: string;
  generic_name: string;
}

export interface DrugProfileInteractionUsageRow {
  has_interactions: boolean;
}

export interface DeleteDrugInteractionRow {
  id: string;
  drug_profile_a_id: string;
  drug_profile_b_id: string;
}

export interface LockCompoundingFormulaForDeleteRow {
  id: string;
  code: string;
  name: string;
}

export interface CompoundingFormulaUsageRow {
  has_records: boolean;
}

export interface ListPrescriptionsQueryRow {
  id: string;
}

export interface CreatePrescriptionEncounterQueryRow {
  id: string;
  branch_id: string;
  status: string;
}

export interface PrescriptionItemValidationRow {
  id: string;
  product_id: string;
  product_variant_id: string | null;
}

export interface ProductVariantPolicyRow {
  id: string;
  product_id: string;
  track_batch: boolean;
  track_expiry: boolean;
  is_controlled: boolean;
}

export interface DispensingAggregatedQtyRow {
  prescription_item_id: string;
  total_quantity: string;
}

export interface ProductBatchValidationRow {
  id: string;
  warehouse_id: string;
  product_variant_id: string;
  is_recalled: boolean;
  is_expired: boolean;
}

export interface AuthorizePrescriptionQueryRow {
  branch_id: string;
  status: string;
  version: number;
}

export interface CreateDispensingQueryRow {
  id: string;
  branch_id: string;
  status: string;
}

export interface CreateDispensingQueryRow2 {
  id: string;
  branch_id: string | null;
}

export interface ConfirmDispensingQueryRow {
  id: string;
  branch_id: string;
  warehouse_id: string;
  prescription_id: string;
  status: string;
  version: number;
}

export interface ConfirmDispensingQueryRow2 {
  id: string;
  status: string;
  is_expired: boolean;
}

export interface ConfirmDispensingQueryRow3 {
  id: string;
  prescription_item_id: string;
  product_variant_id: string;
  product_batch_id: string | null;
  quantity: string;
}

export interface ConfirmDispensingQueryRow4 {
  id: string;
  over_dispense: boolean;
}

export interface ConfirmDispensingQueryRow5 {
  is_recalled: boolean;
  is_expired: boolean;
}

export interface ConfirmDispensingQueryRow6 {
  is_controlled: boolean;
}

export interface ConfirmDispensingQueryRow7 {
  rem: string;
}

export interface RecordMedicationAdministrationQueryRow {
  id: string;
  administered_at: Date;
}

export interface ListFefoBatchesQueryRow {
  id: string;
  batch_id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_variant_id: string;
  variant_sku: string;
  variant_name: string;
  batch_number: string;
  expires_at: Date | null;
  is_recalled: boolean;
  quantity_on_hand: string;
}

export interface ListControlledLogsQueryRow {
  id: string;
  branch_id: string;
  warehouse_id: string;
  product_variant_id: string;
  variant_name: string;
  product_batch_id: string | null;
  batch_number: string | null;
  action_type: string;
  quantity_delta: string;
  balance_after: string;
  reference_type: string | null;
  reference_id: string | null;
  actor_user_id: string;
  witness_name: string | null;
  notes: string | null;
  occurred_at: Date;
}

export interface ListRecallsQueryRow {
  id: string;
  product_variant_id: string;
  variant_name: string;
  product_batch_id: string | null;
  batch_number: string;
  recall_reason: string;
  authority_ref: string | null;
  issued_at: Date;
  resolved_at: Date | null;
}

export interface CreateRecallQueryRow {
  id: string;
  issued_at: Date;
}

export interface ListCompoundingFormulasQueryRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  dosage_form: string;
  strength_label: string;
  ingredients_json: unknown;
  beyond_use_days: number;
  instructions: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ListCompoundingRecordsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  formula_id: string;
  formula_code: string;
  formula_name: string;
  pet_id: string | null;
  pet_name: string | null;
  prescription_id: string | null;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: Date;
  prepared_by_user_id: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: Date;
}

export interface CreateCompoundingRecordQueryRow {
  id: string;
  code: string;
  name: string;
  beyond_use_days: number;
  is_active: boolean;
}

export interface CreateCompoundingRecordQueryRow2 {
  is_pos: boolean;
}

export interface CreateCompoundingRecordQueryRow3 {
  id: string;
  organization_id: string;
  branch_id: string;
  formula_id: string;
  pet_id: string | null;
  prescription_id: string | null;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: Date;
  prepared_by_user_id: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: Date;
}

export interface LoadPrescriptionInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string;
  status: string;
  prescribed_by: string;
  reviewed_by: string | null;
  authorized_at: Date | null;
  expires_at: Date | null;
  notes: string | null;
  version: number;
  created_at: Date;
}

export interface LoadDispensingInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  warehouse_id: string;
  prescription_id: string;
  status: string;
  dispensed_by: string;
  confirmed_at: Date | null;
  version: number;
  created_at: Date;
}

export interface PrescriptionProductExistsRow {
  id: string;
}

export interface PrescriptionVariantMatchRow {
  id: string;
  product_id: string;
}

export interface LockPrescriptionForDeleteRow {
  id: string;
  branch_id: string;
  pet_id: string;
  status: string;
}

export interface PrescriptionUsageRow {
  has_dispensings: boolean;
  has_compounding: boolean;
  has_mar: boolean;
}

export interface LockCompoundingRecordRow {
  id: string;
  organization_id: string;
  branch_id: string;
  formula_id: string;
  pet_id: string | null;
  prescription_id: string | null;
  batch_code: string;
  prepared_quantity: string;
  unit_label: string;
  beyond_use_date: Date;
  prepared_by_user_id: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: Date;
}

export interface MarStockAvailabilityRow {
  available_qty: string;
  is_insufficient: boolean;
}

export interface MarDosePosCheckRow {
  is_pos: boolean;
}

export interface MarDoseCompareRow {
  is_pos: boolean;
  is_changed: boolean;
}

export interface LockMedAdminRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  prescription_id: string | null;
  product_variant_id: string;
  product_batch_id: string | null;
  source_warehouse_id: string | null;
  dose_quantity: string;
  dose_unit: string;
  route: string;
  administered_by_user_id: string;
  administered_at: Date;
  notes: string | null;
  has_controlled_log: boolean;
  controlled_log_warehouse_id: string | null;
  is_controlled: boolean;
}

export interface ActiveMembershipExistsRow {
  ok: number;
}

export interface MarPrescriptionItemCheckRow {
  id: string;
  prescription_id: string;
  product_id: string;
  product_variant_id: string | null;
}

export interface ProductBatchWarehouseRow {
  warehouse_id: string;
}
