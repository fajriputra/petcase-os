'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { CheckboxField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { uomCreateSchema } from './catalogs.schemas';

export function UomCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;
  const form = useZodForm(uomCreateSchema, { code: '', name: '', isFractional: false });

  const createMutation = useMutation({
    mutationFn: (v: { code: string; name: string; isFractional: boolean }) =>
      apiRequest('/catalogs/units-of-measure', {
        method: 'POST',
        organizationId: orgId,
        body: { code: v.code, name: v.name, is_fractional: v.isFractional },
      }),
    onSuccess: () => {
      toast.success('Satuan ukuran ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'catalog-uoms') });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan satuan ukuran.')),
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
      title="Tambah satuan ukuran"
      description="Contoh: PCS, BOX, TAB, ML, VIAL, atau KG."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="uomCode"
          label="Kode satuan"
          placeholder="ML"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="uomName"
          label="Nama satuan"
          placeholder="Mililiter"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <CheckboxField
          name="uomFractional"
          label="Izinkan angka desimal (pecahan)"
          description="Aktifkan untuk satuan cair atau berat (mis. ML, KG, GRAM)."
          checked={form.values.isFractional}
          onChange={(e) => form.setValue('isFractional', e.target.checked)}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan satuan"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
