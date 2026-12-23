'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ExternalLink, Film, Globe, Save } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CourierProvider, PublicDirectoryBranch } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { BranchGalleryManager } from './branch-gallery-manager';
import { BranchPromoKitPanel } from './branch-promo-kit-panel';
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

  const courierCatalogQuery = useQuery({
    queryKey: ['public', 'couriers-catalog'],
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{
          biteship_live: boolean;
          couriers: Array<{
            provider: CourierProvider;
            courier_name: string;
            service_label: string;
            eta_label: string;
            live_from_biteship: boolean;
          }>;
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
          video_url: values.video_url || '',
          instagram_handle: values.instagram_handle || '',
          tiktok_handle: values.tiktok_handle || '',
          website_url: values.website_url || '',
          is_featured: values.is_featured,
          featured_tagline: values.featured_tagline || '',
          featured_until: values.featured_until ? `${values.featured_until}T23:59:59.000Z` : '',
        },
      }),
    onSuccess: () => {
      toast.success('Profil direktori publik, media & slot promosi cabang berhasil disimpan.');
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
    <div className="space-y-6">
      <Panel
        title="Pengaturan Direktori Publik & Etalase Toko"
        description="Atur visibilitas cabang pada direktori lokasi, pencari IGD 24 jam, booking online, tautan video/sosmed, slot Mitra Unggulan, serta kurir pengiriman."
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

          {/* Video Profil & Media Sosial */}
          <div className="space-y-3 rounded-xl border border-line bg-paper/30 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <Film className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Video Profil & Tautan Resmi Cabang (SEO & Kepercayaan)</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="URL Video Tur Lokasi (YouTube / Vimeo / MP4)"
                htmlFor="sp-video"
                error={form.errors.video_url}
              >
                <Input
                  id="sp-video"
                  disabled={!canManage}
                  placeholder="https://youtube.com/watch?v=…"
                  value={form.values.video_url}
                  onChange={(e) => form.setValue('video_url', e.target.value)}
                />
              </Field>
              <Field
                label="Website Resmi Cabang (opsional)"
                htmlFor="sp-web"
                error={form.errors.website_url}
              >
                <Input
                  id="sp-web"
                  disabled={!canManage}
                  placeholder="https://klinikanda.com"
                  value={form.values.website_url}
                  onChange={(e) => form.setValue('website_url', e.target.value)}
                />
              </Field>
              <Field
                label="Akun Instagram (opsional)"
                htmlFor="sp-ig"
                error={form.errors.instagram_handle}
              >
                <Input
                  id="sp-ig"
                  disabled={!canManage}
                  placeholder="Contoh: @pawcare.kemang"
                  value={form.values.instagram_handle}
                  onChange={(e) => form.setValue('instagram_handle', e.target.value)}
                />
              </Field>
              <Field
                label="Akun TikTok (opsional)"
                htmlFor="sp-tt"
                error={form.errors.tiktok_handle}
              >
                <Input
                  id="sp-tt"
                  disabled={!canManage}
                  placeholder="Contoh: @pawcare.kemang"
                  value={form.values.tiktok_handle}
                  onChange={(e) => form.setValue('tiktok_handle', e.target.value)}
                />
              </Field>
            </div>
          </div>

          {/* Slot Promosi Mitra Unggulan (Featured Ads) */}
          <div className="space-y-3 rounded-xl border border-warn-500/40 bg-warn-50/45 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-warn-800">
              <Award className="h-4 w-4" aria-hidden="true" />
              <span>Slot Promosi Mitra Unggulan (Featured Partner)</span>
            </div>
            <CheckboxField
              name="sp-featured"
              label="Aktifkan Lencana Mitra Unggulan & Prioritas Teratas"
              description="Cabang diprioritaskan tampil di urutan teratas beranda, direktori kota, serta mendapat sorotan pita emas."
              disabled={!canManage}
              checked={form.values.is_featured}
              onChange={(e) => form.setValue('is_featured', e.target.checked)}
            />
            {form.values.is_featured && (
              <div className="grid gap-4 pt-1 sm:grid-cols-2">
                <Field
                  label="Tagline Promosi Singkat"
                  htmlFor="sp-feat-tag"
                  error={form.errors.featured_tagline}
                >
                  <Input
                    id="sp-feat-tag"
                    disabled={!canManage}
                    placeholder="Contoh: Gratis cek kesehatan dasar setiap grooming minggu ini!"
                    value={form.values.featured_tagline}
                    onChange={(e) => form.setValue('featured_tagline', e.target.value)}
                  />
                </Field>
                <Field
                  label="Aktif Sampai Tanggal (opsional)"
                  htmlFor="sp-feat-until"
                  error={form.errors.featured_until}
                >
                  <Input
                    id="sp-feat-until"
                    type="date"
                    disabled={!canManage}
                    placeholder="Pilih tanggal berakhir promosi…"
                    value={form.values.featured_until}
                    onChange={(e) => form.setValue('featured_until', e.target.value)}
                  />
                </Field>
              </div>
            )}
          </div>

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-[13px] font-medium text-ink">
                Kurir pengiriman yang didukung cabang ini
              </legend>
              {courierCatalogQuery.data?.biteship_live ? (
                <Badge tone="ok">Kurir Pihak Ketiga Terhubung Biteship Live</Badge>
              ) : (
                <Badge tone="neutral">Pilih kurir aktif (internal / pihak ketiga)</Badge>
              )}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {SUPPORTED_COURIER_CHOICES.map((c) => {
                const liveEntry = courierCatalogQuery.data?.couriers.find(
                  (item) => item.provider === c.value,
                );
                const labelText = liveEntry ? liveEntry.service_label : c.label;
                const descText = liveEntry
                  ? `${liveEntry.eta_label}${liveEntry.live_from_biteship ? ' · Biteship Live' : ''}`
                  : c.value === 'SELF_PICKUP'
                    ? 'Pelanggan ambil di kasir'
                    : 'Kurir internal milik cabang';
                return (
                  <CheckboxField
                    key={c.value}
                    name={`courier-${c.value}`}
                    label={labelText}
                    description={descText}
                    disabled={!canManage}
                    checked={couriers.includes(c.value)}
                    onChange={() => toggleCourier(c.value)}
                  />
                );
              })}
            </div>
          </fieldset>

          {canManage && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-mute">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Otomatis masuk sitemap Google & Schema.org saat publik aktif.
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
      </Panel>

      {/* Galeri Foto Multi-Sisi Cabang */}
      <BranchGalleryManager
        orgId={orgId}
        branchId={branchId}
        photos={profileQuery.data?.gallery_photos ?? []}
        canManage={canManage}
      />

      {/* Poster Cetak QR A5/A4 & Widget Embed Website */}
      {profileQuery.data && <BranchPromoKitPanel profile={profileQuery.data} />}
    </div>
  );
}
