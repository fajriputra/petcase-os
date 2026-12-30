'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import type { PetDetailPayload } from '@/components/patients/patients.types';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { ENCOUNTER_CREATE_INITIAL } from './clinical.constants';
import { createEncounterSchema, type CreateEncounterValues } from './clinical.schemas';
import type { EncounterDetailPayload } from './clinical.types';
import { applyApiError } from './clinical.utils';

export function EncounterCreateForm({
  orgId,
  orgSlug,
  branchId,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPetId = searchParams.get('pet_id') ?? '';
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/clinical/encounters`;
  const form = useZodForm(createEncounterSchema, {
    ...ENCOUNTER_CREATE_INITIAL,
    pet_id: initialPetId,
  });
  const setFormValue = form.setValue;

  useEffect(() => {
    if (initialPetId) {
      setFormValue('pet_id', initialPetId);
    }
  }, [initialPetId, setFormValue]);

  const petCombo = usePetCombobox(orgId);

  const preselectedPetQuery = useQuery({
    queryKey: ['pets', orgId, 'detail', initialPetId],
    enabled: Boolean(initialPetId),
    queryFn: async () =>
      (await apiRequest<PetDetailPayload>(`/pets/${initialPetId}`, { organizationId: orgId })).data,
  });

  const mergedPetOptions = useMemo(() => {
    const base = petCombo.selectProps.options;
    const pre = preselectedPetQuery.data;
    if (!pre || base.some((o) => o.value === pre.id)) return base;
    return [
      {
        value: pre.id,
        label: `${pre.name} — ${pre.primary_owner?.customer_name ?? pre.species_name ?? 'Hewan'}`,
      },
      ...base,
    ];
  }, [petCombo.selectProps.options, preselectedPetQuery.data]);

  const mutation = useMutation({
    mutationFn: (values: CreateEncounterValues) =>
      apiRequest<EncounterDetailPayload>('/encounters', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          chief_complaint: values.chief_complaint?.trim() || undefined,
        },
      }),
    onSuccess: (res) => {
      toast.success('Kunjungan klinis baru dibuka.');
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId] });
      router.push(`/org/${orgSlug}/clinical/encounters/${res.data.id}`);
    },
    onError: (err) => {
      toast.error(
        applyApiError(
          err,
          form.setFieldError,
          ['pet_id', 'chief_complaint'],
          'Gagal membuka kunjungan klinis.',
        ),
      );
    },
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar kunjungan klinis"
      title="Mulai kunjungan klinis baru"
      description="Catatan pemeriksaan dimulai sebagai draf dan dapat disunting sebelum difinalisasi."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <Field label="Pasien hewan" htmlFor="pet_id" required error={form.errors.pet_id}>
          <Select
            placeholder="Pilih pasien hewan…"
            id="pet_id"
            invalid={Boolean(form.errors.pet_id)}
            value={form.values.pet_id}
            {...petCombo.selectProps}
            options={mergedPetOptions}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <Field label="Keluhan utama" htmlFor="chief_complaint" error={form.errors.chief_complaint}>
          <Input
            id="chief_complaint"
            placeholder="Contoh: Muntah 3 kali sejak pagi, lemas"
            value={form.values.chief_complaint ?? ''}
            onChange={(e) => form.setValue('chief_complaint', e.target.value)}
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Buka catatan pemeriksaan"
          loading={mutation.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
