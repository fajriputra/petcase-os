'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, PhoneInput, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { WHATSAPP_ADAPTER_OPTIONS } from './integrations.constants';
import { createWhatsappSchema } from './integrations.schemas';
import type { IntegrationCredentialItem, WhatsappChannelItem } from './integrations.types';

interface BranchOptionItem {
  id: string;
  code: string;
  name: string;
  is_active?: boolean;
}

export function WhatsappChannelCreateForm({
  orgId,
  orgSlug,
  initialData,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  initialData?: WhatsappChannelItem | null;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations/whatsapp`;
  const isEdit = Boolean(initialData);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<string>(
    initialData?.connection_status ?? 'DISCONNECTED',
  );
  const [editActive, setEditActive] = useState<boolean>(initialData?.is_active ?? true);

  const form = useZodForm(createWhatsappSchema, {
    adapter_type:
      initialData?.adapter_type === 'CUSTOM_WEBHOOK_GATEWAY'
        ? 'CUSTOM_WEBHOOK_GATEWAY'
        : 'WHATSAPP_CLOUD_OFFICIAL',
    branch_id: initialData?.branch_id ?? '',
    credential_id: initialData?.credential_id ?? '',
    phone_number_display: initialData?.phone_number_display ?? '',
    sender_identifier: initialData?.sender_identifier ?? '',
    accept_opt_in_policy: true,
  });

  const branchesQuery = useQuery({
    queryKey: ['integration-wa-branches', orgId],
    queryFn: async () => {
      const res = await apiRequest<BranchOptionItem[]>('/branches?page=1&page_size=100', {
        organizationId: orgId,
      });
      return extractList<BranchOptionItem>(res.data).filter((b) => b.is_active !== false);
    },
    retry: false,
  });

  const credentialsQuery = useQuery({
    queryKey: ['integration-credentials', orgId, 'wa-options'],
    queryFn: async () => {
      const res = await apiRequest<IntegrationCredentialItem[]>(
        '/integrations/credentials?page=1&page_size=100',
        { organizationId: orgId },
      );
      return extractList<IntegrationCredentialItem>(res.data).filter(
        (c) => c.provider === 'WHATSAPP_CLOUD' || c.provider === 'CUSTOM_WHATSAPP',
      );
    },
    retry: false,
  });

  const branchOptions = useMemo(
    () => [
      { value: '', label: 'Semua Cabang (Tingkat Organisasi)' },
      ...(branchesQuery.data ?? []).map((b) => ({
        value: b.id,
        label: `${b.name} (${b.code})`,
      })),
    ],
    [branchesQuery.data],
  );

  const credentialOptions = useMemo(() => {
    const currentCredId = initialData?.credential_id ?? null;
    const visibleCreds = (credentialsQuery.data ?? []).filter(
      (c) => c.is_active || (Boolean(currentCredId) && c.id === currentCredId),
    );
    const options = [
      { value: '', label: 'Tanpa kunci tersimpan (Gunakan QR / Env Server)' },
      ...visibleCreds.map((c) => ({
        value: c.id,
        label: `${c.label} · ${c.provider === 'WHATSAPP_CLOUD' ? 'Meta Cloud' : 'WA Kustom'} (${c.key_version})${c.is_active ? '' : ' [Nonaktif]'}`,
      })),
    ];
    if (
      !credentialsQuery.isLoading &&
      currentCredId &&
      !visibleCreds.some((c) => c.id === currentCredId)
    ) {
      options.push({
        value: currentCredId,
        label: `${initialData?.credential_label || 'Kunci integrasi terhubung'} [Nonaktif]`,
      });
    }
    return options;
  }, [
    credentialsQuery.data,
    credentialsQuery.isLoading,
    initialData?.credential_id,
    initialData?.credential_label,
  ]);

  const submitMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      if (initialData) {
        await apiRequest(`/integrations/whatsapp/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            branch_id: vals.branch_id || null,
            credential_id: vals.credential_id || null,
            phone_number_display: vals.phone_number_display,
            connection_status: editStatus,
            is_active: editActive,
          },
        });
        return;
      }
      await apiRequest('/integrations/whatsapp', {
        method: 'POST',
        organizationId: orgId,
        body: {
          adapter_type: vals.adapter_type,
          branch_id: vals.branch_id || undefined,
          credential_id: vals.credential_id || undefined,
          phone_number_display: vals.phone_number_display,
          sender_identifier: vals.sender_identifier,
          accept_opt_in_policy: vals.accept_opt_in_policy,
          connection_status: 'DISCONNECTED',
        },
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success(
        isEdit
          ? 'Konfigurasi kanal WhatsApp berhasil diperbarui.'
          : 'Kanal WhatsApp didaftarkan. Hubungkan lewat Scan QR atau aktifkan status koneksi.',
      );
      await qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (e: unknown) => setErrMsg(describeApiError(e, 'Gagal menyimpan kanal WhatsApp.')),
  });

  useEffect(() => {
    onSubmittingChange?.(submitMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [submitMut.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((v) => submitMut.mutate(v))}
    >
      {errMsg && <Alert tone="danger">{errMsg}</Alert>}

      {!isEdit && (
        <Field label="Jenis koneksi" required>
          <Select
            placeholder="Pilih jenis koneksi…"
            value={form.values.adapter_type}
            options={WHATSAPP_ADAPTER_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'adapter_type',
                e.target.value as 'WHATSAPP_CLOUD_OFFICIAL' | 'CUSTOM_WEBHOOK_GATEWAY',
              )
            }
          />
        </Field>
      )}

      <Field label="Cakupan cabang (opsional)">
        <Select
          value={form.values.branch_id}
          options={branchOptions}
          loading={branchesQuery.isLoading}
          onChange={(e) => form.setValue('branch_id', e.target.value)}
        />
      </Field>

      <Field
        label="Kunci integrasi (opsional)"
        hint="Untuk Meta Cloud API, pilih kredensial WhatsApp Cloud berisi access_token."
      >
        <Select
          value={form.values.credential_id}
          options={credentialOptions}
          loading={credentialsQuery.isLoading}
          onChange={(e) => form.setValue('credential_id', e.target.value)}
        />
      </Field>

      <Field
        label="Nomor WhatsApp tampilan"
        error={form.errors.phone_number_display}
        hint="Format Indonesia (08xxx) atau E.164 (+62 812-xxxx-xxxx)."
        required
      >
        <PhoneInput
          emitFormatted
          value={form.values.phone_number_display}
          hasError={Boolean(form.errors.phone_number_display)}
          onValueChange={(v) => form.setValue('phone_number_display', v)}
          placeholder="+62 812-3456-7890"
        />
      </Field>

      {!isEdit && (
        <Field
          label={
            form.values.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
              ? 'Meta Phone Number ID'
              : 'ID Pengirim / Nama Sesi'
          }
          error={form.errors.sender_identifier}
          required
        >
          <Input
            placeholder={
              form.values.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
                ? '109876543210987'
                : 'klinik-cabang-pusat'
            }
            value={form.values.sender_identifier}
            hasError={Boolean(form.errors.sender_identifier)}
            onChange={(e) => form.setValue('sender_identifier', e.target.value)}
          />
        </Field>
      )}

      {isEdit && (
        <>
          <Field label="Status koneksi">
            <Select
              value={editStatus}
              options={[
                { value: 'CONNECTED', label: 'Terhubung (CONNECTED)' },
                { value: 'DISCONNECTED', label: 'Belum Terhubung (DISCONNECTED)' },
                { value: 'CONNECTING', label: 'Menghubungkan (CONNECTING)' },
                { value: 'ERROR', label: 'Gangguan (ERROR)' },
              ]}
              onChange={(e) => setEditStatus(e.target.value)}
            />
          </Field>
          <CheckboxField
            name="wa-edit-active"
            label="Kanal WhatsApp aktif"
            description="Nonaktifkan kanal jika nomor sementara tidak dipakai untuk pengiriman otomatis."
            checked={editActive}
            onChange={(e) => setEditActive(e.target.checked)}
          />
        </>
      )}

      {!isEdit && (
        <div className="rounded-lg border border-line bg-paper/45 p-3">
          <CheckboxField
            name="accept_opt_in_policy"
            label="Saya menyetujui kebijakan opt-in pelanggan & privasi rekam medis (ADR-0013)."
            description="Pesan eksternal hanya dikirim ke pelanggan yang setuju dan dilarang memuat isi SOAP / diagnosis medis sensitif."
            checked={form.values.accept_opt_in_policy}
            onChange={(e) => form.setValue('accept_opt_in_policy', e.target.checked)}
          />
          {form.errors.accept_opt_in_policy && (
            <p className="mt-1.5 text-xs text-danger-600">{form.errors.accept_opt_in_policy}</p>
          )}
        </div>
      )}

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan kanal'}
          loading={submitMut.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title={isEdit ? 'Ubah kanal WhatsApp' : 'Hubungkan nomor WhatsApp'}
      description="Gunakan nomor WhatsApp bisnis untuk pengingat janji temu dan notifikasi pelanggan."
    >
      {formBody}
    </FormPageLayout>
  );
}
