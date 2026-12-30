'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { INCIDENT_TYPE_OPTIONS, SEVERITY_OPTIONS } from './governance.constants';
import { createIncidentSchema } from './governance.schemas';
import type { GovernancePetOption } from './governance.types';
import { toDateTimeLocalValue } from './governance.utils';

export function IncidentCreateForm({
  orgId,
  orgSlug,
  branchId,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/governance/incidents`;

  const form = useZodForm(createIncidentSchema, {
    pet_id: '',
    incident_type: 'SAFETY',
    severity: 'MODERATE',
    occurred_at: toDateTimeLocalValue(),
    description: '',
  });

  const petsQuery = useQuery({
    queryKey: ['governance', orgId, branchId, 'incident-pets'],
    enabled: Boolean(branchId),
    staleTime: 60_000,
    queryFn: async () =>
      extractList<GovernancePetOption>(
        (
          await apiRequest<GovernancePetOption[]>('/clinical-incidents/pet-options', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const petOptions = useMemo(
    () => [
      { value: '', label: 'Tidak terkait pasien tertentu' },
      ...(petsQuery.data ?? []).map((p) => ({
        value: p.id,
        label: p.species_name ? `${p.name} (${p.species_name})` : p.name,
      })),
    ],
    [petsQuery.data],
  );

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      const occurredDate = vals.occurred_at ? new Date(vals.occurred_at) : null;
      if (occurredDate && !Number.isNaN(occurredDate.getTime()) && occurredDate.getTime() > Date.now()) {
        throw new Error('Waktu kejadian tidak boleh di masa depan.');
      }
      await apiRequest('/clinical-incidents', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          incident_type: vals.incident_type,
          severity: vals.severity,
          pet_id: vals.pet_id || undefined,
          occurred_at:
            occurredDate && !Number.isNaN(occurredDate.getTime())
              ? occurredDate.toISOString()
              : undefined,
          description: vals.description.trim(),
        },
      });
    },
    onSuccess: async () => {
      toast.success('Laporan insiden berhasil dikirim.');
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim laporan insiden.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [createMut.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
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
                | 'MEDICATION_ERROR'
                | 'SURGERY_COMPLICATION'
                | 'BOARDING_INCIDENT'
                | 'SAFETY',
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
      <Field label="Pasien hewan terkait (opsional)">
        <Select
          value={form.values.pet_id ?? ''}
          options={petOptions}
          onChange={(e) => form.setValue('pet_id', e.target.value)}
        />
      </Field>
      <Field
        label="Waktu kejadian"
        hint="Kosongkan untuk memakai waktu saat ini. Tidak boleh di masa depan."
      >
        <Input
          type="datetime-local"
          max={toDateTimeLocalValue()}
          value={form.values.occurred_at ?? ''}
          onChange={(e) => form.setValue('occurred_at', e.target.value)}
        />
      </Field>
      <Field label="Kronologi kejadian" error={form.errors.description} required>
        <Textarea
          placeholder="Tulis kronologi kejadian…"
          rows={4}
          maxLength={4000}
          value={form.values.description}
          hasError={Boolean(form.errors.description)}
          onChange={(e) => form.setValue('description', e.target.value)}
        />
      </Field>
      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Kirim laporan"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke tata kelola"
      title="Laporkan kejadian / insiden"
      description="Catat kejadian keselamatan atau kendala layanan agar segera ditindaklanjuti."
    >
      {formBody}
    </FormPageLayout>
  );
}
