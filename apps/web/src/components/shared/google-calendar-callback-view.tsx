'use client';

import { Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Wordmark } from '@/components/ui/logo';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';

export function GoogleCalendarCallbackView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const submittedRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;

    const oauthError = searchParams.get('error');
    if (oauthError) {
      setErrorMessage('Otorisasi Google Calendar dibatalkan atau tidak diberikan izin.');
      return;
    }

    const code = searchParams.get('code')?.trim() ?? '';
    const state = searchParams.get('state')?.trim() ?? '';
    if (!code || !state) {
      setErrorMessage('Parameter otorisasi Google Calendar tidak lengkap.');
      return;
    }

    void apiRequest<{ connected: boolean; google_email: string | null; return_path: string }>(
      '/calendar/google/callback',
      {
        method: 'POST',
        body: { code, state },
      },
    )
      .then((res) => {
        toast.success(
          `Google Calendar${res.data.google_email ? ` (${res.data.google_email})` : ''} berhasil terhubung!`,
        );
        router.replace(res.data.return_path || '/me/security');
      })
      .catch((err) => {
        setErrorMessage(
          describeApiError(err, 'Gagal menyelesaikan koneksi Google Calendar. Silakan coba lagi.'),
        );
      });
  }, [router, searchParams]);

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
        {errorMessage ? (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-5 font-display text-2xl text-ink">
              Koneksi Google Calendar Gagal
            </h1>
            <p className="mt-2 text-sm text-ink-soft">{errorMessage}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Link
                href="/me/security#sinkron-kalender"
                className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
              >
                Kembali ke Pengaturan Kalender
              </Link>
              <Link
                href="/portal"
                className="inline-flex h-10 items-center rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
              >
                Ke Portal Anabul
              </Link>
            </div>
          </>
        ) : (
          <>
            <Loader2 className="h-8 w-8 animate-spin text-forest-700" aria-hidden="true" />
            <h1 className="mt-5 font-display text-2xl text-ink">
              Menghubungkan Google Calendar…
            </h1>
            <p className="mt-2 text-sm text-ink-soft">
              Mohon tunggu sebentar, kami sedang memverifikasi izin kalender Anda secara aman.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
