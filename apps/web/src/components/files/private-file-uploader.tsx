'use client';

import { Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import {
  ACCEPTED_DOCUMENT_MIMES,
  ACCEPTED_IMAGE_MIMES,
  MAX_UPLOAD_SIZE_BYTES,
  formatFileSize,
} from './files.constants';
import type { ConfirmedFilePayload, FileOwnerResourceType, UploadUrlPayload } from './files.types';

interface PrivateFileUploaderProps {
  organizationId: string;
  branchId?: string;
  ownerResourceType: FileOwnerResourceType;
  ownerResourceId: string;
  acceptMode?: 'image' | 'all';
  label?: string;
  disabled?: boolean;
  onUploaded: (file: ConfirmedFilePayload) => void;
}

/**
 * Pengunggah berkas privat 3-langkah (ADR-0007):
 * 1) Minta presigned PUT URL ke API,
 * 2) Unggah biner langsung ke S3/MinIO/R2,
 * 3) Konfirmasi ke API untuk validasi magic-bytes & transisi READY.
 */
export function PrivateFileUploader({
  organizationId,
  branchId,
  ownerResourceType,
  ownerResourceId,
  acceptMode = 'all',
  label = 'Unggah berkas',
  disabled = false,
  onUploaded,
}: PrivateFileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const allowedMimes: readonly string[] =
    acceptMode === 'image' ? ACCEPTED_IMAGE_MIMES : ACCEPTED_DOCUMENT_MIMES;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!allowedMimes.includes(file.type)) {
      toast.error(
        acceptMode === 'image'
          ? 'Format gambar harus PNG, JPEG, atau WEBP.'
          : 'Format berkas harus PNG, JPEG, WEBP, atau PDF.',
      );
      return;
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE_BYTES) {
      toast.error(
        `Ukuran berkas (${formatFileSize(file.size)}) melebihi batas maksimum ${formatFileSize(MAX_UPLOAD_SIZE_BYTES)}.`,
      );
      return;
    }

    setUploading(true);
    try {
      const reqRes = await apiRequest<UploadUrlPayload>('/files/upload-url', {
        method: 'POST',
        organizationId,
        branchId,
        body: {
          owner_resource_type: ownerResourceType,
          owner_resource_id: ownerResourceId,
          original_file_name: file.name,
          declared_mime_type: file.type,
          size_bytes: file.size,
        },
      });

      const putRes = await fetch(reqRes.data.upload_url, {
        method: 'PUT',
        headers: reqRes.data.required_headers,
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Gagal mengunggah berkas ke penyimpanan privat.');
      }

      const confirmRes = await apiRequest<ConfirmedFilePayload>(
        `/files/${reqRes.data.file_asset_id}/confirm`,
        {
          method: 'POST',
          organizationId,
          branchId,
          body: {},
        },
      );

      onUploaded(confirmRes.data);
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah berkas. Pastikan penyimpanan aktif.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={allowedMimes.join(',')}
        className="sr-only"
        disabled={disabled || uploading}
        onChange={(e) => void handleFileChange(e)}
      />
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        loading={uploading}
        loadingText="Mengunggah…"
        iconLeft={<Upload className="h-3.5 w-3.5" />}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </Button>
    </div>
  );
}
