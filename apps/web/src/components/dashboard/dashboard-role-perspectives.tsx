'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Panel } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { ROLE_DASHBOARD_PERSPECTIVES } from './dashboard-roles.constants';

export function DashboardRolePerspectives({
  orgSlug,
  branchSuffix,
  defaultRoleCode,
  can,
  hasEntitlement,
}: {
  orgSlug: string;
  branchSuffix: string;
  defaultRoleCode?: string;
  can: (permission: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
}) {
  const availablePerspectives = ROLE_DASHBOARD_PERSPECTIVES.map((role) => ({
    ...role,
    actions: role.actions.filter(
      (a) => (!a.permission || can(a.permission)) && hasEntitlement(a.entitlement),
    ),
  })).filter((role) => role.actions.length > 0);

  const initial =
    availablePerspectives.find((r) => r.code === defaultRoleCode)?.code ??
    availablePerspectives[0]?.code ??
    '';
  const [activeCode, setActiveCode] = useState(initial);

  if (availablePerspectives.length === 0) return null;

  const current =
    availablePerspectives.find((r) => r.code === activeCode) ?? availablePerspectives[0];
  if (!current) return null;

  return (
    <Panel
      title="Perspektif Dasbor Peran"
      description="Pintasan cepat modul aktif sesuai izin peran dan paket langganan bisnis Anda."
    >
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2">
        {availablePerspectives.map((role) => (
          <button
            key={role.code}
            type="button"
            onClick={() => setActiveCode(role.code)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              current.code === role.code
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
            )}
          >
            {role.label}
          </button>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-line bg-paper/45 p-4">
        <p className="text-sm font-semibold text-ink">{current.label}</p>
        <p className="mt-1 text-xs text-ink-soft">{current.focus}</p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {current.actions.map((act) => (
            <Link
              key={act.path}
              href={`/org/${orgSlug}/${act.path}${branchSuffix}`}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:border-forest-600 hover:text-forest-800"
            >
              <span>{act.label}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
    </Panel>
  );
}
