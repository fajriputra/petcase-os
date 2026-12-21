'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';
import { Wordmark } from '@/components/ui/logo';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import {
  inferRegionFromCity,
  type OnboardingValues,
  onboardingSchema,
  slugify,
} from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { OnboardingAdvancedFields } from './onboarding-advanced-fields';
import {
  ONBOARDING_BUSINESS_OPTIONS,
  ONBOARDING_COUNTRY_DEFAULTS,
  ONBOARDING_INITIAL_VALUES,
  ONBOARDING_PLAN_TO_BUSINESS_TYPE,
} from './onboarding.constants';
import type { OnboardingFormProps } from './onboarding.types';
import { cn } from '@/lib/cn';

export function OnboardingForm({ email, emailVerifiedAt }: OnboardingFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const requestedPlanParam = searchParams.get('plan')?.toUpperCase() ?? '';
  const validRequestedPlan =
    requestedPlanParam in ONBOARDING_PLAN_TO_BUSINESS_TYPE ? requestedPlanParam : undefined;
  const initialBusinessType =
    (validRequestedPlan ? ONBOARDING_PLAN_TO_BUSINESS_TYPE[validRequestedPlan] : undefined) ??
    ONBOARDING_INITIAL_VALUES.businessType;
  const [slugEdited, setSlugEdited] = useState(false);
  const [branchEdited, setBranchEdited] = useState(false);
  const [regionEdited, setRegionEdited] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useZodForm(onboardingSchema, {
    ...ONBOARDING_INITIAL_VALUES,
    businessType: initialBusinessType,
  });

  const createOrgMutation = useMutation({
    mutationFn: (v: OnboardingValues) =>
      apiRequest<{ organization: { slug: string }; default_branch: { code: string } }>(
        '/organizations',
        {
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
            ...(validRequestedPlan &&
            ONBOARDING_PLAN_TO_BUSINESS_TYPE[validRequestedPlan] === v.businessType
              ? { plan_code: validRequestedPlan }
              : {}),
          },
        },
      ),
    onSuccess: (res) => {
      queryClient.clear();
      toast.success('Bisnis Anda siap digunakan! Selamat datang di PetCare OS.');
      router.replace(
        `/org/${res.data.organization.slug}/dashboard?branch=${encodeURIComponent(res.data.default_branch.code)}`,
      );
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
    if (!parsed) {
      if (form.errors.slug || form.errors.branchName) {
        setAdvancedOpen(true);
      }
      return;
    }
    createOrgMutation.mutate(parsed);
  }

  const selectedBiz = ONBOARDING_BUSINESS_OPTIONS.find((b) => b.value === form.values.businessType);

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
          Cukup pilih tipe bisnis, nama, dan kota. Alamat URL, zona waktu, jam operasional 7 hari,
          peran staf, dan uji coba 14 hari langsung disiapkan otomatis.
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

        <form noValidate onSubmit={handleSubmit} className="mt-7 space-y-6">
          {formError && <Alert>{formError}</Alert>}

          <fieldset className="space-y-2.5">
            <legend className="text-[13px] font-medium text-ink">1. Tipe bisnis</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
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
                      onChange={() => form.setValue('businessType', opt.value)}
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
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{opt.title}</span>
                        <span className="shrink-0 font-mono text-[11px] text-forest-700">
                          {opt.plan}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                        {opt.desc}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-4 rounded-lg border border-line bg-white p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                name="name"
                label="2. Nama bisnis"
                placeholder="Contoh: Klinik Hewan Nusantara"
                autoFocus
                value={form.values.name}
                error={form.errors.name}
                onChange={(e) => handleNameChange(e.target.value)}
                onBlur={() => form.blur('name')}
              />
              <TextField
                name="city"
                label="3. Kota operasional"
                placeholder="Contoh: Jakarta Selatan, Denpasar, Surabaya"
                value={form.values.city}
                error={form.errors.city}
                onChange={(e) => handleCityChange(e.target.value)}
                onBlur={() => form.blur('city')}
              />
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

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <p className="text-xs text-ink-mute">
              Uji coba 14 hari paket <strong className="text-ink">{selectedBiz?.plan}</strong> ·
              Dapat diubah kapan saja.
            </p>
            <Button
              type="submit"
              size="lg"
              loading={createOrgMutation.isPending}
              loadingText="Menyiapkan ruang kerja…"
              iconRight={<ArrowRight className="h-4 w-4" />}
            >
              Buat bisnis & mulai
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
