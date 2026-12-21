'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { diagnosisCreateSchema } from './catalogs.schemas';

export function DiagnosisCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;

  const form = useZodForm(diagnosisCreateSchema, {
    codeSystem: 'LOCAL',
    code: '',
    displayName: '',
  });

  const createMutation = useMutation({
    mutationFn: (v: { codeSystem: string; code: string; displayName: string }) =>
      apiRequest('/catalogs/diagnoses', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code_system: v.codeSystem || 'LOCAL',
          code: v.code,
          display_name: v.displayName,
        },
      }),
    onSuccess: () => {
      toast.success('Diagnosis kustom ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-diagnoses'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan diagnosis.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) createMutation.mutate(parsed);
  }

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke katalog master"
      title="Tambah diagnosis kustom"
      description="Tambahkan istilah diagnosis baru untuk melengkapi pilihan saat pemeriksaan."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="diagSystem"
          label="Sistem kode"
          placeholder="LOCAL / VENOM / SNOMED_VET"
          className="font-mono uppercase"
          value={form.values.codeSystem}
          error={form.errors.codeSystem}
          onChange={(e) => form.setValue('codeSystem', e.target.value.toUpperCase())}
        />
        <TextField
          name="diagCode"
          label="Kode diagnosis"
          placeholder="DERM-001"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="diagName"
          label="Nama diagnosis"
          placeholder="Dermatitis Alergi Kutu"
          value={form.values.displayName}
          error={form.errors.displayName}
          onChange={(e) => form.setValue('displayName', e.target.value)}
          onBlur={() => form.blur('displayName')}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan diagnosis"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
