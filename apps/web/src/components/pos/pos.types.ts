export interface InvoiceHistoryRow {
  id: string;
  invoice_number: string;
  status: string;
  grand_total: string;
  amount_paid: string;
  created_at: string;
}

export interface PosSalesHistoryInnerProps {
  orgId: string;
  branchId: string | undefined;
}
