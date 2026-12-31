'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Mail, MailCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, FieldShell, TextField } from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { emailOtpRequestSchema, emailOtpVerifySchema } from './public.schemas';

export function LoginOtpSection({ onSwitchToPassword }: { onSwitchToPassword: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [otpSent, setOtpSent] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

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
      setUnverifiedEmail(null);
      setOtpSent(true);
      setDevCodeHint(res.data.dev_otp_code ?? null);
      verifyForm.setValue('email', email);
      toast.success('Kode OTP 6 digit dikirim ke email Anda.');
    },
    onError: (err, email) => {
      if (err instanceof ApiClientError && err.subCode === 'EMAIL_VERIFICATION_REQUIRED') {
        setUnverifiedEmail(email.trim().toLowerCase());
        setErrorText(null);
        return;
      }
      setUnverifiedEmail(null);
      const msg = describeApiError(err, 'Gagal mengirim kode OTP.');
      if (
        err instanceof ApiClientError &&
        (err.status === 404 || err.subCode === 'EMAIL_NOT_REGISTERED')
      ) {
        reqForm.setFieldError('email', msg);
        setErrorText(null);
        return;
      }
      setErrorText(msg);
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
        toast.info(res.data.message ?? 'Email sudah terverifikasi.');
        return;
      }
      toast.success('Email verifikasi baru telah dikirim. Cek kotak masuk Anda.');
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim ulang email verifikasi.'));
    },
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
      {unverifiedEmail && (
        <Alert tone="warn">
          <div className="space-y-2.5">
            <p>
              Email <strong className="font-mono">{unverifiedEmail}</strong> belum diverifikasi.
              Verifikasi email Anda terlebih dahulu sebelum menggunakan Email OTP.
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
            setUnverifiedEmail(null);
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
          <FieldShell id="otpCode" label="Kode OTP 6 digit" error={verifyForm.errors.code}>
            {(aria) => (
              <CodeInput
                mode="otp"
                id="otpCode"
                name="otpCode"
                autoComplete="one-time-code"
                placeholder="Masukkan 6 digit angka"
                className="placeholder:tracking-normal"
                value={verifyForm.values.code}
                invalid={Boolean(verifyForm.errors.code)}
                onValueChange={(v) => verifyForm.setValue('code', v)}
                onBlur={() => verifyForm.blur('code')}
                {...aria}
              />
            )}
          </FieldShell>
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
