'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { buildTrialQueryString, loadTrialIntent } from '@/lib/trial-intent';
import { toast } from '@/stores/toast.store';

export function GoogleOAuthCallbackView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const submittedRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mobileHandoffUrl, setMobileHandoffUrl] = useState<string | null>(null);

  const callbackMutation = useMutation({
    mutationFn: (payload: { code: string; state?: string }) =>
      apiRequest<{
        user: { principal_type?: 'TENANT_STAFF' | 'PORTAL_CUSTOMER' | 'PLATFORM_ADMIN' };
        is_new_user: boolean;
      }>('/auth/oauth/google/callback', {
        method: 'POST',
        body: {
          code: payload.code,
          state: payload.state,
          transport: 'COOKIE',
        },
      }),
    onSuccess: (res) => {
      queryClient.clear();
      toast.success('Berhasil masuk dengan akun Google.');
      const principal = res.data.user.principal_type;
      const intentQs = buildTrialQueryString(loadTrialIntent());
      if (principal === 'PORTAL_CUSTOMER') {
        router.replace('/portal');
      } else if (principal === 'PLATFORM_ADMIN') {
        router.replace('/platform');
      } else if (res.data.is_new_user) {
        router.replace(`/onboarding${intentQs}`);
      } else {
        router.replace(`/select-org${intentQs}`);
      }
    },
    onError: (err) => {
      setErrorMessage(describeApiError(err, 'Gagal menyelesaikan otorisasi akun Google.'));
    },
  });

  useEffect(() => {
    if (submittedRef.current) return;
    const oauthError = searchParams.get('error');
    const code = searchParams.get('code');
    const state = searchParams.get('state') ?? undefined;
    const isMobileState = Boolean(state && /^mob\.[a-zA-Z0-9_-]{16,128}$/.test(state));

    if (oauthError) {
      submittedRef.current = true;
      if (isMobileState) {
        const deepLink = `pawsnora://auth/google-callback?error=${encodeURIComponent(oauthError)}&state=${encodeURIComponent(state!)}`;
        setMobileHandoffUrl(deepLink);
        window.location.href = deepLink;
        return;
      }
      setErrorMessage(
        oauthError === 'access_denied'
          ? 'Anda membatalkan otorisasi masuk melalui Google.'
          : `Google mengembalikan kesalahan otorisasi (${oauthError}).`,
      );
      return;
    }

    if (!code) {
      submittedRef.current = true;
      setErrorMessage('Kode otorisasi Google tidak ditemukan pada tautan callback.');
      return;
    }

    // Jika otorisasi dimulai dari aplikasi mobile (state diawali mob.), teruskan ke deep link app
    // agar single-use code ditukar langsung dengan sesi Bearer oleh Pawsnora Mobile.
    if (isMobileState) {
      submittedRef.current = true;
      const deepLink = `pawsnora://auth/google-callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state!)}`;
      setMobileHandoffUrl(deepLink);
      window.location.href = deepLink;
      return;
    }

    submittedRef.current = true;
    callbackMutation.mutate({ code, state });
  }, [searchParams, callbackMutation]);

  return (
    <AuthShell guestOnly={false} variant="login">
      <div className="rounded-2xl border border-line bg-white p-7 text-center shadow-sm">
        {errorMessage ? (
          <div className="space-y-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-xl text-ink">Gagal Masuk dengan Google</h1>
              <p className="mt-1.5 text-sm text-ink-soft">{errorMessage}</p>
            </div>
            <div className="flex justify-center gap-2.5 pt-2">
              <Link
                href="/auth/login"
                className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-semibold text-white hover:bg-forest-800"
              >
                Kembali ke Halaman Masuk
              </Link>
            </div>
          </div>
        ) : mobileHandoffUrl ? (
          <div className="space-y-3 py-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest-50 text-forest-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="font-display text-xl text-ink">Mengembalikan ke Aplikasi Pawsnora…</h1>
            <p className="text-sm text-ink-soft">
              Jika aplikasi belum terbuka otomatis, ketuk tombol di bawah ini.
            </p>
            <div className="pt-2">
              <a
                href={mobileHandoffUrl}
                className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-semibold text-white hover:bg-forest-800"
              >
                Buka Aplikasi Pawsnora
              </a>
            </div>
          </div>
        ) : callbackMutation.isSuccess ? (
          <div className="space-y-3 py-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest-50 text-forest-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="font-display text-xl text-ink">Otorisasi Google Berhasil</h1>
            <p className="text-sm text-ink-soft">Mengalihkan Anda ke ruang kerja Pawsnora…</p>
          </div>
        ) : (
          <div className="space-y-3 py-4">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-forest-700" aria-hidden="true" />
            <h1 className="font-display text-xl text-ink">Memverifikasi Akun Google…</h1>
            <p className="text-sm text-ink-soft">
              Mohon tunggu sebentar selagi kami menyiapkan sesi aman Anda.
            </p>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
