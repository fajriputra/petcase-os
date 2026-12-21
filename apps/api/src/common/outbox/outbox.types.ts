export interface OutboxPublishInput {
  organizationId: string;
  branchId?: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  schemaVersion?: number;
  /** Referensi minimal saja; DILARANG menyimpan teks SOAP atau PII lengkap. */
  payload: Record<string, unknown>;
  correlationId?: string | null;
}

export interface OutboxEventRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  schema_version: number;
  payload: Record<string, unknown>;
  correlation_id: string | null;
  attempts: number;
}

export interface PublishInTxQueryRow {
  id: string;
}
