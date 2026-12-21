'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { PetListPayload } from '@/components/patients/patients.types';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { ENCOUNTER_CREATE_INITIAL } from './clinical.constants';
import { createEncounterSchema, type CreateEncounterValues } from './clinical.schemas';
import type { EncounterDetailPayload } from './clinical.types';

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
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/clinical/encounters`;
  const form = useZodForm(createEncounterSchema, ENCOUNTER_CREATE_INITIAL);

  const petsQuery = useQuery({
    queryKey: ['pets', orgId, 'clinical-options'],
    queryFn: async () =>
      (await apiRequest<PetListPayload>('/pets?limit=100', { organizationId: orgId })).data.items,
  });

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
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuka kunjungan klinis.')),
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
        <Field label="Pasien hewan" htmlFor="enc-pet" required error={form.errors.pet_id}>
          <Select
            placeholder="Pilih pasien hewan..."
            id="enc-pet"
            invalid={Boolean(form.errors.pet_id)}
            value={form.values.pet_id}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          >
            <option value="">Pilih pasien hewan...</option>
            {(petsQuery.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} â€” {p.primary_owner?.customer_name ?? p.species_name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Keluhan utama" htmlFor="enc-cc" error={form.errors.chief_complaint}>
          <Input
            id="enc-cc"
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
