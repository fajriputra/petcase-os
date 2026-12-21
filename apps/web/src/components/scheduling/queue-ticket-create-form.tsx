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
import { QUEUE_SERVICE_OPTIONS, QUEUE_TICKET_CREATE_INITIAL } from './scheduling.constants';
import { createQueueTicketSchema, type CreateQueueTicketValues } from './scheduling.schemas';
import type { QueueTicketItem } from './scheduling.types';

export function QueueTicketCreateForm({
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
  const backHref = `/org/${orgSlug}/queues`;
  const form = useZodForm(createQueueTicketSchema, QUEUE_TICKET_CREATE_INITIAL);

  const petsQuery = useQuery({
    queryKey: ['pets', orgId, 'queue-options'],
    queryFn: async () =>
      (await apiRequest<PetListPayload>('/pets?limit=100', { organizationId: orgId })).data.items,
  });

  const mutation = useMutation({
    mutationFn: (values: CreateQueueTicketValues) =>
      apiRequest<QueueTicketItem>('/queues', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: values,
      }),
    onSuccess: (res) => {
      toast.success(`Tiket antrean ${res.data.ticket_number} berhasil diterbitkan.`);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menerbitkan tiket antrean.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke papan antrean"
      title="Buat tiket antrean walk-in"
      description="Nomor antrean dibuat berurutan otomatis untuk cabang dan layanan terpilih."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <Field label="Pasien hewan" htmlFor="q-pet" required error={form.errors.pet_id}>
          <Select
            placeholder="Pilih pasien hewan..."
            id="q-pet"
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

        <Field label="Jenis layanan" htmlFor="q-svc">
          <Select
            placeholder="Pilih jenis layanan…"
            id="q-svc"
            value={form.values.service_type}
            onChange={(e) =>
              form.setValue(
                'service_type',
                e.target.value as CreateQueueTicketValues['service_type'],
              )
            }
            options={QUEUE_SERVICE_OPTIONS}
          />
        </Field>

        <Field
          label="Prioritas (0 = normal, 1â€“10 = lebih tinggi / darurat)"
          htmlFor="q-prio"
          error={form.errors.priority}
        >
          <Input
            placeholder="Masukkan prioritas (0 = normal, 1â€“10 = lebih tinggi / darurat)"
            id="q-prio"
            type="number"
            min={0}
            max={10}
            value={form.values.priority}
            onChange={(e) => form.setValue('priority', Number(e.target.value || 0))}
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Terbitkan tiket"
          loading={mutation.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
