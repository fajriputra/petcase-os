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
import { procedureCreateSchema } from './catalogs.schemas';

export function ProcedureCreateForm({
  orgId,
  orgSlug,
  currencyCode,
}: {
  orgId: string;
  orgSlug: string;
  currencyCode: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;

  const form = useZodForm(procedureCreateSchema, {
    code: '',
    name: '',
    category: '',
    defaultPrice: '0',
  });

  const createMutation = useMutation({
    mutationFn: (v: { code: string; name: string; category: string; defaultPrice: string }) =>
      apiRequest('/catalogs/procedures', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code,
          name: v.name,
          category: v.category || undefined,
          default_price: v.defaultPrice,
          currency_code: currencyCode,
        },
      }),
    onSuccess: () => {
      toast.success('Prosedur klinis ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-procedures'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan prosedur.')),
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
      title="Tambah prosedur klinis"
      description="Tambahkan tindakan medis standar beserta tarif awalnya."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="procCode"
          label="Kode prosedur"
          placeholder="SCALING-GIGI"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="procName"
          label="Nama prosedur"
          placeholder="Scaling Gigi Ultrasonik"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <TextField
          name="procCategory"
          label="Kategori"
          optional
          placeholder="Dental / Bedah Minor"
          value={form.values.category}
          error={form.errors.category}
          onChange={(e) => form.setValue('category', e.target.value)}
        />
        <TextField
          placeholder="Masukkan data…"
          name="procPrice"
          label={`Tarif standar (${currencyCode})`}
          inputMode="decimal"
          className="font-mono"
          value={form.values.defaultPrice}
          error={form.errors.defaultPrice}
          onChange={(e) => form.setValue('defaultPrice', e.target.value)}
          onBlur={() => form.blur('defaultPrice')}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan prosedur"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
