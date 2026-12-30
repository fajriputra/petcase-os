'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Building2, HeartHandshake, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthSocialPasskeyPanel } from '@/components/auth/auth-social-passkey-panel';
import { RegisterVerificationSentCard } from '@/components/auth/register-verification-sent-card';
import { LegalConsentCheckbox } from '@/components/shared/legal-consent-checkbox';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { FieldShell, PasswordField, PhoneInput, TextField } from '@/components/ui/field';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import { registerSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  loadTrialIntent,
  normalizeTrialBillingInterval,
  normalizeTrialPlanCode,
  saveTrialIntent,
  TRIAL_PLAN_LABELS,
} from '@/lib/trial-intent';
import { toast } from '@/stores/toast.store';

export function RegisterFormContent() {
  const searchParams = useSearchParams();
  const [accountType, setAccountType] = useState<'business' | 'pet_parent'>(() =>
    searchParams.get('type') === 'pet_parent' ? 'pet_parent' : 'business',
  );
  const urlPlan = normalizeTrialPlanCode(searchParams.get('plan'));
  const urlBilling = normalizeTrialBillingInterval(searchParams.get('billing'));
  const savedIntent = loadTrialIntent();
  const selectedPlanCode = urlPlan ?? savedIntent.planCode;
  const selectedBillingInterval = urlBilling ?? savedIntent.billingInterval;
  const siteConfigQuery = usePublicSiteConfig(
    accountType === 'business' && Boolean(selectedPlanCode),
  );

  const selectedPlanMeta = useMemo(() => {
    if (!selectedPlanCode) return null;
    const fallback = TRIAL_PLAN_LABELS[selectedPlanCode];
    const live = siteConfigQuery.data?.plans?.find((p) => p.code === selectedPlanCode);
    if (!live) return fallback;

    const monthlyNum = Number(live.price_amount);
    const annualEqNum = Number(live.annual_monthly_equivalent);
    const priceLabel =
      selectedBillingInterval === 'YEARLY' && Number.isFinite(annualEqNum) && annualEqNum > 0
        ? `${formatIdr(annualEqNum)}/bln · Tahunan`
        : Number.isFinite(monthlyNum) && monthlyNum > 0
          ? `${formatIdr(monthlyNum)}/bln`
          : fallback.monthlyPriceLabel;
    const branchQuota =
      live.max_branches === null
        ? 'Cabang Tanpa Batas'
        : live.max_branches === 1
          ? '1 cabang'
          : `Hingga ${live.max_branches} cabang`;
    const staffQuota =
      live.max_staff === null ? 'Staf Tanpa Batas' : `Hingga ${live.max_staff} staf`;
    const liveSummary = [branchQuota, staffQuota, live.description?.trim() || null]
      .filter(Boolean)
      .join(' · ');

    return {
      name: live.name || fallback.name,
      monthlyPriceLabel: priceLabel,
      summary: liveSummary || fallback.summary,
    };
  }, [selectedPlanCode, selectedBillingInterval, siteConfigQuery.data?.plans]);

  useEffect(() => {
    if (accountType === 'business' && (urlPlan || urlBilling)) {
      saveTrialIntent({ planCode: urlPlan, billingInterval: urlBilling });
    }
  }, [accountType, urlPlan, urlBilling]);
  const form = useZodForm(registerSchema, {
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [registeredState, setRegisteredState] = useState<{
    email: string;
    emailSent: boolean;
  } | null>(null);

  const registerMutation = useMutation({
    mutationFn: (input: { fullName: string; email: string; phone: string; password: string }) =>
      apiRequest<{ verification_required: boolean; verification_email_sent?: boolean }>(
        '/auth/register',
        {
          method: 'POST',
          body: {
            full_name: input.fullName,
            email: input.email,
            phone: input.phone || undefined,
            password: input.password,
            account_type: accountType,
            plan_code: accountType === 'business' ? selectedPlanCode : undefined,
            billing_interval: accountType === 'business' ? selectedBillingInterval : undefined,
          },
        },
      ),
    onSuccess: (res, input) => {
      setRegisteredState({
        email: input.email.trim().toLowerCase(),
        emailSent: res.data.verification_email_sent !== false,
      });
      toast.success('Pendaftaran berhasil! Cek email Anda untuk verifikasi sebelum masuk.');
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.subCode === 'EMAIL_ALREADY_REGISTERED') {
        setDuplicateEmail(true);
        form.setFieldError('email', 'Email ini sudah terdaftar.');
        return;
      }
      setDuplicateEmail(false);
      setFormError(describeApiError(err, 'Pendaftaran gagal. Silakan coba lagi.'));
    },
  });

  if (registeredState) {
    return (
      <RegisterVerificationSentCard
        email={registeredState.email}
        accountType={accountType}
        emailSent={registeredState.emailSent}
        planCode={selectedPlanCode}
        billingInterval={selectedBillingInterval}
        onChangeEmail={() => {
          setRegisteredState(null);
          setFormError(null);
        }}
      />
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setDuplicateEmail(false);
    const parsed = form.validate();
    if (!consentAccepted) {
      setConsentError('Centang persetujuan Kebijakan Privasi & Syarat Ketentuan untuk mendaftar.');
      return;
    }
    setConsentError(null);
    if (parsed) {
      registerMutation.mutate(parsed);
    }
  }

  return (
    <AuthShell wide variant={accountType}>
      <div className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl leading-tight tracking-tight text-ink sm:text-[28px]">
              {accountType === 'pet_parent'
                ? 'Daftar Akun Pemilik Hewan'
                : 'Daftar Akun Mitra Bisnis'}
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              {accountType === 'pet_parent'
                ? 'Gratis selamanya untuk booking, buku vaksin & chat cabang.'
                : 'Langsung siapkan ruang kerja bisnis dengan uji coba gratis 14 hari.'}
            </p>
          </div>
        </div>

        {/* Pemilih Jenis Akun — langsung mengubah panel kiri */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setAccountType('business')}
            className={cn(
              'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all',
              accountType === 'business'
                ? 'border-forest-700 bg-forest-50/75 ring-1 ring-forest-700/20'
                : 'border-line bg-paper/35 hover:border-line-strong',
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-700 text-white">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-ink sm:text-sm">
                Pemilik Bisnis
              </span>
              <span className="block truncate text-[11px] text-ink-soft">
                Petshop, Grooming & Klinik
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAccountType('pet_parent')}
            className={cn(
              'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all',
              accountType === 'pet_parent'
                ? 'border-forest-700 bg-forest-50/75 ring-1 ring-forest-700/20'
                : 'border-line bg-paper/35 hover:border-line-strong',
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-clay-500 text-white">
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-ink sm:text-sm">
                Pemilik Hewan
              </span>
              <span className="block truncate text-[11px] text-ink-soft">
                Portal Anabul & Booking
              </span>
            </span>
          </button>
        </div>

        {accountType === 'business' && selectedPlanMeta && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50/65 px-3.5 py-2.5 text-xs">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <div>
                <p className="font-semibold text-forest-900">
                  Uji Coba Gratis 14 Hari · {selectedPlanMeta.name} (
                  {selectedPlanMeta.monthlyPriceLabel})
                </p>
                <p className="mt-0.5 text-forest-800/85">
                  {selectedPlanMeta.summary} · Tanpa kartu kredit.
                </p>
              </div>
            </div>
            <Link
              href="/#pricing"
              className="shrink-0 font-medium text-forest-700 underline underline-offset-4 hover:text-forest-900"
            >
              Ganti paket
            </Link>
          </div>
        )}

        <AuthSocialPasskeyPanel
          emailHint={form.values.email}
          accountType={accountType}
          showPasskey={false}
          planCode={selectedPlanCode}
          billingInterval={selectedBillingInterval}
        />

        {/* Tata letak ringkas 2 kolom agar tidak terlalu panjang ke bawah */}
        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {duplicateEmail && (
            <Alert>
              Email ini sudah terdaftar.{' '}
              <Link href="/auth/login" className="font-semibold underline">
                Masuk di sini
              </Link>{' '}
              atau{' '}
              <Link href="/auth/forgot-password" className="font-semibold underline">
                atur ulang kata sandi
              </Link>
              .
            </Alert>
          )}
          {formError && <Alert>{formError}</Alert>}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <TextField
              placeholder="Masukkan nama lengkap"
              name="fullName"
              label="Nama lengkap"
              autoComplete="name"
              value={form.values.fullName}
              error={form.errors.fullName}
              onChange={(e) => form.setValue('fullName', e.target.value)}
              onBlur={() => form.blur('fullName')}
            />
            <FieldShell
              id="phone"
              label="No. WhatsApp"
              optional={accountType === 'business'}
              error={form.errors.phone}
            >
              {(aria) => (
                <PhoneInput
                  id="phone"
                  name="phone"
                  autoComplete="tel"
                  placeholder="0812 3456 7890"
                  value={form.values.phone}
                  invalid={Boolean(form.errors.phone)}
                  onValueChange={(v) => form.setValue('phone', v)}
                  onBlur={() => form.blur('phone')}
                  {...aria}
                />
              )}
            </FieldShell>
          </div>

          <TextField
            name="email"
            label="Alamat email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.id"
            value={form.values.email}
            error={form.errors.email}
            onChange={(e) => form.setValue('email', e.target.value)}
            onBlur={() => form.blur('email')}
          />

          <div className="grid gap-3.5 sm:grid-cols-2">
            <PasswordField
              placeholder="Minimal 8 karakter"
              name="password"
              label="Kata sandi"
              autoComplete="new-password"
              value={form.values.password}
              error={form.errors.password}
              onChange={(e) => form.setValue('password', e.target.value)}
              onBlur={() => form.blur('password')}
            />
            <PasswordField
              placeholder="Ulangi kata sandi"
              name="confirmPassword"
              label="Ulangi kata sandi"
              autoComplete="new-password"
              value={form.values.confirmPassword}
              error={form.errors.confirmPassword}
              onChange={(e) => form.setValue('confirmPassword', e.target.value)}
              onBlur={() => form.blur('confirmPassword')}
            />
          </div>

          <LegalConsentCheckbox
            id="register-legal-consent"
            checked={consentAccepted}
            error={consentError}
            onChange={(next) => {
              setConsentAccepted(next);
              if (next) setConsentError(null);
            }}
          />

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={registerMutation.isPending}
            loadingText="Membuat akun…"
            iconRight={<ArrowRight className="h-4 w-4" />}
          >
            {accountType === 'pet_parent' ? 'Buat Akun Pemilik Hewan' : 'Daftar & Siapkan Bisnis'}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-ink-soft">
          Sudah punya akun?{' '}
          <Link
            href="/auth/login"
            className="font-medium text-forest-700 underline underline-offset-4 hover:text-forest-900"
          >
            Masuk sekarang
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
