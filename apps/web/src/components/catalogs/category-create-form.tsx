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
import { categoryCreateSchema } from './catalogs.schemas';

export function CategoryCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;
  const form = useZodForm(categoryCreateSchema, { code: '', name: '' });

  const createMutation = useMutation({
    mutationFn: (v: { code: string; name: string }) =>
      apiRequest('/catalogs/product-categories', {
        method: 'POST',
        organizationId: orgId,
        body: v,
      }),
    onSuccess: () => {
      toast.success('Kategori produk ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-product-categories'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan kategori produk.')),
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
      title="Tambah kategori produk"
      description="Kelompokkan makanan, obat, aksesori, dan barang habis pakai."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="catCode"
          label="Kode kategori"
          placeholder="PAKAN-KUCING"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="catName"
          label="Nama kategori"
          placeholder="Pakan Kucing"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan kategori"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
