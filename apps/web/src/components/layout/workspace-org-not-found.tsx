import Link from 'next/link';
import { Wordmark } from '../ui/logo';

export function WorkspaceOrgNotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <Wordmark />
      <h1 className="mt-8 font-display text-3xl leading-tight text-ink">Bisnis tidak ditemukan</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
        Alamat ini tidak cocok dengan bisnis mana pun yang dapat Anda akses, atau sesi Anda sudah
        berakhir.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/select-org?chosen=1"
          className="inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs hover:bg-forest-800"
        >
          Pilih bisnis
        </Link>
        <Link
          href="/auth/login"
          className="inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
        >
          Masuk ulang
        </Link>
      </div>
    </div>
  );
}
