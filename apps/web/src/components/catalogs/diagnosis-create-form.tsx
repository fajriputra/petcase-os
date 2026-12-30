'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect } from 'react';
import { Alert } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  FieldShell,
  SelectField,
  TextField,
} from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { CATALOG_EDIT_POLICY_NOTICE, DIAGNOSIS_CODE_SYSTEM_OPTIONS } from './catalogs.constants';
import { diagnosisCreateSchema } from './catalogs.schemas';
import type { DiagnosisCatalogRow } from './catalogs.types';

export function DiagnosisCreateForm({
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
  initialData?: DiagnosisCatalogRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/diagnoses`;
  const isEdit = Boolean(initialData);

  const form = useZodForm(diagnosisCreateSchema, {
    codeSystem: initialData?.code_system ?? 'LOCAL',
    code: initialData?.code ?? '',
    displayName: initialData?.display_name ?? '',
    isActive: initialData?.is_active ?? true,
  });

  const currentCodeSystem = form.values.codeSystem ?? 'LOCAL';
  const codeSystemOptions = DIAGNOSIS_CODE_SYSTEM_OPTIONS.some(
    (o) => o.value === currentCodeSystem,
  )
    ? DIAGNOSIS_CODE_SYSTEM_OPTIONS
    : [
        ...DIAGNOSIS_CODE_SYSTEM_OPTIONS,
        { value: currentCodeSystem, label: `${currentCodeSystem} (Kustom)` },
      ];

  const submitMutation = useMutation({
    mutationFn: (v: {
      codeSystem: string;
      code: string;
      displayName: string;
      isActive: boolean;
    }) => {
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/diagnoses/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            code_system: v.codeSystem || 'LOCAL',
            ...(trimmedCode ? { code: trimmedCode } : {}),
            display_name: v.displayName,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/diagnoses', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code_system: v.codeSystem || 'LOCAL',
          ...(trimmedCode ? { code: trimmedCode } : {}),
          display_name: v.displayName,
        },
      });
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Perubahan diagnosis disimpan.' : 'Diagnosis kustom ditambahkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-diagnoses'),
      });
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
          isEdit ? 'Gagal memperbarui diagnosis.' : 'Gagal menambahkan diagnosis.',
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
      {isEdit && <Alert tone="info">{CATALOG_EDIT_POLICY_NOTICE.diagnosis}</Alert>}
      <SelectField
        name="diagSystem"
        label="Sistem kode"
        placeholder="Pilih sistem kode…"
        value={form.values.codeSystem}
        error={form.errors.codeSystem}
        options={codeSystemOptions}
        onChange={(e) => form.setValue('codeSystem', e.target.value)}
      />
      <FieldShell
        id="diagCode"
        label="Kode diagnosis"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? 'Gunakan huruf kapital, angka, titik, garis bawah, atau tanda hubung.'
            : 'Kosongkan untuk kode otomatis berformat DX-XXX-001, atau isi kode standar (mis. L20.9).'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="diagCode"
            name="diagCode"
            placeholder={isEdit ? 'DX-DRM-001' : 'Otomatis (mis. DX-DRM-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="diagName"
        label="Nama diagnosis"
        placeholder="Dermatitis Alergi Kutu"
        value={form.values.displayName}
        error={form.errors.displayName}
        onChange={(e) => form.setValue('displayName', e.target.value)}
        onBlur={() => form.blur('displayName')}
      />
      {isEdit && (
        <CheckboxField
          name="diagActive"
          label="Diagnosis aktif"
          description="Nonaktifkan jika istilah tidak lagi dipakai pada pemeriksaan baru tanpa mengganggu rekam medis lama."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan diagnosis'}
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
      title={isEdit ? 'Ubah diagnosis kustom' : 'Tambah diagnosis kustom'}
      description="Tambahkan istilah diagnosis baru untuk melengkapi pilihan saat pemeriksaan."
    >
      {formBody}
    </FormPageLayout>
  );
}
