'use client';

import { type FormEvent, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, FieldShell } from '@/components/ui/field';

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
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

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
        <FieldShell
          id="code"
          label={useRecoveryCode ? 'Kode pemulihan (10 karakter)' : 'Kode verifikasi'}
          error={codeError}
        >
          {(aria) =>
            useRecoveryCode ? (
              <CodeInput
                mode="upper"
                id="code"
                name="code"
                maxLength={10}
                autoFocus
                placeholder="AB12CD34EF"
                className="tracking-[0.2em]"
                value={code}
                invalid={Boolean(codeError)}
                onValueChange={onCodeChange}
                onBlur={onCodeBlur}
                {...aria}
              />
            ) : (
              <CodeInput
                mode="otp"
                id="code"
                name="code"
                autoComplete="one-time-code"
                autoFocus
                placeholder="123456"
                className="tracking-[0.3em] placeholder:tracking-normal"
                value={code}
                invalid={Boolean(codeError)}
                onValueChange={onCodeChange}
                onBlur={onCodeBlur}
                {...aria}
              />
            )
          }
        </FieldShell>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setUseRecoveryCode((prev) => !prev);
              onCodeChange('');
            }}
            className="text-xs font-medium text-forest-700 underline-offset-4 hover:underline"
          >
            {useRecoveryCode
              ? 'Gunakan kode autentikator 6 digit'
              : 'Gunakan kode pemulihan 10 karakter'}
          </button>
        </div>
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
