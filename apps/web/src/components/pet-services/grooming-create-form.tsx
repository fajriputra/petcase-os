'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import type { SelectOption } from '@/components/ui/select.types';
import { useCustomerCombobox, usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatIdr } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { computeGroomingEndLocalValue, toDateTimeLocalValue } from './grooming.utils';
import { createGroomingSchema, type GroomingFormValues } from './pet-services.schemas';
import type {
  GroomingCreateFormProps,
  GroomingStaffOption,
  GroomingStationOption,
  SimpleServiceRef,
} from './pet-services.types';

function buildInitialValues(initialData?: GroomingCreateFormProps['initialData']): GroomingFormValues {
  if (!initialData) {
    return {
      customer_id: '',
      pet_id: '',
      service_id: '',
      station_resource_id: '',
      groomer_user_id: '',
      scheduled_starts_at: '',
      scheduled_ends_at: '',
      intake_condition_note: '',
      completion_notes: '',
    };
  }
  return {
    customer_id: initialData.customer_id,
    pet_id: initialData.pet_id,
    service_id: initialData.service_id,
    station_resource_id: initialData.station_resource_id ?? '',
    groomer_user_id: initialData.groomer_user_id ?? '',
    scheduled_starts_at: toDateTimeLocalValue(initialData.scheduled_starts_at),
    scheduled_ends_at: toDateTimeLocalValue(initialData.scheduled_ends_at),
    intake_condition_note: initialData.intake_condition_note ?? '',
    completion_notes: initialData.completion_notes ?? '',
  };
}

