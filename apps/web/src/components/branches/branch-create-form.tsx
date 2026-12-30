'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useMemo, useState } from 'react';
import { LocationPinPicker } from '@/components/maps/location-pin-picker';
import type { GeoPoint } from '@/components/maps/map.types';
import { TIMEZONE_OPTIONS } from '@/components/settings/settings.constants';
import {
  type BranchCreateDrawerValues,
  branchCreateDrawerSchema,
} from '@/components/settings/settings.schemas';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { EMPTY_INDONESIA_REGION } from '@/components/shared/indonesia-region-fields.constants';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import { CheckboxField, SelectField, TextField } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function BranchCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/branches`;

  const form = useZodForm(branchCreateDrawerSchema, {
    code: '',
    name: '',
    is24Hours: false,
    isEmergencyReady: false,
    isPrimary: false,
  });
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [timezone, setTimezone] = useState('Asia/Jakarta');
  const [maxDailyGrooming, setMaxDailyGrooming] = useState('');
  const [maxDailyGroomingError, setMaxDailyGroomingError] = useState<string | undefined>();
  const [region, setRegion] = useState<IndonesiaRegionValue>({ ...EMPTY_INDONESIA_REGION });
  const [coords, setCoords] = useState<GeoPoint | null>(null);

  const suggestedAddressQuery = useMemo(
    () =>
      [address, region.subdistrict, region.district, region.city, region.province]
        .map((v) => v.trim())
        .filter(Boolean)
        .join(', '),
    [address, region],
  );

  const createMutation = useMutation({
    mutationFn: (v: BranchCreateDrawerValues) =>
      apiRequest('/branches', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(v.code.trim() ? { code: v.code.trim().toUpperCase() } : {}),
          name: v.name,
          address: address.trim() || undefined,
          phone: phone.trim() || undefined,
          emergency_phone: emergencyPhone.trim() || undefined,
          timezone: timezone || undefined,
          latitude: coords ? coords.lat.toFixed(6) : undefined,
          longitude: coords ? coords.lng.toFixed(6) : undefined,
          province_code: region.province || undefined,
          city_code: region.city || undefined,
          district_code: region.district || undefined,
          village_code: region.subdistrict || undefined,
          postal_code: region.postalCode || undefined,
          biteship_area_id: region.biteshipAreaId || undefined,
          is_24_hours: v.is24Hours,
          is_emergency_ready: v.isEmergencyReady,
          is_primary: Boolean(v.isPrimary),
          max_daily_grooming_bookings:
            maxDailyGrooming.trim() === '' ? null : Number(maxDailyGrooming.trim()),
        },
      }),
    onSuccess: () => {
      toast.success('Cabang baru beserta jadwal jam operasional 7 hari berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'branches') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan cabang.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const rawQuota = maxDailyGrooming.trim();
    if (rawQuota !== '') {
      const parsedQuota = Number(rawQuota);
      if (
        !/^\d+$/.test(rawQuota) ||
        !Number.isInteger(parsedQuota) ||
        parsedQuota < 1 ||
        parsedQuota > 500
      ) {
        setMaxDailyGroomingError('Kuota harian harus berupa bilangan bulat antara 1 sampai 500.');
        return;
      }
    }
    setMaxDailyGroomingError(undefined);
    const parsed = form.validate();
    if (parsed) createMutation.mutate(parsed);
  }

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar cabang"
      title="Tambah cabang baru"
      description="Kuota cabang menyesuaikan paket langganan aktif; jadwal 7 hari standar dibuat otomatis."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="code"
            label="Kode cabang (Opsional)"
            placeholder="Kosongkan untuk otomatis (mis. CBG-MNT-001)"
            className="font-mono uppercase"
            value={form.values.code}
            error={form.errors.code}
            onChange={(e) => form.setValue('code', e.target.value.toUpperCase())}
            onBlur={() => form.blur('code')}
          />
          <TextField
            name="name"
            label="Nama cabang"
            placeholder="Cabang Jakarta Selatan"
            value={form.values.name}
            error={form.errors.name}
            onChange={(e) => form.setValue('name', e.target.value)}
            onBlur={() => form.blur('name')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="address"
            label="Alamat jalan cabang"
            placeholder="Jl. Kemang Raya No. 88"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <SelectField
            name="timezone"
            label="Zona waktu cabang"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            options={[...TIMEZONE_OPTIONS]}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="phone"
            label="Nomor telepon / WhatsApp cabang"
            placeholder="0812xxxxxxxx"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <TextField
            name="emergencyPhone"
            label="Nomor telepon darurat / IGD (Opsional)"
            placeholder="0811xxxxxxxx"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
          />
        </div>

        <div className="rounded-xl border border-line bg-paper/40 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-forest-800">
            Wilayah Administratif &amp; Area Pengiriman
          </p>
          <IndonesiaRegionFields idPrefix="br-new" value={region} onChange={setRegion} />
        </div>

        <LocationPinPicker
          value={coords}
          onChange={(pt) => setCoords(pt)}
          suggestedAddressQuery={suggestedAddressQuery}
          allowClear
        />

        <div className="space-y-3 border-t border-line pt-4">
          <TextField
            type="number"
            min={1}
            max={500}
            step={1}
            name="maxDailyGrooming"
            label="Kuota Maksimal Grooming / Hari (Opsional)"
            placeholder="Kosong = tanpa batas"
            hint="Batasi jumlah antrean grooming aktif per hari di cabang ini. Kosongkan jika tanpa batas."
            value={maxDailyGrooming}
            error={maxDailyGroomingError}
            onChange={(e) => {
              setMaxDailyGrooming(e.target.value);
              if (maxDailyGroomingError) setMaxDailyGroomingError(undefined);
            }}
          />
          <CheckboxField
            name="is24Hours"
            label="Buka 24 jam"
            checked={form.values.is24Hours}
            onChange={(e) => form.setValue('is24Hours', e.target.checked)}
          />
          <CheckboxField
            name="isEmergencyReady"
            label="Siap menerima kasus darurat (IGD)"
            checked={form.values.isEmergencyReady}
            onChange={(e) => form.setValue('isEmergencyReady', e.target.checked)}
          />
          <CheckboxField
            name="isPrimary"
            label="Jadikan sebagai Cabang Utama"
            description="Cabang utama tetap dipertahankan aktif secara otomatis apabila kuota cabang diturunkan (downgrade paket)."
            checked={Boolean(form.values.isPrimary)}
            onChange={(e) => form.setValue('isPrimary', e.target.checked)}
          />
        </div>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan cabang"
          loading={createMutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
