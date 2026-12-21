'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Field, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { EMERGENCY_ACUITY_OPTIONS } from './hospital.constants';
import { createEmergencySchema } from './hospital.schemas';

export function EmergencyCreateForm({
  orgId,
  orgSlug,
  branchId,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/hospital`;

  const petsQuery = useQuery({
    queryKey: ['pets-lite', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ items: Array<{ id: string; name: string }> }>('/pets?limit=100', {
          organizationId: orgId,
        })
      ).data.items ?? [],
  });

  const form = useZodForm(createEmergencySchema, {
    pet_id: '',
    chief_complaint: '',
    acuity_level: 'SERIOUS',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/emergency-cases', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      toast.success('Kasus gawat darurat berhasil dicatat.');
      await qc.invalidateQueries({ queryKey: ['emergency-cases', orgId, branchId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat kasus IGD.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke rawat inap & IGD"
      title="Catat kasus gawat darurat"
      description="Rekam keluhan darurat pasien untuk prioritas penanganan cepat."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        <Field label="Pasien hewan" error={form.errors.pet_id} required>
          <Select
            value={form.values.pet_id}
            hasError={Boolean(form.errors.pet_id)}
            placeholder="Pilih pasien"
            options={(petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>
        <Field label="Tingkat prioritas triase" error={form.errors.acuity_level} required>
          <Select
            placeholder="Pilih tingkat prioritas triase…"
            value={form.values.acuity_level}
            options={EMERGENCY_ACUITY_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'acuity_level',
                e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
              )
            }
          />
        </Field>
        <Field label="Keluhan darurat" error={form.errors.chief_complaint} required>
          <Textarea
            placeholder="Tulis keluhan darurat…"
            rows={3}
            value={form.values.chief_complaint}
            hasError={Boolean(form.errors.chief_complaint)}
            onChange={(e) => form.setValue('chief_complaint', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan kasus IGD"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
