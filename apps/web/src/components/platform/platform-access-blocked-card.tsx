import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/feedback';

export function PlatformAccessBlockedCard() {
  return (
    <div className="rounded-2xl border border-line bg-white p-6">
      <Alert tone="danger">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Akses Khusus Pemilik SaaS (Platform Admin)</p>
            <p className="mt-1 text-xs">
              Halaman ini hanya dapat dibuka oleh akun Pemilik SaaS Pawsnora dengan autentikasi MFA
              aktif. Akun bisnis tenant tidak memiliki akses ke konsol ini.
            </p>
          </div>
        </div>
      </Alert>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/auth/login"
          className="touch-press inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
        >
          Masuk Akun Pemilik
        </Link>
        <Link
          href="/"
          className="touch-press inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-xs font-medium text-ink hover:bg-paper-deep"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </div>
  );
}
