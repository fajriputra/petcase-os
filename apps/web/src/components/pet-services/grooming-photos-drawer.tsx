'use client';

import { Camera } from 'lucide-react';
import { PrivateFilePreview } from '@/components/files/private-file-preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { GROOMING_PHASE_LABELS } from './pet-services.constants';
import type { GroomingPhotosDrawerProps } from './pet-services.types';

export function GroomingPhotosDrawer({ booking, orgId, onClose }: GroomingPhotosDrawerProps) {
  const photos = booking?.status_photos ?? [];

  return (
    <Drawer
      open={Boolean(booking)}
      onClose={onClose}
      size="md"
      title={
        booking
          ? `Dokumentasi Foto Grooming — ${booking.pet_name ?? 'Anabul'}`
          : 'Dokumentasi Foto Grooming'
      }
      description={
        booking
          ? `${booking.service_name ?? 'Layanan Grooming'} · ${photos.length} foto terlampir`
          : undefined
      }
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-10 text-center">
          <Camera className="h-6 w-6 text-ink-mute" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">Belum ada foto progres</p>
          <p className="mt-1 text-xs text-ink-mute">
            Foto yang diunggah saat transisi status grooming akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {photos.map((photo) => {
            const phaseLabel = GROOMING_PHASE_LABELS[photo.phase] ?? formatEnumLabel(photo.phase);
            return (
              <div
                key={photo.checklist_id}
                className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="forest">{phaseLabel}</Badge>
                  <span className="font-mono text-[11px] text-ink-mute">
                    {formatDateTime(photo.created_at)}
                  </span>
                </div>
                <PrivateFilePreview
                  organizationId={orgId}
                  fileAssetId={photo.file_asset_id}
                  alt={photo.caption || `Foto grooming tahap ${phaseLabel}`}
                />
                {photo.caption && (
                  <p className="text-xs font-medium text-ink">{photo.caption}</p>
                )}
                {photo.notes && (
                  <p className="text-xs text-ink-soft">{photo.notes}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}
