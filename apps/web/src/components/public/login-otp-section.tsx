'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { emailOtpRequestSchema, emailOtpVerifySchema } from './public.schemas';

export function LoginOtpSection({ onSwitchToPassword }: { onSwitchToPassword: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [otpSent, setOtpSent] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const reqForm = useZodForm(emailOtpRequestSchema, { email: '' });
  const verifyForm = useZodForm(emailOtpVerifySchema, { email: '', code: '' });

  const requestMutation = useMutation({
    mutationFn: (email: string) =>
      apiRequest<{ sent: boolean; expires_in_seconds: number; dev_otp_code?: string }>(
        '/auth/email-otp/request',
        { method: 'POST', body: { email } },
      ),
    onSuccess: (res, email) => {
      setErrorText(null);
      setOtpSent(true);
      setDevCodeHint(res.data.dev_otp_code ?? null);
      verifyForm.setValue('email', email);
      toast.success('Kode OTP 6 digit dikirim ke email Anda.');
    },
    onError: (err) => setErrorText(describeApiError(err, 'Gagal mengirim kode OTP.')),
  });

  const verifyMutation = useMutation({
    mutationFn: (values: { email: string; code: string }) =>
      apiRequest('/auth/email-otp/verify', {
        method: 'POST',
        body: { ...values, transport: 'COOKIE' },
      }),
    onSuccess: () => {
      queryClient.clear();
      toast.success('Berhasil masuk dengan Email OTP.');
      router.replace('/select-org');
    },
    onError: (err) => setErrorText(describeApiError(err, 'Kode OTP tidak cocok atau kedaluwarsa.')),
  });

  return (
    <div className="mt-8 space-y-5">
      {errorText && <Alert>{errorText}</Alert>}
      {otpSent && (
        <Alert tone="info">
          Kode OTP 6 digit telah dikirim ke <strong>{verifyForm.values.email}</strong>.
          {devCodeHint && (
            <span className="mt-1 block font-mono text-xs">
              Kode dev lokal: <strong>{devCodeHint}</strong>
            </span>
          )}
        </Alert>
      )}

      {!otpSent ? (
        <form
          noValidate
          onSubmit={reqForm.handleSubmit((v) => {
            setErrorText(null);
            requestMutation.mutate(v.email);
          })}
          className="space-y-4"
        >
          <TextField
            name="otpEmail"
            label="Email akun"
            type="email"
            placeholder="nama@klinik.id"
            value={reqForm.values.email}
            error={reqForm.errors.email}
            onChange={(e) => reqForm.setValue('email', e.target.value)}
            onBlur={() => reqForm.blur('email')}
          />
          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={requestMutation.isPending}
            iconLeft={<Mail className="h-4 w-4" />}
          >
            Kirim Kode OTP
          </Button>
        </form>
      ) : (
        <form
          noValidate
          onSubmit={verifyForm.handleSubmit((v) => verifyMutation.mutate(v))}
          className="space-y-4"
        >
          <TextField
            name="otpCode"
            label="Kode OTP 6 digit"
            inputMode="numeric"
            placeholder="Masukkan 6 digit angka"
            className="font-mono tracking-[0.25em]"
            value={verifyForm.values.code}
            error={verifyForm.errors.code}
            onChange={(e) => verifyForm.setValue('code', e.target.value)}
            onBlur={() => verifyForm.blur('code')}
          />
          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={verifyMutation.isPending}
            iconLeft={<KeyRound className="h-4 w-4" />}
          >
            Verifikasi & Masuk
          </Button>
          <button
            type="button"
            onClick={() => {
              setOtpSent(false);
              setDevCodeHint(null);
            }}
            className="w-full text-center text-xs font-medium text-forest-700 hover:underline"
          >
            Kirim ulang atau ganti email
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={onSwitchToPassword}
        className="w-full text-center text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
      >
        Kembali ke masuk dengan kata sandi
      </button>
    </div>
  );
}
