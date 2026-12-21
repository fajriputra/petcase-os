'use client';

import { ArrowRight, Building2 } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell';
import { businessTypeLabel } from '@/lib/format';

export function SelectOrgList({ organizations }: { organizations: MyOrganizationSummary[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {organizations.map((org) => {
        const firstBranch = org.branches[0];
        const suffix = firstBranch ? `?branch=${encodeURIComponent(firstBranch.code)}` : '';
        return (
          <Link
            key={org.organization_id}
            href={`/org/${org.slug}/dashboard${suffix}`}
            className="group flex flex-col justify-between rounded-lg border border-line bg-white p-5 transition-colors hover:border-forest-600"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-xl leading-snug text-ink group-hover:text-forest-800">
                  {org.name}
                </h2>
                <Badge tone="forest">{org.currency_code}</Badge>
              </div>
              <p className="mt-1 text-sm text-ink-soft">{businessTypeLabel(org.business_type)}</p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5 text-xs text-ink-mute">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {org.branches.length} cabang · {org.roles[0]?.role_name ?? 'Anggota'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-forest-700 transition-transform group-hover:translate-x-0.5">
                <span>Buka</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
