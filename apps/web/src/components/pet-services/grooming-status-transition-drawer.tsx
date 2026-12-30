'use client';

import { useMutation } from '@tanstack/react-query';
import { Camera, CheckCircle2, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { getAvailableGroomingActions, isSameProgressTarget } from './grooming.utils';
import type {
  GroomingProgressActionTarget,
  GroomingStatusTransitionDrawerProps,
} from './pet-services.types';

interface UploadUrlResponse {
  file_asset_id: string;
  upload_url: string;
}

const ALLOWED_PHOTO_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function GroomingStatusTransitionDrawer({
  booking,
  initialTarget,
  orgId,
  branchId,
  canIssueInvoice = false,
  onClose,
  onSaved,
}: GroomingStatusTransitionDrawerProps) {
  const [selectedTarget, setSelectedTarget] = useState<GroomingProgressActionTarget | null>(null);
  const [notes, setNotes] = useState('');
  const [photoAssetId, setPhotoAssetId] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [openBillingAfterComplete, setOpenBillingAfterComplete] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const availableActions = useMemo(
    () => (booking ? getAvailableGroomingActions(booking) : []),
    [booking],
  );

  useEffect(() => {
    if (!booking) return;
    const defaultTarget = initialTarget ?? availableActions[0] ?? null;
    setSelectedTarget(defaultTarget);
    setNotes(
      defaultTarget?.mode === 'STATUS' && defaultTarget.status === 'CHECKED_IN'
        ? (booking.intake_condition_note ?? '')
        : '',
    );
    setPhotoAssetId(null);
    setPhotoName('');
    setPhotoCaption('');
    setOpenBillingAfterComplete(true);
    setServerError(null);
  }, [booking, initialTarget, availableActions]);

  async function handlePhotoUpload(file: File | undefined) {
    if (!file || !booking) return;
    if (!ALLOWED_PHOTO_MIME.has(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    try {
      setUploadingPhoto(true);
      const reqUrl = await apiRequest<UploadUrlResponse>('/files/upload-url', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          owner_resource_type: 'GROOMING',
          owner_resource_id: booking.id,
          original_file_name: file.name,
          declared_mime_type: file.type,
          size_bytes: file.size,
          is_shared_with_customer: true,
        },
      });

      const putRes = await fetch(reqUrl.data.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Gagal mengunggah berkas foto ke penyimpanan privat.');
      }

      await apiRequest(`/files/${reqUrl.data.file_asset_id}/confirm`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      });

      setPhotoAssetId(reqUrl.data.file_asset_id);
      setPhotoName(file.name);
      toast.success('Foto progres grooming berhasil diunggah.');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah foto progres grooming.'));
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!booking || !selectedTarget) return;
      const trimmedNotes = notes.trim();
      const trimmedCaption = photoCaption.trim();

      if (selectedTarget.mode === 'STATUS') {
        const isIntake = selectedTarget.status === 'CHECKED_IN';
        await apiRequest(`/grooming-bookings/${booking.id}/status`, {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {
            status: selectedTarget.status,
            version: booking.version,
            ...(isIntake && trimmedNotes ? { intake_condition_note: trimmedNotes } : {}),
            ...(!isIntake && trimmedNotes ? { completion_notes: trimmedNotes } : {}),
            ...(photoAssetId ? { photo_file_asset_id: photoAssetId } : {}),
            ...(photoAssetId && trimmedCaption ? { photo_caption: trimmedCaption } : {}),
          },
        });
        return;
      }

      await apiRequest(`/grooming-bookings/${booking.id}/checklists`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          phase: selectedTarget.phase,
          items_json: {
            stage: selectedTarget.phase,
            recorded_at: new Date().toISOString(),
          },
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          ...(photoAssetId ? { photo_file_asset_id: photoAssetId } : {}),
          ...(photoAssetId && trimmedCaption ? { photo_caption: trimmedCaption } : {}),
        },
      });
    },
    onSuccess: async () => {
      const completedBooking = booking;
      const shouldOpenBilling = Boolean(
        completedBooking &&
          !completedBooking.invoice_id &&
          canIssueInvoice &&
          selectedTarget?.mode === 'STATUS' &&
          selectedTarget.status === 'COMPLETED' &&
          openBillingAfterComplete,
      );
      setServerError(null);
      toast.success(
        selectedTarget
          ? `Progres grooming (${selectedTarget.label}) berhasil disimpan.`
          : 'Status grooming berhasil diperbarui.',
      );
      onClose();
      await onSaved({
        openBilling: shouldOpenBilling,
        booking: completedBooking ?? undefined,
      });
    },
    onError: (err) => {
      setServerError(describeApiError(err, 'Gagal memperbarui progres grooming.'));
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedTarget) return;
    setServerError(null);
    submitMutation.mutate();
  }

  const isNegativeTarget =
    selectedTarget?.mode === 'STATUS' &&
    (selectedTarget.status === 'CANCELLED' || selectedTarget.status === 'NO_SHOW');

  const canPromptBillingOnComplete = Boolean(
    booking &&
      !booking.invoice_id &&
      canIssueInvoice &&
      selectedTarget?.mode === 'STATUS' &&
      selectedTarget.status === 'COMPLETED',
  );

  const notesLabel =
    selectedTarget?.mode === 'STATUS' && selectedTarget.status === 'CHECKED_IN'
      ? 'Catatan Kondisi Awal (Opsional)'
      : isNegativeTarget
        ? 'Alasan / Catatan (Opsional)'
        : 'Catatan Progres / Hasil Grooming (Opsional)';

  const notesPlaceholder =
    selectedTarget?.mode === 'STATUS' && selectedTarget.status === 'CHECKED_IN'
      ? 'Contoh: Bulu agak gimbal di belakang telinga, kondisi kulit bersih'
      : selectedTarget?.mode === 'CHECKLIST' && selectedTarget.phase === 'DRYING'
        ? 'Contoh: Sedang dikeringkan dengan blower suhu rendah, anabul tenang'
        : selectedTarget?.mode === 'CHECKLIST' && selectedTarget.phase === 'READY_FOR_PICKUP'
          ? 'Contoh: Selesai styling dan parfum, siap dijemput pemilik'
          : isNegativeTarget
            ? 'Contoh: Pemilik meminta penjadwalan ulang'
            : 'Contoh: Grooming selesai rapi, kuku dipotong & telinga dibersihkan';

  return (
    <Drawer
      open={Boolean(booking)}
      onClose={() => {
        if (!submitMutation.isPending && !uploadingPhoto) onClose();
      }}
      size="md"
      title={
        booking
          ? `Update Progres Grooming — ${booking.pet_name ?? 'Anabul'}`
          : 'Update Progres Grooming'
      }
      description={
        booking
          ? `${booking.service_name ?? 'Layanan Grooming'} · Pemilik: ${booking.customer_name ?? '—'}`
          : undefined
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={submitMutation.isPending || uploadingPhoto}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="grooming-status-transition-form"
            variant={isNegativeTarget ? 'danger' : 'primary'}
            disabled={!selectedTarget || uploadingPhoto}
            loading={submitMutation.isPending}
            loadingText="Menyimpan…"
          >
            {selectedTarget ? `Simpan: ${selectedTarget.label}` : 'Simpan progres'}
          </Button>
        </>
      }
    >
      <form
        id="grooming-status-transition-form"
        noValidate
        className="space-y-4"
        onSubmit={handleSubmit}
      >
        {serverError && <Alert tone="danger">{serverError}</Alert>}

        {availableActions.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">Pilih Tahap / Status Berikutnya</p>
            <div className="flex flex-wrap gap-2">
              {availableActions.map((action) => {
                const active = isSameProgressTarget(selectedTarget, action);
                const key = action.mode === 'STATUS' ? `s:${action.status}` : `c:${action.phase}`;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={submitMutation.isPending}
                    onClick={() => setSelectedTarget(action)}
                    className={cn(
                      'inline-flex h-9 items-center rounded-lg border px-3 text-xs font-medium transition-colors',
                      active
                        ? action.tone === 'danger'
                          ? 'border-danger-600 bg-danger-50 text-danger-800'
                          : 'border-forest-700 bg-forest-50 text-forest-900'
                        : 'border-line-strong bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                    )}
                  >
                    {action.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Field label={notesLabel}>
          <Textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={notesPlaceholder}
          />
        </Field>

        {canPromptBillingOnComplete && (
          <div className="rounded-xl border border-emerald-600/25 bg-emerald-50/45 p-3.5">
            <CheckboxField
              name="grooming-open-billing-after-complete"
              checked={openBillingAfterComplete}
              onChange={(e) => setOpenBillingAfterComplete(e.target.checked)}
              label="Langsung buka Penagihan / Faktur setelah Selesai"
              description="Buka formulir faktur otomatis berdasarkan tarif paket grooming & potongan DP agar penagihan tidak terlewat."
            />
          </div>
        )}

        {!isNegativeTarget && (
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
            <div>
              <p className="text-xs font-semibold text-ink">
                Foto Progres Grooming (Opsional)
              </p>
              <p className="mt-0.5 text-[11px] text-ink-mute">
                Lampirkan foto kondisi anabul pada tahap ini (JPG, PNG, atau WebP).
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={uploadingPhoto}
                iconLeft={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {photoAssetId ? 'Ganti Foto' : 'Unggah Foto Progres'}
              </Button>
              {photoAssetId && (
                <div className="inline-flex items-center gap-1.5 rounded-md bg-forest-50 px-2 py-1 text-xs text-forest-800">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">{photoName}</span>
                  <button
                    type="button"
                    aria-label="Hapus foto terlampir"
                    onClick={() => {
                      setPhotoAssetId(null);
                      setPhotoName('');
                      setPhotoCaption('');
                    }}
                    className="rounded p-0.5 text-forest-700 hover:bg-forest-100"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            {photoAssetId && (
              <Field label="Keterangan Foto (Opsional)">
                <Input
                  maxLength={300}
                  placeholder="Contoh: Setelah mandi & pengeringan, bulu tampak mengembang"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                />
              </Field>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
}
