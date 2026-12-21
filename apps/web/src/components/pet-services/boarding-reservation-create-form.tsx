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
import { createBoardingReservationSchema } from './pet-services.schemas';
import type { SimpleCustomerRef, SimplePetRef } from './pet-services.types';

export function BoardingReservationCreateForm({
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const form = useZodForm(createBoardingReservationSchema, {
    customer_id: '',
    pet_id: '',
    planned_check_in: '',
    planned_check_out: '',
    feeding_instructions: '',
    medication_instructions: '',
    special_notes: '',
    require_deposit: false,
    deposit_amount: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/boarding-reservations', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          customer_id: vals.customer_id,
          pet_id: vals.pet_id,
          planned_check_in: new Date(vals.planned_check_in).toISOString(),
          planned_check_out: new Date(vals.planned_check_out).toISOString(),
          feeding_instructions: vals.feeding_instructions || undefined,
          medication_instructions: vals.medication_instructions || undefined,
          special_notes: vals.special_notes || undefined,
          require_deposit: Boolean(vals.require_deposit),
          deposit_amount:
            vals.require_deposit && vals.deposit_amount ? vals.deposit_amount : undefined,
        },
      });
    },
    onSuccess: async () => {
      setErrorMsg(null);
      toast.success('Reservasi penitipan berhasil dibuat.');
      await qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke grooming & penitipan"
      title="Buat reservasi penitipan"
      description="Catat rencana menginap dan instruksi perawatan hewan."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Rencana check-in" error={form.errors.planned_check_in} required>
            <Input
              type="datetime-local"
              value={form.values.planned_check_in}
              hasError={Boolean(form.errors.planned_check_in)}
              onChange={(e) => form.setValue('planned_check_in', e.target.value)}
            />
          </Field>
          <Field label="Rencana check-out" error={form.errors.planned_check_out} required>
            <Input
              type="datetime-local"
              value={form.values.planned_check_out}
              hasError={Boolean(form.errors.planned_check_out)}
              onChange={(e) => form.setValue('planned_check_out', e.target.value)}
            />
          </Field>
        </div>
        <Field label="Instruksi makan">
          <Textarea
            rows={2}
            value={form.values.feeding_instructions ?? ''}
            onChange={(e) => form.setValue('feeding_instructions', e.target.value)}
            placeholder="Contoh: Pakan kering 2 kali sehari pagi dan sore"
          />
        </Field>
        <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={Boolean(form.values.require_deposit)}
              onChange={(e) => form.setValue('require_deposit', e.target.checked)}
              className="h-4 w-4 rounded border-line-strong text-forest-700"
            />
            Wajib DP (Uang Muka) sebelum Check-In Pet Hotel
          </label>
          {form.values.require_deposit && (
            <Field label="Nominal DP Wajib (Rp)" error={form.errors.deposit_amount} required>
              <Input
                placeholder="Contoh: 100000"
                value={form.values.deposit_amount ?? ''}
                hasError={Boolean(form.errors.deposit_amount)}
                onChange={(e) => form.setValue('deposit_amount', e.target.value)}
              />
            </Field>
          )}
        </div>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan reservasi"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
