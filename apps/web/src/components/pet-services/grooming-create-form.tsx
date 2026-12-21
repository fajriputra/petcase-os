'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createGroomingSchema } from './pet-services.schemas';
import type { SimpleCustomerRef, SimplePetRef, SimpleServiceRef } from './pet-services.types';

export function GroomingCreateForm({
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
  const backHref = `/org/${orgSlug}/pet-services`;
  const [serverError, setServerError] = useState<string | null>(null);

  const customersQuery = useQuery({
    queryKey: ['customers-lite', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ items: SimpleCustomerRef[] }>('/customers?limit=100', {
          organizationId: orgId,
        })
      ).data.items ?? [],
  });

  const petsQuery = useQuery({
    queryKey: ['pets-lite', orgId],
    queryFn: async () =>
      (await apiRequest<{ items: SimplePetRef[] }>('/pets?limit=100', { organizationId: orgId }))
        .data.items ?? [],
  });

  const servicesQuery = useQuery({
    queryKey: ['services-lite', orgId],
    queryFn: async () =>
      (await apiRequest<SimpleServiceRef[]>('/catalogs/services', { organizationId: orgId })).data,
  });

  const form = useZodForm(createGroomingSchema, {
    customer_id: '',
    pet_id: '',
    service_id: '',
    scheduled_starts_at: '',
    scheduled_ends_at: '',
    intake_condition_note: '',
  });

  const createMutation = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/grooming-bookings', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          ...vals,
          scheduled_starts_at: new Date(vals.scheduled_starts_at).toISOString(),
          scheduled_ends_at: new Date(vals.scheduled_ends_at).toISOString(),
        },
      });
    },
    onSuccess: async () => {
      setServerError(null);
      toast.success('Jadwal grooming berhasil disimpan.');
      await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
      router.push(backHref);
    },
    onError: (err: Error) => setServerError(err.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke grooming & penitipan"
      title="Buat jadwal grooming"
      description="Catat jadwal layanan grooming serta kondisi awal hewan."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
      >
        {serverError && <Alert tone="danger">{serverError}</Alert>}

        <Field label="Pelanggan" error={form.errors.customer_id} required>
          <Select
            value={form.values.customer_id}
            hasError={Boolean(form.errors.customer_id)}
            placeholder="Pilih pelanggan"
            options={(customersQuery.data ?? []).map((c) => ({ value: c.id, label: c.full_name }))}
            onChange={(e) => form.setValue('customer_id', e.target.value)}
          />
        </Field>

        <Field label="Pasien hewan" error={form.errors.pet_id} required>
          <Select
            value={form.values.pet_id}
            hasError={Boolean(form.errors.pet_id)}
            placeholder="Pilih hewan"
            options={(petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <Field label="Layanan grooming" error={form.errors.service_id} required>
          <Select
            value={form.values.service_id}
            hasError={Boolean(form.errors.service_id)}
            placeholder="Pilih layanan"
            options={(servicesQuery.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
            onChange={(e) => form.setValue('service_id', e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Waktu mulai" error={form.errors.scheduled_starts_at} required>
            <Input
              type="datetime-local"
              value={form.values.scheduled_starts_at}
              hasError={Boolean(form.errors.scheduled_starts_at)}
              onChange={(e) => form.setValue('scheduled_starts_at', e.target.value)}
            />
          </Field>
          <Field label="Waktu selesai" error={form.errors.scheduled_ends_at} required>
            <Input
              type="datetime-local"
              value={form.values.scheduled_ends_at}
              hasError={Boolean(form.errors.scheduled_ends_at)}
              onChange={(e) => form.setValue('scheduled_ends_at', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Catatan kondisi awal" error={form.errors.intake_condition_note}>
          <Textarea
            rows={3}
            value={form.values.intake_condition_note ?? ''}
            hasError={Boolean(form.errors.intake_condition_note)}
            onChange={(e) => form.setValue('intake_condition_note', e.target.value)}
            placeholder="Contoh: Bulu kusut di bagian telinga, tidak ada kutu"
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan jadwal"
          loading={createMutation.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
