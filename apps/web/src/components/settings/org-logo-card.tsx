'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, ImageIcon, Receipt, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FileOwnerResourceType } from '@/components/files/files.types';
import { PrivateFilePreview } from '@/components/files/private-file-preview';
import { PrivateFileUploader } from '@/components/files/private-file-uploader';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { businessTypeLabel } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

const ORGANIZATION_FILE_OWNER = 'ORGANIZATION' as unknown as FileOwnerResourceType;

interface OrgLogoCardProps {
  orgId: string;
  entityLabel: string;
  slug: string;
  businessType: string;
  logoFileAssetId: string | null;
  nameValue: string;
  nameError?: string;
  canEdit: boolean;
  onNameChange: (value: string) => void;
  onNameBlur: () => void;
}

export function OrgLogoCard({
  orgId,
  entityLabel,
  slug,
  businessType,
  logoFileAssetId,
  nameValue,
  nameError,
  canEdit,
  onNameChange,
  onNameBlur,
}: OrgLogoCardProps) {
  const entityLower = entityLabel.toLowerCase();
  const queryClient = useQueryClient();
  const [confirmRemove, setConfirmRemove] = useState(false);

  const logoMutation = useMutation({
    mutationFn: (fileAssetId: string | null) =>
      apiRequest<{ logo_file_asset_id: string | null }>('/organizations/current/logo', {
        method: 'PUT',
        organizationId: orgId,
        body: { file_asset_id: fileAssetId },
      }),
    onSuccess: (_res, nextId) => {
      setConfirmRemove(false);
      toast.success(
        nextId === null ? 'Logo bisnis berhasil dihapus.' : 'Logo bisnis berhasil diperbarui.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'organization-current'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      setConfirmRemove(false);
      toast.error(describeApiError(err, 'Gagal memperbarui logo bisnis.'));
    },
  });

  return (
    <Panel
      title="Identitas & Logo Bisnis"
      description={`Identitas utama ${entityLower} yang ditampilkan di ruang kerja serta dokumen cetak.`}
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-paper/45 p-4 sm:flex-row sm:items-start">
          <div className="shrink-0">
            {logoFileAssetId ? (
              <div className="w-fit rounded-lg border border-line bg-white p-2">
                <PrivateFilePreview
                  organizationId={orgId}
                  fileAssetId={logoFileAssetId}
                  alt={`Logo ${nameValue || entityLabel}`}
                />
              </div>
            ) : (
              <div className="flex h-28 w-28 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-white text-center text-ink-mute">
                <ImageIcon className="h-6 w-6 text-ink-mute/70" aria-hidden="true" />
                <span className="mt-1.5 px-2 text-[11px] font-medium">Belum ada logo</span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <p className="text-sm font-semibold text-ink">Logo Bisnis</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-forest-800">
                <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Otomatis tampil pada header Struk POS &amp; Faktur A4</span>
              </p>
              <p className="mt-1 text-xs text-ink-mute">
                Format PNG, JPEG, atau WEBP dengan latar belakang bersih untuk hasil cetak terbaik.
              </p>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <PrivateFileUploader
                  organizationId={orgId}
                  ownerResourceType={ORGANIZATION_FILE_OWNER}
                  ownerResourceId={orgId}
                  acceptMode="image"
                  label={logoFileAssetId ? 'Ganti Logo' : 'Unggah Logo'}
                  disabled={logoMutation.isPending}
                  onUploaded={(uploaded) => logoMutation.mutate(uploaded.id)}
                />
                {logoFileAssetId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    disabled={logoMutation.isPending}
                    onClick={() => setConfirmRemove(true)}
                  >
                    Hapus Logo
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        <TextField
          placeholder={`Masukkan nama ${entityLower}…`}
          name="name"
          label={`Nama ${entityLower}`}
          disabled={!canEdit}
          value={nameValue}
          error={nameError}
          onChange={(e) => onNameChange(e.target.value)}
          onBlur={onNameBlur}
        />

        <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line/80 bg-paper/40 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-ink-soft">
            <Building2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
            <span className="font-medium text-ink">Tipe Bisnis:</span>
            <Badge tone="forest">{businessTypeLabel(businessType)}</Badge>
          </div>
          <span className="hidden text-line-strong sm:inline" aria-hidden="true">
            ·
          </span>
          <div className="flex items-center gap-1.5 text-ink-soft">
            <span className="font-medium text-ink">Slug URL:</span>
            <Badge tone="neutral">
              <span className="font-mono">{slug}</span>
            </Badge>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemove}
        tone="danger"
        title="Hapus logo bisnis?"
        description="Logo akan dilepas dari header Struk POS dan Faktur A4. Anda dapat mengunggah logo baru kapan saja."
        confirmLabel="Ya, hapus logo"
        loading={logoMutation.isPending}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => logoMutation.mutate(null)}
      />
    </Panel>
  );
}
