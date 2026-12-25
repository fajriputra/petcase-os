'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronDown, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useMemo, useState } from 'react';
import type { PublicPlanApiItem } from '@/components/home/home.types';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Alert } from '@/components/ui/feedback';
import { Field, TextField } from '@/components/ui/field';
import { Wordmark } from '@/components/ui/logo';
import { Badge } from '@/components/ui/panel';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import {
  inferRegionFromCity,
  type OnboardingValues,
  onboardingSchema,
  slugify,
} from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  clearTrialIntent,
  loadTrialIntent,
  normalizeTrialBillingInterval,
  normalizeTrialPlanCode,
  type TrialPlanCode,
} from '@/lib/trial-intent';
import { toast } from '@/stores/toast.store';
import { OnboardingAdvancedFields } from './onboarding-advanced-fields';
import {
  ONBOARDING_BUSINESS_OPTIONS,
  ONBOARDING_BUSINESS_TYPE_TO_DEFAULT_PLAN,
  ONBOARDING_COUNTRY_DEFAULTS,
  ONBOARDING_INITIAL_VALUES,
  ONBOARDING_PLAN_TO_BUSINESS_TYPE,
  ONBOARDING_TRIAL_PLANS,
} from './onboarding.constants';
import type { OnboardingFormProps } from './onboarding.types';

