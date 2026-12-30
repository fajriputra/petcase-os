import type { BILLING_SOURCE_TYPES, QUICK_BILL_PAYMENT_METHODS } from './finance.constants';

export type BillingSourceType = (typeof BILLING_SOURCE_TYPES)[number];
export type QuickBillPaymentMethod = (typeof QUICK_BILL_PAYMENT_METHODS)[number];

export interface BillingPreviewExistingInvoice {
  id: string;
  invoice_number: string;
  status: string;
  grand_total: string;
  amount_paid: string;
  currency_code: string;
}

export interface BillingSuggestedLine {
  description: string;
  quantity: string;
  unit_price: string;
  source_tag?: string;
  tax_rate_id?: string | null;
}

export interface BillingPreviewView {
  source_type: BillingSourceType;
  source_id: string;
  source_label: string;
  customer_id: string | null;
  customer_name: string | null;
  pet_name: string | null;
  deposit_paid_amount: string;
  existing_invoice: BillingPreviewExistingInvoice | null;
  suggested_lines: BillingSuggestedLine[];
}

export interface EnsureStorefrontOrderInvoiceParams {
  orgId: string;
  branchId: string;
  orderId: string;
  actorUserId: string | null;
  paymentMethod:
    | 'CASH'
    | 'CARD'
    | 'BANK_TRANSFER'
    | 'QRIS'
    | 'EWALLET'
    | 'VIRTUAL_ACCOUNT'
    | 'OTHER';
  qrisMode?: 'STATIC' | 'DYNAMIC' | null;
  provider?: string | null;
  providerRef?: string | null;
  correlationId?: string;
}

// ==================== INTERNAL QUERY ROW TYPES ====================

export interface ExistingInvoiceJoinFields {
  existing_invoice_id: string | null;
  existing_invoice_number: string | null;
  existing_invoice_status: string | null;
  existing_invoice_grand_total: string | null;
  existing_invoice_amount_paid: string | null;
  existing_invoice_currency_code: string | null;
}

export interface GroomingPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  customer_id: string;
  customer_name: string;
  pet_name: string;
  service_name: string;
  service_default_price: string;
  service_tax_rate_id: string | null;
  deposit_paid_amount: string;
}

export interface AdmissionPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  pet_name: string;
  customer_id: string | null;
  customer_name: string | null;
  admitted_at: Date;
  discharged_at: Date | null;
}

export interface AdmissionBedAssignmentRow {
  id: string;
  assigned_at: Date;
  released_at: Date | null;
  bed_code: string;
  daily_rate: string;
  room_name: string;
}

export interface AdmissionMedicationRow {
  id: string;
  item_name: string;
  dose_quantity: string;
  dose_unit: string;
  sell_price: string;
  tax_rate_id: string | null;
}

export interface EmergencyPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  pet_name: string;
  customer_id: string | null;
  customer_name: string | null;
  chief_complaint: string;
}

export interface EncounterPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  pet_name: string;
  customer_id: string | null;
  customer_name: string | null;
  deposit_paid_amount: string;
}

export interface EncounterProcedureRow {
  id: string;
  procedure_name: string;
  default_price: string;
}

export interface EncounterVaccinationRow {
  id: string;
  vaccine_name: string;
  sell_price: string;
  tax_rate_id: string | null;
}

export interface EncounterDispensingItemRow {
  id: string;
  item_name: string;
  quantity: string;
  sell_price: string;
  tax_rate_id: string | null;
}

export interface EncounterLabOrderRow {
  id: string;
  order_number: string;
  panel_name: string;
}

export interface SurgeryPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  pet_name: string;
  customer_id: string | null;
  customer_name: string | null;
  procedure_name: string;
}

export interface SurgeryMaterialRow {
  id: string;
  item_name: string;
  quantity: string;
  sell_price: string;
  tax_rate_id: string | null;
}

export interface LabOrderPreviewRow extends ExistingInvoiceJoinFields {
  id: string;
  order_number: string;
  panel_name: string;
  pet_name: string;
  customer_id: string | null;
  customer_name: string | null;
}

export interface SourceLockRow {
  id: string;
  status: string;
  invoice_id: string | null;
  appointment_id?: string | null;
  customer_id: string | null;
  deposit_paid_amount: string;
  default_tax_rate_id?: string | null;
}

export interface VerifyActiveCustomerBillingRow {
  id: string;
  is_active: boolean;
}

export interface TaxRateLookupRow {
  id: string;
  rate_percent: string;
  is_inclusive: boolean;
  is_active: boolean;
  is_effective: boolean;
}

export interface AppointmentDepositLockRow {
  id: string;
  deposit_paid_amount: string;
  deposit_invoice_id: string | null;
}

export interface LinkedInvoiceStatusRow {
  id: string;
  status: string;
}

export interface OrgCurrencyRow {
  currency_code: string;
}

export interface StorefrontOrderForInvoiceRow {
  id: string;
  branch_id: string;
  order_number: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  courier_provider: string;
  shipping_fee: string;
  subtotal_amount: string;
  voucher_id: string | null;
  voucher_code: string | null;
  discount_amount: string;
  total_amount: string;
  invoice_id: string | null;
}

export interface StorefrontOrderItemForInvoiceRow {
  id: string;
  product_name: string;
  sku: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface InsertedIdRow {
  id: string;
}
