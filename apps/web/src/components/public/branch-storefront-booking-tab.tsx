'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  PawPrint,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Field, Input, PhoneInput, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BookingDepositPaymentCard } from './booking-deposit-payment-card';
import type { PortalPetSummaryItem } from './portal.types';
import { DEFAULT_PUBLIC_SPECIES_OPTIONS, PUBLIC_BOOKING_INITIAL } from './public.constants';
import { publicBookingSchema, type PublicBookingValues } from './public.schemas';
import type {
  BranchStorefrontBookingTabProps,
  PublicBookingItem,
  PublicSpeciesOptionItem,
  PublicVoucherValidationResult,
} from './public.types';
import {
  BOOKING_TIME_SLOTS,
  composeLocalDateTimeValue,
  formatBookingDateLong,
  formatBookingSlotAmPm,
  formatServiceCategoryLabel,
  generateQuickBookingDates,
  isTimeSlotPastForDate,
  parseLocalDateTimeValue,
  toLocalDateInputValue,
  type QuickBookingDateOption,
} from './storefront-booking-slots.utils';
import { StorefrontPromoSelector } from './storefront-promo-selector';
import { useStorefrontSessionProfile } from './storefront-session-autofill';

export function BranchStorefrontBookingTab({
  profile,
  services,
  promos = [],
  selectedPromoCode,
  onSelectPromoCode,
}: BranchStorefrontBookingTabProps) {
  const sessionProfile = useStorefrontSessionProfile();
  const [createdBooking, setCreatedBooking] = useState<PublicBookingItem | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [localPromoCode, setLocalPromoCode] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedUserPetId, setSelectedUserPetId] = useState<string | null>(null);

  // State jadwal visual (diisi pada client mount agar bebas hydration mismatch)
  const [quickDates, setQuickDates] = useState<QuickBookingDateOption[]>([]);
  const [todayDateStr, setTodayDateStr] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [customTimeMode, setCustomTimeMode] = useState(false);

  const form = useZodForm(publicBookingSchema, PUBLIC_BOOKING_INITIAL);
  const setFormValue = form.setValue;
  const autofilledRef = useRef({ name: false, phone: false, email: false });
  const debouncedPhone = useDebouncedValue(form.values.customer_phone, 350);

  useEffect(() => {
    const now = new Date();
    const dates = generateQuickBookingDates(now, 7);
    setQuickDates(dates);
    setTodayDateStr(toLocalDateInputValue(now));
    setSelectedDate((prev) => prev || dates[0]?.dateValue || '');
  }, []);

  // Sinkronkan hanya saat nilai eksternal form.requested_start_at berubah
  useEffect(() => {
    if (!form.values.requested_start_at) return;
    const parsed = parseLocalDateTimeValue(form.values.requested_start_at);
    if (parsed.date) setSelectedDate((prev) => (prev === parsed.date ? prev : parsed.date));
    if (parsed.time) setSelectedTime((prev) => (prev === parsed.time ? prev : parsed.time));
  }, [form.values.requested_start_at]);

  // Isi otomatis data pemilik hewan jika sudah masuk akun (hanya jika field masih kosong)
  useEffect(() => {
    if (!sessionProfile.isAuthenticated) return;
    if (
      sessionProfile.customerName &&
      !autofilledRef.current.name &&
      !form.values.customer_name.trim()
    ) {
      autofilledRef.current.name = true;
      setFormValue('customer_name', sessionProfile.customerName);
    }
    if (
      sessionProfile.customerPhone &&
      !autofilledRef.current.phone &&
      !form.values.customer_phone.trim()
    ) {
      autofilledRef.current.phone = true;
      setFormValue('customer_phone', sessionProfile.customerPhone);
    }
    if (
      sessionProfile.customerEmail &&
      !autofilledRef.current.email &&
      !form.values.customer_email.trim()
    ) {
      autofilledRef.current.email = true;
      setFormValue('customer_email', sessionProfile.customerEmail);
    }
  }, [
    sessionProfile.isAuthenticated,
    sessionProfile.customerName,
    sessionProfile.customerPhone,
    sessionProfile.customerEmail,
    form.values.customer_name,
    form.values.customer_phone,
    form.values.customer_email,
    setFormValue,
  ]);

  // Muat daftar anabul terdaftar saat pengguna masuk akun untuk quick-pick 1 klik
  const petsQuery = useQuery<PortalPetSummaryItem[]>({
    queryKey: ['portal', 'me', 'pets'],
    enabled: sessionProfile.isAuthenticated,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        return (await apiRequest<PortalPetSummaryItem[]>('/portal/me/pets')).data ?? [];
      } catch {
        return [];
      }
    },
  });

  const registeredPets = useMemo(() => {
    const raw = petsQuery.data ?? [];
    const seen = new Set<string>();
    return raw.filter((pet) => {
      const species = (pet.species_label ?? pet.species_name).trim().toLowerCase();
      const key = `${pet.name.trim().toLowerCase()}|${species}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [petsQuery.data]);

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return services;
    return services.filter((svc) => {
      const catLabel = formatServiceCategoryLabel(svc.category).toLowerCase();
      return (
        svc.name.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        svc.code.toLowerCase().includes(q)
      );
    });
  }, [services, serviceSearch]);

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
    const base =
      items.length === 0
        ? [...DEFAULT_PUBLIC_SPECIES_OPTIONS]
        : items.map((s) => ({ value: s.name, label: s.name }));
    const current = form.values.species_label.trim();
    if (current && !base.some((o) => o.value.toLowerCase() === current.toLowerCase())) {
      return [{ value: current, label: current }, ...base];
    }
    return base;
  }, [speciesQuery.data, form.values.species_label]);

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

  function handleSelectDate(nextDate: string) {
    setSelectedDate(nextDate);
    if (selectedTime && isTimeSlotPastForDate(nextDate, selectedTime)) {
      setSelectedTime('');
      setFormValue('requested_start_at', '');
      return;
    }
    if (selectedTime) {
      setFormValue('requested_start_at', composeLocalDateTimeValue(nextDate, selectedTime));
    }
  }

  function handleSelectTime(nextTime: string) {
    setSelectedTime(nextTime);
    const activeDate = selectedDate || quickDates[0]?.dateValue || todayDateStr;
    if (!selectedDate && activeDate) {
      setSelectedDate(activeDate);
    }
    if (activeDate && nextTime) {
      setFormValue('requested_start_at', composeLocalDateTimeValue(activeDate, nextTime));
    } else {
      setFormValue('requested_start_at', '');
    }
  }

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
          user_pet_id: selectedUserPetId ?? undefined,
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
      autofilledRef.current = { name: false, phone: false, email: false };
      form.reset({
        ...PUBLIC_BOOKING_INITIAL,
        customer_name: sessionProfile.customerName,
        customer_phone: sessionProfile.customerPhone,
        customer_email: sessionProfile.customerEmail,
      });
      setSelectedTime('');
      setCustomTimeMode(false);
      setSelectedUserPetId(null);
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

  const isCustomDateSelected =
    Boolean(selectedDate) && !quickDates.some((d) => d.dateValue === selectedDate);
  const formattedSchedulePreview =
    selectedDate && selectedTime
      ? `${formatBookingDateLong(selectedDate)} · ${formatBookingSlotAmPm(selectedTime)}`
      : null;

  return (
    <div id="storefront-checkout-panel" className="space-y-4">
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
        description="Pilih layanan, tanggal & jam kunjungan, lalu lengkapi data anabul tanpa perlu antre di lokasi."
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
          className="space-y-6"
        >
          {/* 1. KARTU PILIH LAYANAN */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest-700 font-mono text-xs font-bold text-white">
                  1
                </span>
                <h3 className="text-sm font-semibold text-ink">
                  Pilih Layanan Cabang <span className="text-rose-600">*</span>
                </h3>
              </div>
              {services.length > 4 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
                    aria-hidden="true"
                  />
                  <Input
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="Cari nama layanan…"
                    className="h-8 pl-8 pr-8 text-xs"
                  />
                  {serviceSearch && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian layanan"
                      onClick={() => setServiceSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {services.length > 0 ? (
              filteredServices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-paper/40 px-4 py-6 text-center text-xs text-ink-soft">
                  Layanan &ldquo;{serviceSearch}&rdquo; tidak ditemukan.{' '}
                  <button
                    type="button"
                    onClick={() => setServiceSearch('')}
                    className="font-semibold text-forest-700 hover:underline"
                  >
                    Tampilkan semua layanan
                  </button>
                </div>
              ) : (
                <div
                  role="radiogroup"
                  aria-label="Pilih layanan kunjungan"
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {filteredServices.map((svc) => {
                    const isSelected = form.values.service_name === svc.name;
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => form.setValue('service_name', svc.name)}
                        className={cn(
                          'touch-press group relative flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-all',
                          isSelected
                            ? 'border-forest-700 bg-forest-50/75 shadow-sm ring-2 ring-forest-600/20'
                            : 'border-line bg-white hover:border-forest-500/60 hover:bg-paper/40',
                        )}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset',
                                isSelected
                                  ? 'bg-white text-forest-800 ring-forest-600/25'
                                  : 'bg-paper-deep text-ink-soft ring-line',
                              )}
                            >
                              {formatServiceCategoryLabel(svc.category)}
                            </span>
                            {isSelected && (
                              <CheckCircle2
                                className="h-4 w-4 shrink-0 text-forest-700"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-sm font-semibold leading-snug text-ink">{svc.name}</p>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-soft">
                            <Clock className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                            <span>±{svc.duration_minutes} mnt</span>
                          </span>
                          <span className="font-mono text-sm font-bold text-forest-800">
                            {Number(svc.base_price) > 0 ? formatMoney(svc.base_price) : 'Tanya di Lokasi'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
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

            {services.length > 0 && form.errors.service_name && (
              <p className="text-xs font-medium text-rose-600" role="alert">
                {form.errors.service_name}
              </p>
            )}
          </section>

          {/* 2. PILIH TANGGAL & SLOT JAM VISUAL */}
          <section className="space-y-4 rounded-2xl border border-line bg-paper/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest-700 font-mono text-xs font-bold text-white">
                  2
                </span>
                <h3 className="text-sm font-semibold text-ink">
                  Pilih Tanggal &amp; Jam Kunjungan <span className="text-rose-600">*</span>
                </h3>
              </div>

              {formattedSchedulePreview && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/25">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formattedSchedulePreview}</span>
                </span>
              )}
            </div>

            {/* 7-Day Quick Date Pills + Custom Date Picker */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-soft">Tanggal kunjungan</p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600/50 hover:text-ink">
                  <Calendar className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Tanggal lain:</span>
                  <input
                    type="date"
                    aria-label="Pilih tanggal kunjungan lainnya"
                    min={todayDateStr || undefined}
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) handleSelectDate(e.target.value);
                    }}
                    className="bg-transparent font-mono text-xs font-semibold text-ink focus:outline-none"
                  />
                </label>
              </div>

              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {quickDates.map((opt) => {
                  const isActive = selectedDate === opt.dateValue;
                  return (
                    <button
                      key={opt.dateValue}
                      type="button"
                      onClick={() => handleSelectDate(opt.dateValue)}
                      className={cn(
                        'touch-press flex min-w-[92px] shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 text-center transition-all',
                        isActive
                          ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
                          : 'border-line bg-white text-ink hover:border-forest-500/60 hover:bg-forest-50/40',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[10.5px] font-semibold uppercase tracking-wide',
                          isActive ? 'text-amber-300' : 'text-forest-700',
                        )}
                      >
                        {opt.badgeLabel}
                      </span>
                      <span className="mt-0.5 text-xs font-semibold">
                        {opt.isToday || opt.isTomorrow
                          ? `${opt.weekdayShort}, ${opt.dayMonthLabel}`
                          : opt.dayMonthLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isCustomDateSelected && (
                <p className="inline-flex items-center gap-1.5 rounded-lg bg-forest-50 px-3 py-1.5 text-xs font-medium text-forest-800 ring-1 ring-inset ring-forest-200">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tanggal pilihan: {formatBookingDateLong(selectedDate)}</span>
                </p>
              )}
            </div>

            {/* Visual Time Slot Grid + Jam Khusus Fallback */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-soft">Pilih slot jam kedatangan</p>
                <button
                  type="button"
                  onClick={() => setCustomTimeMode((prev) => !prev)}
                  className="text-xs font-semibold text-forest-700 hover:underline"
                >
                  {customTimeMode ? 'Gunakan daftar slot cepat' : 'Atau pilih jam khusus'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {BOOKING_TIME_SLOTS.map((slot) => {
                  const isPast = isTimeSlotPastForDate(selectedDate, slot);
                  const isSelected = selectedTime === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isPast}
                      onClick={() => {
                        setCustomTimeMode(false);
                        handleSelectTime(slot);
                      }}
                      className={cn(
                        'touch-press flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 font-mono text-xs font-semibold transition-all',
                        isSelected
                          ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
                          : isPast
                            ? 'cursor-not-allowed border-line/60 bg-paper-deep/50 text-ink-mute/60 line-through'
                            : 'border-line bg-white text-ink hover:border-forest-600/60 hover:bg-forest-50/50',
                      )}
                    >
                      <Clock className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                      <span>{formatBookingSlotAmPm(slot)}</span>
                    </button>
                  );
                })}
              </div>

              {customTimeMode && (
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-white p-3">
                  <label htmlFor="bk-custom-time" className="text-xs font-medium text-ink">
                    Jam khusus:
                  </label>
                  <input
                    id="bk-custom-time"
                    type="time"
                    value={selectedTime}
                    onChange={(e) => handleSelectTime(e.target.value)}
                    className="h-9 rounded-lg border border-line bg-paper/40 px-3 font-mono text-xs font-semibold text-ink focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
                  />
                  <span className="text-[11px] text-ink-mute">
                    Sesuaikan dengan jam operasional cabang.
                  </span>
                </div>
              )}

              {form.errors.requested_start_at && (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {form.errors.requested_start_at}
                </p>
              )}
            </div>
          </section>

          {/* 3. DATA PEMILIK & ANABUL */}
          <section className="space-y-4 rounded-2xl border border-line bg-paper/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest-700 font-mono text-xs font-bold text-white">
                  3
                </span>
                <h3 className="text-sm font-semibold text-ink">Data Pemilik &amp; Anabul</h3>
              </div>
              {sessionProfile.isAuthenticated && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                  <UserRound className="h-3 w-3" aria-hidden="true" />
                  Data kontak terisi otomatis
                </span>
              )}
            </div>

            {/* Quick-Pick "Pilih Anabul Terdaftar" (bila pengguna sudah login & memiliki anabul) */}
            {registeredPets.length > 0 && (
              <div className="space-y-2 rounded-xl border border-forest-200 bg-forest-50/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-900">
                  <PawPrint className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Pilih Anabul Terdaftar (1 klik)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {registeredPets.map((pet) => {
                    const petSpecies = pet.species_label ?? pet.species_name;
                    const isPicked =
                      form.values.pet_name.trim().toLowerCase() === pet.name.trim().toLowerCase() &&
                      form.values.species_label.trim().toLowerCase() ===
                        petSpecies.trim().toLowerCase();
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => {
                          form.setValue('pet_name', pet.name);
                          form.setValue('species_label', petSpecies);
                          setSelectedUserPetId(pet.user_pet_id ?? null);
                        }}
                        className={cn(
                          'touch-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                          isPicked
                            ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
                            : 'border-forest-200 bg-white text-forest-900 hover:border-forest-500 hover:bg-forest-50',
                        )}
                      >
                        <PawPrint className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {pet.name} · {petSpecies}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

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
                <PhoneInput
                  id="bk-phone"
                  placeholder="Contoh: 081234567890"
                  invalid={Boolean(form.errors.customer_phone)}
                  value={form.values.customer_phone}
                  onValueChange={(v) => form.setValue('customer_phone', v)}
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
                  onChange={(e) => {
                    setSelectedUserPetId(null);
                    form.setValue('pet_name', e.target.value);
                  }}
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
                  onValueChange={(next) => {
                    setSelectedUserPetId(null);
                    form.setValue('species_label', next);
                  }}
                />
              </Field>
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
          </section>

          {/* 4. PROMO & VOUCHER */}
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

          {/* 5. RINGKASAN BOOKING & ESTIMASI DP */}
          <section className="overflow-hidden rounded-2xl border border-forest-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-forest-100 bg-forest-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-forest-950">
                <Sparkles className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>Ringkasan Booking &amp; Estimasi Biaya</span>
              </div>
              {requiresDeposit ? (
                <Badge tone="warn">
                  DP Wajib{' '}
                  {profile.booking_deposit_type === 'PERCENTAGE'
                    ? `${dpConfigValue}%`
                    : formatMoney(String(dpConfigValue))}
                </Badge>
              ) : (
                <Badge tone="ok">Bayar di Klinik Setelah Selesai</Badge>
              )}
            </div>

            <div className="space-y-3 p-4 text-xs">
              <dl className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-line/80 bg-paper/45 p-3">
                  <dt className="text-[11px] text-ink-mute">Layanan</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {form.values.service_name || 'Belum dipilih'}
                    {matchedService ? (
                      <span className="ml-1 font-normal text-ink-soft">
                        (±{matchedService.duration_minutes} mnt)
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div className="rounded-xl border border-line/80 bg-paper/45 p-3">
                  <dt className="text-[11px] text-ink-mute">Jadwal Kunjungan</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {formattedSchedulePreview ?? 'Pilih tanggal & jam'}
                  </dd>
                </div>
                <div className="rounded-xl border border-line/80 bg-paper/45 p-3">
                  <dt className="text-[11px] text-ink-mute">Anabul</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {form.values.pet_name.trim()
                      ? `${form.values.pet_name.trim()} (${form.values.species_label})`
                      : 'Belum diisi'}
                  </dd>
                </div>
              </dl>

              {servicePrice > 0 ? (
                <div className="space-y-1.5 border-t border-line/80 pt-3">
                  <div className="flex justify-between text-ink-soft">
                    <span>Harga Layanan ({matchedService?.name})</span>
                    <span className="font-mono text-ink">{formatMoney(String(servicePrice))}</span>
                  </div>
                  {validatedDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Potongan Voucher ({promoCode})</span>
                      <span className="font-mono font-semibold">
                        -{formatMoney(String(validatedDiscount))}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
                    <span>Estimasi Total Kunjungan</span>
                    <span className="font-mono text-base font-bold text-forest-800">
                      {formatMoney(String(estimatedNetTotal))}
                    </span>
                  </div>

                  {requiresDeposit && estimatedDepositAmount > 0 && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50/75 px-3.5 py-2.5 text-forest-950">
                      <div className="flex items-start gap-2">
                        <QrCode
                          className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold">Estimasi DP QRIS Cabang</p>
                          <p className="text-[11px] text-ink-soft">
                            Sisa{' '}
                            {formatMoney(
                              String(Math.max(0, estimatedNetTotal - estimatedDepositAmount)),
                            )}{' '}
                            dibayar di klinik setelah layanan selesai.
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold text-forest-800">
                        {formatMoney(String(estimatedDepositAmount))}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11.5px] text-ink-soft">
                  Pilih salah satu kartu layanan di atas untuk melihat rincian harga, potongan
                  voucher, dan simulasi DP QRIS cabang secara otomatis.
                </p>
              )}
            </div>
          </section>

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
