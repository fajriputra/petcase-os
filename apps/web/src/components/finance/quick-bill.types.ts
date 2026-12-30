import type { InvoiceListItem } from './finance.types';

export type BillingSourceType =
  | 'GROOMING'
  | 'ADMISSION'
  | 'EMERGENCY'
  | 'ENCOUNTER'
  | 'SURGERY'
  | 'LAB_ORDER';

export type QuickBillPaymentMethod = 'CASH' | 'QRIS' | 'CARD' | 'BANK_TRANSFER' | 'EWALLET';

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
}

export interface BillingPreviewResponse {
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

export interface QuickBillDraftLine {
  localId: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  source_tag?: string;
}

export interface QuickBillDrawerProps {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  sourceType?: BillingSourceType;
  sourceId?: string;
  title?: string;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  onClose: () => void;
  onSuccess?: (invoice: InvoiceListItem) => void | Promise<void>;
}

export interface QuickBillCatalogService {
  id: string;
  code: string;
  name: string;
  category: string;
  default_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface QuickBillCatalogProductVariant {
  id: string;
  sku: string;
  name: string;
  sell_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface QuickBillCatalogProduct {
  id: string;
  sku: string;
  name: string;
  kind: string;
  is_active: boolean;
  variants: QuickBillCatalogProductVariant[];
}
