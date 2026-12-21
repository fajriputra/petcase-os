'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Field, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { INCIDENT_TYPE_OPTIONS, SEVERITY_OPTIONS } from './governance.constants';
import { createIncidentSchema } from './governance.schemas';

export function IncidentCreateForm({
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
  const backHref = `/org/${orgSlug}/governance`;

  const form = useZodForm(createIncidentSchema, {
    incident_type: 'SAFETY',
    severity: 'MODERATE',
    description: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/clinical-incidents', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      toast.success('Laporan insiden berhasil dikirim.');
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim laporan insiden.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke tata kelola"
      title="Laporkan kejadian / insiden"
      description="Catat kejadian keselamatan atau kendala layanan agar segera ditindaklanjuti."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        <Field label="Kategori kejadian">
          <Select
            placeholder="Pilih kategori kejadian…"
            value={form.values.incident_type}
            options={INCIDENT_TYPE_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'incident_type',
                e.target.value as
                  'MEDICATION_ERROR' | 'SURGERY_COMPLICATION' | 'BOARDING_INCIDENT' | 'SAFETY',
              )
            }
          />
        </Field>
        <Field label="Tingkat dampak">
          <Select
            placeholder="Pilih tingkat dampak…"
            value={form.values.severity}
            options={SEVERITY_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'severity',
                e.target.value as 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL',
              )
            }
          />
        </Field>
        <Field label="Kronologi kejadian" error={form.errors.description} required>
          <Textarea
            placeholder="Tulis kronologi kejadian…"
            rows={4}
            value={form.values.description}
            hasError={Boolean(form.errors.description)}
            onChange={(e) => form.setValue('description', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Kirim laporan"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
