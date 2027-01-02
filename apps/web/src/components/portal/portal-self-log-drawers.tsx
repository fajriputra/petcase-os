'use client';

import { AlertTriangle, Camera, Loader2, Save, Scale, Syringe, Trash2 } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { DecimalUnitInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import {
  useCreatePersonalVaccineLog,
  useCreatePersonalWeightLog,
  useUploadPersonalPetPhoto,
} from '@/hooks/use-portal-personal-pets';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import {
  ALLOWED_PET_PHOTO_MIME_TYPES,
  MAX_PET_PHOTO_BYTES,
  SELF_CARE_NAME_PLACEHOLDERS,
  SELF_CARE_RECORD_KIND_OPTIONS,
} from '@/lib/portal-pets.constants';
import type { SelfCareRecordKind } from '@/lib/portal-pets.types';
import { getTodayDateInputValue } from '@/lib/portal-pets.utils';
import { toast } from '@/stores/toast.store';

export interface PortalSelfWeightDrawerProps {
  open: boolean;
  onClose: () => void;
  userPetId: string;
  petName: string;
}

export function PortalSelfWeightDrawer({
  open,
  onClose,
  userPetId,
  petName,
}: PortalSelfWeightDrawerProps) {
  const [weightKg, setWeightKg] = useState('');
  const [measuredAt, setMeasuredAt] = useState('');
  const [note, setNote] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);

  const createWeightMutation = useCreatePersonalWeightLog();

  useEffect(() => {
    if (!open) return;
    setWeightKg('');
    setMeasuredAt(getTodayDateInputValue());
    setNote('');
    setWeightError(null);
  }, [open]);

  function handleSubmit() {
    if (createWeightMutation.isPending) return;
    const numeric = Number(weightKg.trim());
    if (!weightKg.trim() || !Number.isFinite(numeric) || numeric <= 0 || numeric > 250) {
      setWeightError('Masukkan berat badan yang valid antara 0,05 hingga 250 kg.');
      return;
    }
    setWeightError(null);

    createWeightMutation.mutate(
      {
        userPetId,
        payload: {
          weight_kg: numeric,
          measured_at: measuredAt ? new Date(`${measuredAt}T09:00:00`).toISOString() : undefined,
          note: note.trim() || null,
        },
      },
      {
        onSuccess: () => onClose(),
      },
    );
  }

  return (
    <Drawer
      open={open}
      onClose={() => !createWeightMutation.isPending && onClose()}
      size="sm"
      title="Catat Berat Mandiri"
      description={`Tambahkan catatan timbangan mandiri untuk ${petName} guna memantau tren berat badan di rumah.`}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={createWeightMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            loading={createWeightMutation.isPending}
            loadingText="Menyimpan…"
            iconLeft={<Scale className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmit}
          >
            Simpan Berat Badan
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="space-y-4"
      >
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          Entri ini akan ditandai sebagai <strong>Catatan Mandiri</strong> dan tampil terpisah dari
          hasil timbangan resmi klinik.
        </div>

        <Field label="Berat badan" htmlFor="self-weight-kg" required error={weightError ?? undefined}>
          <DecimalUnitInput
            id="self-weight-kg"
            unit="kg"
            min={0.05}
            max={250}
            maxDecimals={2}
            placeholder="Contoh: 4.35"
            invalid={Boolean(weightError)}
            value={weightKg}
            onValueChange={(next) => {
              setWeightKg(next);
              if (weightError) setWeightError(null);
            }}
          />
        </Field>

        <Field label="Tanggal penimbangan" htmlFor="self-weight-date">
          <Input
            id="self-weight-date"
            type="date"
            max={getTodayDateInputValue()}
            value={measuredAt}
            onChange={(e) => setMeasuredAt(e.target.value)}
          />
        </Field>

        <Field label="Catatan (opsional)" htmlFor="self-weight-note">
          <Textarea
            id="self-weight-note"
            rows={3}
            maxLength={250}
            placeholder="Contoh: Timbangan rumah sebelum makan pagi / setelah ganti pakan baru"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </form>
    </Drawer>
  );
}

export interface PortalSelfVaccineDrawerProps {
  open: boolean;
  onClose: () => void;
  userPetId: string;
  petName: string;
}

export function PortalSelfVaccineDrawer({
  open,
  onClose,
  userPetId,
  petName,
}: PortalSelfVaccineDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [recordKind, setRecordKind] = useState<SelfCareRecordKind>('VACCINE');
  const [vaccineName, setVaccineName] = useState('');
  const [administeredAt, setAdministeredAt] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [clinicOrVetNote, setClinicOrVetNote] = useState('');
  const [bookPhotoUrl, setBookPhotoUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [nextDueDateError, setNextDueDateError] = useState<string | null>(null);

  const createVaccineMutation = useCreatePersonalVaccineLog();
  const uploadPhotoMutation = useUploadPersonalPetPhoto();

  useEffect(() => {
    if (!open) return;
    setRecordKind('VACCINE');
    setVaccineName('');
    setAdministeredAt(getTodayDateInputValue());
    setNextDueDate('');
    setClinicOrVetNote('');
    setBookPhotoUrl(null);
    setNotes('');
    setNameError(null);
    setDateError(null);
    setNextDueDateError(null);
  }, [open]);

  const isBusy = createVaccineMutation.isPending || uploadPhotoMutation.isPending;

  async function handleBookPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_PET_PHOTO_MIME_TYPES.has(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_PET_PHOTO_BYTES) {
      toast.error('Ukuran foto buku vaksin maksimal 5 MB.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await uploadPhotoMutation.mutateAsync(dataUrl);
      setBookPhotoUrl(uploaded.url);
      toast.success('Foto buku vaksin berhasil diunggah.');
    } catch {
      // Galat sudah ditangani mutation toast
    }
  }

  function handleSubmit() {
    if (isBusy) return;
    let hasErr = false;
    if (!vaccineName.trim()) {
      setNameError('Nama vaksin atau perawatan wajib diisi.');
      hasErr = true;
    } else {
      setNameError(null);
    }

    if (!administeredAt.trim()) {
      setDateError('Tanggal pemberian wajib diisi.');
      hasErr = true;
    } else {
      setDateError(null);
    }

    if (
      administeredAt.trim() &&
      nextDueDate.trim() &&
      nextDueDate.trim().slice(0, 10) < administeredAt.trim().slice(0, 10)
    ) {
      setNextDueDateError(
        'Jadwal booster berikutnya tidak boleh lebih awal dari tanggal pemberian.',
      );
      hasErr = true;
    } else {
      setNextDueDateError(null);
    }

    if (hasErr) return;

    createVaccineMutation.mutate(
      {
        userPetId,
        payload: {
          record_kind: recordKind,
          vaccine_name: vaccineName.trim(),
          administered_at: administeredAt.trim(),
          next_due_date: nextDueDate.trim() || null,
          clinic_or_vet_note: clinicOrVetNote.trim() || null,
          book_photo_url: bookPhotoUrl,
          notes: notes.trim() || null,
        },
      },
      {
        onSuccess: () => onClose(),
      },
    );
  }

  const resolvedBookPhoto = resolveApiMediaUrl(bookPhotoUrl);

  return (
    <Drawer
      open={open}
      onClose={() => !isBusy && onClose()}
      size="md"
      title="Catat Vaksin / Perawatan Mandiri"
      description={`Simpan pengingat vaksinasi, obat cacing, obat kutu, atau perawatan rutin untuk ${petName}.`}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={isBusy} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={createVaccineMutation.isPending}
            disabled={uploadPhotoMutation.isPending}
            loadingText="Menyimpan…"
            iconLeft={<Save className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmit}
          >
            Simpan Catatan Mandiri
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="space-y-4"
      >
        <Alert tone="warn">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Catatan pribadi untuk pengingat — bukan sertifikat vaksin resmi klinik.</strong>{' '}
              Sertifikat vaksin terverifikasi hanya diterbitkan langsung oleh dokter hewan di klinik
              mitra.
            </span>
          </div>
        </Alert>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis perawatan" htmlFor="self-vax-kind" required>
            <Select
              id="self-vax-kind"
              value={recordKind}
              options={SELF_CARE_RECORD_KIND_OPTIONS}
              onChange={(e) => setRecordKind(e.target.value as SelfCareRecordKind)}
            />
          </Field>

          <Field
            label="Nama vaksin / obat / perawatan"
            htmlFor="self-vax-name"
            required
            error={nameError ?? undefined}
          >
            <Input
              id="self-vax-name"
              maxLength={120}
              placeholder={SELF_CARE_NAME_PLACEHOLDERS[recordKind]}
              invalid={Boolean(nameError)}
              value={vaccineName}
              onChange={(e) => {
                setVaccineName(e.target.value);
                if (nameError) setNameError(null);
              }}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Tanggal pemberian"
            htmlFor="self-vax-date"
            required
            error={dateError ?? undefined}
          >
            <Input
              id="self-vax-date"
              type="date"
              max={getTodayDateInputValue()}
              invalid={Boolean(dateError)}
              value={administeredAt}
              onChange={(e) => {
                setAdministeredAt(e.target.value);
                if (dateError) setDateError(null);
                if (nextDueDateError) setNextDueDateError(null);
              }}
            />
          </Field>

          <Field
            label="Jadwal booster berikutnya (opsional)"
            htmlFor="self-vax-next"
            hint="Isi tanggal agar dapat langsung ditambahkan ke Google Calendar."
            error={nextDueDateError ?? undefined}
          >
            <Input
              id="self-vax-next"
              type="date"
              min={administeredAt || undefined}
              invalid={Boolean(nextDueDateError)}
              value={nextDueDate}
              onChange={(e) => {
                setNextDueDate(e.target.value);
                if (nextDueDateError) setNextDueDateError(null);
              }}
            />
          </Field>
        </div>

        <Field
          label="Nama klinik / dokter hewan (opsional)"
          htmlFor="self-vax-clinic"
          hint="Berguna bila vaksin dilakukan di klinik yang belum tergabung di Pawsnora."
        >
          <Input
            id="self-vax-clinic"
            maxLength={140}
            placeholder="Contoh: Klinik Hewan Sehat / drh. Sinta"
            value={clinicOrVetNote}
            onChange={(e) => setClinicOrVetNote(e.target.value)}
          />
        </Field>

        {/* Foto Buku Vaksin Kertas (Opsional) */}
        <div className="space-y-2.5 rounded-xl border border-line bg-paper/45 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Syringe className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-ink">
                  Foto Halaman Buku Vaksin Kertas (opsional)
                </p>
                <p className="text-[11px] text-ink-soft">
                  Simpan foto stiker vaksin/tanda tangan dokter sebagai arsip pribadi (JPG/PNG/WebP ≤
                  5 MB).
                </p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleBookPhotoChange}
            />
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={uploadPhotoMutation.isPending}
                loadingText="Mengunggah…"
                iconLeft={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {bookPhotoUrl ? 'Ganti Foto' : 'Unggah Foto'}
              </Button>
              {bookPhotoUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  aria-label="Hapus foto buku vaksin"
                  onClick={() => setBookPhotoUrl(null)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>

          {uploadPhotoMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-forest-700">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Sedang mengunggah foto buku vaksin…</span>
            </div>
          )}

          {resolvedBookPhoto && (
            <div className="overflow-hidden rounded-lg border border-line bg-white p-1.5">
              <img
                src={resolvedBookPhoto}
                alt="Pratinjau foto buku vaksin kertas"
                className="max-h-44 w-full rounded-md object-contain"
              />
            </div>
          )}
        </div>

        <Field label="Catatan tambahan (opsional)" htmlFor="self-vax-notes">
          <Textarea
            id="self-vax-notes"
            rows={3}
            maxLength={350}
            placeholder="Contoh: Tidak ada reaksi demam pasca vaksin, berat saat vaksin 4,1 kg"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Drawer>
  );
}
