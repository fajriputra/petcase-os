'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { CustomerListPayload } from '@/components/customers/customers.types';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PET_CREATE_INITIAL, PET_GENDER_OPTIONS } from './patients.constants';
import { createPetSchema, type CreatePetValues } from './patients.schemas';
import type { PetDetailPayload } from './patients.types';

export function PetCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/patients`;
  const form = useZodForm(createPetSchema, PET_CREATE_INITIAL);

  const customersQuery = useQuery({
    queryKey: ['customers', orgId, 'options'],
    queryFn: async () =>
      (
        await apiRequest<CustomerListPayload>('/customers?is_active=true&limit=100', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const speciesQuery = useQuery({
    queryKey: ['catalogs', 'species', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ id: string; code: string; name: string }[]>('/catalogs/species', {
          organizationId: orgId,
        })
      ).data,
  });

  const breedsQuery = useQuery({
    queryKey: ['catalogs', 'breeds', orgId, form.values.species_id],
    enabled: Boolean(form.values.species_id),
    queryFn: async () =>
      (
        await apiRequest<{ id: string; name: string }[]>(
          `/catalogs/species/${form.values.species_id}/breeds`,
          { organizationId: orgId },
        )
      ).data,
  });

  const mutation = useMutation({
    mutationFn: (values: CreatePetValues) =>
      apiRequest<PetDetailPayload>('/pets', {
        method: 'POST',
        organizationId: orgId,
        body: {
          primary_customer_id: values.primary_customer_id,
          species_id: values.species_id,
          breed_id: values.breed_id || undefined,
          name: values.name.trim(),
          gender: values.gender,
          is_neutered: values.is_neutered,
          birth_date: values.birth_date || undefined,
          microchip_no: values.microchip_no?.trim() || undefined,
          color: values.color?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Pasien hewan baru berhasil didaftarkan.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mendaftarkan pasien hewan.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar pasien hewan"
      title="Data pasien hewan baru"
      description="Pasien akan langsung ditautkan ke pemilik utamanya."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <Field
          label="Pemilik utama"
          htmlFor="pet-owner"
          required
          error={form.errors.primary_customer_id}
        >
          <Select
            placeholder="Pilih pemilik..."
            id="pet-owner"
            invalid={Boolean(form.errors.primary_customer_id)}
            value={form.values.primary_customer_id}
            onChange={(e) => form.setValue('primary_customer_id', e.target.value)}
          >
            <option value="">Pilih pemilik...</option>
            {(customersQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name} ({c.code})
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Nama hewan" htmlFor="pet-name" required error={form.errors.name}>
          <Input
            id="pet-name"
            placeholder="Contoh: Mochi"
            invalid={Boolean(form.errors.name)}
            value={form.values.name}
            onChange={(e) => form.setValue('name', e.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Spesies" htmlFor="pet-species" required error={form.errors.species_id}>
            <Select
              id="pet-species"
              placeholder="Pilih spesies…"
              invalid={Boolean(form.errors.species_id)}
              value={form.values.species_id}
              onChange={(e) => {
                form.setValue('species_id', e.target.value);
                form.setValue('breed_id', '');
              }}
            >
              <option value="">Pilih spesies...</option>
              {(speciesQuery.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Ras (opsional)" htmlFor="pet-breed">
            <Select
              placeholder="Pilih ras..."
              id="pet-breed"
              disabled={!form.values.species_id}
              value={form.values.breed_id ?? ''}
              onChange={(e) => form.setValue('breed_id', e.target.value)}
            >
              <option value="">Pilih ras...</option>
              {(breedsQuery.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis kelamin" htmlFor="pet-gender">
            <Select
              placeholder="Pilih jenis kelamin…"
              id="pet-gender"
              value={form.values.gender}
              onChange={(e) => form.setValue('gender', e.target.value as CreatePetValues['gender'])}
              options={PET_GENDER_OPTIONS}
            />
          </Field>

          <Field label="Tanggal lahir (perkiraan)" htmlFor="pet-birth">
            <Input
              id="pet-birth"
              type="date"
              value={form.values.birth_date ?? ''}
              onChange={(e) => form.setValue('birth_date', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nomor microchip" htmlFor="pet-chip">
            <Input
              id="pet-chip"
              placeholder="Opsional"
              value={form.values.microchip_no ?? ''}
              onChange={(e) => form.setValue('microchip_no', e.target.value)}
            />
          </Field>
          <Field label="Warna / ciri bulu" htmlFor="pet-color">
            <Input
              id="pet-color"
              placeholder="Contoh: Putih Oranye"
              value={form.values.color ?? ''}
              onChange={(e) => form.setValue('color', e.target.value)}
            />
          </Field>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={Boolean(form.values.is_neutered)}
            onChange={(e) => form.setValue('is_neutered', e.target.checked)}
            className="h-4 w-4 rounded border-line text-forest-700"
          />
          Sudah steril / kebiri
        </label>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan pasien"
          loading={mutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
