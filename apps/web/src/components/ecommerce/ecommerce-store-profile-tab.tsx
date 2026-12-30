'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Globe, Save } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CourierProvider, PublicDirectoryBranch } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { BranchGalleryManager } from './branch-gallery-manager';
import { normalizeClientCouriers, STORE_PROFILE_INITIAL } from './ecommerce.constants';
import { storeProfileSchema, type StoreProfileValues } from './ecommerce.schemas';
import type { CourierCatalogEntry, EcommerceStoreProfileTabProps } from './ecommerce.types';
import { StoreProfileIdentityCard } from './store-profile-identity-card';
import { StoreProfileLogisticsCard } from './store-profile-logistics-card';
import { StoreProfileVisibilityCard } from './store-profile-visibility-card';

export function EcommerceStoreProfileTab({
  orgId,
  orgSlug,
  branchId,
  branchCode,
  canManage,
}: EcommerceStoreProfileTabProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(storeProfileSchema, STORE_PROFILE_INITIAL);
  const resetForm = form.reset;
  const [couriers, setCouriers] = useState<CourierProvider[]>([
    'SELF_PICKUP',
    'BRANCH_DRIVER',
    'GOJEK',
  ]);
  const [courierError, setCourierError] = useState<string | null>(null);

  const courierCatalogQuery = useQuery({
    queryKey: ['public', 'couriers-catalog'],
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{
          biteship_live: boolean;
          couriers: CourierCatalogEntry[];
        }>('/public/couriers/catalog')
      ).data,
  });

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
      require_booking_deposit: Boolean(p.require_booking_deposit),
      booking_deposit_type: p.booking_deposit_type === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED',
      booking_deposit_value: String(Number(p.booking_deposit_value ?? 0)),
      delivery_radius_km: p.delivery_radius_km ?? '15',
      base_shipping_fee: String(Number(p.base_shipping_fee ?? 0)),
      video_url: p.video_url ?? '',
      instagram_handle: p.instagram_handle ?? '',
      tiktok_handle: p.tiktok_handle ?? '',
      website_url: p.website_url ?? '',
      is_featured: Boolean(p.is_featured),
      featured_tagline: p.featured_tagline ?? '',
      featured_until: p.featured_until ? p.featured_until.slice(0, 10) : '',
    });
    setCouriers(normalizeClientCouriers(p.supported_couriers ?? []));
    setCourierError(null);
  }, [profileQuery.data, resetForm]);

  const saveMutation = useMutation({
    mutationFn: (values: StoreProfileValues) => {
      const normalizedCouriers = normalizeClientCouriers(couriers);
      return apiRequest<PublicDirectoryBranch>('/ecommerce/store-profile', {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: {
          is_listed: values.is_listed,
          headline: values.headline || undefined,
          description: values.description || undefined,
          accepts_online_booking: values.accepts_online_booking,
          accepts_ecommerce: values.accepts_ecommerce,
          require_booking_deposit: values.require_booking_deposit,
          booking_deposit_type: values.booking_deposit_type,
          booking_deposit_value: values.booking_deposit_value.trim() || '0',
          delivery_radius_km: values.delivery_radius_km || undefined,
          base_shipping_fee: values.base_shipping_fee || '0',
          supported_couriers: normalizedCouriers,
          video_url: values.video_url || '',
          instagram_handle: values.instagram_handle || '',
          tiktok_handle: values.tiktok_handle || '',
          website_url: values.website_url || '',
        },
      });
    },
    onSuccess: () => {
      toast.success('Profil direktori publik, aturan booking, dan kurir cabang berhasil disimpan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
      });
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'branches') });
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan profil toko online.')),
  });

  function toggleCourier(code: CourierProvider) {
    const canonical = normalizeClientCouriers([code])[0] ?? code.toUpperCase();
    setCouriers((prev) => {
      const normalizedPrev = normalizeClientCouriers(prev);
      const next = normalizedPrev.includes(canonical)
        ? normalizedPrev.filter((item) => item !== canonical)
        : [...normalizedPrev, canonical];
      if (next.length > 0) setCourierError(null);
      return next;
    });
  }

  function handleFormSubmit(values: StoreProfileValues) {
    const normalized = normalizeClientCouriers(couriers);
    if (values.accepts_ecommerce && normalized.length === 0) {
      setCourierError(
        'Pilih minimal 1 metode pengiriman/kurir ketika Belanja Toko Online aktif.',
      );
      toast.error('Pilih minimal 1 metode pengiriman/kurir ketika Belanja Toko Online aktif.');
      return;
    }
    setCourierError(null);
    const normalizedValues: StoreProfileValues = !values.require_booking_deposit
      ? {
          ...values,
          booking_deposit_value: values.booking_deposit_value.trim() || '0',
        }
      : values;
    saveMutation.mutate(normalizedValues);
  }

  if (profileQuery.isLoading) return <Skeleton className="h-72 w-full" />;
  if (profileQuery.isError) {
    return <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />;
  }

  const isPublicLive = Boolean(profileQuery.data?.is_listed);
  const formValues: StoreProfileValues = {
    is_listed: form.values.is_listed,
    headline: form.values.headline ?? '',
    description: form.values.description ?? '',
    accepts_online_booking: form.values.accepts_online_booking ?? true,
    accepts_ecommerce: form.values.accepts_ecommerce ?? false,
    require_booking_deposit: form.values.require_booking_deposit ?? false,
    booking_deposit_type: form.values.booking_deposit_type ?? 'FIXED',
    booking_deposit_value: form.values.booking_deposit_value ?? '0',
    delivery_radius_km: form.values.delivery_radius_km ?? '',
    base_shipping_fee: form.values.base_shipping_fee ?? '',
    video_url: form.values.video_url ?? '',
    instagram_handle: form.values.instagram_handle ?? '',
    tiktok_handle: form.values.tiktok_handle ?? '',
    website_url: form.values.website_url ?? '',
    is_featured: form.values.is_featured ?? false,
    featured_tagline: form.values.featured_tagline ?? '',
    featured_until: form.values.featured_until ?? '',
  };

  return (
    <div className="space-y-6">
      {/* Header Ringkas Profil Publik */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-4 shadow-2xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">
              Pengaturan Profil Toko &amp; Direktori Publik
            </h2>
            <Badge tone={isPublicLive ? 'ok' : 'warn'}>
              {isPublicLive ? 'Tayang di Direktori Publik' : 'Tersembunyi (Draft)'}
            </Badge>
          </div>
          <p className="text-xs text-ink-soft">
            Kelola visibilitas cabang, aturan DP booking hybrid, identitas media sosial, kurir
            pengiriman, dan galeri foto.
          </p>
        </div>

        {branchCode &&
          (isPublicLive ? (
            <Link
              href={`/stores/${orgSlug}/${branchCode}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/30 bg-forest-50 px-3.5 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-100"
            >
              <span>Lihat Halaman Publik</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span
              title="Aktifkan & simpan Tampilkan di Direktori Publik untuk membuka halaman publik cabang"
              className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper px-3.5 text-xs font-medium text-ink-mute"
            >
              <span>Halaman Publik Belum Aktif</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
            </span>
          ))}
      </div>

      <form noValidate onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-6">
        <StoreProfileVisibilityCard
          values={formValues}
          errors={form.errors}
          canManage={canManage}
          isFeatured={Boolean(profileQuery.data?.is_featured)}
          featuredTagline={profileQuery.data?.featured_tagline ?? null}
          onChange={(key, value) => form.setValue(key, value)}
        />

        <StoreProfileIdentityCard
          values={formValues}
          errors={form.errors}
          canManage={canManage}
          onChange={(key, value) => form.setValue(key, value)}
        />

        <StoreProfileLogisticsCard
          values={formValues}
          errors={form.errors}
          couriers={couriers}
          courierError={courierError}
          biteshipLive={Boolean(courierCatalogQuery.data?.biteship_live)}
          catalogCouriers={courierCatalogQuery.data?.couriers ?? []}
          canManage={canManage}
          onChange={(key, value) => form.setValue(key, value)}
          onToggleCourier={toggleCourier}
        />

        {canManage && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-200 bg-forest-50/55 px-5 py-3.5">
            <span className="inline-flex items-center gap-2 text-xs text-ink-soft">
              <Globe className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <span>
                Perubahan otomatis memperbarui halaman publik, sitemap Google &amp; pratinjau
                booking cabang.
              </span>
            </span>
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

      {/* Kartu 4: Galeri Foto Cabang (X/12) */}
      <BranchGalleryManager
        orgId={orgId}
        branchId={branchId}
        photos={profileQuery.data?.gallery_photos ?? []}
        canManage={canManage}
      />
    </div>
  );
}