export function OnboardingForm({
  email,
  emailVerifiedAt,
  trialEligible = true,
}: OnboardingFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const savedIntent = loadTrialIntent();
  const initialRequestedPlan =
    normalizeTrialPlanCode(searchParams.get('plan')) ?? savedIntent.planCode;
  const preferredBilling =
    normalizeTrialBillingInterval(searchParams.get('billing')) ?? savedIntent.billingInterval;

  const initialBusinessType =
    (initialRequestedPlan ? ONBOARDING_PLAN_TO_BUSINESS_TYPE[initialRequestedPlan] : undefined) ??
    ONBOARDING_INITIAL_VALUES.businessType;

  const [selectedPlanCode, setSelectedPlanCode] = useState<TrialPlanCode>(
    initialRequestedPlan ?? ONBOARDING_BUSINESS_TYPE_TO_DEFAULT_PLAN[initialBusinessType],
  );
  const [planManuallyChosen, setPlanManuallyChosen] = useState<boolean>(
    Boolean(initialRequestedPlan),
  );
  const [slugEdited, setSlugEdited] = useState(false);
  const [branchEdited, setBranchEdited] = useState(false);
  const [regionEdited, setRegionEdited] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const form = useZodForm(onboardingSchema, {
    ...ONBOARDING_INITIAL_VALUES,
    businessType: initialBusinessType,
  });

  const plansQuery = useQuery({
    queryKey: ['public', 'subscription-plans'],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () => (await apiRequest<PublicPlanApiItem[]>('/subscriptions/plans')).data,
  });

  const indonesiaCitiesQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'cities'],
    staleTime: 30 * 60 * 1000,
    queryFn: async () =>
      (await apiRequest<{ items: string[] }>('/public/regions/indonesia?level=cities')).data.items,
  });

  const cityOptions = useMemo(() => {
    const set = new Set<string>(indonesiaCitiesQuery.data ?? []);
    if (form.values.city) set.add(form.values.city);
    return Array.from(set).map((c) => ({ value: c, label: c }));
  }, [indonesiaCitiesQuery.data, form.values.city]);

  const trialPlanCards = useMemo(() => {
    const byCode = new Map((plansQuery.data ?? []).map((p) => [p.code, p]));
    return ONBOARDING_TRIAL_PLANS.map((fallback) => {
      const live = byCode.get(fallback.code);
      if (!live) return fallback;
      const monthly = Number(live.price_amount);
      return {
        ...fallback,
        name: live.name || fallback.name,
        monthlyPrice: Number.isFinite(monthly) ? monthly : fallback.monthlyPrice,
        branchText:
          live.max_branches != null
            ? live.max_branches === 1
              ? '1 cabang'
              : `Hingga ${live.max_branches} cabang`
            : fallback.branchText,
        staffText: live.max_staff != null ? `Maks ${live.max_staff} staf` : fallback.staffText,
      };
    });
  }, [plansQuery.data]);

  const activeTrialPlan =
    trialPlanCards.find((p) => p.code === selectedPlanCode) ?? trialPlanCards[1]!;

  const createOrgMutation = useMutation({
    mutationFn: (v: OnboardingValues) =>
      apiRequest<{
        organization: { slug: string };
        default_branch: { code: string };
        subscription?: {
          plan_code: string;
          status: string;
          trial_granted?: boolean;
          trial_ends_at?: string | null;
        };
      }>('/organizations', {
        method: 'POST',
        body: {
          name: v.name,
          slug: v.slug,
          business_type: v.businessType,
          country_code: v.countryCode,
          locale: v.countryCode === 'ID' ? 'id-ID' : v.countryCode === 'MY' ? 'ms-MY' : 'en-SG',
          timezone: v.timezone,
          currency_code: v.currencyCode,
          default_branch_name: v.branchName,
          plan_code: selectedPlanCode,
        },
      }),
    onSuccess: (res) => {
      clearTrialIntent();
      queryClient.clear();
      const trialGranted = res.data.subscription?.trial_granted !== false;
      const slug = res.data.organization.slug;
      const branchCode = res.data.default_branch.code;

      if (trialGranted) {
        toast.success(
          `Bisnis siap digunakan! Uji coba gratis 14 hari paket ${activeTrialPlan.name} sudah aktif.`,
        );
        router.replace(`/org/${slug}/dashboard?branch=${encodeURIComponent(branchCode)}`);
      } else {
        toast.info(
          'Bisnis tambahan berhasil dibuat. Selesaikan pembayaran di halaman Langganan untuk aktivasi penuh.',
        );
        const params = new URLSearchParams({ branch: branchCode, plan: selectedPlanCode });
        if (preferredBilling) params.set('billing', preferredBilling);
        router.replace(`/org/${slug}/settings/subscription?${params.toString()}`);
      }
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setAdvancedOpen(true);
        form.setFieldError('slug', 'Alamat URL ini sudah dipakai bisnis lain. Pilih slug lain.');
        return;
      }
      setFormError(describeApiError(err, 'Gagal menyiapkan bisnis baru.'));
    },
  });

  function handleBusinessTypeChange(nextType: OnboardingValues['businessType']) {
    form.setValue('businessType', nextType);
    if (!planManuallyChosen) {
      setSelectedPlanCode(ONBOARDING_BUSINESS_TYPE_TO_DEFAULT_PLAN[nextType]);
    }
  }

  function handleNameChange(nextName: string) {
    form.setValue('name', nextName);
    if (!slugEdited) {
      form.setValue('slug', slugify(nextName));
    }
  }

  function handleCityChange(nextCity: string) {
    form.setValue('city', nextCity);
    if (!branchEdited) {
      const cleaned = nextCity.trim();
      form.setValue('branchName', cleaned ? `Cabang ${cleaned}` : 'Cabang Utama');
    }
    if (!regionEdited) {
      const region = inferRegionFromCity(nextCity);
      form.setValue('countryCode', region.countryCode);
      form.setValue('timezone', region.timezone);
      form.setValue('currencyCode', region.currencyCode);
    }
  }

  function handleCountryChange(nextCountry: string) {
    setRegionEdited(true);
    form.setValue('countryCode', nextCountry);
    const defaults = ONBOARDING_COUNTRY_DEFAULTS[nextCountry];
    if (defaults) {
      form.setValue('timezone', defaults.timezone);
      form.setValue('currencyCode', defaults.currencyCode);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = form.validate();
    if (!consentAccepted) {
      setConsentError(
        'Centang persetujuan Syarat & Ketentuan (termasuk Perjanjian Pemrosesan Data) untuk melanjutkan.',
      );
      return;
    }
    setConsentError(null);
    if (!parsed) {
      if (form.errors.slug || form.errors.branchName) {
        setAdvancedOpen(true);
      }
      return;
    }
    createOrgMutation.mutate(parsed);
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
          <Link
            href="/select-org?chosen=1"
            className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            Daftar bisnis
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 animate-fade-up">
        <h1 className="font-display text-[32px] leading-tight tracking-tight text-ink">
          Siapkan bisnis Anda
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Pilih tipe bisnis, paket uji coba, nama, dan kota. Alamat URL, zona waktu, jam operasional
          7 hari, dan 9 peran staf langsung disiapkan otomatis.
        </p>

        {email && !emailVerifiedAt && (
          <div className="mt-5">
            <Alert tone="warn">
              Kami telah mengirim tautan verifikasi ke{' '}
              <span className="font-mono text-xs">{email}</span>. Anda bisa lanjut membuat bisnis
              sekarang dan memverifikasi email nanti.
            </Alert>
          </div>
        )}

        {!trialEligible && (
          <div className="mt-4">
            <Alert tone="info">
              Uji coba gratis 14 hari berlaku 1x untuk bisnis pertama per akun. Bisnis tambahan ini
              tetap bisa langsung dibuat, lalu Anda akan diarahkan untuk mengaktifkan paket melalui
              Checkout Midtrans.
            </Alert>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-7 space-y-6">
          {formError && <Alert>{formError}</Alert>}

          <fieldset className="space-y-2.5">
            <legend className="text-[13px] font-medium text-ink">1. Tipe bisnis</legend>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ONBOARDING_BUSINESS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = form.values.businessType === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest-600 has-[:focus-visible]:ring-offset-2',
                      active
                        ? 'border-forest-700 bg-white ring-1 ring-forest-700'
                        : 'border-line bg-white hover:border-line-strong',
                    )}
                  >
                    <input
                      type="radio"
                      name="businessType"
                      value={opt.value}
                      checked={active}
                      onChange={() => handleBusinessTypeChange(opt.value)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                        active ? 'bg-forest-700 text-white' : 'bg-paper text-ink-soft',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{opt.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                        {opt.desc}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink">
              <span>
                2. Pilih paket{' '}
                {trialEligible ? 'uji coba gratis 14 hari' : 'langganan bisnis tambahan'}
              </span>
              {trialEligible && (
                <Badge tone="forest">
                  <Sparkles className="mr-1 h-3 w-3" aria-hidden="true" />
                  Tanpa kartu kredit
                </Badge>
              )}
            </legend>
            <div className="grid gap-3 md:grid-cols-3">
              {trialPlanCards.map((plan) => {
                const active = selectedPlanCode === plan.code;
                return (
                  <label
                    key={plan.code}
                    className={cn(
                      'flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest-600 has-[:focus-visible]:ring-offset-2',
                      active
                        ? 'border-forest-700 bg-forest-50/45 shadow-xs ring-1 ring-forest-700'
                        : 'border-line bg-white hover:border-line-strong',
                    )}
                  >
                    <input
                      type="radio"
                      name="trialPlanCode"
                      value={plan.code}
                      checked={active}
                      onChange={() => {
                        setPlanManuallyChosen(true);
                        setSelectedPlanCode(plan.code);
                      }}
                      className="sr-only"
                    />
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{plan.name}</span>
                        {active ? (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-700 text-white">
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        ) : plan.popular ? (
                          <Badge tone="forest">Populer</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1.5 font-mono text-base font-bold tabular-nums text-ink">
                        {formatIdr(plan.monthlyPrice)}
                        <span className="text-xs font-normal text-ink-mute"> / bln</span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge tone="neutral">{plan.branchText}</Badge>
                        <Badge tone="neutral">{plan.staffText}</Badge>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-soft">{plan.highlight}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-4 rounded-lg border border-line bg-white p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                name="name"
                label="3. Nama bisnis"
                placeholder="Contoh: Klinik Hewan Nusantara"
                autoFocus
                value={form.values.name}
                error={form.errors.name}
                onChange={(e) => handleNameChange(e.target.value)}
                onBlur={() => form.blur('name')}
              />
              <Field
                label="4. Kota operasional"
                htmlFor="onb-city"
                required
                error={form.errors.city}
              >
                <Combobox
                  id="onb-city"
                  placeholder="Pilih kota operasional (mis. Jakarta Selatan, Bandung)…"
                  searchPlaceholder="Cari kota / kabupaten di Indonesia…"
                  value={form.values.city}
                  options={cityOptions}
                  onValueChange={(nextCity) => handleCityChange(nextCity)}
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-xs text-ink-mute">
              <span>
                Otomatis:{' '}
                <span className="font-mono text-ink-soft">
                  /org/{form.values.slug || 'nama-bisnis'}
                </span>{' '}
                · {form.values.timezone} · {form.values.currencyCode} · {form.values.branchName}
              </span>
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="inline-flex items-center gap-1 font-medium text-forest-700 underline-offset-4 hover:underline"
              >
                <span>{advancedOpen ? 'Sembunyikan pengaturan lanjutan' : 'Ubah otomatis'}</span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 transition-transform',
                    advancedOpen ? 'rotate-180' : '',
                  )}
                />
              </button>
            </div>

            {advancedOpen && (
              <OnboardingAdvancedFields
                values={form.values}
                errors={form.errors}
                onSlugChange={(next) => {
                  setSlugEdited(true);
                  form.setValue('slug', next);
                }}
                onBranchNameChange={(next) => {
                  setBranchEdited(true);
                  form.setValue('branchName', next);
                }}
                onCountryChange={handleCountryChange}
                onTimezoneChange={(next) => {
                  setRegionEdited(true);
                  form.setValue('timezone', next);
                }}
                onCurrencyChange={(next) => {
                  setRegionEdited(true);
                  form.setValue('currencyCode', next);
                }}
                onBlurField={(field) => form.blur(field)}
              />
            )}
          </div>

          <LegalConsentCheckbox
            id="onboarding-legal-consent"
            checked={consentAccepted}
            error={consentError}
            contextLabel="Sebagai perwakilan bisnis, saya menyetujui"
            onChange={(next) => {
              setConsentAccepted(next);
              if (next) setConsentError(null);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <p className="text-xs text-ink-mute">
              {trialEligible ? (
                <>
                  Uji coba gratis 14 hari paket{' '}
                  <strong className="text-ink">{activeTrialPlan.name}</strong> · Dapat upgrade atau
                  downgrade kapan saja.
                </>
              ) : (
                <>
                  Paket awal dipilih: <strong className="text-ink">{activeTrialPlan.name}</strong> ·
                  Aktivasi melalui Checkout Midtrans setelah bisnis dibuat.
                </>
              )}
            </p>
            <Button
              type="submit"
              size="lg"
              loading={createOrgMutation.isPending}
              loadingText="Menyiapkan ruang kerja…"
              iconRight={<ArrowRight className="h-4 w-4" />}
            >
              {trialEligible
                ? 'Buat bisnis & mulai uji coba 14 hari'
                : 'Buat bisnis & lanjut bayar'}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
