'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { type PROVIDER_OPTIONS, PROVIDER_SELECT_OPTIONS } from './integrations.constants';
import { createCredentialSchema } from './integrations.schemas';

export function CredentialCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations`;
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const form = useZodForm(createCredentialSchema, {
    provider: 'MIDTRANS',
    label: '',
    api_key: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/integrations/credentials', {
        method: 'POST',
        organizationId: orgId,
        body: {
          provider: vals.provider,
          label: vals.label,
          config: { api_key: vals.api_key },
        },
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success('Kunci integrasi berhasil disimpan secara aman.');
      await qc.invalidateQueries({ queryKey: ['integration-credentials', orgId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title="Simpan kunci integrasi"
      description="Kunci akses layanan pihak ketiga disimpan secara aman dan tidak ditampilkan ulang."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errMsg && <Alert tone="danger">{errMsg}</Alert>}
        <Field label="Layanan">
          <Select
            placeholder="Pilih layanan…"
            value={form.values.provider}
            options={PROVIDER_SELECT_OPTIONS}
            onChange={(e) =>
              form.setValue('provider', e.target.value as (typeof PROVIDER_OPTIONS)[number])
            }
          />
        </Field>
        <Field label="Nama label" error={form.errors.label} required>
          <Input
            value={form.values.label}
            hasError={Boolean(form.errors.label)}
            onChange={(e) => form.setValue('label', e.target.value)}
            placeholder="Midtrans Cabang Pusat"
          />
        </Field>
        <Field label="Kunci akses / token" error={form.errors.api_key} required>
          <Input
            placeholder="Masukkan kunci akses / token"
            type="password"
            value={form.values.api_key}
            hasError={Boolean(form.errors.api_key)}
            onChange={(e) => form.setValue('api_key', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan kunci"
          loading={createMut.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
