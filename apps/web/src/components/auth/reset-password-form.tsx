'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { ResetPasswordInvalidToken } from '@/components/auth/reset-password-invalid-token';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { PasswordField } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { resetPasswordSchema } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const isInvitation = searchParams.get('invitation') === '1';

  const form = useZodForm(resetPasswordSchema, { password: '', confirmPassword: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (newPassword: string) =>
      apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, new_password: newPassword },
      }),
    onSuccess: () => {
      toast.success(
        isInvitation
          ? 'Akun staf Anda sudah aktif! Silakan masuk.'
          : 'Kata sandi baru disimpan. Silakan masuk kembali.',
      );
      router.replace(isInvitation ? '/auth/login?aktif=1' : '/auth/login?reset=1');
    },
    onError: (err) => {
      setFormError(
        describeApiError(err, 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.'),
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = form.validate();
    if (parsed) {
      mutation.mutate(parsed.password);
    }
  }

  if (!token) {
    return <ResetPasswordInvalidToken />;
  }

  return (
    <AuthShell>
      <h1 className="font-display text-[32px] leading-tight tracking-tight">
        {isInvitation ? 'Aktifkan akun staf' : 'Buat kata sandi baru'}
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        {isInvitation
          ? 'Tetapkan kata sandi untuk masuk ke ruang kerja bisnis yang mengundang Anda.'
          : 'Masukkan kata sandi baru minimal 8 karakter. Semua sesi aktif lainnya akan dikeluarkan.'}
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-8 space-y-5">
        {formError && <Alert>{formError}</Alert>}

        <PasswordField
          placeholder="Masukkan kata sandi"
          name="password"
          label="Kata sandi baru"
          autoComplete="new-password"
          hint="Minimal 8 karakter."
          value={form.values.password}
          error={form.errors.password}
          onChange={(e) => form.setValue('password', e.target.value)}
          onBlur={() => form.blur('password')}
        />
        <PasswordField
          placeholder="Ulangi kata sandi"
          name="confirmPassword"
          label="Ulangi kata sandi baru"
          autoComplete="new-password"
          value={form.values.confirmPassword}
          error={form.errors.confirmPassword}
          onChange={(e) => form.setValue('confirmPassword', e.target.value)}
          onBlur={() => form.blur('confirmPassword')}
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={mutation.isPending}
          loadingText="Menyimpan…"
          iconRight={<ArrowRight className="h-4 w-4" />}
        >
          {isInvitation ? 'Aktifkan akun & masuk' : 'Simpan kata sandi baru'}
        </Button>
      </form>
    </AuthShell>
  );
}
