'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { RolePermissionMatrixPicker } from '@/components/settings/role-permission-matrix-picker';
import type { PermissionItem, RoleRow } from '@/components/settings/settings.types';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { type EditRoleValues, editRoleSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function RoleEditForm({
  orgId,
  orgSlug,
  roleId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  roleId: string;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/roles`;
  const [hydrated, setHydrated] = useState(false);

  const editForm = useZodForm(editRoleSchema, {
    name: '',
    description: '',
    permissionCodes: [],
  });

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => (await apiRequest<RoleRow[]>('/roles', { organizationId: orgId })).data,
    retry: false,
  });

  const permissionsQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'permissions'),
    queryFn: async () =>
      (await apiRequest<PermissionItem[]>('/permissions', { organizationId: orgId })).data,
    retry: false,
  });

  const role = rolesQuery.data?.find((r) => r.id === roleId);

  useEffect(() => {
    if (role && !hydrated) {
      editForm.reset({
        name: role.name,
        description: role.description ?? '',
        permissionCodes: [...role.permission_codes],
      });
      setHydrated(true);
    }
  }, [role, hydrated, editForm]);

  const updateMutation = useMutation({
    mutationFn: (v: EditRoleValues) =>
      apiRequest<RoleRow>(`/roles/${roleId}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          name: v.name,
          description: v.description || undefined,
          permission_codes: v.permissionCodes,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Peran "${res.data.name}" berhasil diperbarui untuk bisnis Anda.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui peran.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = editForm.validate();
    if (parsed) updateMutation.mutate(parsed);
  }

  if (rolesQuery.isLoading || permissionsQuery.isLoading) {
    return (
      <FormPageLayout
        backHref={backHref}
        backLabel="Kembali ke daftar peran"
        title="Ubah peran & izin"
        maxWidthClass="max-w-6xl"
      >
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </FormPageLayout>
    );
  }

  if (rolesQuery.isError) {
    return (
      <FormPageLayout
        backHref={backHref}
        backLabel="Kembali ke daftar peran"
        title="Ubah peran & izin"
        maxWidthClass="max-w-6xl"
      >
        <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
      </FormPageLayout>
    );
  }

  if (!role) {
    return (
      <FormPageLayout
        backHref={backHref}
        backLabel="Kembali ke daftar peran"
        title="Peran tidak ditemukan"
        maxWidthClass="max-w-6xl"
      >
        <Alert tone="danger">Peran yang diminta tidak ditemukan pada bisnis ini.</Alert>
      </FormPageLayout>
    );
  }

  const isLockedOwner = role.is_system && role.code === 'ORG_OWNER';

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar peran"
      title={`Ubah peran: ${role.name}`}
      description="Perubahan hanya berlaku pada bisnis Anda sendiri dan langsung memperbarui tampilan menu serta tab staf terkait."
      maxWidthClass="max-w-6xl"
    >
      {isLockedOwner ? (
        <Alert tone="info">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Lock className="h-4 w-4" aria-hidden="true" />
            Peran Pemilik Bisnis terlindungi permanen
          </span>
          <p className="mt-1 text-xs">
            Peran pemilik utama tidak dapat diubah agar akses administrasi penuh Anda selalu aman.
            Anda dapat menduplikat peran ini sebagai peran kustom baru jika membutuhkan wakil dengan
            akses terbatas.
          </p>
        </Alert>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="name"
              label="Nama peran"
              placeholder="Contoh: Kasir Senior"
              value={editForm.values.name}
              error={editForm.errors.name}
              onChange={(e) => editForm.setValue('name', e.target.value)}
              onBlur={() => editForm.blur('name')}
            />
            <TextField
              name="description"
              label="Ringkasan tanggung jawab"
              optional
              placeholder="Jelaskan tanggung jawab peran ini di cabang…"
              value={editForm.values.description}
              error={editForm.errors.description}
              onChange={(e) => editForm.setValue('description', e.target.value)}
              onBlur={() => editForm.blur('description')}
            />
          </div>

          <RolePermissionMatrixPicker
            allPermissions={permissionsQuery.data ?? []}
            selectedCodes={editForm.values.permissionCodes}
            onChange={(next) => editForm.setValue('permissionCodes', next)}
            can={can}
            hasEntitlement={hasEntitlement}
            error={editForm.errors.permissionCodes}
          />

          <FormPageActions
            cancelHref={backHref}
            submitLabel="Simpan perubahan peran"
            loading={updateMutation.isPending}
          />
        </form>
      )}
    </FormPageLayout>
  );
}
