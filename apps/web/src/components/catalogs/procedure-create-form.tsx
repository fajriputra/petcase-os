'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect } from 'react';
import { Alert } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  CurrencyInput,
  FieldShell,
  TextField,
} from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  CATALOG_EDIT_POLICY_NOTICE,
  PROCEDURE_CATEGORY_PRESETS,
  formatDecimalForEdit,
} from './catalogs.constants';
import { procedureCreateSchema } from './catalogs.schemas';
import type { ProcedureCatalogRow } from './catalogs.types';

export function ProcedureCreateForm({
  orgId,
  orgSlug,
  currencyCode,
  initialData,
  formId,
  embedded = false,
  onSuccess,
  onCancel,
  onPendingChange,
}: {
  orgId: string;
  orgSlug: string;
  currencyCode: string;
  initialData?: ProcedureCatalogRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/procedures`;
  const isEdit = Boolean(initialData);
  const displayCurrency = initialData?.currency_code || currencyCode;

  const form = useZodForm(procedureCreateSchema, {
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    category: initialData?.category ?? '',
    defaultPrice: initialData ? formatDecimalForEdit(initialData.default_price) : '0',
    isActive: initialData?.is_active ?? true,
  });

  const submitMutation = useMutation({
    mutationFn: (v: {
      code: string;
      name: string;
      category: string;
      defaultPrice: string;
      isActive: boolean;
    }) => {
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/procedures/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            category: v.category || null,
            default_price: v.defaultPrice,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/procedures', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          category: v.category || undefined,
          default_price: v.defaultPrice,
          currency_code: currencyCode,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Perubahan prosedur klinis disimpan.' : 'Prosedur klinis ditambahkan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-procedures'),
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
          isEdit ? 'Gagal memperbarui prosedur.' : 'Gagal menambahkan prosedur.',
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
      {isEdit && <Alert tone="info">{CATALOG_EDIT_POLICY_NOTICE.pricing}</Alert>}
      <FieldShell
        id="procCode"
        label="Kode prosedur"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk kode otomatis berformat PRC-XXX-001 dari nama prosedur.'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="procCode"
            name="procCode"
            placeholder={isEdit ? 'PRC-SCL-001' : 'Otomatis (mis. PRC-SCL-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="procName"
        label="Nama prosedur"
        placeholder="Scaling Gigi Ultrasonik"
        value={form.values.name}
        error={form.errors.name}
        onChange={(e) => form.setValue('name', e.target.value)}
        onBlur={() => form.blur('name')}
      />
      <div className="space-y-2">
        <TextField
          name="procCategory"
          label="Kategori"
          optional
          placeholder="Pilih preset di bawah atau ketik kategori kustom"
          value={form.values.category}
          error={form.errors.category}
          onChange={(e) => form.setValue('category', e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {PROCEDURE_CATEGORY_PRESETS.map((preset) => {
            const active = (form.values.category ?? '').trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => form.setValue('category', preset)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-paper/60 text-ink-soft hover:border-forest-700/50 hover:text-ink',
                )}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </div>
      <FieldShell
        id="procPrice"
        label={`Tarif standar (${displayCurrency})`}
        error={form.errors.defaultPrice}
        hint="Isi 0 jika tindakan ini gratis / sudah termasuk dalam paket konsultasi."
      >
        {(aria) => (
          <CurrencyInput
            id="procPrice"
            name="procPrice"
            currencyPrefix={displayCurrency === 'IDR' ? 'Rp' : displayCurrency}
            placeholder="Masukkan tarif standar…"
            value={form.values.defaultPrice}
            invalid={Boolean(form.errors.defaultPrice)}
            onValueChange={(v) => form.setValue('defaultPrice', v)}
            onBlur={() => form.blur('defaultPrice')}
            {...aria}
          />
        )}
      </FieldShell>
      {isEdit && (
        <CheckboxField
          name="procActive"
          label="Prosedur aktif"
          description="Nonaktifkan prosedur jika tidak lagi dipakai pada tindakan baru."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan prosedur'}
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
      title={isEdit ? 'Ubah prosedur klinis' : 'Tambah prosedur klinis'}
      description="Tambahkan tindakan medis standar beserta tarif awalnya."
    >
      {formBody}
    </FormPageLayout>
  );
}
