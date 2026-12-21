'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, TextField } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { type OrgSettingsValues, orgSettingsSchema } from '@/lib/forms/schemas';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { useZodForm } from '@/lib/forms/use-zod-form';
import type { OrganizationDetail } from '@/components/settings/settings.types';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function GeneralSettingsPageContent({
  orgId,
  entityLabel,
  canEdit,
}: {
  orgId: string;
  entityLabel: string;
  canEdit: boolean;
}) {
  const entityLower = entityLabel.toLowerCase();
  const queryClient = useQueryClient();
  const lastHydratedAt = useRef<number>(0);

  const form = useZodForm(orgSettingsSchema, {
    name: '',
    blindStockOpname: true,
    isTaxRegistered: false,
    taxRegistrationNo: '',
  });

  const orgQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'organization-current'),
    queryFn: async () =>
      (await apiRequest<OrganizationDetail>('/organizations/current', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const resetForm = form.reset;
  useEffect(() => {
    if (orgQuery.data && orgQuery.dataUpdatedAt !== lastHydratedAt.current) {
      lastHydratedAt.current = orgQuery.dataUpdatedAt;
      resetForm({
        name: orgQuery.data.name,
        blindStockOpname: orgQuery.data.localization.blind_stock_opname,
        isTaxRegistered: orgQuery.data.localization.is_tax_registered,
        taxRegistrationNo: orgQuery.data.localization.tax_registration_no ?? '',
      });
    }
  }, [orgQuery.data, orgQuery.dataUpdatedAt, resetForm]);

  const updateMutation = useMutation({
    mutationFn: (v: OrgSettingsValues) =>
      apiRequest('/organizations/current', {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          name: v.name,
          blind_stock_opname: v.blindStockOpname,
          is_tax_registered: v.isTaxRegistered,
          tax_registration_no: v.isTaxRegistered ? v.taxRegistrationNo : null,
        },
      }),
    onSuccess: () => {
      toast.success(`Pengaturan ${entityLower} berhasil disimpan.`);
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'organization-current'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, `Gagal menyimpan pengaturan ${entityLower}.`));
    },
  });

  const serverSnapshot = orgQuery.data
    ? {
        name: orgQuery.data.name,
        blindStockOpname: orgQuery.data.localization.blind_stock_opname,
        isTaxRegistered: orgQuery.data.localization.is_tax_registered,
        taxRegistrationNo: orgQuery.data.localization.tax_registration_no ?? '',
      }
    : null;
  const isDirty =
    serverSnapshot !== null &&
    (serverSnapshot.name !== form.values.name.trim() ||
      serverSnapshot.blindStockOpname !== form.values.blindStockOpname ||
      serverSnapshot.isTaxRegistered !== form.values.isTaxRegistered ||
      (form.values.isTaxRegistered &&
        serverSnapshot.taxRegistrationNo !== form.values.taxRegistrationNo.trim()));

  useUnsavedChangesWarning(isDirty);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    const parsed = form.validate();
    if (parsed) {
      updateMutation.mutate(parsed);
    }
  }

  if (orgQuery.isLoading) {
    return (
      <Panel className="max-w-2xl">
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-40" />
        </div>
      </Panel>
    );
  }

  if (orgQuery.isError) {
    return (
      <Panel className="max-w-2xl">
        <ErrorState error={orgQuery.error} onRetry={() => void orgQuery.refetch()} />
      </Panel>
    );
  }

  return (
    <Panel
      title="Identitas & kebijakan operasional"
      description={`Berlaku sebagai pengaturan bawaan untuk seluruh cabang di ${entityLower} ini.`}
      className="max-w-2xl"
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <TextField
          placeholder="Masukkan data…"
          name="name"
          label={`Nama ${entityLower}`}
          disabled={!canEdit}
          value={form.values.name}
          error={form.errors.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />

        <div className="space-y-4 border-t border-line pt-5">
          <CheckboxField
            name="blindStockOpname"
            label="Aktifkan Blind Stock Opname"
            description="Menyembunyikan saldo sistem di sisi server saat staf menghitung stok fisik hingga opname diajukan."
            disabled={!canEdit}
            checked={form.values.blindStockOpname}
            onChange={(e) => form.setValue('blindStockOpname', e.target.checked)}
          />

          <CheckboxField
            name="isTaxRegistered"
            label="Terdaftar Pengusaha Kena Pajak (PKP)"
            description="Menampilkan nomor registrasi pajak pada dokumen faktur dan penagihan."
            disabled={!canEdit}
            checked={form.values.isTaxRegistered}
            onChange={(e) => form.setValue('isTaxRegistered', e.target.checked)}
          />

          {form.values.isTaxRegistered && (
            <TextField
              name="taxRegistrationNo"
              label="NPWP / Nomor registrasi pajak"
              placeholder="01.234.567.8-901.000"
              className="font-mono text-sm"
              disabled={!canEdit}
              value={form.values.taxRegistrationNo}
              error={form.errors.taxRegistrationNo}
              onChange={(e) => form.setValue('taxRegistrationNo', e.target.value)}
              onBlur={() => form.blur('taxRegistrationNo')}
            />
          )}
        </div>

        {canEdit ? (
          <div className="flex items-center gap-3 border-t border-line pt-5">
            <Button
              type="submit"
              disabled={!isDirty}
              loading={updateMutation.isPending}
              loadingText="Menyimpan…"
            >
              Simpan perubahan
            </Button>
            {isDirty && serverSnapshot ? (
              <Button
                variant="secondary"
                disabled={updateMutation.isPending}
                onClick={() => form.reset(serverSnapshot)}
              >
                Batalkan perubahan
              </Button>
            ) : (
              <span className="text-[13px] text-ink-mute">Belum ada perubahan.</span>
            )}
          </div>
        ) : (
          <p className="border-t border-line pt-5 text-[13px] text-ink-mute">
            Anda dapat melihat pengaturan ini, tetapi tidak dapat mengubahnya.
          </p>
        )}
      </form>
    </Panel>
  );
}
