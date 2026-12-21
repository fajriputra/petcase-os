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
import { SERVICE_CATEGORY_OPTIONS } from './catalogs.constants';
import { serviceCreateSchema } from './catalogs.schemas';
import type { ServiceCatalogRow } from './catalogs.types';

export function ServiceCreateForm({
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

  const form = useZodForm(serviceCreateSchema, {
    code: '',
    name: '',
    category: 'CONSULTATION',
    durationMinutes: 30,
    defaultPrice: '100000',
  });

  const createMutation = useMutation({
    mutationFn: (v: {
      code: string;
      name: string;
      category: string;
      durationMinutes: number;
      defaultPrice: string;
    }) =>
      apiRequest('/catalogs/services', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code,
          name: v.name,
          category: v.category,
          duration_minutes: v.durationMinutes,
          default_price: v.defaultPrice,
          currency_code: currencyCode,
        },
      }),
    onSuccess: () => {
      toast.success('Layanan baru ditambahkan ke katalog.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-services'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan layanan.')),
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
      title="Tambah layanan baru"
      description="Tambahkan layanan baru beserta durasi dan tarif standarnya."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="code"
          label="Kode layanan"
          placeholder="KONSUL-UMUM"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="name"
          label="Nama layanan"
          placeholder="Konsultasi Dokter Hewan Umum"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <SelectField
          placeholder="Pilih kategori…"
          name="category"
          label="Kategori"
          value={form.values.category}
          error={form.errors.category}
          onChange={(e) =>
            form.setValue(
              'category',
              e.target.value as ServiceCatalogRow['category'] &
                (typeof SERVICE_CATEGORY_OPTIONS)[number]['value'],
            )
          }
          options={SERVICE_CATEGORY_OPTIONS}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            placeholder="Masukkan durasi standar (menit)"
            name="durationMinutes"
            label="Durasi standar (menit)"
            type="number"
            min={5}
            max={1440}
            value={String(form.values.durationMinutes)}
            error={form.errors.durationMinutes}
            onChange={(e) => form.setValue('durationMinutes', Number(e.target.value))}
            onBlur={() => form.blur('durationMinutes')}
          />
          <TextField
            name="defaultPrice"
            label={`Tarif standar (${currencyCode})`}
            inputMode="decimal"
            placeholder="150000"
            className="font-mono"
            value={form.values.defaultPrice}
            error={form.errors.defaultPrice}
            onChange={(e) => form.setValue('defaultPrice', e.target.value)}
            onBlur={() => form.blur('defaultPrice')}
          />
        </div>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan layanan"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
