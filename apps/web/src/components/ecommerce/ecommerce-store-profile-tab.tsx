'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Save } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CourierProvider, PublicDirectoryBranch } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { STORE_PROFILE_INITIAL, SUPPORTED_COURIER_CHOICES } from './ecommerce.constants';
import { storeProfileSchema, type StoreProfileValues } from './ecommerce.schemas';

export function EcommerceStoreProfileTab({
  orgId,
  orgSlug,
  branchId,
  branchCode,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchCode: string | undefined;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const form = useZodForm(storeProfileSchema, STORE_PROFILE_INITIAL);
  const resetForm = form.reset;
  const [couriers, setCouriers] = useState<CourierProvider[]>([
    'SELF_PICKUP',
    'BRANCH_DRIVER',
    'GOSEND',
  ]);

  const profileQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<PublicDirectoryBranch | null>('/ecommerce/store-profile', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    resetForm({
      is_listed: p.is_listed,
      headline: p.headline ?? '',
      description: p.description ?? '',
      accepts_online_booking: p.accepts_online_booking,
      accepts_ecommerce: p.accepts_ecommerce,
      delivery_radius_km: p.delivery_radius_km ?? '15',
      base_shipping_fee: String(Number(p.base_shipping_fee ?? 0)),
    });
    if (p.supported_couriers.length > 0) {
      setCouriers(p.supported_couriers as CourierProvider[]);
    }
  }, [profileQuery.data, resetForm]);

  const saveMutation = useMutation({
    mutationFn: (values: StoreProfileValues) =>
      apiRequest<PublicDirectoryBranch>('/ecommerce/store-profile', {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: {
          is_listed: values.is_listed,
          headline: values.headline || undefined,
          description: values.description || undefined,
          accepts_online_booking: values.accepts_online_booking,
          accepts_ecommerce: values.accepts_ecommerce,
          delivery_radius_km: values.delivery_radius_km || undefined,
          base_shipping_fee: values.base_shipping_fee || '0',
          supported_couriers: couriers,
        },
      }),
    onSuccess: () => {
      toast.success('Profil direktori publik & toko online cabang berhasil disimpan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan profil toko online.')),
  });

  function toggleCourier(code: CourierProvider) {
    setCouriers((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  if (profileQuery.isLoading) return <Skeleton className="h-72 w-full" />;
  if (profileQuery.isError) {
    return <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />;
  }

  return (
    <Panel
      title="Pengaturan Direktori Publik & Etalase Toko"
      description="Atur visibilitas cabang pada direktori lokasi, pencari IGD 24 jam, booking online, serta kurir pengiriman."
      actions={
        branchCode ? (
          <Link
            href={`/stores/${orgSlug}/${branchCode}`}
            target="_blank"
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-paper-deep"
          >
            <span>Lihat Halaman Publik</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : undefined
      }
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
        className="space-y-5"
      >
        <div className="grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-3">
          <CheckboxField
            name="sp-listed"
            label="Tampilkan di Direktori Publik"
            description="Cabang muncul di /discover & /emergency."
            disabled={!canManage}
            checked={form.values.is_listed}
            onChange={(e) => form.setValue('is_listed', e.target.checked)}
          />
          <CheckboxField
            name="sp-booking"
            label="Terima Booking Online 24/7"
            description="Pemilik hewan bisa pesan jadwal langsung."
            disabled={!canManage}
            checked={form.values.accepts_online_booking}
            onChange={(e) => form.setValue('accepts_online_booking', e.target.checked)}
          />
          <CheckboxField
            name="sp-ecom"
            label="Aktifkan Belanja Toko Online"
            description="Buka katalog produk ritel & checkout kurir."
            disabled={!canManage}
            checked={form.values.accepts_ecommerce}
            onChange={(e) => form.setValue('accepts_ecommerce', e.target.checked)}
          />
        </div>

        <Field label="Judul singkat etalase" htmlFor="sp-headline" error={form.errors.headline}>
          <Input
            id="sp-headline"
            disabled={!canManage}
            placeholder="Contoh: Klinik Hewan & IGD 24 Jam Terpercaya"
            value={form.values.headline}
            onChange={(e) => form.setValue('headline', e.target.value)}
          />
        </Field>

        <Field
          label="Deskripsi layanan & fasilitas"
          htmlFor="sp-desc"
          error={form.errors.description}
        >
          <Textarea
            id="sp-desc"
            rows={3}
            disabled={!canManage}
            placeholder="Jelaskan keunggulan layanan, dokter jaga, grooming, serta produk pakan yang tersedia…"
            value={form.values.description}
            onChange={(e) => form.setValue('description', e.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Radius layanan kurir cabang (km)"
            htmlFor="sp-rad"
            error={form.errors.delivery_radius_km}
          >
            <Input
              id="sp-rad"
              disabled={!canManage}
              placeholder="Contoh: 15"
              value={form.values.delivery_radius_km}
              onChange={(e) => form.setValue('delivery_radius_km', e.target.value)}
            />
          </Field>
          <Field
            label="Ongkir dasar kurir cabang (Rp)"
            htmlFor="sp-fee"
            error={form.errors.base_shipping_fee}
          >
            <Input
              id="sp-fee"
              disabled={!canManage}
              placeholder="Contoh: 15000"
              value={form.values.base_shipping_fee}
              onChange={(e) => form.setValue('base_shipping_fee', e.target.value)}
            />
          </Field>
        </div>

        <fieldset className="space-y-2.5">
          <legend className="text-[13px] font-medium text-ink">
            Kurir pengiriman yang didukung
          </legend>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {SUPPORTED_COURIER_CHOICES.map((c) => (
              <CheckboxField
                key={c.value}
                name={`courier-${c.value}`}
                label={c.label}
                disabled={!canManage}
                checked={couriers.includes(c.value)}
                onChange={() => toggleCourier(c.value)}
              />
            ))}
          </div>
        </fieldset>

        {canManage && (
          <div className="flex justify-end border-t border-line pt-4">
            <Button
              type="submit"
              loading={saveMutation.isPending}
              iconLeft={<Save className="h-4 w-4" />}
            >
              Simpan Pengaturan Toko
            </Button>
          </div>
        )}
      </form>
    </Panel>
  );
}
