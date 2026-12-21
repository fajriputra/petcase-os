'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { SelectField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { RESOURCE_TYPE_OPTIONS } from './catalogs.constants';
import { resourceCreateSchema } from './catalogs.schemas';

export function ResourceCreateForm({
  orgId,
  orgSlug,
  branchId,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;

  const form = useZodForm(resourceCreateSchema, {
    type: 'EXAM_ROOM',
    code: '',
    name: '',
  });

  const createMutation = useMutation({
    mutationFn: (v: { type: string; code: string; name: string }) =>
      apiRequest('/catalogs/resources', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: v,
      }),
    onSuccess: () => {
      toast.success('Sumber daya cabang berhasil ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan sumber daya.')),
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
      title="Tambah sumber daya cabang"
      description="Tambahkan ruang periksa, dokter, ruang operasi, atau meja grooming."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          placeholder="Pilih tipe sumber daya…"
          name="resType"
          label="Tipe sumber daya"
          value={form.values.type}
          error={form.errors.type}
          onChange={(e) =>
            form.setValue('type', e.target.value as (typeof RESOURCE_TYPE_OPTIONS)[number]['value'])
          }
          options={RESOURCE_TYPE_OPTIONS}
        />
        <TextField
          name="resCode"
          label="Kode sumber daya"
          placeholder="POLI-1"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="resName"
          label="Nama sumber daya"
          placeholder="Ruang Periksa 1"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan sumber daya"
          loading={createMutation.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
