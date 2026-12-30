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
import {
  CATALOG_EDIT_POLICY_NOTICE,
  RESOURCE_TYPE_CODE_PREFIX,
  RESOURCE_TYPE_OPTIONS,
} from './catalogs.constants';
import { resourceCreateSchema } from './catalogs.schemas';
import type { ResourceRow, ResourceStaffOptionRow } from './catalogs.types';

type ResourceTypeValue = (typeof RESOURCE_TYPE_OPTIONS)[number]['value'];

function toResourceType(raw?: string): ResourceTypeValue {
  const valid = RESOURCE_TYPE_OPTIONS.some((o) => o.value === raw);
  return (valid ? raw : 'EXAM_ROOM') as ResourceTypeValue;
}

export function ResourceCreateForm({
  orgId,
  orgSlug,
  branchId,
  initialData,
  formId,
  embedded = false,
  onSuccess,
  onCancel,
  onPendingChange,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  initialData?: ResourceRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/resources`;
  const isEdit = Boolean(initialData);

  const form = useZodForm(resourceCreateSchema, {
    type: toResourceType(initialData?.type),
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    staffUserId: initialData?.staff_user_id ?? '',
    isActive: initialData?.is_active ?? true,
  });

  const isStaffType = form.values.type === 'STAFF';
  const autoPrefix = RESOURCE_TYPE_CODE_PREFIX[form.values.type] ?? 'RES';

  const staffQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resource-staff-options'),
    enabled: Boolean(branchId) && isStaffType,
    queryFn: async () => {
      const res = await apiRequest<ResourceStaffOptionRow[]>(
        '/catalogs/resources/staff-options',
        { organizationId: orgId, branchId },
      );
      return extractList<ResourceStaffOptionRow>(res.data);
    },
    retry: false,
  });

  const staffOptions = useMemo(() => {
    const rows = staffQuery.data ?? [];
    return [
      { value: '', label: 'Tanpa penautan akun staf' },
      ...rows.map((s) => ({
        value: s.user_id,
        label: `${s.full_name} (${s.email})`,
      })),
    ];
  }, [staffQuery.data]);

  const submitMutation = useMutation({
    mutationFn: (v: {
      type: string;
      code: string;
      name: string;
      staffUserId: string;
      isActive: boolean;
    }) => {
      const trimmedCode = v.code.trim();
      const staffId = v.type === 'STAFF' ? v.staffUserId || null : null;
      if (initialData) {
        return apiRequest(`/catalogs/resources/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            type: v.type,
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            staff_user_id: staffId,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/resources', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          type: v.type,
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          ...(staffId ? { staff_user_id: staffId } : {}),
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Perubahan sumber daya cabang disimpan.'
          : 'Sumber daya cabang berhasil ditambahkan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'catalog-resources'),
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
          isEdit ? 'Gagal memperbarui sumber daya.' : 'Gagal menambahkan sumber daya.',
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
      <SelectField
        placeholder="Pilih tipe sumber daya…"
        name="resType"
        label="Tipe sumber daya"
        value={form.values.type}
        error={form.errors.type}
        onChange={(e) => {
          const nextType = toResourceType(e.target.value);
          form.setValue('type', nextType);
          if (nextType !== 'STAFF') {
            form.setValue('staffUserId', '');
          }
        }}
        options={RESOURCE_TYPE_OPTIONS}
      />
      <FieldShell
        id="resCode"
        label="Kode sumber daya"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : `Kosongkan untuk kode otomatis berformat ${autoPrefix}-XXX-001 sesuai tipe.`
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="resCode"
            name="resCode"
            placeholder={isEdit ? `${autoPrefix}-001` : `Otomatis (mis. ${autoPrefix}-POL-001)`}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="resName"
        label="Nama sumber daya"
        placeholder={isStaffType ? 'drh. Nadya Pratama' : 'Ruang Periksa 1'}
        value={form.values.name}
        error={form.errors.name}
        onChange={(e) => form.setValue('name', e.target.value)}
        onBlur={() => form.blur('name')}
      />
      {isStaffType && (
        <SelectField
          name="resStaffUserId"
          label="Tautkan ke akun staf aktif"
          optional
          placeholder="Pilih akun staf aktif…"
          hint="Menghubungkan jadwal tenaga ini langsung dengan akun dokter/groomer di organisasi."
          value={form.values.staffUserId}
          error={form.errors.staffUserId}
          options={staffOptions}
          loading={staffQuery.isLoading}
          onChange={(e) => {
            const nextUid = e.target.value;
            form.setValue('staffUserId', nextUid);
            if (!form.values.name.trim() && nextUid) {
              const matched = staffQuery.data?.find((s) => s.user_id === nextUid);
              if (matched) form.setValue('name', matched.full_name);
            }
          }}
        />
      )}
      {isEdit && (
        <CheckboxField
          name="resActive"
          label="Sumber daya aktif"
          description="Nonaktifkan jika ruang atau alat sedang tidak tersedia untuk penjadwalan baru."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan sumber daya'}
          loading={submitMutation.isPending}
          disabled={!branchId}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke katalog master"
      title={isEdit ? 'Ubah sumber daya cabang' : 'Tambah sumber daya cabang'}
      description="Tambahkan ruang periksa, dokter, ruang operasi, atau meja grooming."
    >
      {formBody}
    </FormPageLayout>
  );
}
