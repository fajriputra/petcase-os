export type FileUploadStatusValue = 'PENDING' | 'QUARANTINED' | 'READY' | 'REJECTED' | 'DELETED';

export interface FileAssetView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  original_file_name: string;
  declared_mime_type: string;
  verified_mime_type: string | null;
  size_bytes: number;
  owner_resource_type: string;
  owner_resource_id: string;
  upload_status: FileUploadStatusValue;
  is_locked_by_finalized_record: boolean;
  is_shared_with_customer: boolean;
  confirmed_at: string | null;
  created_at: string;
}

export interface UploadUrlResponse {
  file_asset_id: string;
  upload_url: string;
  expires_at: string;
  required_headers: Record<string, string>;
}

export interface DownloadUrlResponse {
  file_asset_id: string;
  download_url: string;
  expires_at: string;
  mime_type: string;
  original_file_name: string;
}

export interface RequestUploadUrlQueryRow {
  status: string;
  branch_id: string | null;
}

export interface RequestUploadUrlQueryRow2 {
  id: string;
}

export interface GetDownloadUrlQueryRow {
  id: string;
  branch_id: string | null;
  object_key: string;
  original_file_name: string;
  declared_mime_type: string;
  verified_mime_type: string | null;
  owner_resource_type: string;
  owner_resource_id: string;
  upload_status: string;
}

export interface SoftDeleteQueryRow {
  id: string;
  branch_id: string | null;
  is_locked_by_finalized_record: boolean;
}

export interface AssertReadyFileOwnedByOrgQueryRow {
  id: string;
  upload_status: string;
  verified_mime_type: string | null;
  declared_mime_type: string;
}
