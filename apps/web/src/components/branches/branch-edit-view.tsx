'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, CopyCheck } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { LocationPinPicker } from '@/components/maps/location-pin-picker';
import type { GeoPoint } from '@/components/maps/map.types';
import { TIMEZONE_OPTIONS } from '@/components/settings/settings.constants';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { EMPTY_INDONESIA_REGION } from '@/components/shared/indonesia-region-fields.constants';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, SelectField, TextField } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { type BranchEditValues, branchEditSchema } from '@/lib/forms/schemas';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { BranchHolidaysSection } from './branch-holidays-section';
import { BranchStaticQrisSection } from './branch-static-qris-section';
import { DAY_NAMES, defaultWeekHours, normalizeWeekHours } from './branches.constants';
import type { BranchRow, OperatingHourRow } from './branches.types';
import { cn } from '@/lib/cn';

export function BranchEditView({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/branches`;
  const [pendingDeactivate, setPendingDeactivate] = useState<BranchEditValues | null>(null);
  const [hours, setHours] = useState<OperatingHourRow[]>(() => defaultWeekHours());
  const [serverHours, setServerHours] = useState<OperatingHourRow[]>(() => defaultWeekHours());
  const [hourErrors, setHourErrors] = useState<Record<number, string>>({});
  const [editAddress, setEditAddress] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editTimezone, setEditTimezone] = useState('Asia/Jakarta');
  const [maxDailyGrooming, setMaxDailyGrooming] = useState('');
  const [maxDailyGroomingError, setMaxDailyGroomingError] = useState<string | undefined>();
  const [editRegion, setEditRegion] = useState<IndonesiaRegionValue>({
    ...EMPTY_INDONESIA_REGION,
  });
  const [editCoords, setEditCoords] = useState<GeoPoint | null>(null);
  const lastBranchSync = useRef<string>('');
  const lastHoursKey = useRef<string>('');

  const suggestedAddressQuery = useMemo(
    () =>
      [editAddress, editRegion.subdistrict, editRegion.district, editRegion.city, editRegion.province]
        .map((v) => v.trim())
        .filter(Boolean)
        .join(', '),
    [editAddress, editRegion],
  );

  const branchesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'branches'),
    queryFn: async () =>
      (await apiRequest<BranchRow[]>('/branches', { organizationId: orgId })).data,
    retry: false,
  });

  const branch = (branchesQuery.data ?? []).find((b) => b.id === branchId) ?? null;

  const hoursQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId, 'branch-operating-hours'),
    queryFn: async () =>
      (
        await apiRequest<OperatingHourRow[]>(`/branches/${branchId}/operating-hours`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
    enabled: Boolean(branch),
    retry: false,
  });

  const editForm = useZodForm(branchEditSchema, {
    editName: '',
    editIs24Hours: false,
    editIsEmergencyReady: false,
    editIsActive: true,
    editIsPrimary: false,
  });
  const resetEditForm = editForm.reset;

  useEffect(() => {
    if (!branch) return;
    const key = `${branch.id}:${branch.name}:${branch.address ?? ''}:${branch.phone ?? ''}:${branch.emergency_phone ?? ''}:${branch.timezone ?? ''}:${branch.latitude ?? ''}:${branch.longitude ?? ''}:${branch.province_code ?? ''}:${branch.city_code ?? ''}:${branch.district_code ?? ''}:${branch.village_code ?? ''}:${branch.postal_code ?? ''}:${branch.biteship_area_id ?? ''}:${branch.is_24_hours}:${branch.is_emergency_ready}:${branch.max_daily_grooming_bookings ?? ''}:${branch.is_active}:${Boolean(branch.is_primary)}`;
    if (lastBranchSync.current !== key) {
      lastBranchSync.current = key;
      resetEditForm({
        editName: branch.name,
        editIs24Hours: branch.is_24_hours,
        editIsEmergencyReady: branch.is_emergency_ready,
        editIsActive: branch.is_active,
        editIsPrimary: Boolean(branch.is_primary),
      });
      setEditAddress(branch.address ?? '');
      setEditPhone(branch.phone ?? '');
      setEditEmergencyPhone(branch.emergency_phone ?? '');
      setEditTimezone(branch.timezone || 'Asia/Jakarta');
      setMaxDailyGrooming(
        branch.max_daily_grooming_bookings != null
          ? String(branch.max_daily_grooming_bookings)
          : '',
      );
      setMaxDailyGroomingError(undefined);
      setEditRegion({
        province: branch.province_code ?? '',
        city: branch.city_code ?? '',
        district: branch.district_code ?? '',
        subdistrict: branch.village_code ?? '',
        postalCode: branch.postal_code ?? '',
        biteshipAreaId: branch.biteship_area_id ?? '',
      });
      const parsedLat = branch.latitude != null ? Number(branch.latitude) : NaN;
      const parsedLng = branch.longitude != null ? Number(branch.longitude) : NaN;
      setEditCoords(
        Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
          ? { lat: parsedLat, lng: parsedLng }
          : null,
      );
    }
  }, [branch, resetEditForm]);

  useEffect(() => {
    if (!branch || !hoursQuery.data) return;
    const key = `${branch.id}:${hoursQuery.dataUpdatedAt}`;
    if (lastHoursKey.current !== key) {
      lastHoursKey.current = key;
      const normalized = normalizeWeekHours(hoursQuery.data);
      setHours(normalized);
      setServerHours(normalized);
      setHourErrors({});
    }
  }, [branch, hoursQuery.data, hoursQuery.dataUpdatedAt]);

  const timezoneSelectOptions = useMemo(() => {
    if (editTimezone && !TIMEZONE_OPTIONS.some((o) => o.value === editTimezone)) {
      return [{ value: editTimezone, label: editTimezone }, ...TIMEZONE_OPTIONS];
    }
    return [...TIMEZONE_OPTIONS];
  }, [editTimezone]);

  const editProfileDirty =
    branch !== null &&
    (branch.name !== editForm.values.editName.trim() ||
      (branch.address ?? '') !== editAddress.trim() ||
      (branch.phone ?? '') !== editPhone.trim() ||
      (branch.emergency_phone ?? '') !== editEmergencyPhone.trim() ||
      (branch.timezone || 'Asia/Jakarta') !== editTimezone ||
      (branch.latitude ? Number(branch.latitude).toFixed(5) : '') !==
        (editCoords ? editCoords.lat.toFixed(5) : '') ||
      (branch.longitude ? Number(branch.longitude).toFixed(5) : '') !==
        (editCoords ? editCoords.lng.toFixed(5) : '') ||
      (branch.province_code ?? '') !== editRegion.province ||
      (branch.city_code ?? '') !== editRegion.city ||
      (branch.district_code ?? '') !== editRegion.district ||
      (branch.village_code ?? '') !== editRegion.subdistrict ||
      (branch.postal_code ?? '') !== editRegion.postalCode ||
      (branch.biteship_area_id ?? '') !== editRegion.biteshipAreaId ||
      branch.is_24_hours !== editForm.values.editIs24Hours ||
      branch.is_emergency_ready !== editForm.values.editIsEmergencyReady ||
      (branch.max_daily_grooming_bookings != null
        ? String(branch.max_daily_grooming_bookings)
        : '') !== maxDailyGrooming.trim() ||
      branch.is_active !== editForm.values.editIsActive ||
      Boolean(branch.is_primary) !== Boolean(editForm.values.editIsPrimary));

  const hoursDirty = branch !== null && JSON.stringify(hours) !== JSON.stringify(serverHours);
  useUnsavedChangesWarning(editProfileDirty || hoursDirty);

  const updateBranchMutation = useMutation({
    mutationFn: (values: BranchEditValues) =>
      apiRequest<BranchRow>(`/branches/${branchId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          name: values.editName,
          address: editAddress.trim() || null,
          phone: editPhone.trim() || null,
          emergency_phone: editEmergencyPhone.trim() || null,
          timezone: editTimezone,
          latitude: editCoords ? editCoords.lat.toFixed(6) : null,
          longitude: editCoords ? editCoords.lng.toFixed(6) : null,
          province_code: editRegion.province,
          city_code: editRegion.city,
          district_code: editRegion.district,
          village_code: editRegion.subdistrict,
          postal_code: editRegion.postalCode,
          biteship_area_id: editRegion.biteshipAreaId,
          is_24_hours: values.editIs24Hours,
          is_emergency_ready: values.editIsEmergencyReady,
          max_daily_grooming_bookings: maxDailyGrooming.trim()
            ? Number(maxDailyGrooming.trim())
            : null,
          is_active: values.editIsActive,
          ...(values.editIsPrimary && !branch?.is_primary ? { is_primary: true } : {}),
        },
      }),
    onSuccess: (_res, values) => {
      const wasReactivated = Boolean(branch && !branch.is_active && values.editIsActive);
      setPendingDeactivate(null);
      toast.success(
        wasReactivated
          ? 'Cabang berhasil diaktifkan kembali. Jika ingin menampilkannya lagi di Direktori Publik & Beranda, aktifkan di menu Toko Online.'
          : 'Profil cabang berhasil disimpan.',
      );
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'branches') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId, 'ecommerce-profile'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId, 'branch-operating-hours'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
    onError: (err) => {
      setPendingDeactivate(null);
      toast.error(describeApiError(err, 'Gagal menyimpan cabang.'));
    },
  });

  const saveHoursMutation = useMutation({
    mutationFn: (items: OperatingHourRow[]) =>
      apiRequest<OperatingHourRow[]>(`/branches/${branchId}/operating-hours`, {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: {
          hours: items.map((h) => ({
            day_of_week: h.day_of_week,
            is_closed: h.is_closed,
            open_time: h.is_closed ? null : (h.open_time ?? '08:00').slice(0, 5),
            close_time: h.is_closed ? null : (h.close_time ?? '20:00').slice(0, 5),
          })),
        },
      }),
    onSuccess: (res) => {
      const normalized = normalizeWeekHours(res.data);
      setHours(normalized);
      setServerHours(normalized);
      setHourErrors({});
      toast.success('Jam operasional 7 hari berhasil diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId, 'branch-operating-hours'),
      });
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan jam operasional cabang.')),
  });

  function handleUpdateBranch(e: FormEvent) {
    e.preventDefault();
    if (!branch || !canManage) return;
    const rawQuota = maxDailyGrooming.trim();
    let quotaInvalid = false;
    if (rawQuota !== '') {
      const parsedQuota = Number(rawQuota);
      if (
        !/^\d+$/.test(rawQuota) ||
        !Number.isInteger(parsedQuota) ||
        parsedQuota < 1 ||
        parsedQuota > 500
      ) {
        setMaxDailyGroomingError('Kuota harian harus berupa bilangan bulat antara 1 sampai 500.');
        quotaInvalid = true;
      }
    }
    if (!quotaInvalid) {
      setMaxDailyGroomingError(undefined);
    }
    const parsed = editForm.validate();
    if (!parsed || quotaInvalid) return;
    if (branch.is_active && !parsed.editIsActive) {
      setPendingDeactivate(parsed);
      return;
    }
    updateBranchMutation.mutate(parsed);
  }

  function updateDayRow(day: number, patch: Partial<OperatingHourRow>) {
    setHours((prev) => prev.map((row) => (row.day_of_week === day ? { ...row, ...patch } : row)));
    setHourErrors((prev) => {
      if (!prev[day]) return prev;
      const copy = { ...prev };
      delete copy[day];
      return copy;
    });
  }

  function applyMondayPreset(mode: 'weekdays' | 'all') {
    const monday = hours.find((h) => h.day_of_week === 1);
    if (!monday) return;
    setHours((prev) =>
      prev.map((row) => {
        const shouldApply =
          mode === 'all' ? true : row.day_of_week >= 1 && row.day_of_week <= 5;
        if (!shouldApply) return row;
        return {
          ...row,
          is_closed: monday.is_closed,
          open_time: monday.open_time,
          close_time: monday.close_time,
        };
      }),
    );
    setHourErrors({});
    toast.info(
      mode === 'weekdays'
        ? 'Jadwal hari Senin diterapkan ke seluruh hari kerja (Senin–Jumat).'
        : 'Jadwal hari Senin diterapkan ke seluruh 7 hari.',
    );
  }

  function handleSaveHours(e: FormEvent) {
    e.preventDefault();
    if (!branch || !canManage) return;
    const nextErrors: Record<number, string> = {};
    for (const h of hours) {
      if (!h.is_closed) {
        if (!h.open_time || !h.close_time) {
          nextErrors[h.day_of_week] = 'Jam buka dan jam tutup wajib diisi.';
        } else if (h.open_time >= h.close_time) {
          nextErrors[h.day_of_week] = 'Jam tutup harus lebih besar daripada jam buka.';
        }
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setHourErrors(nextErrors);
      return;
    }
    saveHoursMutation.mutate(hours);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke daftar cabang</span>
        </Link>
      </div>

      {branchesQuery.isLoading ? (
        <Panel>
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </Panel>
      ) : !branch ? (
        <Panel>
          <p className="text-sm text-ink-mute">Cabang tidak ditemukan.</p>
        </Panel>
      ) : (
        <>
          <Panel
            title={`Profil cabang: ${branch.name}`}
            description={`Kode ${branch.code} · Perbarui identitas operasional dan status aktif cabang.`}
          >
            <form noValidate onSubmit={handleUpdateBranch} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  placeholder="Masukkan nama cabang"
                  name="editName"
                  label="Nama cabang"
                  disabled={!canManage}
                  value={editForm.values.editName}
                  error={editForm.errors.editName}
                  onChange={(e) => editForm.setValue('editName', e.target.value)}
                  onBlur={() => editForm.blur('editName')}
                />
                <SelectField
                  name="editTimezone"
                  label="Zona waktu cabang"
                  disabled={!canManage}
                  value={editTimezone}
                  onChange={(e) => setEditTimezone(e.target.value)}
                  options={timezoneSelectOptions}
                />
              </div>

              <TextField
                placeholder="Masukkan alamat lengkap cabang"
                name="editAddress"
                label="Alamat jalan cabang"
                disabled={!canManage}
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  placeholder="0812xxxxxxxx"
                  name="editPhone"
                  label="Nomor telepon / WhatsApp cabang"
                  disabled={!canManage}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
                <TextField
                  placeholder="0811xxxxxxxx"
                  name="editEmergencyPhone"
                  label="Nomor telepon darurat / IGD (Opsional)"
                  disabled={!canManage}
                  value={editEmergencyPhone}
                  onChange={(e) => setEditEmergencyPhone(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-line bg-paper/40 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-forest-800">
                  Wilayah Administratif &amp; Area Pengiriman
                </p>
                <IndonesiaRegionFields
                  idPrefix="br-edit"
                  disabled={!canManage}
                  value={editRegion}
                  onChange={setEditRegion}
                />
              </div>

              <LocationPinPicker
                value={editCoords}
                disabled={!canManage}
                suggestedAddressQuery={suggestedAddressQuery}
                allowClear
                onChange={(pt) => setEditCoords(pt)}
              />

              <div className="space-y-3">
                <TextField
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  name="maxDailyGrooming"
                  label="Kuota Maksimal Grooming / Hari (Opsional)"
                  placeholder="Kosong = tanpa batas"
                  hint="Batasi jumlah antrean grooming aktif per hari di cabang ini. Kosongkan jika tanpa batas."
                  disabled={!canManage}
                  value={maxDailyGrooming}
                  error={maxDailyGroomingError}
                  onChange={(e) => {
                    setMaxDailyGrooming(e.target.value);
                    if (maxDailyGroomingError) setMaxDailyGroomingError(undefined);
                  }}
                />
                <CheckboxField
                  name="editIs24Hours"
                  label="Buka 24 jam"
                  disabled={!canManage}
                  checked={editForm.values.editIs24Hours}
                  onChange={(e) => editForm.setValue('editIs24Hours', e.target.checked)}
                />
                <CheckboxField
                  name="editIsEmergencyReady"
                  label="Siap menerima kasus darurat (IGD)"
                  disabled={!canManage}
                  checked={editForm.values.editIsEmergencyReady}
                  onChange={(e) => editForm.setValue('editIsEmergencyReady', e.target.checked)}
                />
                <CheckboxField
                  name="editIsActive"
                  label="Cabang aktif beroperasi"
                  description={
                    branch.is_primary
                      ? 'Cabang utama tidak dapat dinonaktifkan sebelum cabang aktif lain ditetapkan sebagai cabang utama.'
                      : undefined
                  }
                  disabled={!canManage || Boolean(branch.is_primary)}
                  checked={editForm.values.editIsActive}
                  onChange={(e) => editForm.setValue('editIsActive', e.target.checked)}
                />
                <CheckboxField
                  name="editIsPrimary"
                  label="Tetapkan sebagai Cabang Utama"
                  description={
                    branch.is_primary
                      ? 'Cabang ini adalah Cabang Utama aktif dan selalu dipertahankan aktif saat downgrade paket.'
                      : 'Jika dicentang, cabang ini menggantikan cabang utama sebelumnya dan otomatis aktif.'
                  }
                  disabled={!canManage || Boolean(branch.is_primary)}
                  checked={Boolean(editForm.values.editIsPrimary)}
                  onChange={(e) => {
                    editForm.setValue('editIsPrimary', e.target.checked);
                    if (e.target.checked) {
                      editForm.setValue('editIsActive', true);
                    }
                  }}
                />
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
                  <Link
                    href={backHref}
                    className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                  >
                    Batal
                  </Link>
                  <Button
                    type="submit"
                    disabled={!editProfileDirty}
                    loading={updateBranchMutation.isPending}
                    loadingText="Menyimpan…"
                  >
                    Simpan profil
                  </Button>
                </div>
              )}
            </form>
          </Panel>

          <Panel
            title="Jam operasional 7 hari"
            description="Atur jam buka dan tutup untuk setiap hari dalam seminggu."
            actions={<Clock className="h-4 w-4 text-forest-700" aria-hidden="true" />}
          >
            {hoursQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : hoursQuery.isError ? (
              <ErrorState error={hoursQuery.error} onRetry={() => void hoursQuery.refetch()} />
            ) : (
              <form noValidate onSubmit={handleSaveHours} className="space-y-4">
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper/45 px-3 py-2">
                    <span className="text-xs font-medium text-ink-soft">Preset cepat:</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => applyMondayPreset('weekdays')}
                    >
                      Terapkan Senin ke Semua Hari Kerja
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => applyMondayPreset('all')}
                    >
                      Terapkan ke Semua Hari
                    </Button>
                  </div>
                )}
                <div className="divide-y divide-line rounded-lg border border-line bg-paper/30">
                  {hours.map((row) => {
                    const err = hourErrors[row.day_of_week];
                    return (
                      <div
                        key={row.day_of_week}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-4 sm:w-44">
                          <span className="w-16 text-sm font-medium text-ink">
                            {DAY_NAMES[row.day_of_week]}
                          </span>
                          <CheckboxField
                            name={`hour-closed-${row.day_of_week}`}
                            label="Tutup"
                            disabled={!canManage}
                            checked={row.is_closed}
                            onChange={(e) =>
                              updateDayRow(row.day_of_week, { is_closed: e.target.checked })
                            }
                          />
                        </div>

                        <div className="flex flex-col gap-1 sm:items-end">
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              aria-label={`Jam buka ${DAY_NAMES[row.day_of_week]}`}
                              aria-invalid={err ? true : undefined}
                              disabled={!canManage || row.is_closed}
                              value={row.open_time ?? '08:00'}
                              onChange={(e) =>
                                updateDayRow(row.day_of_week, { open_time: e.target.value })
                              }
                              className={cn(
                                'h-9 rounded-md border bg-white px-2.5 font-mono text-sm text-ink focus:outline-none focus:ring-2 disabled:bg-paper-deep disabled:text-ink-mute',
                                err
                                  ? 'border-danger-500 bg-danger-50/40 focus:ring-danger-500/20'
                                  : 'border-line-strong focus:border-forest-600 focus:ring-forest-600/20',
                              )}
                            />
                            <span className="text-xs text-ink-mute">s/d</span>
                            <input
                              type="time"
                              aria-label={`Jam tutup ${DAY_NAMES[row.day_of_week]}`}
                              aria-invalid={err ? true : undefined}
                              disabled={!canManage || row.is_closed}
                              value={row.close_time ?? '20:00'}
                              onChange={(e) =>
                                updateDayRow(row.day_of_week, { close_time: e.target.value })
                              }
                              className={cn(
                                'h-9 rounded-md border bg-white px-2.5 font-mono text-sm text-ink focus:outline-none focus:ring-2 disabled:bg-paper-deep disabled:text-ink-mute',
                                err
                                  ? 'border-danger-500 bg-danger-50/40 focus:ring-danger-500/20'
                                  : 'border-line-strong focus:border-forest-600 focus:ring-forest-600/20',
                              )}
                            />
                          </div>
                          {err && (
                            <p role="alert" className="text-xs text-danger-600">
                              {err}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <Link
                      href={backHref}
                      className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                    >
                      Batal
                    </Link>
                    <Button
                      type="submit"
                      disabled={!hoursDirty}
                      loading={saveHoursMutation.isPending}
                      loadingText="Menyimpan jam…"
                    >
                      Simpan jam operasional
                    </Button>
                  </div>
                )}
              </form>
            )}
          </Panel>

          <BranchHolidaysSection
            organizationId={orgId}
            branchId={branch.id}
            canManage={canManage}
          />

          <BranchStaticQrisSection
            organizationId={orgId}
            branchId={branch.id}
            branchName={branch.name}
            currentFileAssetId={branch.static_qris_file_asset_id}
            currentMerchantName={branch.static_qris_merchant_name}
            canManage={canManage}
            onUpdated={() => {
              void queryClient.invalidateQueries({
                queryKey: tenantQueryKey(orgId, null, 'branches'),
              });
            }}
          />

          <ConfirmDialog
            open={Boolean(pendingDeactivate)}
            tone="danger"
            title="Nonaktifkan cabang ini?"
            description={
              <>
                Cabang <strong>{branch.name}</strong> tidak lagi muncul sebagai cabang aktif di
                pilihan ruang kerja dan otomatis disembunyikan dari Direktori Publik, Beranda, Toko
                Online, serta Booking Online. Riwayat data tetap aman dan cabang dapat diaktifkan
                kembali kapan saja.
              </>
            }
            confirmLabel="Ya, nonaktifkan"
            loading={updateBranchMutation.isPending}
            onCancel={() => setPendingDeactivate(null)}
            onConfirm={() => {
              if (pendingDeactivate) updateBranchMutation.mutate(pendingDeactivate);
            }}
          />
        </>
      )}
    </div>
  );
}
