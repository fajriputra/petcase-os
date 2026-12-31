'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { forgotPasswordSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';

export default function ForgotPasswordPage() {
  const form = useZodForm(forgotPasswordSchema, { email: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: (email: string) =>
      apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      }),
    onSuccess: () => setSubmitted(true),
    onError: (err) => {
      const msg = describeApiError(err, 'Permintaan gagal. Silakan coba lagi.');
      if (
        err instanceof ApiClientError &&
        (err.status === 404 || err.subCode === 'EMAIL_NOT_REGISTERED')
      ) {
        form.setFieldError('email', msg);
        setFormError(null);
        return;
      }
      setFormError(msg);
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = form.validate();
    if (parsed) {
      mutation.mutate(parsed.email);
    }
  }

  if (submitted) {
    return (
      <AuthShell>
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-50 text-forest-700">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-[30px] leading-tight tracking-tight">
          Periksa email Anda
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Kami telah mengirim tautan pengaturan ulang kata sandi ke{' '}
          <span className="font-mono text-sm text-ink">{form.values.email}</span>. Periksa kotak
          masuk atau folder spam Anda. Tautan berlaku 30 menit.
        </p>
        <Link
          href="/auth/login"
          className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-forest-700 underline-offset-4 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke halaman masuk</span>
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="font-display text-[32px] leading-tight tracking-tight">Lupa kata sandi</h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        Masukkan email akun Anda. Kami akan mengirim tautan sekali pakai untuk membuat kata sandi
        baru.
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-8 space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="nama@klinik.id"
          value={form.values.email}
          error={form.errors.email}
          onChange={(e) => form.setValue('email', e.target.value)}
          onBlur={() => form.blur('email')}
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={mutation.isPending}
          loadingText="Mengirim tautan…"
        >
          Kirim tautan atur ulang
        </Button>
      </form>

      <p className="mt-6 text-sm text-ink-soft">
        <Link
          href="/auth/login"
          className="inline-flex items-center gap-1.5 font-medium text-forest-700 underline-offset-4 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke halaman masuk</span>
        </Link>
      </p>
    </AuthShell>
  );
}
