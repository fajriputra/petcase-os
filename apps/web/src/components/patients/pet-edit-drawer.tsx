'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, Field, Input, Select } from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PET_GENDER_OPTIONS } from './patients.constants';
import { updatePetSchema, type UpdatePetValues } from './patients.schemas';
import type { PetDetailPayload, PetSummaryItem } from './patients.types';

const UPDATE_PET_FIELDS = [
  'name',
  'species_id',
  'breed_id',
  'gender',
  'is_neutered',
  'birth_date',
  'microchip_no',
  'color',
] as const;

interface PetEditDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  pet: PetSummaryItem | PetDetailPayload | null;
}

export function PetEditDrawer({ open, onClose, orgId, pet }: PetEditDrawerProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(updatePetSchema, {
    species_id: pet?.species_id ?? '',
    breed_id: pet?.breed_id ?? '',
    name: pet?.name ?? '',
    gender: (pet?.gender as UpdatePetValues['gender']) ?? 'UNKNOWN',
    is_neutered: Boolean(pet?.is_neutered),
    birth_date: pet?.birth_date ?? '',
    microchip_no: pet?.microchip_no ?? '',
    color: pet?.color ?? '',
  });
  const resetForm = form.reset;

  useEffect(() => {
    if (!open || !pet) return;
    resetForm({
      species_id: pet.species_id ?? '',
      breed_id: pet.breed_id ?? '',
      name: pet.name ?? '',
      gender:
        pet.gender === 'MALE' || pet.gender === 'FEMALE' || pet.gender === 'UNKNOWN'
          ? pet.gender
          : 'UNKNOWN',
      is_neutered: Boolean(pet.is_neutered),
      birth_date: pet.birth_date ? pet.birth_date.slice(0, 10) : '',
      microchip_no: pet.microchip_no ?? '',
      color: pet.color ?? '',
    });
  }, [open, pet, resetForm]);

  const speciesQuery = useQuery({
    queryKey: ['catalogs', 'species', orgId],
    enabled: open,
    queryFn: async () =>
      (
        await apiRequest<{ id: string; code: string; name: string }[]>('/catalogs/species', {
          organizationId: orgId,
        })
      ).data,
  });

  const breedsQuery = useQuery({
    queryKey: ['catalogs', 'breeds', orgId, form.values.species_id],
    enabled: open && Boolean(form.values.species_id),
    queryFn: async () =>
      (
        await apiRequest<{ id: string; name: string }[]>(
          `/catalogs/species/${form.values.species_id}/breeds`,
          { organizationId: orgId },
        )
      ).data,
  });

  const mutation = useMutation({
    mutationFn: (values: UpdatePetValues) => {
      if (!pet) throw new Error('Pasien tidak dipilih.');
      return apiRequest<PetDetailPayload>(`/pets/${pet.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          name: values.name.trim(),
          species_id: values.species_id,
          breed_id: values.breed_id || null,
          gender: values.gender,
          is_neutered: Boolean(values.is_neutered),
          birth_date: values.birth_date || null,
          microchip_no: values.microchip_no?.trim() || null,
          color: values.color?.trim() || null,
        },
      });
    },
    onSuccess: () => {
      toast.success('Data pasien hewan berhasil diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details.length > 0) {
        for (const detail of err.details) {
          if (
            detail.field &&
            detail.message &&
            (UPDATE_PET_FIELDS as readonly string[]).includes(detail.field)
          ) {
            form.setFieldError(detail.field as keyof UpdatePetValues, detail.message);
          }
        }
      }
      toast.error(describeApiError(err, 'Gagal memperbarui data pasien hewan.'));
    },
  });

  return (
    <Drawer
      open={open && Boolean(pet)}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Ubah data pasien hewan"
      description={
        pet
          ? `Perbarui identitas klinis ${pet.name}. Perubahan langsung tersinkron ke seluruh modul.`
          : undefined
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={mutation.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="pet-edit-form" loading={mutation.isPending}>
            Simpan perubahan
          </Button>
        </>
      }
    >
      <form
        id="pet-edit-form"
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <Field label="Nama hewan" htmlFor="name" required error={form.errors.name}>
          <Input
            id="name"
            placeholder="Contoh: Mochi"
            invalid={Boolean(form.errors.name)}
            value={form.values.name}
            onChange={(e) => form.setValue('name', e.target.value)}
            onBlur={() => form.blur('name')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Spesies" htmlFor="species_id" required error={form.errors.species_id}>
            <Select
              id="species_id"
              placeholder="Pilih spesies…"
              invalid={Boolean(form.errors.species_id)}
              value={form.values.species_id}
              onChange={(e) => {
                form.setValue('species_id', e.target.value);
                form.setValue('breed_id', '');
              }}
            >
              <option value="">Pilih spesies…</option>
              {(speciesQuery.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Ras (opsional)" htmlFor="breed_id" error={form.errors.breed_id}>
            <Select
              id="breed_id"
              placeholder="Pilih ras…"
              disabled={!form.values.species_id}
              value={form.values.breed_id ?? ''}
              onChange={(e) => form.setValue('breed_id', e.target.value)}
            >
              <option value="">Tidak ditentukan</option>
              {(breedsQuery.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis kelamin" htmlFor="gender" error={form.errors.gender}>
            <Select
              id="gender"
              placeholder="Pilih jenis kelamin…"
              value={form.values.gender}
              onChange={(e) =>
                form.setValue('gender', e.target.value as UpdatePetValues['gender'])
              }
              options={PET_GENDER_OPTIONS}
            />
          </Field>

          <Field label="Tanggal lahir (perkiraan)" htmlFor="birth_date" error={form.errors.birth_date}>
            <Input
              id="birth_date"
              type="date"
              value={form.values.birth_date ?? ''}
              onChange={(e) => form.setValue('birth_date', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nomor microchip" htmlFor="microchip_no" error={form.errors.microchip_no}>
            <CodeInput
              id="microchip_no"
              mode="microchip"
              placeholder="Opsional"
              invalid={Boolean(form.errors.microchip_no)}
              value={form.values.microchip_no ?? ''}
              onValueChange={(v) => form.setValue('microchip_no', v)}
            />
          </Field>

          <Field label="Warna / ciri bulu" htmlFor="color" error={form.errors.color}>
            <Input
              id="color"
              placeholder="Contoh: Putih Oranye"
              invalid={Boolean(form.errors.color)}
              value={form.values.color ?? ''}
              onChange={(e) => form.setValue('color', e.target.value)}
            />
          </Field>
        </div>

        <CheckboxField
          name="is_neutered"
          label="Sudah steril / kebiri"
          description="Centang bila pasien sudah menjalani prosedur sterilisasi / kastrasi."
          checked={Boolean(form.values.is_neutered)}
          onChange={(e) => form.setValue('is_neutered', e.target.checked)}
        />
      </form>
    </Drawer>
  );
}
