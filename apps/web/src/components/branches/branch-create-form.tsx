'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { CheckboxField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { type BranchCreateValues, branchCreateSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function BranchCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/branches`;

  const form = useZodForm(branchCreateSchema, {
    code: '',
    name: '',
    is24Hours: false,
    isEmergencyReady: false,
  });

  const createMutation = useMutation({
    mutationFn: (v: BranchCreateValues) =>
      apiRequest('/branches', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code,
          name: v.name,
          is_24_hours: v.is24Hours,
          is_emergency_ready: v.isEmergencyReady,
        },
      }),
    onSuccess: () => {
      toast.success('Cabang baru beserta jadwal jam operasional 7 hari berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'branches') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan cabang.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) createMutation.mutate(parsed);
  }

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar cabang"
      title="Tambah cabang baru"
      description="Kuota cabang menyesuaikan paket langganan aktif; jadwal 7 hari standar dibuat otomatis."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="code"
            label="Kode cabang"
            placeholder="JKT-SEL"
            className="font-mono uppercase"
            value={form.values.code}
            error={form.errors.code}
            onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
            onBlur={() => form.blur('code')}
          />
          <TextField
            name="name"
            label="Nama cabang"
            placeholder="Cabang Jakarta Selatan"
            value={form.values.name}
            error={form.errors.name}
            onChange={(e) => form.setValue('name', e.target.value)}
            onBlur={() => form.blur('name')}
          />
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <CheckboxField
            name="is24Hours"
            label="Buka 24 jam"
            checked={form.values.is24Hours}
            onChange={(e) => form.setValue('is24Hours', e.target.checked)}
          />
          <CheckboxField
            name="isEmergencyReady"
            label="Siap menerima kasus darurat (IGD)"
            checked={form.values.isEmergencyReady}
            onChange={(e) => form.setValue('isEmergencyReady', e.target.checked)}
          />
        </div>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan cabang"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
