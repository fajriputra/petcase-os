'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createSurgerySchema } from './surgery.schemas';

export function SurgeryCreateForm({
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
  const backHref = `/org/${orgSlug}/surgery`;

  const petsQuery = useQuery({
    queryKey: ['pets-lite', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ items: Array<{ id: string; name: string }> }>('/pets?limit=100', {
          organizationId: orgId,
        })
      ).data.items ?? [],
  });

  const form = useZodForm(createSurgerySchema, {
    pet_id: '',
    procedure_name: '',
    scheduled_at: '',
    notes: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/surgeries', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: vals.pet_id,
          procedure_name: vals.procedure_name,
          scheduled_at: vals.scheduled_at ? new Date(vals.scheduled_at).toISOString() : undefined,
          notes: vals.notes || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan berhasil disimpan.');
      await qc.invalidateQueries({ queryKey: ['surgeries', orgId, branchId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menjadwalkan pembedahan.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar pembedahan"
      title="Jadwalkan pembedahan"
      description="Buat jadwal tindakan bedah dan catat persiapan awal pasien."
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
        <Field label="Nama prosedur bedah" error={form.errors.procedure_name} required>
          <Input
            value={form.values.procedure_name}
            hasError={Boolean(form.errors.procedure_name)}
            onChange={(e) => form.setValue('procedure_name', e.target.value)}
            placeholder="Contoh: Sterilisasi atau Pengangkatan Massa"
          />
        </Field>
        <Field label="Jadwal operasi">
          <Input
            type="datetime-local"
            value={form.values.scheduled_at ?? ''}
            onChange={(e) => form.setValue('scheduled_at', e.target.value)}
          />
        </Field>
        <Field label="Catatan persiapan">
          <Textarea
            placeholder="Tulis catatan persiapan…"
            rows={3}
            value={form.values.notes ?? ''}
            onChange={(e) => form.setValue('notes', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan jadwal"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
