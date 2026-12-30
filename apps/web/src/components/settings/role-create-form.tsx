'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useRef } from 'react';
import { RolePermissionMatrixPicker } from '@/components/settings/role-permission-matrix-picker';
import type { PermissionItem, RoleRow } from '@/components/settings/settings.types';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { type CustomRoleValues, customRoleSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function RoleCreateForm({
  orgId,
  orgSlug,
  can,
  hasEntitlement,
  embedded = false,
  cloneFromId: cloneFromIdProp,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
  embedded?: boolean;
  cloneFromId?: string | null;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cloneFromId =
    cloneFromIdProp !== undefined ? cloneFromIdProp : searchParams.get('cloneFrom');
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/roles`;
  const lastClonedIdRef = useRef<string | null>(null);

  const createForm = useZodForm(customRoleSchema, {
    code: '',
    name: '',
    description: '',
    permissionCodes: [],
  });
  const resetCreateForm = createForm.reset;

  const permissionsQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'permissions'),
    queryFn: async () => {
      const res = await apiRequest<PermissionItem[]>('/permissions', { organizationId: orgId });
      return extractList<PermissionItem>(res.data);
    },
    retry: false,
  });

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    enabled: Boolean(cloneFromId),
    queryFn: async () => {
      const res = await apiRequest<RoleRow[]>('/roles', { organizationId: orgId });
      return extractList<RoleRow>(res.data);
    },
    retry: false,
  });

  const sourceRole = cloneFromId ? rolesQuery.data?.find((r) => r.id === cloneFromId) : undefined;

  useEffect(() => {
    if (sourceRole && lastClonedIdRef.current !== sourceRole.id) {
      const allowedCodes = sourceRole.permission_codes.filter((code) => can(code));
      resetCreateForm({
        code: `${sourceRole.code}_CUSTOM`.slice(0, 64),
        name: `${sourceRole.name} (Salinan)`,
        description: sourceRole.description ?? '',
        permissionCodes: allowedCodes,
      });
      lastClonedIdRef.current = sourceRole.id;
    } else if (!cloneFromId && lastClonedIdRef.current !== null) {
      resetCreateForm({
        code: '',
        name: '',
        description: '',
        permissionCodes: [],
      });
      lastClonedIdRef.current = null;
    }
  }, [sourceRole, cloneFromId, can, resetCreateForm]);

  const createRoleMutation = useMutation({
    mutationFn: (v: CustomRoleValues) =>
      apiRequest<RoleRow>('/roles', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code,
          name: v.name,
          description: v.description || undefined,
          permission_codes: v.permissionCodes,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Peran kustom "${res.data.name}" berhasil dibuat.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuat peran kustom.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createRoleMutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [createRoleMutation.isPending, onSubmittingChange]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = createForm.validate();
    if (parsed) createRoleMutation.mutate(parsed);
  }

  const formBody = (
    <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="code"
            label="Kode peran"
            placeholder="Contoh: SENIOR_GROOMER"
            className="font-mono uppercase"
            value={createForm.values.code}
            error={createForm.errors.code}
            onChange={(e) => createForm.setValue('code', e.target.value.toUpperCase())}
            onBlur={() => createForm.blur('code')}
          />
          <TextField
            name="name"
            label="Nama peran"
            placeholder="Contoh: Groomer Senior"
            value={createForm.values.name}
            error={createForm.errors.name}
            onChange={(e) => createForm.setValue('name', e.target.value)}
            onBlur={() => createForm.blur('name')}
          />
        </div>

        <TextField
          name="description"
          label="Ringkasan tanggung jawab"
          optional
          placeholder="Mengawasi jadwal grooming dan kualitas layanan."
          value={createForm.values.description}
          error={createForm.errors.description}
          onChange={(e) => createForm.setValue('description', e.target.value)}
          onBlur={() => createForm.blur('description')}
        />

        {permissionsQuery.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : permissionsQuery.isError ? (
          <ErrorState
            error={permissionsQuery.error}
            onRetry={() => void permissionsQuery.refetch()}
          />
        ) : (
          <RolePermissionMatrixPicker
            allPermissions={permissionsQuery.data ?? []}
            selectedCodes={createForm.values.permissionCodes}
            onChange={(next) => createForm.setValue('permissionCodes', next)}
            can={can}
            hasEntitlement={hasEntitlement}
            error={createForm.errors.permissionCodes}
          />
        )}

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Simpan peran kustom"
            loading={createRoleMutation.isPending}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar peran"
      title={sourceRole ? `Duplikat peran: ${sourceRole.name}` : 'Buat peran kustom baru'}
      description="Centang menu dan tab yang boleh diakses oleh peran ini. Izin dibatasi sesuai paket langganan & kewenangan akun Anda."
      maxWidthClass="max-w-6xl"
    >
      {formBody}
    </FormPageLayout>
  );
}
