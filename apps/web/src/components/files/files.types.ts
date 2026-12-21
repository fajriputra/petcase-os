export type FileOwnerResourceType =
  | 'BRANCH'
  | 'PET'
  | 'ENCOUNTER'
  | 'MEDICAL_AMENDMENT'
  | 'CONSENT'
  | 'GROOMING'
  | 'BOARDING'
  | 'INVOICE'
  | 'PAYMENT'
  | 'SURGERY';

export interface UploadUrlPayload {
  file_asset_id: string;
  upload_url: string;
  expires_at: string;
  required_headers: Record<string, string>;
}

export interface ConfirmedFilePayload {
  id: string;
  original_file_name: string;
  verified_mime_type: string | null;
  size_bytes: number;
  upload_status: 'PENDING' | 'QUARANTINED' | 'READY' | 'REJECTED' | 'DELETED';
}

export interface DownloadUrlPayload {
  file_asset_id: string;
  download_url: string;
  expires_at: string;
  mime_type: string;
  original_file_name: string;
}
