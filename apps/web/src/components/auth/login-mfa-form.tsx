'use client';

import type { FormEvent } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';

export function LoginMfaForm({
  code,
  codeError,
  formError,
  isPending,
  onCodeChange,
  onCodeBlur,
  onSubmit,
  onBack,
}: {
  code: string;
  codeError?: string;
  formError: string | null;
  isPending: boolean;
  onCodeChange: (value: string) => void;
  onCodeBlur: () => void;
  onSubmit: (e: FormEvent) => void;
  onBack: () => void;
}) {
  return (
    <AuthShell>
      <h1 className="font-display text-[32px] leading-tight tracking-tight">
        Verifikasi dua langkah
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        Buka aplikasi autentikator Anda dan masukkan kode 6 digit, atau gunakan salah satu kode
        pemulihan.
      </p>

      <form noValidate onSubmit={onSubmit} className="mt-8 space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <TextField
          name="code"
          label="Kode verifikasi"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          placeholder="123456"
          className="font-mono tracking-[0.3em]"
          value={code}
          error={codeError}
          onChange={(e) => onCodeChange(e.target.value)}
          onBlur={onCodeBlur}
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={isPending}
          loadingText="Memeriksa…"
        >
          Verifikasi dan masuk
        </Button>
        <button
          type="button"
          onClick={onBack}
          className="w-full text-center text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
        >
          Kembali ke halaman masuk
        </button>
      </form>
    </AuthShell>
  );
}
