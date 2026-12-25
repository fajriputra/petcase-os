import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/feedback';

export function PlatformMfaRequiredCard() {
  return (
    <div className="rounded-2xl border border-ochre-500/40 bg-white p-6">
      <Alert tone="warn">
        <p className="font-semibold">Aktivasi MFA TOTP Diperlukan untuk Konsol Pemilik SaaS</p>
        <p className="mt-1 text-xs">
          Demi keamanan akses lintas-tenant &amp; CMS produksi, akun Pemilik SaaS wajib mengaktifkan
          verifikasi 2 langkah (MFA TOTP) lalu masuk ulang dengan kode 6 digit.
        </p>
      </Alert>
      <div className="mt-4">
        <Link
          href="/me/security"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>Aktifkan MFA TOTP Sekarang</span>
        </Link>
      </div>
    </div>
  );
}
