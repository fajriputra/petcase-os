'use client';

import { Camera, Loader2, PawPrint, Save, Trash2 } from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import {
  CodeInput,
  DecimalUnitInput,
  Field,
  Input,
  Select,
  Textarea,
} from '@/components/ui/field';
import {
  useCreatePersonalPet,
  usePublicSpeciesOptions,
  useUpdatePersonalPet,
  useUploadPersonalPetPhoto,
} from '@/hooks/use-portal-personal-pets';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import {
  ALLOWED_PET_PHOTO_MIME_TYPES,
  DEFAULT_PERSONAL_PET_SPECIES,
  MAX_PET_PHOTO_BYTES,
  PORTAL_PET_GENDER_OPTIONS,
  PORTAL_PET_NEUTERED_OPTIONS,
} from '@/lib/portal-pets.constants';
import type {
  PortalPersonalPet,
  PortalPersonalPetPayload,
  PortalPetGender,
  PortalUnifiedPetItem,
} from '@/lib/portal-pets.types';
import { getTodayDateInputValue, inferSpeciesCode } from '@/lib/portal-pets.utils';
import { toast } from '@/stores/toast.store';

export interface PortalPersonalPetDrawerProps {
  open: boolean;
  onClose: () => void;
  editingPet?: PortalPersonalPet | PortalUnifiedPetItem | null;
  onSaved?: (pet: PortalPersonalPet) => void;
}

function resolveEditablePersonalPetId(
  pet: PortalPersonalPet | PortalUnifiedPetItem | null | undefined,
): string | null {
  if (!pet) return null;
  if ('user_pet_id' in pet) {
    return pet.user_pet_id ?? null;
  }
  return pet.id;
}

function toDateInputString(raw: string | null | undefined): string {
  if (!raw) return '';
  const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : '';
}

function toNeuteredSelectValue(val: boolean | null | undefined): string {
  if (val === true) return 'yes';
  if (val === false) return 'no';
  return 'unknown';
}

function fromNeuteredSelectValue(val: string): boolean | null {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return null;
}

