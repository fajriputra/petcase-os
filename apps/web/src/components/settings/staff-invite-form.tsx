'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { BRANCH_SCOPE_OPTIONS } from '@/components/settings/settings.constants';
import type { RoleOption } from '@/components/settings/settings.types';
import { Alert, Skeleton } from '@/components/ui/feedback';
import {
  CheckboxField,
  FieldShell,
  PhoneInput,
  SelectField,
  TextField,
} from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { businessEntityLabel } from '@/lib/format';
import { type StaffInviteValues, staffInviteSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function StaffInviteForm({
  org,
  orgSlug,
  user,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  org: MyOrganizationSummary;
  orgSlug: string;
  user?: CurrentUser | undefined;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const orgId = org.organization_id;
  const entityLower = businessEntityLabel(org.business_type).toLowerCase();
  const backHref = `/org/${orgSlug}/settings/staff`;
  const emailUnverified = Boolean(user && !user.email_verified_at);

  const form = useZodForm(staffInviteSchema, {
    fullName: '',
    email: '',
    phone: '',
    branchScopeMode: 'EXPLICIT',
  });

  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>(() =>
    org.branches[0] ? [org.branches[0].id] : [],
  );
  const [branchError, setBranchError] = useState<string | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => {
      const res = await apiRequest<RoleOption[]>('/roles', { organizationId: orgId });
      return extractList<RoleOption>(res.data);
    },
    retry: false,
  });

  const inviteMutation = useMutation({
    mutationFn: (v: StaffInviteValues) =>
      apiRequest<{ invitation_email_sent?: boolean }>('/memberships/invite', {
        method: 'POST',
        organizationId: orgId,
        body: {
          full_name: v.fullName,
          email: v.email,
          phone: v.phone?.trim() || undefined,
          branch_scope_mode: v.branchScopeMode,
          branch_ids: v.branchScopeMode === 'ALL_BRANCHES' ? [] : selectedBranchIds,
          ...(selectedRoleIds.length > 0
            ? {
                role_assignments: selectedRoleIds.map((roleId) => ({
                  role_id: roleId,
                  branch_id: null,
                })),
              }
            : {}),
        },
      }),
    onSuccess: (res) => {
      toast.success(
        res.data.invitation_email_sent
          ? `Staf ditambahkan ke ${entityLower} dan email undangan telah dikirim.`
          : `Staf berhasil ditambahkan ke ${entityLower}.`,
      );
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'memberships') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengundang staf.')),
  });

  useEffect(() => {
    onSubmittingChange?.(inviteMutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [inviteMutation.isPending, onSubmittingChange]);

  function toggleBranch(branchId: string, checked: boolean) {
    setSelectedBranchIds((prev) =>
      checked ? Array.from(new Set([...prev, branchId])) : prev.filter((id) => id !== branchId),
    );
    if (branchError) setBranchError(null);
  }

  function toggleRole(roleId: string, checked: boolean) {
    setSelectedRoleIds((prev) =>
      checked ? Array.from(new Set([...prev, roleId])) : prev.filter((id) => id !== roleId),
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (form.values.branchScopeMode === 'EXPLICIT' && selectedBranchIds.length === 0) {
      setBranchError('Pilih minimal satu cabang untuk mode Cabang terpilih.');
      return;
    }
    setBranchError(null);
    if (parsed) inviteMutation.mutate(parsed);
  }

  const formBody = (
    <div className="space-y-4">
      {emailUnverified && (
        <Alert tone="warn">
          Email Anda belum terverifikasi. Verifikasi email terlebih dahulu lewat tautan di kotak
          masuk sebelum mengirim undangan staf.
        </Alert>
      )}

      <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="fullName"
            label="Nama lengkap"
            placeholder="drh. Nadya Kusuma"
            value={form.values.fullName}
            error={form.errors.fullName}
            onChange={(e) => form.setValue('fullName', e.target.value)}
            onBlur={() => form.blur('fullName')}
          />
          <FieldShell
            id="phone"
            label="Nomor telepon / WhatsApp"
            optional
            error={form.errors.phone}
          >
            {(aria) => (
              <PhoneInput
                id="phone"
                name="phone"
                placeholder="0812xxxxxxxx"
                value={form.values.phone ?? ''}
                invalid={Boolean(form.errors.phone)}
                onValueChange={(v) => form.setValue('phone', v)}
                onBlur={() => form.blur('phone')}
                {...aria}
              />
            )}
          </FieldShell>
        </div>

        <TextField
          name="email"
          label="Email"
          type="email"
          placeholder="nadya@klinik.id"
          value={form.values.email}
          error={form.errors.email}
          onChange={(e) => form.setValue('email', e.target.value)}
          onBlur={() => form.blur('email')}
        />

        <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-4">
          <SelectField
            placeholder="Pilih cakupan cabang awal…"
            name="branchScopeMode"
            label="Cakupan cabang"
            hint="Mode Cabang terpilih hanya mengizinkan akses ke cabang yang dicentang di bawah."
            value={form.values.branchScopeMode}
            error={form.errors.branchScopeMode}
            onChange={(e) => {
              form.setValue('branchScopeMode', e.target.value as 'EXPLICIT' | 'ALL_BRANCHES');
              setBranchError(null);
            }}
            onBlur={() => form.blur('branchScopeMode')}
            options={[...BRANCH_SCOPE_OPTIONS]}
          />

          {form.values.branchScopeMode === 'EXPLICIT' && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-ink">Pilih cabang yang dapat diakses:</p>
              <div className="grid gap-2.5 rounded-lg border border-line bg-white p-3 sm:grid-cols-2">
                {org.branches.map((branch) => (
                  <CheckboxField
                    key={branch.id}
                    name={`invite-branch-${branch.id}`}
                    label={branch.name}
                    description={`Kode: ${branch.code}`}
                    checked={selectedBranchIds.includes(branch.id)}
                    onChange={(e) => toggleBranch(branch.id, e.target.checked)}
                  />
                ))}
              </div>
              {branchError && (
                <p role="alert" className="text-xs font-medium text-danger-600">
                  {branchError}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-4">
          <div>
            <p className="text-sm font-semibold text-ink">Peran Awal (Opsional)</p>
            <p className="text-xs text-ink-soft">
              Centang satu atau lebih peran agar staf langsung memiliki hak akses saat bergabung.
            </p>
          </div>
          {rolesQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid gap-2.5 rounded-lg border border-line bg-white p-3 sm:grid-cols-2">
              {(rolesQuery.data ?? []).map((role) => (
                <CheckboxField
                  key={role.id}
                  name={`invite-role-${role.id}`}
                  label={role.name}
                  description={role.code}
                  checked={selectedRoleIds.includes(role.id)}
                  onChange={(e) => toggleRole(role.id, e.target.checked)}
                />
              ))}
            </div>
          )}
        </div>

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Kirim undangan"
            loading={inviteMutation.isPending}
            disabled={emailUnverified}
          />
        )}
      </form>
    </div>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar staf"
      title="Undang staf baru"
      description="Staf baru menerima email aktivasi sekali pakai untuk menetapkan kata sandinya sendiri."
    >
      {formBody}
    </FormPageLayout>
  );
}