export function GroomingCreateForm({
  orgId,
  orgSlug,
  branchId,
  initialData = null,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: GroomingCreateFormProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const isEdit = Boolean(initialData);
  const backHref = `/org/${orgSlug}/pet-services/grooming`;
  const [serverError, setServerError] = useState<string | null>(null);
  const syncedKeyRef = useRef<string>('');

  const form = useZodForm(createGroomingSchema, buildInitialValues(initialData));
  const resetForm = form.reset;

  useEffect(() => {
    const syncKey = initialData ? `${initialData.id}:${initialData.version}` : 'create';
    if (syncedKeyRef.current !== syncKey) {
      syncedKeyRef.current = syncKey;
      setServerError(null);
      resetForm(buildInitialValues(initialData));
    }
  }, [initialData, resetForm]);

  const customerCombo = useCustomerCombobox(orgId, {
    hasPetsOnly: true,
    activeOnly: true,
    enabled: !isEdit,
  });

  const petCombo = usePetCombobox(orgId, {
    customerId: form.values.customer_id || undefined,
    enabled: !isEdit && Boolean(form.values.customer_id),
  });

  const servicesQuery = useQuery({
    queryKey: ['grooming-services', orgId, branchId],
    queryFn: async () => {
      try {
        const res = await apiRequest<SimpleServiceRef[]>('/catalogs/services', {
          organizationId: orgId,
        });
        return extractList<SimpleServiceRef>(res.data);
      } catch {
        if (!branchId) return [];
        const fallback = await apiRequest<SimpleServiceRef[]>('/grooming-bookings/packages', {
          organizationId: orgId,
          branchId,
        });
        return extractList<SimpleServiceRef>(fallback.data);
      }
    },
    retry: false,
  });

  const groomingServices = useMemo(
    () =>
      (servicesQuery.data ?? []).filter(
        (s) => s.category?.toUpperCase() === 'GROOMING' && s.is_active !== false,
      ),
    [servicesQuery.data],
  );

  const serviceById = useMemo(
    () => new Map(groomingServices.map((s) => [s.id, s])),
    [groomingServices],
  );

  const serviceOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = groomingServices.map((s) => {
      const parts = [s.name];
      if (s.duration_minutes) parts.push(`${s.duration_minutes} mnt`);
      if (s.default_price) parts.push(formatIdr(s.default_price));
      return { value: s.id, label: parts.join(' · ') };
    });
    if (
      initialData?.service_id &&
      !opts.some((o) => o.value === initialData.service_id)
    ) {
      opts.unshift({
        value: initialData.service_id,
        label: initialData.service_name ?? 'Paket grooming saat ini',
      });
    }
    return opts;
  }, [groomingServices, initialData]);

  const stationsQuery = useQuery({
    queryKey: ['grooming-stations', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () => {
      try {
        const res = await apiRequest<GroomingStationOption[]>('/catalogs/resources', {
          organizationId: orgId,
          branchId,
        });
        return extractList<GroomingStationOption>(res.data).filter(
          (r) => r.type === 'GROOMING_STATION' && r.is_active !== false,
        );
      } catch {
        return [];
      }
    },
    retry: false,
  });

  const stationOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [
      { value: '', label: 'Tanpa stasiun khusus (opsional)' },
      ...(stationsQuery.data ?? []).map((st) => ({
        value: st.id,
        label: st.code ? `${st.name} (${st.code})` : st.name,
      })),
    ];
    if (
      initialData?.station_resource_id &&
      !opts.some((o) => o.value === initialData.station_resource_id)
    ) {
      opts.push({
        value: initialData.station_resource_id,
        label: initialData.station_name ?? 'Stasiun terpilih saat ini',
      });
    }
    return opts;
  }, [stationsQuery.data, initialData]);

  const groomersQuery = useQuery({
    queryKey: ['grooming-staff-options', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () => {
      try {
        const res = await apiRequest<GroomingStaffOption[]>('/grooming-bookings/groomers', {
          organizationId: orgId,
          branchId,
        });
        return extractList<GroomingStaffOption>(res.data);
      } catch {
        return [];
      }
    },
    retry: false,
  });

  const groomerOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [
      { value: '', label: 'Belum ditentukan (opsional)' },
      ...(groomersQuery.data ?? []).map((staff) => ({
        value: staff.user_id,
        label: staff.full_name,
      })),
    ];
    if (
      initialData?.groomer_user_id &&
      !opts.some((o) => o.value === initialData.groomer_user_id)
    ) {
      opts.push({
        value: initialData.groomer_user_id,
        label: initialData.groomer_name ?? 'Groomer terpilih saat ini',
      });
    }
    return opts;
  }, [groomersQuery.data, initialData]);

  const seedPackagesMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest<{ inserted_count: number }>(
        '/grooming-bookings/ensure-default-packages',
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
        },
      );
      return res.data;
    },
    onSuccess: async (data) => {
      toast.success(
        data.inserted_count > 0
          ? `${data.inserted_count} paket grooming standar berhasil ditambahkan.`
          : 'Paket grooming standar sudah tersedia.',
      );
      await qc.invalidateQueries({ queryKey: ['grooming-services', orgId, branchId] });
      await qc.invalidateQueries({ queryKey: ['catalogs', 'services', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memuat paket grooming standar.')),
  });

  const saveMutation = useMutation({
    mutationFn: async (vals: GroomingFormValues) => {
      if (initialData) {
        await apiRequest(`/grooming-bookings/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            version: initialData.version,
            service_id: vals.service_id,
            station_resource_id: vals.station_resource_id || null,
            groomer_user_id: vals.groomer_user_id || null,
            scheduled_starts_at: new Date(vals.scheduled_starts_at).toISOString(),
            scheduled_ends_at: new Date(vals.scheduled_ends_at).toISOString(),
            intake_condition_note: vals.intake_condition_note?.trim() || null,
            completion_notes: vals.completion_notes?.trim() || null,
          },
        });
        return;
      }

      await apiRequest('/grooming-bookings', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          customer_id: vals.customer_id,
          pet_id: vals.pet_id,
          service_id: vals.service_id,
          station_resource_id: vals.station_resource_id || undefined,
          groomer_user_id: vals.groomer_user_id || undefined,
          scheduled_starts_at: new Date(vals.scheduled_starts_at).toISOString(),
          scheduled_ends_at: new Date(vals.scheduled_ends_at).toISOString(),
          intake_condition_note: vals.intake_condition_note?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      setServerError(null);
      toast.success(
        isEdit ? 'Jadwal grooming berhasil diperbarui.' : 'Jadwal grooming berhasil disimpan.',
      );
      await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => {
      setServerError(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui jadwal grooming.' : 'Gagal menyimpan jadwal grooming.',
        ),
      );
    },
  });

  useEffect(() => {
    onSubmittingChange?.(saveMutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [saveMutation.isPending, onSubmittingChange]);

  function handleCustomerChange(nextCustomerId: string) {
    form.setValue('customer_id', nextCustomerId);
    form.setValue('pet_id', '');
  }

  function handleServiceChange(nextServiceId: string) {
    form.setValue('service_id', nextServiceId);
    const svc = serviceById.get(nextServiceId);
    if (svc?.duration_minutes && form.values.scheduled_starts_at) {
      const computedEnd = computeGroomingEndLocalValue(
        form.values.scheduled_starts_at,
        svc.duration_minutes,
      );
      if (computedEnd) {
        form.setValue('scheduled_ends_at', computedEnd);
      }
    }
  }

  function handleStartChange(nextStart: string) {
    form.setValue('scheduled_starts_at', nextStart);
    const svc = serviceById.get(form.values.service_id);
    const duration = svc?.duration_minutes ?? initialData?.service_duration_minutes;
    if (duration && nextStart) {
      const computedEnd = computeGroomingEndLocalValue(nextStart, duration);
      if (computedEnd) {
        form.setValue('scheduled_ends_at', computedEnd);
      }
    }
  }

  const showEmptyPackagesCta = !servicesQuery.isLoading && groomingServices.length === 0;

  const formBody = (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((vals) => {
        setServerError(null);
        saveMutation.mutate(vals);
      })}
    >
      {serverError && <Alert tone="danger">{serverError}</Alert>}

      {isEdit && initialData ? (
        <div className="rounded-xl border border-line bg-paper/45 p-3.5 text-sm">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Pelanggan
              </p>
              <p className="font-medium text-ink">{initialData.customer_name ?? '—'}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Pasien Hewan
              </p>
              <p className="font-medium text-ink">{initialData.pet_name ?? '—'}</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-mute">
            Pelanggan dan pasien hewan terkunci untuk jadwal yang sudah terdaftar.
          </p>
        </div>
      ) : (
        <>
          <Field
            label="Pelanggan"
            error={form.errors.customer_id}
            hint="Hanya menampilkan pelanggan yang telah memiliki pasien hewan aktif."
            required
          >
            <Select
              value={form.values.customer_id}
              hasError={Boolean(form.errors.customer_id)}
              placeholder="Pilih pelanggan…"
              {...customerCombo.selectProps}
              onChange={(e) => handleCustomerChange(e.target.value)}
            />
          </Field>

          <Field
            label="Pasien hewan"
            error={form.errors.pet_id}
            hint={
              form.values.customer_id
                ? 'Menampilkan hewan milik pelanggan yang dipilih.'
                : 'Pilih pelanggan terlebih dahulu untuk memilih pasien hewan.'
            }
            required
          >
            <Select
              value={form.values.pet_id}
              disabled={!form.values.customer_id}
              hasError={Boolean(form.errors.pet_id)}
              placeholder={
                form.values.customer_id
                  ? 'Pilih hewan milik pelanggan ini…'
                  : 'Pilih pelanggan terlebih dahulu…'
              }
              {...petCombo.selectProps}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>
        </>
      )}

      <Field label="Layanan grooming" error={form.errors.service_id} required>
        <Select
          value={form.values.service_id}
          hasError={Boolean(form.errors.service_id)}
          placeholder={
            servicesQuery.isLoading
              ? 'Memuat paket grooming…'
              : 'Pilih paket layanan grooming…'
          }
          options={serviceOptions}
          onChange={(e) => handleServiceChange(e.target.value)}
        />
      </Field>

      {showEmptyPackagesCta && (
        <div className="rounded-xl border border-ochre-300 bg-ochre-50/70 p-3.5 text-xs text-ink">
          <p className="font-medium text-ink">
            Belum ada paket layanan berkategori Grooming yang aktif.
          </p>
          <p className="mt-1 text-ink-soft">
            Muat 5 paket grooming standar secara instan atau tambahkan paket khusus melalui Katalog
            Layanan.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!branchId}
              loading={seedPackagesMutation.isPending}
              iconLeft={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => seedPackagesMutation.mutate()}
            >
              Muat 5 Paket Grooming Standar
            </Button>
            <Link
              href={`/org/${orgSlug}/settings/catalogs/services`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-forest-800 hover:bg-paper-deep"
            >
              <span>Buka Katalog Layanan</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Stasiun Grooming (Opsional)" error={form.errors.station_resource_id}>
          <Select
            value={form.values.station_resource_id ?? ''}
            hasError={Boolean(form.errors.station_resource_id)}
            placeholder="Tanpa stasiun khusus (opsional)"
            options={stationOptions}
            onChange={(e) => form.setValue('station_resource_id', e.target.value)}
          />
        </Field>

        <Field label="Groomer (Opsional)" error={form.errors.groomer_user_id}>
          <Select
            value={form.values.groomer_user_id ?? ''}
            hasError={Boolean(form.errors.groomer_user_id)}
            placeholder="Belum ditentukan (opsional)"
            options={groomerOptions}
            onChange={(e) => form.setValue('groomer_user_id', e.target.value)}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Waktu mulai" error={form.errors.scheduled_starts_at} required>
          <Input
            type="datetime-local"
            value={form.values.scheduled_starts_at}
            hasError={Boolean(form.errors.scheduled_starts_at)}
            onChange={(e) => handleStartChange(e.target.value)}
          />
        </Field>
        <Field
          label="Waktu selesai"
          error={form.errors.scheduled_ends_at}
          hint="Otomatis mengikuti durasi paket, dapat disesuaikan."
          required
        >
          <Input
            type="datetime-local"
            value={form.values.scheduled_ends_at}
            hasError={Boolean(form.errors.scheduled_ends_at)}
            onChange={(e) => form.setValue('scheduled_ends_at', e.target.value)}
          />
        </Field>
      </div>

      <Field label="Catatan kondisi awal" error={form.errors.intake_condition_note}>
        <Textarea
          rows={3}
          value={form.values.intake_condition_note ?? ''}
          hasError={Boolean(form.errors.intake_condition_note)}
          onChange={(e) => form.setValue('intake_condition_note', e.target.value)}
          placeholder="Contoh: Bulu kusut di bagian telinga, tidak ada kutu"
        />
      </Field>

      {isEdit && (
        <Field label="Catatan penyelesaian (Opsional)" error={form.errors.completion_notes}>
          <Textarea
            rows={2}
            value={form.values.completion_notes ?? ''}
            hasError={Boolean(form.errors.completion_notes)}
            onChange={(e) => form.setValue('completion_notes', e.target.value)}
            placeholder="Catatan progres atau kondisi setelah grooming"
          />
        </Field>
      )}

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan jadwal'}
          loading={saveMutation.isPending}
          disabled={!branchId}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke grooming & penitipan"
      title={isEdit ? 'Ubah jadwal grooming' : 'Buat jadwal grooming'}
      description="Catat jadwal layanan grooming, stasiun, groomer, serta kondisi awal hewan."
    >
      {formBody}
    </FormPageLayout>
  );
}
