'use client';

import { Button } from '../ui/button';

export function EmailVerificationBanner({
  email,
  isPending,
  onResend,
}: {
  email: string;
  isPending: boolean;
  onResend: () => void;
}) {
  return (
    <div
      role="status"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-warn-600/30 bg-warn-50 px-4 py-3.5 text-sm text-ink sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="min-w-0 flex-1 leading-relaxed">
        <strong className="font-semibold">Verifikasi email Anda.</strong> Kami mengirim tautan ke{' '}
        <span className="font-mono text-[13px]">{email}</span>. Mengundang staf dan mengubah paket
        langganan terbuka setelah email terverifikasi.
      </p>
      <Button
        size="sm"
        variant="secondary"
        loading={isPending}
        loadingText="Mengirim…"
        onClick={onResend}
      >
        Kirim ulang email
      </Button>
    </div>
  );
}
