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
import { taxRateCreateSchema } from './catalogs.schemas';

export function TaxRateCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs`;

  const form = useZodForm(taxRateCreateSchema, {
    code: '',
    name: '',
    ratePercent: '11.00',
    effectiveFrom: new Date().toISOString().slice(0, 10),
    isInclusive: false,
  });

  const createMutation = useMutation({
    mutationFn: (v: {
      code: string;
      name: string;
      ratePercent: string;
      effectiveFrom: string;
      isInclusive: boolean;
    }) =>
      apiRequest('/catalogs/tax-rates', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code,
          name: v.name,
          rate_percent: v.ratePercent,
          effective_from: v.effectiveFrom,
          is_inclusive: v.isInclusive,
        },
      }),
    onSuccess: () => {
      toast.success('Tarif pajak bertanggal efektif ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-tax-rates'),
      });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan tarif pajak.')),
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
      title="Tambah tarif pajak"
      description="Tarif pajak lama tetap tersimpan agar riwayat faktur sebelumnya selalu akurat."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          name="taxCode"
          label="Kode pajak"
          placeholder="PPN_11"
          className="font-mono uppercase"
          value={form.values.code}
          error={form.errors.code}
          onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
          onBlur={() => form.blur('code')}
        />
        <TextField
          name="taxName"
          label="Nama pajak"
          placeholder="PPN 11%"
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="ratePercent"
            label="Persentase (%)"
            inputMode="decimal"
            placeholder="11.00"
            className="font-mono"
            value={form.values.ratePercent}
            error={form.errors.ratePercent}
            onChange={(e) => form.setValue('ratePercent', e.target.value)}
            onBlur={() => form.blur('ratePercent')}
          />
          <TextField
            name="effectiveFrom"
            label="Berlaku mulai"
            type="date"
            value={form.values.effectiveFrom}
            error={form.errors.effectiveFrom}
            onChange={(e) => form.setValue('effectiveFrom', e.target.value)}
            onBlur={() => form.blur('effectiveFrom')}
          />
        </div>
        <CheckboxField
          name="taxInclusive"
          label="Harga layanan/produk sudah termasuk pajak (inklusif)"
          checked={form.values.isInclusive}
          onChange={(e) => form.setValue('isInclusive', e.target.checked)}
        />
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan tarif pajak"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