export function PortalPersonalPetDrawer({
  open,
  onClose,
  editingPet = null,
  onSaved,
}: PortalPersonalPetDrawerProps) {
  const editingPetId = resolveEditablePersonalPetId(editingPet);
  const isEditMode = Boolean(editingPetId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [speciesLabel, setSpeciesLabel] = useState('Kucing');
  const [breedName, setBreedName] = useState('');
  const [gender, setGender] = useState<PortalPetGender>('UNKNOWN');
  const [neuteredChoice, setNeuteredChoice] = useState('unknown');
  const [birthDate, setBirthDate] = useState('');
  const [color, setColor] = useState('');
  const [microchipNo, setMicrochipNo] = useState('');
  const [initialWeightKg, setInitialWeightKg] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [allergiesNote, setAllergiesNote] = useState('');
  const [temperamentNote, setTemperamentNote] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const speciesQuery = usePublicSpeciesOptions(open);
  const uploadPhotoMutation = useUploadPersonalPetPhoto();
  const createMutation = useCreatePersonalPet();
  const updateMutation = useUpdatePersonalPet();

  const mergedSpeciesCatalog = useMemo(() => {
    const apiList = speciesQuery.data ?? [];
    if (apiList.length > 0) {
      return apiList.map((s) => ({
        code: s.code,
        name: s.name,
        breeds: s.breeds ?? [],
      }));
    }
    return DEFAULT_PERSONAL_PET_SPECIES.map((s) => ({
      code: s.code,
      name: s.name,
      breeds: [...s.breeds],
    }));
  }, [speciesQuery.data]);

  const speciesOptions = useMemo(() => {
    const base = mergedSpeciesCatalog.map((s) => ({ value: s.name, label: s.name }));
    const current = speciesLabel.trim();
    if (current && !base.some((o) => o.value.toLowerCase() === current.toLowerCase())) {
      return [{ value: current, label: current }, ...base];
    }
    return base;
  }, [mergedSpeciesCatalog, speciesLabel]);

  const suggestedBreeds = useMemo(() => {
    const clean = speciesLabel.trim().toLowerCase();
    const matched = mergedSpeciesCatalog.find((s) => s.name.toLowerCase() === clean);
    return matched?.breeds.slice(0, 8) ?? [];
  }, [mergedSpeciesCatalog, speciesLabel]);

  useEffect(() => {
    if (!open) return;
    setNameError(null);
    if (editingPet) {
      const resolvedSpecies =
        ('species_label' in editingPet && editingPet.species_label) ||
        ('species_name' in editingPet && editingPet.species_name) ||
        'Kucing';
      const resolvedGender = (editingPet.gender ?? 'UNKNOWN').toString().toUpperCase();
      setName(editingPet.name ?? '');
      setSpeciesLabel(resolvedSpecies);
      setBreedName(editingPet.breed_name ?? '');
      setGender(
        resolvedGender === 'MALE' || resolvedGender === 'FEMALE' ? resolvedGender : 'UNKNOWN',
      );
      setNeuteredChoice(toNeuteredSelectValue(editingPet.is_neutered));
      setBirthDate(toDateInputString(editingPet.birth_date));
      setColor(editingPet.color ?? '');
      setMicrochipNo(editingPet.microchip_no ?? '');
      setInitialWeightKg('');
      setPhotoUrl(editingPet.photo_url ?? null);
      setAllergiesNote(editingPet.allergies_note ?? '');
      setTemperamentNote(editingPet.temperament_note ?? '');
      return;
    }

    setName('');
    setSpeciesLabel('Kucing');
    setBreedName('');
    setGender('UNKNOWN');
    setNeuteredChoice('unknown');
    setBirthDate('');
    setColor('');
    setMicrochipNo('');
    setInitialWeightKg('');
    setPhotoUrl(null);
    setAllergiesNote('');
    setTemperamentNote('');
  }, [open, editingPet]);

  const isBusy =
    createMutation.isPending || updateMutation.isPending || uploadPhotoMutation.isPending;

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_PET_PHOTO_MIME_TYPES.has(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_PET_PHOTO_BYTES) {
      toast.error('Ukuran foto maksimal 5 MB.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await uploadPhotoMutation.mutateAsync(dataUrl);
      setPhotoUrl(uploaded.url);
      toast.success('Foto anabul berhasil diunggah.');
    } catch {
      // Galat sudah ditangani oleh mutation toast
    }
  }

  function handleSubmit() {
    if (isBusy) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 1) {
      setNameError('Nama anabul wajib diisi.');
      return;
    }
    setNameError(null);

    const cleanSpeciesLabel = speciesLabel.trim() || 'Lainnya';
    const speciesCode = inferSpeciesCode(cleanSpeciesLabel, mergedSpeciesCatalog);
    const parsedWeight = initialWeightKg.trim() ? Number(initialWeightKg.trim()) : null;

    const payload: PortalPersonalPetPayload = {
      name: trimmedName,
      species_code: speciesCode,
      species_label: cleanSpeciesLabel,
      breed_name: breedName.trim() || null,
      gender,
      is_neutered: fromNeuteredSelectValue(neuteredChoice),
      birth_date: birthDate.trim() || null,
      color: color.trim() || null,
      microchip_no: microchipNo.trim() || null,
      photo_url: photoUrl,
      allergies_note: allergiesNote.trim() || null,
      temperament_note: temperamentNote.trim() || null,
      ...(!isEditMode && parsedWeight !== null && Number.isFinite(parsedWeight) && parsedWeight > 0
        ? { initial_weight_kg: parsedWeight }
        : {}),
    };

    if (isEditMode && editingPetId) {
      updateMutation.mutate(
        { id: editingPetId, payload },
        {
          onSuccess: (saved) => {
            onSaved?.(saved);
            onClose();
          },
        },
      );
      return;
    }

    createMutation.mutate(payload, {
      onSuccess: (saved) => {
        onSaved?.(saved);
        onClose();
      },
    });
  }

  const resolvedPhotoPreview = resolveApiMediaUrl(photoUrl);

  return (
    <Drawer
      open={open}
      onClose={() => !isBusy && onClose()}
      size="lg"
      title={isEditMode ? 'Ubah Profil Anabul Pribadi' : 'Tambah Profil Anabul Baru'}
      description="Profil pribadi dapat dipakai untuk mencatat berat & vaksin mandiri, booking cepat, serta check-in QR di klinik mana pun."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={isBusy} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={createMutation.isPending || updateMutation.isPending}
            disabled={uploadPhotoMutation.isPending}
            loadingText={isEditMode ? 'Menyimpan…' : 'Menambahkan…'}
            iconLeft={<Save className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmit}
          >
            {isEditMode ? 'Simpan Perubahan' : 'Simpan Profil Anabul'}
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
        className="space-y-5"
      >
        {/* Foto Profil Anabul */}
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-paper/45 p-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white shadow-2xs">
            {resolvedPhotoPreview ? (
              <img
                src={resolvedPhotoPreview}
                alt={name.trim() || 'Foto anabul'}
                className="h-full w-full object-cover"
              />
            ) : (
              <PawPrint className="h-8 w-8 text-forest-700/50" aria-hidden="true" />
            )}
            {uploadPhotoMutation.isPending && (
              <div className="absolute inset-0 flex items-center justify-center bg-ink/45 text-white">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-sm font-semibold text-ink">Foto Profil Anabul (opsional)</p>
              <p className="text-xs text-ink-soft">
                Format JPG, PNG, atau WebP maksimal 5 MB. Membantu resepsionis &amp; dokter mengenali
                anabul saat kunjungan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoChange}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={uploadPhotoMutation.isPending}
                loadingText="Mengunggah…"
                iconLeft={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {photoUrl ? 'Ganti Foto' : 'Unggah Foto'}
              </Button>
              {photoUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />}
                  onClick={() => setPhotoUrl(null)}
                >
                  Hapus Foto
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Identitas Dasar */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama anabul" htmlFor="pp-name" required error={nameError ?? undefined}>
            <Input
              id="pp-name"
              placeholder="Contoh: Mochi"
              maxLength={80}
              invalid={Boolean(nameError)}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
            />
          </Field>

          <Field label="Jenis hewan (spesies)" htmlFor="pp-species" required>
            <Combobox
              id="pp-species"
              placeholder="Pilih spesies anabul…"
              searchPlaceholder="Cari spesies (Kucing, Anjing, Kelinci…)"
              value={speciesLabel}
              options={speciesOptions}
              onValueChange={(next) => setSpeciesLabel(next)}
            />
          </Field>
        </div>

        {/* Ras & Quick Chips */}
        <div className="space-y-2">
          <Field label="Ras / Breed (opsional)" htmlFor="pp-breed">
            <Input
              id="pp-breed"
              maxLength={80}
              placeholder="Contoh: Domestik, Persia, Pomeranian, Mix"
              value={breedName}
              onChange={(e) => setBreedName(e.target.value)}
            />
          </Field>
          {suggestedBreeds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suggestedBreeds.map((breed) => (
                <button
                  key={breed}
                  type="button"
                  onClick={() => setBreedName(breed)}
                  className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink-soft transition-colors hover:border-forest-500 hover:bg-forest-50 hover:text-forest-800"
                >
                  {breed}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Gender, Steril, Tanggal Lahir */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Jenis kelamin" htmlFor="pp-gender">
            <Select
              id="pp-gender"
              value={gender}
              options={PORTAL_PET_GENDER_OPTIONS}
              onChange={(e) => setGender(e.target.value as PortalPetGender)}
            />
          </Field>

          <Field label="Status steril / kebiri" htmlFor="pp-neutered">
            <Select
              id="pp-neutered"
              value={neuteredChoice}
              options={PORTAL_PET_NEUTERED_OPTIONS}
              onChange={(e) => setNeuteredChoice(e.target.value)}
            />
          </Field>

          <Field label="Tanggal lahir (opsional)" htmlFor="pp-birthdate">
            <Input
              id="pp-birthdate"
              type="date"
              max={getTodayDateInputValue()}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </Field>
        </div>

        {/* Warna, Microchip, Berat Awal */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Warna / ciri bulu (opsional)" htmlFor="pp-color">
            <Input
              id="pp-color"
              maxLength={60}
              placeholder="Contoh: Oranye putih belang"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </Field>

          <Field
            label="Nomor microchip (opsional)"
            htmlFor="pp-microchip"
            hint="Memudahkan pencocokan otomatis dengan data klinik."
          >
            <CodeInput
              id="pp-microchip"
              mode="microchip"
              placeholder="Contoh: 900118001234567"
              value={microchipNo}
              onValueChange={setMicrochipNo}
            />
          </Field>

          {!isEditMode && (
            <Field
              label="Berat badan awal (opsional)"
              htmlFor="pp-weight"
              hint="Disimpan sebagai catatan berat mandiri pertama."
            >
              <DecimalUnitInput
                id="pp-weight"
                unit="kg"
                min={0.05}
                max={250}
                maxDecimals={2}
                placeholder="Contoh: 4.2"
                value={initialWeightKg}
                onValueChange={setInitialWeightKg}
              />
            </Field>
          )}
        </div>

        {/* Catatan Alergi & Temperamen */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Catatan alergi pribadi (opsional)"
            htmlFor="pp-allergies"
            hint="Mis. alergi protein ayam, sensitif antibiotik tertentu."
          >
            <Textarea
              id="pp-allergies"
              rows={3}
              maxLength={400}
              placeholder="Tulis alergi makanan, obat, atau produk perawatan yang diketahui…"
              value={allergiesNote}
              onChange={(e) => setAllergiesNote(e.target.value)}
            />
          </Field>

          <Field
            label="Catatan temperamen & penanganan (opsional)"
            htmlFor="pp-temperament"
            hint="Membantu dokter & groomer menangani anabul dengan nyaman."
          >
            <Textarea
              id="pp-temperament"
              rows={3}
              maxLength={400}
              placeholder="Contoh: Ramah, agak takut suara blower, butuh kandang tenang…"
              value={temperamentNote}
              onChange={(e) => setTemperamentNote(e.target.value)}
            />
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
