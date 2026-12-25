import { CreditCard, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export function WorkspaceAccessDenied({
  orgSlug,
  branchSuffix,
  entityLabel,
  title,
  reason = 'permission',
  canManageBilling = false,
}: {
  orgSlug: string;
  branchSuffix: string;
  entityLabel: string;
  title: string;
  reason?: 'permission' | 'entitlement';
  canManageBilling?: boolean;
}) {
  const isEntitlementLock = reason === 'entitlement';

  return (
    <div className="mx-auto max-w-md rounded-xl border border-line bg-white px-6 py-12 text-center shadow-xs">
      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-paper-deep text-forest-800">
        {isEntitlementLock ? (
          <Lock className="h-5 w-5" aria-hidden="true" />
        ) : (
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
      <h1 className="font-display text-2xl text-ink">
        {isEntitlementLock
          ? 'Modul ini tidak tersedia pada paket Anda'
          : 'Halaman ini tidak tersedia untuk peran Anda'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        {isEntitlementLock ? (
          canManageBilling ? (
            <>
              Fitur <strong>{title}</strong> belum tercakup pada paket langganan{' '}
              {entityLabel.toLowerCase()} Anda saat ini. Upgrade paket langganan untuk langsung
              membuka modul ini secara otomatis.
            </>
          ) : (
            <>
              Fitur <strong>{title}</strong> belum tercakup pada paket langganan{' '}
              {entityLabel.toLowerCase()} Anda saat ini. Hubungi pemilik bisnis untuk melakukan
              upgrade paket.
            </>
          )
        ) : (
          <>
            Hubungi pemilik atau manajer {entityLabel.toLowerCase()} bila Anda memerlukan akses ke{' '}
            {title.toLowerCase()}.
          </>
        )}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {isEntitlementLock && canManageBilling && (
          <Link
            href={`/org/${orgSlug}/settings/subscription${branchSuffix}`}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800"
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Lihat & Upgrade Paket
          </Link>
        )}
        <Link
          href={`/org/${orgSlug}/dashboard${branchSuffix}`}
          className={
            isEntitlementLock && canManageBilling
              ? 'inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep'
              : 'inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800'
          }
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </div>
  );
}
