'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createWardSchema } from './hospital.schemas';

export function WardCreateForm({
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

  const form = useZodForm(createWardSchema, {
    code: '',
    name: '',
    is_isolation: false,
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/wards', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success('Bangsal rawat inap baru berhasil ditambahkan.');
      await qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke rawat inap & IGD"
      title="Tambah bangsal rawat inap"
      description="Tambahkan bangsal baru untuk pengelompokan ruang dan tempat tidur rawat inap."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errMsg && <Alert tone="danger">{errMsg}</Alert>}
        <Field label="Kode bangsal" error={form.errors.code} required>
          <Input
            value={form.values.code}
            hasError={Boolean(form.errors.code)}
            onChange={(e) => form.setValue('code', e.target.value)}
            placeholder="WARD-ICU"
          />
        </Field>
        <Field label="Nama bangsal" error={form.errors.name} required>
          <Input
            value={form.values.name}
            hasError={Boolean(form.errors.name)}
            onChange={(e) => form.setValue('name', e.target.value)}
            placeholder="Bangsal ICU Hewan"
          />
        </Field>
        <label className="flex items-center gap-2.5 rounded-lg border border-line bg-paper/40 px-3.5 py-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.values.is_isolation}
            onChange={(e) => form.setValue('is_isolation', e.target.checked)}
          />
          Bangsal isolasi penyakit menular
        </label>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan bangsal"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
