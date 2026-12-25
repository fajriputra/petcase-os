export interface AuditLogInput {
  organizationId?: string | null;
  branchId?: string | null;
  actorType?: 'USER' | 'PLATFORM_ADMIN' | 'SYSTEM' | 'WEBHOOK';
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome?: 'SUCCESS' | 'DENIED' | 'FAILED';
  reason?: string | null;
  correlationId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface MedicalAccessLogInput {
  organizationId: string;
  branchId?: string | null;
  actorUserId: string;
  petId?: string | null;
  resourceType:
    'ENCOUNTER' | 'PRESCRIPTION' | 'MEDICAL_FILE' | 'PATIENT_TIMELINE' | 'ADMISSION' | 'SURGERY';
  resourceId: string;
  fileAssetId?: string | null;
  accessAction?: 'VIEW' | 'DOWNLOAD_SIGNED_URL' | 'EXPORT';
  correlationId?: string | null;
  ipAddress?: string | null;
}

export interface AuditLogRow {
  id: string;
  organization_id: string | null;
  branch_id: string | null;
  actor_type: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  reason: string | null;
  correlation_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

export interface MedicalAccessLogRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  actor_user_id: string;
  actor_name: string | null;
  pet_id: string | null;
  pet_name: string | null;
  resource_type: string;
  resource_id: string;
  file_asset_id: string | null;
  access_action: string;
  correlation_id: string | null;
  ip_address: string | null;
  accessed_at: Date;
}

export interface ListAuditLogsQueryInput {
  action?: string;
  outcome?: string;
  q?: string;
  limitRaw?: string;
  cursor?: string;
  page?: string;
  pageSize?: string;
}

export interface DecodedTimeCursor {
  v: string;
  id: string;
}
