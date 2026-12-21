'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { ACUITY_SELECT_OPTIONS } from './hospital.constants';
import { createAdmissionSchema } from './hospital.schemas';
import type { HospitalWardItem } from './hospital.types';

export function AdmissionCreateForm({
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
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const petsQuery = useQuery({
    queryKey: ['pets-lite', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ items: Array<{ id: string; name: string }> }>('/pets?limit=100', {
          organizationId: orgId,
        })
      ).data.items ?? [],
  });

  const wardsQuery = useQuery({
    queryKey: ['hospital-wards', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<HospitalWardItem[]>('/wards', { organizationId: orgId, branchId })).data,
  });

  const availableBeds = (wardsQuery.data ?? []).flatMap((w) =>
    w.rooms.flatMap((r) =>
      r.beds
        .filter((b) => b.is_active && !b.is_occupied)
        .map((b) => ({ value: b.id, label: `${w.name} / ${r.name} / ${b.code}` })),
    ),
  );

  const form = useZodForm(createAdmissionSchema, {
    pet_id: '',
    acuity_level: 'STABLE',
    bed_id: '',
    reason: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/admissions', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: vals.pet_id,
          acuity_level: vals.acuity_level,
          reason: vals.reason,
          ...(vals.bed_id ? { bed_id: vals.bed_id } : {}),
        },
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success('Pasien berhasil didaftarkan ke rawat inap.');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
      ]);
      router.push(backHref);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke rawat inap & IGD"
      title="Pendaftaran rawat inap baru"
      description="Daftarkan pasien hewan ke layanan rawat inap dan pilih tempat tidur jika tersedia."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errMsg && <Alert tone="danger">{errMsg}</Alert>}
        <Field label="Pasien hewan" error={form.errors.pet_id} required>
          <Select
            value={form.values.pet_id}
            hasError={Boolean(form.errors.pet_id)}
            placeholder="Pilih pasien"
            options={(petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>
        <Field label="Kondisi pasien" error={form.errors.acuity_level} required>
          <Select
            placeholder="Pilih kondisi pasien…"
            value={form.values.acuity_level}
            options={ACUITY_SELECT_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'acuity_level',
                e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
              )
            }
          />
        </Field>
        <Field label="Penempatan tempat tidur (opsional)">
          <Select
            value={form.values.bed_id ?? ''}
            placeholder="Tanpa tempat tidur dulu"
            options={availableBeds}
            onChange={(e) => form.setValue('bed_id', e.target.value)}
          />
        </Field>
        <Field label="Alasan / indikasi rawat inap" error={form.errors.reason} required>
          <Textarea
            placeholder="Tulis alasan / indikasi rawat inap…"
            rows={3}
            value={form.values.reason}
            hasError={Boolean(form.errors.reason)}
            onChange={(e) => form.setValue('reason', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Daftarkan rawat inap"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
