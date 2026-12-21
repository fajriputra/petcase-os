'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { PetListPayload } from '@/components/patients/patients.types';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { LAB_ORDER_CREATE_INITIAL, LAB_PRIORITY_OPTIONS } from './laboratory.constants';
import { createLabOrderSchema, type CreateLabOrderValues } from './laboratory.schemas';
import type { LabOrderItem, LabOrderPriority } from './laboratory.types';

export function LabOrderCreateForm({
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
  const backHref = `/org/${orgSlug}/laboratory`;
  const form = useZodForm(createLabOrderSchema, LAB_ORDER_CREATE_INITIAL);

  const petsQuery = useQuery({
    queryKey: ['pets', orgId, 'lab-options'],
    queryFn: async () =>
      (await apiRequest<PetListPayload>('/pets?limit=100', { organizationId: orgId })).data.items,
  });

  const mutation = useMutation({
    mutationFn: (values: CreateLabOrderValues) =>
      apiRequest<LabOrderItem>('/laboratory/orders', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          panel_name: values.panel_name,
          priority: values.priority,
          clinical_notes: values.clinical_notes || undefined,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Order laboratorium ${res.data.order_number} berhasil dibuat.`);
      void queryClient.invalidateQueries({ queryKey: ['tenant', orgId] });
      router.push(`/org/${orgSlug}/laboratory/${res.data.id}`);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuat order laboratorium.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke laboratorium"
      title="Order Pemeriksaan Laboratorium Baru"
      description="Daftarkan permintaan panel laboratorium untuk pasien hewan cabang ini."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pasien hewan" htmlFor="lab-pet" required error={form.errors.pet_id}>
            <Select
              id="lab-pet"
              placeholder="Pilih pasien hewan…"
              invalid={Boolean(form.errors.pet_id)}
              value={form.values.pet_id}
              options={(petsQuery.data ?? []).map((p) => ({
                value: p.id,
                label: `${p.name} (${p.species_name || 'Hewan'})`,
              }))}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>
          <Field label="Prioritas" htmlFor="lab-prio" required>
            <Select
              id="lab-prio"
              placeholder="Pilih prioritas…"
              value={form.values.priority}
              options={LAB_PRIORITY_OPTIONS}
              onChange={(e) => form.setValue('priority', e.target.value as LabOrderPriority)}
            />
          </Field>
        </div>

        <Field
          label="Nama panel pemeriksaan"
          htmlFor="lab-panel"
          required
          error={form.errors.panel_name}
        >
          <Input
            id="lab-panel"
            placeholder="Contoh: Hematologi Lengkap (CBC), Kimia Darah Ginjal & Hati, Urinalisis"
            invalid={Boolean(form.errors.panel_name)}
            value={form.values.panel_name}
            onChange={(e) => form.setValue('panel_name', e.target.value)}
          />
        </Field>

        <Field label="Catatan klinis / indikasi (opsional)" htmlFor="lab-notes">
          <Textarea
            id="lab-notes"
            rows={3}
            placeholder="Tuliskan indikasi klinis atau instruksi khusus pengambilan sampel…"
            value={form.values.clinical_notes}
            onChange={(e) => form.setValue('clinical_notes', e.target.value)}
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Buat Order Lab"
          loading={mutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
