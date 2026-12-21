import type { FileAssetView } from './files.types';

export interface FileAssetRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  object_key?: string;
  original_file_name: string;
  declared_mime_type: string;
  verified_mime_type?: string | null;
  size_bytes: string;
  owner_resource_type: string;
  owner_resource_id: string;
  upload_status: string;
  is_locked_by_finalized_record: boolean;
  is_shared_with_customer: boolean;
  confirmed_at: Date | null;
  created_at: Date;
}

export function mapFileAssetRow(row: FileAssetRow): FileAssetView {
  return {
    id: row.id,
    organization_id: row.organization_id,
    branch_id: row.branch_id,
    original_file_name: row.original_file_name,
    declared_mime_type: row.declared_mime_type,
    verified_mime_type: row.verified_mime_type ?? null,
    size_bytes: Number(row.size_bytes),
    owner_resource_type: row.owner_resource_type,
    owner_resource_id: row.owner_resource_id,
    upload_status: row.upload_status as FileAssetView['upload_status'],
    is_locked_by_finalized_record: row.is_locked_by_finalized_record,
    is_shared_with_customer: row.is_shared_with_customer,
    confirmed_at: row.confirmed_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
  };
}
