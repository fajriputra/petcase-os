'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent } from 'react';
import { SelectField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import type { CurrentUser } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';
import { PLATFORM_DURATION_OPTIONS, PLATFORM_SCOPE_OPTIONS } from './platform.constants';
import { createGrantSchema } from './platform.schemas';
import type { PlatformAccessScope } from './platform.types';

export function GrantCreateForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = '/platform/diagnostics';

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
    retry: false,
  });

  const form = useZodForm(createGrantSchema, {
    organizationId: '',
    scope: 'METADATA_ONLY',
    durationHours: 2,
    ticketRef: '',
    reason: '',
  });

  const mutation = useMutation({
    mutationFn: (v: {
      organizationId: string;
      scope: PlatformAccessScope;
      durationHours: number;
      ticketRef: string;
      reason: string;
    }) =>
      apiRequest('/platform/access-grants', {
        method: 'POST',
        body: {
          organization_id: v.organizationId,
          scope: v.scope,
          duration_hours: v.durationHours,
          ticket_ref: v.ticketRef || undefined,
          reason: v.reason,
        },
      }),
    onSuccess: () => {
      toast.success('Grant akses diagnostik berhasil dibuat dan dicatat ke log audit.');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'access-grants'] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuat grant akses.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) mutation.mutate(parsed);
  }

  const mfaBlocked =
    isMfaRequiredError(mutation.error) ||
    (meQuery.data?.principal_type === 'PLATFORM_ADMIN' && !meQuery.data.mfa_enabled);

  return (
    <PlatformShell
      title="Buat Grant Diagnostik Break-Glass"
      description="Setiap akses diagnostik tenant dibatasi waktu dan tercatat permanen di log audit tenant."
      mfaBlocked={mfaBlocked}
    >
      <FormPageLayout
        backHref={backHref}
        backLabel="Kembali ke diagnostik platform"
        title="Formulir grant akses diagnostik"
        description="Tentukan UUID organisasi target, cakupan, durasi berlaku, dan alasan audit sesuai tiket dukungan."
      >
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <TextField
            name="organizationId"
            label="UUID Organisasi target"
            placeholder="00000000-0000-4000-8000-000000000000"
            className="font-mono text-sm"
            value={form.values.organizationId}
            error={form.errors.organizationId}
            onChange={(e) => form.setValue('organizationId', e.target.value)}
            onBlur={() => form.blur('organizationId')}
          />
          <SelectField
            placeholder="Pilih cakupan akses…"
            name="scope"
            label="Cakupan akses"
            value={form.values.scope}
            error={form.errors.scope}
            onChange={(e) => form.setValue('scope', e.target.value as PlatformAccessScope)}
            options={PLATFORM_SCOPE_OPTIONS}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              placeholder="Pilih durasi berlaku…"
              name="durationHours"
              label="Durasi berlaku"
              value={String(form.values.durationHours)}
              error={form.errors.durationHours}
              onChange={(e) => form.setValue('durationHours', Number(e.target.value))}
              options={PLATFORM_DURATION_OPTIONS}
            />
            <TextField
              name="ticketRef"
              label="Nomor tiket dukungan"
              optional
              placeholder="SUP-2026-0042"
              className="font-mono text-sm"
              value={form.values.ticketRef}
              error={form.errors.ticketRef}
              onChange={(e) => form.setValue('ticketRef', e.target.value)}
            />
          </div>
          <TextField
            name="reason"
            label="Alasan akses (wajib audit)"
            placeholder="Investigasi kendala sinkronisasi sesuai tiket dukungan."
            value={form.values.reason}
            error={form.errors.reason}
            onChange={(e) => form.setValue('reason', e.target.value)}
            onBlur={() => form.blur('reason')}
          />
          <FormPageActions
            cancelHref={backHref}
            submitLabel="Aktifkan grant"
            loading={mutation.isPending}
          />
        </form>
      </FormPageLayout>
    </PlatformShell>
  );
}
