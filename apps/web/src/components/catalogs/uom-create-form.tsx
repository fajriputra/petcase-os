'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect } from 'react';
import { Alert } from '@/components/ui/feedback';
import { CheckboxField, CodeInput, FieldShell, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { CATALOG_EDIT_POLICY_NOTICE } from './catalogs.constants';
import { uomCreateSchema } from './catalogs.schemas';
import type { UnitOfMeasureRow } from './catalogs.types';

export function UomCreateForm({
  orgId,
  orgSlug,
  initialData,
  formId,
  embedded = false,
  onSuccess,
  onCancel,
  onPendingChange,
}: {
  orgId: string;
  orgSlug: string;
  initialData?: UnitOfMeasureRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/units`;
  const isEdit = Boolean(initialData);

  const form = useZodForm(uomCreateSchema, {
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    isFractional: initialData?.is_fractional ?? false,
  });

  const submitMutation = useMutation({
    mutationFn: (v: { code: string; name: string; isFractional: boolean }) => {
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/units-of-measure/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            is_fractional: v.isFractional,
          },
        });
      }
      return apiRequest('/catalogs/units-of-measure', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          is_fractional: v.isFractional,
        },
      });
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Perubahan satuan ukuran disimpan.' : 'Satuan ukuran ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'catalog-uoms') });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) =>
      toast.error(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui satuan ukuran.' : 'Gagal menambahkan satuan ukuran.',
        ),
      ),
  });

  useEffect(() => {
    onPendingChange?.(submitMutation.isPending);
  }, [submitMutation.isPending, onPendingChange]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) submitMutation.mutate(parsed);
  }

  const formBody = (
    <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
      {isEdit && <Alert tone="info">{CATALOG_EDIT_POLICY_NOTICE.reference}</Alert>}
      <FieldShell
        id="uomCode"
        label="Kode satuan"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk kode otomatis berformat STN-XXX-001 atau isi singkatan umum (ML, PCS, TAB).'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="uomCode"
            name="uomCode"
            placeholder={isEdit ? 'ML' : 'Otomatis (mis. STN-MIL-001) atau ML'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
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
        description="Aktifkan untuk satuan cair, berat, atau tablet terbagi (mis. ML, KG, GRAM, TAB)."
        checked={form.values.isFractional}
        onChange={(e) => form.setValue('isFractional', e.target.checked)}
      />
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan satuan'}
          loading={submitMutation.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke katalog master"
      title={isEdit ? 'Ubah satuan ukuran' : 'Tambah satuan ukuran'}
      description="Contoh: PCS, BOX, TAB, ML, VIAL, atau KG."
    >
      {formBody}
    </FormPageLayout>
  );
}
