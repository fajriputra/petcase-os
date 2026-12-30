'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createAppointmentSchema, type CreateAppointmentValues } from './scheduling.schemas';
import type { AppointmentItem } from './scheduling.types';

function defaultSlot(): { starts_at: string; ends_at: string } {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);
  const end = new Date(now.getTime() + 30 * 60_000);
  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return { starts_at: toLocalInput(now), ends_at: toLocalInput(end) };
}

export function AppointmentCreateForm({
  orgId,
  orgSlug,
  branchId,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/appointments`;
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const slot = defaultSlot();

  const form = useZodForm(createAppointmentSchema, {
    pet_id: '',
    service_id: '',
    resource_id: '',
    starts_at: slot.starts_at,
    ends_at: slot.ends_at,
    reason: '',
    notes: '',
  });

  const petCombo = usePetCombobox(orgId);

  const servicesQuery = useQuery({
    queryKey: ['catalogs', 'services', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ id: string; code: string; name: string; duration_minutes: number }[]>(
          '/catalogs/services',
          { organizationId: orgId },
        )
      ).data,
  });

  const resourcesQuery = useQuery({
    queryKey: ['catalogs', 'resources', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<{ id: string; code: string; name: string; type: string }[]>(
          '/catalogs/resources',
          { organizationId: orgId, branchId },
        )
      ).data,
  });

  const mutation = useMutation({
    mutationFn: (values: CreateAppointmentValues) =>
      apiRequest<AppointmentItem>('/appointments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          service_ids: [values.service_id],
          resource_ids: [values.resource_id],
          starts_at: new Date(values.starts_at).toISOString(),
          ends_at: new Date(values.ends_at).toISOString(),
          reason: values.reason?.trim() || undefined,
          notes: values.notes?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Janji temu baru berhasil dijadwalkan.');
      void queryClient.invalidateQueries({ queryKey: ['appointments', orgId, branchId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.subCode === 'BOOKING_CONFLICT') {
        setConflictMsg(
          'Slot waktu bertabrakan dengan jadwal aktif lain pada sumber daya yang dipilih. Silakan pilih jam atau dokter/ruang lain.',
        );
        return;
      }
      toast.error(describeApiError(err, 'Gagal menjadwalkan janji temu.'));
    },
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      onSubmit={form.handleSubmit((v) => {
        setConflictMsg(null);
        mutation.mutate(v);
      })}
      className="space-y-4"
    >
        {conflictMsg && (
          <div className="flex items-start gap-2.5 rounded-lg border border-clay-300 bg-clay-50 p-3.5 text-xs text-clay-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-clay-700" />
            <span>{conflictMsg}</span>
          </div>
        )}

        <Field label="Pasien hewan" htmlFor="appt-pet" required error={form.errors.pet_id}>
          <Select
            placeholder="Pilih pasien hewan…"
            id="appt-pet"
            invalid={Boolean(form.errors.pet_id)}
            value={form.values.pet_id}
            {...petCombo.selectProps}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <Field label="Layanan" htmlFor="appt-svc" required error={form.errors.service_id}>
          <Select
            placeholder="Pilih layanan..."
            id="appt-svc"
            invalid={Boolean(form.errors.service_id)}
            value={form.values.service_id}
            onChange={(e) => form.setValue('service_id', e.target.value)}
          >
            <option value="">Pilih layanan...</option>
            {(servicesQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.duration_minutes} mnt)
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Dokter / Ruang / Stasiun"
          htmlFor="appt-res"
          required
          error={form.errors.resource_id}
        >
          <Select
            placeholder="Pilih sumber daya cabang..."
            id="appt-res"
            invalid={Boolean(form.errors.resource_id)}
            value={form.values.resource_id}
            onChange={(e) => form.setValue('resource_id', e.target.value)}
          >
            <option value="">Pilih sumber daya cabang...</option>
            {(resourcesQuery.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.type})
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mulai" htmlFor="appt-start" required error={form.errors.starts_at}>
            <Input
              id="appt-start"
              type="datetime-local"
              invalid={Boolean(form.errors.starts_at)}
              value={form.values.starts_at}
              onChange={(e) => form.setValue('starts_at', e.target.value)}
            />
          </Field>
          <Field label="Selesai" htmlFor="appt-end" required error={form.errors.ends_at}>
            <Input
              id="appt-end"
              type="datetime-local"
              invalid={Boolean(form.errors.ends_at)}
              value={form.values.ends_at}
              onChange={(e) => form.setValue('ends_at', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Keluhan / tujuan kunjungan" htmlFor="appt-reason">
          <Input
            id="appt-reason"
            placeholder="Contoh: Vaksinasi tahunan / Kontrol kulit"
            value={form.values.reason ?? ''}
            onChange={(e) => form.setValue('reason', e.target.value)}
          />
        </Field>

        <Field label="Catatan tambahan" htmlFor="appt-notes">
          <Textarea
            placeholder="Tulis catatan tambahan…"
            id="appt-notes"
            rows={2}
            value={form.values.notes ?? ''}
            onChange={(e) => form.setValue('notes', e.target.value)}
          />
        </Field>

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Simpan jadwal"
            loading={mutation.isPending}
            disabled={!branchId}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar janji temu"
      title="Buat janji temu baru"
      description="Sistem otomatis mencegah jadwal ganda pada dokter atau ruang yang sama."
    >
      {formBody}
    </FormPageLayout>
  );
}
