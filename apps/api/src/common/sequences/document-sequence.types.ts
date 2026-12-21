export interface NextDocumentSequenceInput {
  organizationId: string;
  branchId?: string | null;
  documentType: string;
  periodKey: string;
  prefix: string;
  padLength?: number;
}

export interface NextDocumentSequenceResult {
  sequenceNumber: number;
  formattedCode: string;
}

export interface NextInTxQueryRow {
  last_number: string;
}
