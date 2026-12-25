'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowRight, MailCheck, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { RegisterVerificationSentCardProps } from './register-verification-sent-card.types';

export function RegisterVerificationSentCard({
  email,
  accountType,
  emailSent,
  planCode,
  billingInterval,
  onChangeEmail,
}: RegisterVerificationSentCardProps) {
  const [cooldownSec, setCooldownSec] = useState(60);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const resendMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ already_verified: boolean; sent: boolean; message?: string }>(
        '/auth/resend-verification-public',
        {
          method: 'POST',
          body: {
            email,
            plan_code: accountType === 'business' ? planCode : undefined,
            billing_interval: accountType === 'business' ? billingInterval : undefined,
          },
        },
      ),
    onSuccess: (res) => {
      if (res.data.already_verified) {
        toast.info(res.data.message ?? 'Email ini sudah terverifikasi. Silakan langsung masuk.');
        return;
      }
      setCooldownSec(60);
      toast.success('Email verifikasi baru telah dikirim. Periksa kotak masuk atau folder spam.');
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim ulang email verifikasi.'));
    },
  });

  const isPetParent = accountType === 'pet_parent';

  return (
    <AuthShell wide variant={accountType}>
      <div className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="mt-5 font-display text-2xl leading-tight tracking-tight text-ink sm:text-[30px]">
          Verifikasi email Anda terlebih dahulu
        </h1>

        <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">
          Kami telah mengirimkan tautan verifikasi ke{' '}
          <strong className="font-mono text-ink">{email}</strong>.{' '}
          {isPetParent
            ? 'Klik tombol verifikasi pada email tersebut, lalu masuk ke Portal Anabul Anda.'
            : 'Klik tombol verifikasi pada email tersebut untuk langsung masuk ke halaman persiapan bisnis (onboarding) dan memulai uji coba gratis 14 hari.'}
        </p>

        {!emailSent && (
          <div className="mt-4">
            <Alert tone="warn">
              Pengiriman email awal tertunda. Klik tombol <strong>Kirim Ulang Verifikasi</strong>{' '}
              di bawah atau periksa folder spam Anda.
            </Alert>
          </div>
        )}

        <div className="mt-5 rounded-xl border border-line bg-paper/55 p-4 text-xs leading-relaxed text-ink-soft">
          <p className="font-semibold text-ink">Belum menerima email?</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>Periksa folder Spam, Promosi, atau Pembaruan di kotak masuk email Anda.</li>
            <li>Tautan verifikasi berlaku selama 24 jam dan hanya dapat digunakan satu kali.</li>
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={resendMutation.isPending}
            disabled={cooldownSec > 0}
            iconLeft={<RefreshCw className="h-4 w-4" />}
            onClick={() => resendMutation.mutate()}
          >
            {cooldownSec > 0
              ? `Kirim ulang dalam ${cooldownSec} detik`
              : 'Kirim Ulang Email Verifikasi'}
          </Button>

          <Link
            href={`/auth/login?email=${encodeURIComponent(email)}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-forest-700 px-4 text-sm font-medium text-white transition-colors hover:bg-forest-800"
          >
            <span>Ke Halaman Masuk</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <p className="mt-5 text-xs text-ink-mute">
          Salah mengetik alamat email?{' '}
          <button
            type="button"
            onClick={onChangeEmail}
            className="font-medium text-forest-700 underline underline-offset-4 hover:text-forest-900"
          >
            Daftar dengan email lain
          </button>
        </p>
      </div>
    </AuthShell>
  );
}
