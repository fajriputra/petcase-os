'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { BRANCH_SCOPE_OPTIONS } from '@/components/settings/settings.constants';
import { Alert } from '@/components/ui/feedback';
import { SelectField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { businessEntityLabel } from '@/lib/format';
import { type StaffInviteValues, staffInviteSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function StaffInviteForm({
  org,
  orgSlug,
  user,
}: {
  org: MyOrganizationSummary;
  orgSlug: string;
  user: CurrentUser | undefined;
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
    branchScopeMode: 'EXPLICIT',
  });

  const inviteMutation = useMutation({
    mutationFn: (v: StaffInviteValues) =>
      apiRequest<{ invitation_email_sent?: boolean }>('/memberships/invite', {
        method: 'POST',
        organizationId: orgId,
        body: {
          full_name: v.fullName,
          email: v.email,
          branch_scope_mode: v.branchScopeMode,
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
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengundang staf.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) inviteMutation.mutate(parsed);
  }

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar staf"
      title="Undang staf baru"
      description="Staf baru menerima email aktivasi sekali pakai untuk menetapkan kata sandinya sendiri."
    >
      <div className="space-y-4">
        {emailUnverified && (
          <Alert tone="warn">
            Email Anda belum terverifikasi. Verifikasi email terlebih dahulu lewat tautan di kotak
            masuk sebelum mengirim undangan staf.
          </Alert>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-5">
          <TextField
            name="fullName"
            label="Nama lengkap"
            placeholder="drh. Nadya Kusuma"
            value={form.values.fullName}
            error={form.errors.fullName}
            onChange={(e) => form.setValue('fullName', e.target.value)}
            onBlur={() => form.blur('fullName')}
          />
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
          <SelectField
            placeholder="Pilih cakupan cabang awal…"
            name="branchScopeMode"
            label="Cakupan cabang awal"
            hint="Mode Cabang terpilih hanya mengizinkan akses ke cabang yang dicentang."
            value={form.values.branchScopeMode}
            error={form.errors.branchScopeMode}
            onChange={(e) =>
              form.setValue('branchScopeMode', e.target.value as 'EXPLICIT' | 'ALL_BRANCHES')
            }
            onBlur={() => form.blur('branchScopeMode')}
            options={[...BRANCH_SCOPE_OPTIONS]}
          />

          <FormPageActions
            cancelHref={backHref}
            submitLabel="Kirim undangan"
            loading={inviteMutation.isPending}
            disabled={emailUnverified}
          />
        </form>
      </div>
    </FormPageLayout>
  );
}
