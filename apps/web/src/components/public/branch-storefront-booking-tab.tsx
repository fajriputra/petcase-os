'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarCheck2, CalendarPlus, QrCode, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BookingDepositPaymentCard } from './booking-deposit-payment-card';
import { DEFAULT_PUBLIC_SPECIES_OPTIONS, PUBLIC_BOOKING_INITIAL } from './public.constants';
import { publicBookingSchema, type PublicBookingValues } from './public.schemas';
import type {
  BranchStorefrontBookingTabProps,
  PublicBookingItem,
  PublicSpeciesOptionItem,
  PublicVoucherValidationResult,
} from './public.types';
import { StorefrontPromoSelector } from './storefront-promo-selector';

export function BranchStorefrontBookingTab({
  profile,
  services,
  promos = [],
  selectedPromoCode,
  onSelectPromoCode,
}: BranchStorefrontBookingTabProps) {
  const [createdBooking, setCreatedBooking] = useState<PublicBookingItem | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [localPromoCode, setLocalPromoCode] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const form = useZodForm(publicBookingSchema, PUBLIC_BOOKING_INITIAL);
  const debouncedPhone = useDebouncedValue(form.values.customer_phone, 350);

  const matchedService = useMemo(
    () => services.find((s) => s.name === form.values.service_name) ?? null,
    [services, form.values.service_name],
  );
  const servicePrice = Math.max(0, Number(matchedService?.base_price ?? 0));
  const debouncedServicePriceKey = useDebouncedValue(servicePrice.toFixed(2), 200);

  // Pertahankan exact case untuk validasi strict case-sensitive di BE
  const promoCode = (selectedPromoCode ?? localPromoCode).trim();
  const handlePromoChange = (next: string) => {
    const clean = next.trim();
    if (onSelectPromoCode) {
      onSelectPromoCode(clean);
    } else {
      setLocalPromoCode(clean);
    }
  };

  const voucherValidationQuery = useQuery({
    queryKey: [
      'public',
      'booking-voucher-validate',
      profile.org_slug,
      profile.branch_code,
      promoCode,
      debouncedServicePriceKey,
      debouncedPhone.trim(),
    ],
    enabled: Boolean(promoCode),
    staleTime: 15_000,
    queryFn: async () =>
      (
        await apiRequest<PublicVoucherValidationResult>('/public/storefront/voucher/validate', {
          method: 'POST',
          body: {
            org_slug: profile.org_slug,
            branch_code: profile.branch_code,
            voucher_code: promoCode,
            subtotal_amount: Number(debouncedServicePriceKey).toFixed(4),
            customer_phone: debouncedPhone.trim() || undefined,
          },
        })
      ).data,
  });

  const speciesQuery = useQuery({
    queryKey: ['public', 'species'],
    staleTime: 30 * 60_000,
    queryFn: async () => (await apiRequest<PublicSpeciesOptionItem[]>('/public/species')).data,
  });

  const speciesOptions = useMemo(() => {
    const items = speciesQuery.data ?? [];
    if (items.length === 0) {
      return [...DEFAULT_PUBLIC_SPECIES_OPTIONS];
    }
    return items.map((s) => ({ value: s.name, label: s.name }));
  }, [speciesQuery.data]);

  const validatedDiscount =
    promoCode && voucherValidationQuery.data?.valid
      ? Math.max(0, Number(voucherValidationQuery.data.discount_amount ?? 0))
      : 0;
  const estimatedNetTotal = Math.max(0, servicePrice - validatedDiscount);
  const requiresDeposit = Boolean(profile.require_booking_deposit);
  const dpConfigValue = Math.max(0, Number(profile.booking_deposit_value ?? 0));
  const estimatedDepositAmount =
    requiresDeposit && estimatedNetTotal > 0 && dpConfigValue > 0
      ? profile.booking_deposit_type === 'PERCENTAGE'
        ? Math.min(estimatedNetTotal, Math.round((estimatedNetTotal * dpConfigValue) / 100))
        : Math.min(estimatedNetTotal, dpConfigValue)
      : 0;

  const mutation = useMutation({
    mutationFn: (values: PublicBookingValues) => {
      const matched = services.find((s) => s.name === values.service_name);
      return apiRequest<PublicBookingItem>('/public/bookings', {
        method: 'POST',
        body: {
          org_slug: profile.org_slug,
          branch_code: profile.branch_code,
          service_id: matched?.id,
          service_name: values.service_name,
          customer_name: values.customer_name,
          customer_phone: values.customer_phone,
          customer_email: values.customer_email || undefined,
          pet_name: values.pet_name,
          species_label: values.species_label,
          requested_start_at: new Date(values.requested_start_at).toISOString(),
          notes: values.notes || undefined,
          voucher_code:
            promoCode && voucherValidationQuery.data?.valid ? promoCode : undefined,
        },
      });
    },
    onSuccess: (res, vars) => {
      setSubmittedPhone(vars.customer_phone);
      setCreatedBooking(res.data);
      form.reset(PUBLIC_BOOKING_INITIAL);
      handlePromoChange('');
      setConsentAccepted(false);
      setConsentError(null);
      toast.success(
        res.data.deposit_status === 'PENDING'
          ? `Booking ${res.data.booking_code} dibuat! Silakan selesaikan DP QRIS cabang.`
          : `Permintaan booking ${res.data.booking_code} berhasil dikirim!`,
      );
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim permintaan booking.')),
  });

  if (!profile.accepts_online_booking) {
    return (
      <EmptyState
        framed
        icon={<CalendarCheck2 className="h-5 w-5" aria-hidden="true" />}
        title="Booking online belum diaktifkan"
        description="Silakan hubungi nomor telepon cabang untuk menjadwalkan kunjungan."
      />
    );
  }

  return (
    <div className="space-y-4">
      {createdBooking && createdBooking.deposit_status === 'PENDING' ? (
        <BookingDepositPaymentCard
          booking={createdBooking}
          customerPhone={submittedPhone}
          profile={profile}
          onUpdated={setCreatedBooking}
        />
      ) : createdBooking ? (
        <Alert tone="ok">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span>
              Kode booking Anda:{' '}
              <strong className="font-mono">{createdBooking.booking_code}</strong>. Tim resepsionis{' '}
              {profile.branch_name} akan segera mengonfirmasi jadwal Anda. Pembayaran dilakukan di
              klinik setelah layanan selesai.
            </span>
            <a
              href={buildGoogleCalendarUrl({
                title: `Booking ${createdBooking.service_name_snapshot}: ${createdBooking.pet_name} (${profile.branch_name})`,
                startsAt: createdBooking.requested_start_at,
                location: [profile.branch_name, profile.address, profile.city]
                  .filter(Boolean)
                  .join(', '),
                details: `Kode Booking: ${createdBooking.booking_code} · Layanan: ${createdBooking.service_name_snapshot} untuk ${createdBooking.pet_name}`,
              })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-semibold text-white hover:bg-forest-800"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simpan ke Google Calendar</span>
            </a>
          </div>
        </Alert>
      ) : null}

      <Panel
        title="Booking Kunjungan Online 24/7"
        description="Pesan jadwal konsultasi dokter hewan, vaksinasi, atau grooming kapan saja tanpa antre."
        actions={
          requiresDeposit ? (
            <Badge tone="forest">
              <QrCode className="mr-1 h-3 w-3" aria-hidden="true" />
              Wajib DP QRIS Cabang
            </Badge>
          ) : (
            <Badge tone="ok">
              <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
              Bayar di Klinik Setelah Layanan Selesai
            </Badge>
          )
        }
      >
        <form
          noValidate
          onSubmit={form.handleSubmit((values) => {
            if (promoCode) {
              if (voucherValidationQuery.isFetching) {
                toast.info('Sedang memverifikasi kode promo, tunggu sebentar lalu coba lagi.');
                return;
              }
              if (!voucherValidationQuery.data?.valid) {
                toast.error(
                  voucherValidationQuery.data?.reason ??
                    `Kode promo "${promoCode}" tidak valid di cabang ini.`,
                );
                return;
              }
            }
            if (!consentAccepted) {
              setConsentError(
                'Centang persetujuan pemrosesan data & ketentuan layanan sebelum mengirim booking.',
              );
              return;
            }
            setConsentError(null);
            mutation.mutate(values);
          })}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {services.length > 0 ? (
              <Field
                label="Pilih layanan"
                htmlFor="bk-svc"
                required
                error={form.errors.service_name}
              >
                <Select
                  id="bk-svc"
                  placeholder="Pilih layanan cabang…"
                  invalid={Boolean(form.errors.service_name)}
                  value={form.values.service_name}
                  options={services.map((s) => ({
                    value: s.name,
                    label: `${s.name} (${formatMoney(s.base_price)})`,
                  }))}
                  onChange={(e) => form.setValue('service_name', e.target.value)}
                />
              </Field>
            ) : (
              <Field
                label="Layanan yang diinginkan"
                htmlFor="bk-svc-txt"
                required
                error={form.errors.service_name}
              >
                <Input
                  id="bk-svc-txt"
                  placeholder="Contoh: Konsultasi Dokter Hewan / Vaksinasi / Grooming"
                  invalid={Boolean(form.errors.service_name)}
                  value={form.values.service_name}
                  onChange={(e) => form.setValue('service_name', e.target.value)}
                />
              </Field>
            )}
            <Field
              label="Rencana waktu kunjungan"
              htmlFor="bk-time"
              required
              error={form.errors.requested_start_at}
            >
              <Input
                id="bk-time"
                type="datetime-local"
                invalid={Boolean(form.errors.requested_start_at)}
                value={form.values.requested_start_at}
                onChange={(e) => form.setValue('requested_start_at', e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nama pemilik hewan"
              htmlFor="bk-owner"
              required
              error={form.errors.customer_name}
            >
              <Input
                id="bk-owner"
                placeholder="Masukkan nama lengkap Anda"
                invalid={Boolean(form.errors.customer_name)}
                value={form.values.customer_name}
                onChange={(e) => form.setValue('customer_name', e.target.value)}
              />
            </Field>
            <Field
              label="Nomor WhatsApp"
              htmlFor="bk-phone"
              required
              error={form.errors.customer_phone}
            >
              <Input
                id="bk-phone"
                placeholder="Contoh: 081234567890"
                invalid={Boolean(form.errors.customer_phone)}
                value={form.values.customer_phone}
                onChange={(e) => form.setValue('customer_phone', e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Email (opsional)" htmlFor="bk-email" error={form.errors.customer_email}>
              <Input
                id="bk-email"
                type="email"
                placeholder="contoh@email.com"
                invalid={Boolean(form.errors.customer_email)}
                value={form.values.customer_email}
                onChange={(e) => form.setValue('customer_email', e.target.value)}
              />
            </Field>
            <Field label="Nama hewan" htmlFor="bk-pet" required error={form.errors.pet_name}>
              <Input
                id="bk-pet"
                placeholder="Contoh: Mochi"
                invalid={Boolean(form.errors.pet_name)}
                value={form.values.pet_name}
                onChange={(e) => form.setValue('pet_name', e.target.value)}
              />
            </Field>
            <Field
              label="Jenis hewan (spesies)"
              htmlFor="bk-species"
              required
              error={form.errors.species_label}
            >
              <Combobox
                id="bk-species"
                placeholder="Pilih spesies hewan…"
                searchPlaceholder="Cari spesies (Kucing, Anjing, Kelinci…)"
                value={form.values.species_label}
                options={speciesOptions}
                onValueChange={(next) => form.setValue('species_label', next)}
              />
            </Field>
          </div>

          <StorefrontPromoSelector
            orgSlug={profile.org_slug}
            branchCode={profile.branch_code}
            promos={promos}
            appliedCode={promoCode}
            subtotalAmount={servicePrice}
            validation={voucherValidationQuery.data ?? null}
            validating={voucherValidationQuery.isFetching}
            validationError={voucherValidationQuery.isError}
            onRetryValidation={() => void voucherValidationQuery.refetch()}
            mode="booking"
            onApplyCode={handlePromoChange}
            onClearCode={() => handlePromoChange('')}
          />

          {/* Kartu Estimasi Biaya & Skema Pembayaran (Hybrid DP) */}
          <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink">Estimasi Biaya Kunjungan</p>
              {requiresDeposit ? (
                <Badge tone="warn">
                  DP Wajib{' '}
                  {profile.booking_deposit_type === 'PERCENTAGE'
                    ? `${dpConfigValue}%`
                    : formatMoney(String(dpConfigValue))}
                </Badge>
              ) : (
                <Badge tone="ok">Bayar di Klinik Setelah Layanan Selesai</Badge>
              )}
            </div>

            {servicePrice > 0 ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-ink-soft">
                  <span>Harga Layanan ({matchedService?.name})</span>
                  <span className="font-mono text-ink">{formatMoney(String(servicePrice))}</span>
                </div>
                {validatedDiscount > 0 && (
                  <div className="flex justify-between text-forest-700">
                    <span>Diskon Voucher ({promoCode})</span>
                    <span className="font-mono font-semibold">
                      -{formatMoney(String(validatedDiscount))}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1.5 text-sm font-semibold text-ink">
                  <span>Estimasi Total</span>
                  <span className="font-mono text-forest-800">
                    {formatMoney(String(estimatedNetTotal))}
                  </span>
                </div>
                {requiresDeposit && estimatedDepositAmount > 0 && (
                  <div className="mt-2 flex items-center justify-between rounded-lg border border-forest-200 bg-forest-50/70 px-3 py-2 text-forest-900">
                    <div>
                      <p className="font-semibold">DP Wajib (QRIS Cabang)</p>
                      <p className="text-[11px] text-ink-soft">
                        Sisa {formatMoney(String(Math.max(0, estimatedNetTotal - estimatedDepositAmount)))}{' '}
                        dibayar di klinik saat selesai.
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-forest-800">
                      {formatMoney(String(estimatedDepositAmount))}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11.5px] text-ink-soft">
                Pilih layanan di atas untuk melihat rincian harga, potongan voucher, serta simulasi
                DP cabang secara otomatis.
              </p>
            )}
          </div>

          <Field label="Keluhan atau catatan tambahan (opsional)" htmlFor="bk-notes">
            <Textarea
              id="bk-notes"
              rows={3}
              placeholder="Ceritakan keluhan singkat, jadwal vaksin sebelumnya, atau permintaan khusus grooming…"
              value={form.values.notes}
              onChange={(e) => form.setValue('notes', e.target.value)}
            />
          </Field>

          <LegalConsentCheckbox
            id="booking-legal-consent"
            checked={consentAccepted}
            error={consentError}
            contextLabel="Saya menyetujui data kontak & hewan saya diteruskan ke cabang tujuan sesuai"
            onChange={(next) => {
              setConsentAccepted(next);
              if (next) setConsentError(null);
            }}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              loading={mutation.isPending}
              iconLeft={<CalendarCheck2 className="h-4 w-4" />}
            >
              {requiresDeposit && estimatedDepositAmount > 0
                ? 'Kirim Booking & Lanjut Bayar DP'
                : 'Kirim Booking'}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
