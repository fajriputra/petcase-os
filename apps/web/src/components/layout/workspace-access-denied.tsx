import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export function WorkspaceAccessDenied({
  orgSlug,
  branchSuffix,
  entityLabel,
  title,
}: {
  orgSlug: string;
  branchSuffix: string;
  entityLabel: string;
  title: string;
}) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-line bg-white px-6 py-12 text-center shadow-xs">
      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-paper-deep text-ink-soft">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="font-display text-2xl text-ink">
        Halaman ini tidak tersedia untuk peran Anda
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Hubungi pemilik atau manajer {entityLabel.toLowerCase()} bila Anda memerlukan akses ke{' '}
        {title.toLowerCase()}.
      </p>
      <Link
        href={`/org/${orgSlug}/dashboard${branchSuffix}`}
        className="mt-6 inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs hover:bg-forest-800"
      >
        Kembali ke Dashboard
      </Link>
    </div>
  );
}
