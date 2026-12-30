'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { CodeInput, DecimalUnitInput, Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { useCustomerCombobox } from '@/hooks/use-entity-comboboxes';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PET_CREATE_INITIAL, PET_GENDER_OPTIONS } from './patients.constants';
import { createPetSchema, type CreatePetValues } from './patients.schemas';
import type { PetDetailPayload } from './patients.types';

const CREATE_PET_FIELDS = [
  'primary_customer_id',
  'species_id',
  'breed_id',
  'name',
  'gender',
  'is_neutered',
  'birth_date',
  'microchip_no',
  'color',
  'initial_weight_kg',
] as const;

export function PetCreateForm({
  orgId,
  orgSlug,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/patients`;
  const form = useZodForm(createPetSchema, PET_CREATE_INITIAL);

  const customerCombo = useCustomerCombobox(orgId, { activeOnly: true });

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
          initial_weight_kg: values.initial_weight_kg?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Pasien hewan baru berhasil didaftarkan.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details.length > 0) {
        for (const detail of err.details) {
          if (
            detail.field &&
            detail.message &&
            (CREATE_PET_FIELDS as readonly string[]).includes(detail.field)
          ) {
            form.setFieldError(detail.field as keyof CreatePetValues, detail.message);
          }
        }
      }
      toast.error(describeApiError(err, 'Gagal mendaftarkan pasien hewan.'));
    },
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
    >
        <Field
          label="Pemilik utama"
          htmlFor="primary_customer_id"
          required
          error={form.errors.primary_customer_id}
        >
          <Select
            placeholder="Pilih pemilik…"
            id="primary_customer_id"
            invalid={Boolean(form.errors.primary_customer_id)}
            value={form.values.primary_customer_id}
            {...customerCombo.selectProps}
            onChange={(e) => form.setValue('primary_customer_id', e.target.value)}
          />
        </Field>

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
              <option value="">Pilih spesies...</option>
              {(speciesQuery.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Ras (opsional)" htmlFor="breed_id">
            <Select
              placeholder="Pilih ras..."
              id="breed_id"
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
          <Field label="Jenis kelamin" htmlFor="gender">
            <Select
              placeholder="Pilih jenis kelamin…"
              id="gender"
              value={form.values.gender}
              onChange={(e) => form.setValue('gender', e.target.value as CreatePetValues['gender'])}
              options={PET_GENDER_OPTIONS}
            />
          </Field>

          <Field label="Tanggal lahir (perkiraan)" htmlFor="birth_date">
            <Input
              id="birth_date"
              type="date"
              value={form.values.birth_date ?? ''}
              onChange={(e) => form.setValue('birth_date', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Berat badan awal (kg)"
            htmlFor="initial_weight_kg"
            hint="Otomatis masuk ke riwayat berat badan & kolom tabel"
            error={form.errors.initial_weight_kg}
          >
            <DecimalUnitInput
              id="initial_weight_kg"
              unit="kg"
              maxDecimals={2}
              placeholder="Contoh: 4.50"
              invalid={Boolean(form.errors.initial_weight_kg)}
              value={form.values.initial_weight_kg ?? ''}
              onValueChange={(v) => form.setValue('initial_weight_kg', v)}
              onBlur={() => form.blur('initial_weight_kg')}
            />
          </Field>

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
          checked={Boolean(form.values.is_neutered)}
          onChange={(e) => form.setValue('is_neutered', e.target.checked)}
        />

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Simpan pasien"
            loading={mutation.isPending}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar pasien hewan"
      title="Data pasien hewan baru"
      description="Pasien akan langsung ditautkan ke pemilik utamanya."
    >
      {formBody}
    </FormPageLayout>
  );
}
