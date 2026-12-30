'use client';

import { useMutation } from '@tanstack/react-query';
import { Camera, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createBoardingLogSchema } from './pet-services.schemas';

interface UploadUrlResponse {
  file_asset_id: string;
  upload_url: string;
}

export function BoardingDailyLogDrawer({
  stayId,
  orgId,
  branchId,
  onClose,
  onSaved,
}: {
  stayId: string | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [photoAssetId, setPhotoAssetId] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string>('');
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const form = useZodForm(createBoardingLogSchema, {
    appetite_notes: '',
    activity_notes: '',
    medication_given_notes: '',
  });
  const resetForm = form.reset;

  useEffect(() => {
    resetForm({
      appetite_notes: '',
      activity_notes: '',
      medication_given_notes: '',
    });
    setPhotoAssetId(null);
    setPhotoName('');
    setPhotoCaption('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [stayId, resetForm]);

  async function handlePhotoUpload(file: File | undefined) {
    if (!file || !stayId) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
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
          owner_resource_type: 'BOARDING_STAY',
          owner_resource_id: stayId,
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
        throw new Error('Gagal mengunggah berkas ke penyimpanan privat.');
      }

      await apiRequest(`/files/${reqUrl.data.file_asset_id}/confirm`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      });

      setPhotoAssetId(reqUrl.data.file_asset_id);
      setPhotoName(file.name);
      toast.success('Foto harian berhasil diunggah & siap dibagikan ke pemilik.');
    } catch (e) {
      toast.error(describeApiError(e, 'Gagal mengunggah foto harian Pet Hotel.'));
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  const logMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      if (!stayId) return;
      await apiRequest(`/boarding-stays/${stayId}/daily-logs`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          ...vals,
          is_shared_with_customer: true,
          photo_file_asset_id: photoAssetId ?? undefined,
          photo_caption: photoCaption.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      form.reset();
      setPhotoAssetId(null);
      setPhotoName('');
      setPhotoCaption('');
      toast.success('Laporan & foto harian berhasil disimpan.');
      onClose();
      await onSaved();
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan laporan harian.')),
  });

  return (
    <Drawer
      open={Boolean(stayId)}
      onClose={onClose}
      title="Catat Laporan & Foto Harian"
      description="Rekam kondisi nafsu makan, aktivitas, pemberian vitamin/obat, serta lampirkan foto terbaru untuk Portal Anabul."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="boarding-daily-log-form"
            loading={logMut.isPending}
            loadingText="Menyimpan…"
          >
            Simpan Laporan
          </Button>
        </>
      }
    >
      <form
        id="boarding-daily-log-form"
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((vals) => logMut.mutate(vals))}
      >
        <Field label="Nafsu Makan" error={form.errors.appetite_notes} required>
          <Textarea
            rows={2}
            value={form.values.appetite_notes}
            hasError={Boolean(form.errors.appetite_notes)}
            onChange={(e) => form.setValue('appetite_notes', e.target.value)}
            placeholder="Contoh: Makan lahap pagi dan sore"
          />
        </Field>
        <Field label="Aktivitas & Perilaku">
          <Textarea
            placeholder="Tulis aktivitas & perilaku…"
            rows={2}
            value={form.values.activity_notes ?? ''}
            onChange={(e) => form.setValue('activity_notes', e.target.value)}
          />
        </Field>
        <Field label="Obat / Suplemen Diberikan">
          <Input
            placeholder="Masukkan obat / suplemen diberikan"
            value={form.values.medication_given_notes ?? ''}
            onChange={(e) => form.setValue('medication_given_notes', e.target.value)}
          />
        </Field>

        <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
          <p className="text-xs font-semibold text-ink">Foto Harian untuk Pemilik (Opsional)</p>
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
              iconLeft={<Camera className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {photoAssetId ? 'Ganti Foto' : 'Unggah Foto Harian'}
            </Button>
            {photoAssetId && (
              <span className="inline-flex items-center gap-1 text-xs text-forest-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {photoName}
              </span>
            )}
          </div>
          {photoAssetId && (
            <Field label="Keterangan Foto">
              <Input
                placeholder="Contoh: Sedang bermain santai setelah makan siang"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
              />
            </Field>
          )}
        </div>
      </form>
    </Drawer>
  );
}
