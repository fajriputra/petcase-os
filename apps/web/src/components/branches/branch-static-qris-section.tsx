'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, QrCode, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PrivateFilePreview } from '@/components/files/private-file-preview';
import { PrivateFileUploader } from '@/components/files/private-file-uploader';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

interface BranchStaticQrisSectionProps {
  organizationId: string;
  branchId: string;
  branchName: string;
  currentFileAssetId: string | null;
  currentMerchantName: string | null;
  canManage: boolean;
  onUpdated: (next: {
    static_qris_file_asset_id: string | null;
    static_qris_merchant_name: string | null;
  }) => void;
}

/** Pengaturan gambar QRIS statis cabang (ADR-0007 + US-004). */
export function BranchStaticQrisSection({
  organizationId,
  branchId,
  branchName,
  currentFileAssetId,
  currentMerchantName,
  canManage,
  onUpdated,
}: BranchStaticQrisSectionProps) {
  const queryClient = useQueryClient();
  const [merchantName, setMerchantName] = useState(currentMerchantName ?? '');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    setMerchantName(currentMerchantName ?? '');
  }, [branchId, currentMerchantName]);

  const saveMutation = useMutation({
    mutationFn: (payload: { file_asset_id?: string | null; merchant_name?: string | null }) =>
      apiRequest<{
        static_qris_file_asset_id: string | null;
        static_qris_merchant_name: string | null;
      }>(`/branches/${branchId}/static-qris`, {
        method: 'PUT',
        organizationId,
        branchId,
        body: payload,
      }),
    onSuccess: (res, vars) => {
      setConfirmRemove(false);
      onUpdated(res.data);
      toast.success(
        vars.file_asset_id === null
          ? 'QRIS statis cabang dihapus.'
          : 'QRIS statis cabang berhasil disimpan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(organizationId, null, 'branches'),
      });
    },
    onError: (err) => {
      setConfirmRemove(false);
      toast.error(describeApiError(err, 'Gagal memperbarui QRIS statis cabang.'));
    },
  });

  return (
    <div className="space-y-4 rounded-lg border border-line bg-white p-5">
      <div className="flex items-center gap-2">
        <QrCode className="h-4 w-4 text-forest-700" aria-hidden="true" />
        <h3 className="font-display text-lg text-ink">QRIS statis cabang</h3>
      </div>
      <p className="text-xs leading-relaxed text-ink-soft">
        Gambar QRIS disimpan di penyimpanan privat terisolasi per bisnis dan ditampilkan di kasir
        saat pelanggan membayar via QRIS statis.
      </p>

      {currentFileAssetId ? (
        <PrivateFilePreview
          organizationId={organizationId}
          fileAssetId={currentFileAssetId}
          alt={`QRIS Statis ${branchName}`}
        />
      ) : (
        <EmptyState
          compact
          icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada gambar QRIS statis"
          description="Unggah gambar QRIS statis cabang agar dapat ditampilkan di kasir."
        />
      )}

      {canManage && (
        <div className="space-y-3 border-t border-line pt-4">
          <TextField
            name="staticQrisMerchantName"
            label="Nama merchant pada QRIS"
            optional
            placeholder={`Contoh: ${branchName}`}
            value={merchantName}
            onChange={(e) => setMerchantName(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <PrivateFileUploader
              organizationId={organizationId}
              branchId={branchId}
              ownerResourceType="BRANCH"
              ownerResourceId={branchId}
              acceptMode="image"
              label={currentFileAssetId ? 'Ganti gambar QRIS' : 'Unggah gambar QRIS'}
              disabled={saveMutation.isPending}
              onUploaded={(uploaded) => {
                saveMutation.mutate({
                  file_asset_id: uploaded.id,
                  merchant_name: merchantName.trim() || branchName,
                });
              }}
            />
            {currentFileAssetId && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={
                    saveMutation.isPending || merchantName.trim() === (currentMerchantName ?? '')
                  }
                  onClick={() =>
                    saveMutation.mutate({
                      merchant_name: merchantName.trim() || branchName,
                    })
                  }
                >
                  Simpan nama merchant
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                  disabled={saveMutation.isPending}
                  onClick={() => setConfirmRemove(true)}
                >
                  Hapus QRIS
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemove}
        tone="danger"
        title="Hapus QRIS statis cabang?"
        description={`Gambar QRIS statis pada ${branchName} akan dilepas. Anda dapat mengunggah ulang kapan saja.`}
        confirmLabel="Ya, hapus"
        loading={saveMutation.isPending}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => saveMutation.mutate({ file_asset_id: null })}
      />
    </div>
  );
}
