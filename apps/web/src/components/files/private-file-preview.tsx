'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FileText } from 'lucide-react';
import { Skeleton } from '@/components/ui/feedback';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import type { DownloadUrlPayload } from './files.types';

interface PrivateFilePreviewProps {
  organizationId: string;
  fileAssetId: string;
  alt?: string;
}

/** Menampilkan pratinjau/tautan berkas privat melalui presigned GET URL ber-TTL pendek (ADR-0007). */
export function PrivateFilePreview({
  organizationId,
  fileAssetId,
  alt = 'Pratinjau berkas',
}: PrivateFilePreviewProps) {
  const query = useQuery({
    queryKey: tenantQueryKey(organizationId, null, 'file-download-url', { fileAssetId }),
    queryFn: async () =>
      (
        await apiRequest<DownloadUrlPayload>(`/files/${fileAssetId}/download-url`, {
          organizationId,
        })
      ).data,
    staleTime: 60_000,
    retry: false,
  });

  if (query.isLoading) {
    return <Skeleton className="h-36 w-36 rounded-md" />;
  }

  if (query.isError || !query.data) {
    return <p className="text-xs text-ink-mute">Pratinjau berkas belum tersedia.</p>;
  }

  const isImage = query.data.mime_type.startsWith('image/');
  return (
    <div className="space-y-2">
      {isImage ? (
        <img
          src={query.data.download_url}
          alt={alt}
          className="max-h-48 rounded-md border border-line bg-white object-contain p-1"
        />
      ) : (
        <div className="inline-flex items-center gap-2 rounded-md border border-line bg-paper/40 px-3 py-2 text-xs text-ink">
          <FileText className="h-4 w-4 text-forest-700" aria-hidden="true" />
          <span>{query.data.original_file_name}</span>
        </div>
      )}
      <div>
        <a
          href={query.data.download_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 underline-offset-4 hover:underline"
        >
          <span>Buka berkas asli</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
