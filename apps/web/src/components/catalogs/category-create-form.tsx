'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useMemo } from 'react';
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
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { CATALOG_EDIT_POLICY_NOTICE } from './catalogs.constants';
import { categoryCreateSchema } from './catalogs.schemas';
import type { ProductCategoryRow } from './catalogs.types';

function collectDescendantIds(
  rootId: string,
  allRows: readonly ProductCategoryRow[],
): Set<string> {
  const excluded = new Set<string>([rootId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const row of allRows) {
      if (row.parent_id && excluded.has(row.parent_id) && !excluded.has(row.id)) {
        excluded.add(row.id);
        expanded = true;
      }
    }
  }
  return excluded;
}

export function CategoryCreateForm({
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
  initialData?: ProductCategoryRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/categories`;
  const isEdit = Boolean(initialData);

  const form = useZodForm(categoryCreateSchema, {
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    parentId: initialData?.parent_id ?? '',
    isActive: initialData?.is_active ?? true,
  });

  const parentQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-product-categories'), 'parent-options'],
    queryFn: async () => {
      const res = await apiRequest<ProductCategoryRow[]>(
        '/catalogs/product-categories?page=1&page_size=100',
        { organizationId: orgId },
      );
      return extractList<ProductCategoryRow>(res.data);
    },
    retry: false,
  });

  const parentOptions = useMemo(() => {
    const all = parentQuery.data ?? [];
    const excludedIds = initialData ? collectDescendantIds(initialData.id, all) : new Set<string>();
    const rows = all.filter((c) => !excludedIds.has(c.id) && c.is_active);
    return [
      { value: '', label: 'Tanpa kategori induk' },
      ...rows.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })),
    ];
  }, [parentQuery.data, initialData]);

  const submitMutation = useMutation({
    mutationFn: (v: { code: string; name: string; parentId: string; isActive: boolean }) => {
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/product-categories/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            parent_id: v.parentId || null,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/product-categories', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          parent_id: v.parentId || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Perubahan kategori produk disimpan.' : 'Kategori produk ditambahkan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-product-categories'),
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
          isEdit ? 'Gagal memperbarui kategori produk.' : 'Gagal menambahkan kategori produk.',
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
        id="catCode"
        label="Kode kategori"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk kode otomatis berformat KAT-XXX-001 dari nama kategori.'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="catCode"
            name="catCode"
            placeholder={isEdit ? 'KAT-PKN-001' : 'Otomatis (mis. KAT-PKN-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="catName"
        label="Nama kategori"
        placeholder="Pakan Kucing"
        value={form.values.name}
        error={form.errors.name}
        onChange={(e) => form.setValue('name', e.target.value)}
        onBlur={() => form.blur('name')}
      />
      <SelectField
        name="catParent"
        label="Kategori induk"
        optional
        placeholder="Tanpa kategori induk"
        value={form.values.parentId}
        error={form.errors.parentId}
        options={parentOptions}
        loading={parentQuery.isLoading}
        onChange={(e) => form.setValue('parentId', e.target.value)}
      />
      {isEdit && (
        <CheckboxField
          name="catActive"
          label="Kategori aktif"
          description="Nonaktifkan kategori jika tidak lagi digunakan untuk produk baru."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan kategori'}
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
      title={isEdit ? 'Ubah kategori produk' : 'Tambah kategori produk'}
      description="Kelompokkan makanan, obat, aksesori, dan barang habis pakai."
    >
      {formBody}
    </FormPageLayout>
  );
}
