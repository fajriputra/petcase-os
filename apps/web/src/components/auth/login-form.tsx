'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MailCheck } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthSocialPasskeyPanel } from '@/components/auth/auth-social-passkey-panel';
import type { LoginResponse } from '@/components/auth/auth.types';
import { LoginMfaForm } from '@/components/auth/login-mfa-form';
import { LoginOtpSection } from '@/components/public/login-otp-section';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { PasswordField, TextField } from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import { loginSchema, mfaSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';

const LoginDemoAccountsPanel =
  process.env.NODE_ENV === 'development'
    ? dynamic(
        () =>
          import('@/components/auth/login-demo-accounts-panel').then(
            (mod) => mod.LoginDemoAccountsPanel,
          ),
        { ssr: false },
      )
    : null;

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const sessionExpired = searchParams.get('reason') === 'expired';
  const passwordReady = searchParams.get('reset') === '1';
  const inviteActivated = searchParams.get('active') === '1';
  const emailJustVerified = searchParams.get('verified') === '1';
  const prefillEmail = searchParams.get('email')?.trim() ?? '';

  const loginForm = useZodForm(loginSchema, { email: prefillEmail, password: '' });
  const mfaForm = useZodForm(mfaSchema, { code: '' });
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [otpMode, setOtpMode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const showDemo =
    process.env.NODE_ENV === 'development' && getWebEnv().NEXT_PUBLIC_APP_ENV === 'development';

  const loginMutation = useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { ...input, transport: 'COOKIE' },
      }),
    onSuccess: (res) => {
      if (res.data.mfa_required && res.data.mfa_challenge_token) {
        setChallengeToken(res.data.mfa_challenge_token);
        return;
      }
      queryClient.clear();
      const principal = (res.data as { user?: { principal_type?: string } }).user?.principal_type;
      router.replace(
        principal === 'PORTAL_CUSTOMER'
          ? '/portal'
          : principal === 'PLATFORM_ADMIN'
            ? '/platform'
            : '/select-org',
      );
    },
    onError: (err, input) => {
      if (err instanceof ApiClientError && err.subCode === 'EMAIL_VERIFICATION_REQUIRED') {
        setUnverifiedEmail(input.email.trim().toLowerCase());
        setFormError(null);
        return;
      }
      setUnverifiedEmail(null);
      setFormError(describeApiError(err, 'Gagal masuk. Silakan coba lagi.'));
    },
  });

  const resendVerificationMutation = useMutation({
    mutationFn: (email: string) =>
      apiRequest<{ already_verified: boolean; sent: boolean; message?: string }>(
        '/auth/resend-verification-public',
        { method: 'POST', body: { email } },
      ),
    onSuccess: (res) => {
      if (res.data.already_verified) {
        setUnverifiedEmail(null);
        toast.info(res.data.message ?? 'Email sudah terverifikasi. Silakan langsung masuk.');
        return;
      }
      toast.success('Tautan verifikasi email baru telah dikirim. Periksa kotak masuk Anda.');
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim ulang email verifikasi.'));
    },
  });

  const mfaMutation = useMutation({
    mutationFn: (code: string) =>
      apiRequest('/auth/mfa/verify', {
        method: 'POST',
        body: { mfa_challenge_token: challengeToken, code, transport: 'COOKIE' },
      }),
    onSuccess: (res) => {
      queryClient.clear();
      const principal = (res.data as { user?: { principal_type?: string } } | undefined)?.user
        ?.principal_type;
      router.replace(
        principal === 'PORTAL_CUSTOMER'
          ? '/portal'
          : principal === 'PLATFORM_ADMIN'
            ? '/platform'
            : '/select-org',
      );
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 401) {
        mfaForm.setFieldError(
          'code',
          'Kode tidak cocok atau sudah kedaluwarsa. Coba kode terbaru.',
        );
        return;
      }
      setFormError(describeApiError(err, 'Verifikasi gagal. Silakan coba lagi.'));
    },
  });

  function handleLogin(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setUnverifiedEmail(null);
    const parsed = loginForm.validate();
    if (parsed) {
      loginMutation.mutate(parsed);
    }
  }

  function handleMfa(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = mfaForm.validate();
    if (parsed) {
      mfaMutation.mutate(parsed.code);
    }
  }

  async function fillDemo(email: string) {
    if (process.env.NODE_ENV !== 'development') return;
    const { DEV_DEMO_PASSWORD } = await import('@/lib/dev-demo-accounts');
    loginForm.setValue('email', email);
    loginForm.setValue('password', DEV_DEMO_PASSWORD);
    setFormError(null);
  }

  if (challengeToken) {
    if (otpMode) {
      return (
        <AuthShell>
          <h1 className="font-display text-[32px] leading-tight tracking-tight">
            Masuk dengan Email OTP
          </h1>
          <p className="mt-2 text-[15px] text-ink-soft">
            Masuk tanpa kata sandi menggunakan kode sekali pakai 6 digit yang dikirim ke email Anda.
          </p>
          <LoginOtpSection onSwitchToPassword={() => setOtpMode(false)} />
        </AuthShell>
      );
    }

    return (
      <LoginMfaForm
        code={mfaForm.values.code}
        codeError={mfaForm.errors.code}
        formError={formError}
        isPending={mfaMutation.isPending}
        onCodeChange={(value) => mfaForm.setValue('code', value)}
        onCodeBlur={() => mfaForm.blur('code')}
        onSubmit={handleMfa}
        onBack={() => {
          setChallengeToken(null);
          setFormError(null);
          mfaForm.reset();
        }}
      />
    );
  }

  if (otpMode) {
    return (
      <AuthShell>
        <h1 className="font-display text-[32px] leading-tight tracking-tight">
          Masuk dengan Email OTP
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Masuk tanpa kata sandi menggunakan kode sekali pakai 6 digit yang dikirim ke email Anda.
        </p>
        <LoginOtpSection onSwitchToPassword={() => setOtpMode(false)} />
      </AuthShell>
    );
  }

  return (
    <AuthShell variant="login">
      <div className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-7">
        <h1 className="font-display text-[30px] leading-tight tracking-tight text-ink">
          Selamat datang kembali
        </h1>
        <p className="mt-1.5 text-sm text-ink-soft">
          Masuk ke Portal Anabul atau ruang kerja cabang Anda melalui satu pintu.
        </p>

        <AuthSocialPasskeyPanel emailHint={loginForm.values.email} />

        <form method="post" noValidate onSubmit={handleLogin} className="mt-5 space-y-4">
          {sessionExpired && !formError && (
            <Alert tone="info">Sesi Anda berakhir. Silakan masuk kembali.</Alert>
          )}
          {passwordReady && !formError && (
            <Alert tone="ok">Kata sandi baru berhasil disimpan. Silakan masuk.</Alert>
          )}
          {inviteActivated && !formError && (
            <Alert tone="ok">
              Akun staf Anda sudah aktif. Masuk dengan email dan kata sandi baru.
            </Alert>
          )}
          {emailJustVerified && !formError && !unverifiedEmail && (
            <Alert tone="ok">
              Email Anda berhasil diverifikasi! Silakan masuk menggunakan email dan kata sandi Anda.
            </Alert>
          )}
          {unverifiedEmail && (
            <Alert tone="warn">
              <div className="space-y-2.5">
                <p>
                  Email <strong className="font-mono">{unverifiedEmail}</strong> belum diverifikasi.
                  Klik tautan verifikasi yang kami kirim ke email Anda sebelum masuk.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={resendVerificationMutation.isPending}
                  iconLeft={<MailCheck className="h-3.5 w-3.5" />}
                  onClick={() => resendVerificationMutation.mutate(unverifiedEmail)}
                >
                  Kirim Ulang Email Verifikasi
                </Button>
              </div>
            </Alert>
          )}
          {formError && <Alert>{formError}</Alert>}

          <TextField
            name="email"
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="nama@klinik.id"
            value={loginForm.values.email}
            error={loginForm.errors.email}
            onChange={(e) => loginForm.setValue('email', e.target.value)}
            onBlur={() => loginForm.blur('email')}
          />
          <PasswordField
            placeholder="Masukkan kata sandi"
            name="password"
            label="Kata sandi"
            autoComplete="current-password"
            value={loginForm.values.password}
            error={loginForm.errors.password}
            onChange={(e) => loginForm.setValue('password', e.target.value)}
            onBlur={() => loginForm.blur('password')}
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOtpMode(true)}
              className="text-xs font-medium text-ink-soft underline-offset-4 hover:text-forest-700 hover:underline"
            >
              Masuk pakai Email OTP
            </button>
            <Link
              href="/auth/forgot-password"
              className="text-xs font-medium text-forest-700 underline-offset-4 hover:underline"
            >
              Lupa kata sandi?
            </Link>
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={!isHydrated}
            loading={loginMutation.isPending}
            loadingText="Memeriksa akun…"
            iconRight={<ArrowRight className="h-4 w-4" />}
          >
            Masuk
          </Button>
        </form>

        <p className="mt-6 text-sm text-ink-soft">
          Belum punya akun?{' '}
          <Link
            href="/auth/register"
            className="font-medium text-forest-700 underline underline-offset-4 hover:text-forest-900"
          >
            Daftar
          </Link>
        </p>

        {showDemo && LoginDemoAccountsPanel && (
          <LoginDemoAccountsPanel onSelectEmail={(email) => void fillDemo(email)} />
        )}
      </div>
    </AuthShell>
  );
}
