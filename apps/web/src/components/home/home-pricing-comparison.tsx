'use client';

import { ArrowRight, Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import { PRICING_COMPARISON_TABS } from './home-pricing-comparison.constants';
import type {
  HomePricingComparisonProps,
  PricingComparisonPlanKey,
} from './home-pricing-comparison.types';
import { resolvePricingUnlockHint } from './home-pricing-comparison.utils';

/**
 * Perbandingan lengkap 13 kapabilitas paket:
 * - Layar `md+`: tabel 4 kolom berdampingan agar perbandingan lintas paket instan.
 * - Layar mobile (`< md`): Segmented Plan Switcher + daftar fitur vertikal tanpa scroll horizontal.
 */
export function HomePricingComparison({
  rows,
  tiers,
  annual,
  billingParam,
  isBusinessUser,
  onSelectPlan,
}: HomePricingComparisonProps) {
  const [selectedKey, setSelectedKey] = useState<PricingComparisonPlanKey>('professional');

  const activeTab =
    PRICING_COMPARISON_TABS.find((t) => t.key === selectedKey) ?? PRICING_COMPARISON_TABS[1]!;
  const tierByCode = new Map(tiers.map((t) => [t.id, t]));
  const starterName =
    tierByCode.get('PETSHOP_STARTER')?.name ?? PRICING_COMPARISON_TABS[0]!.shortLabel;
  const professionalName =
    tierByCode.get('CLINIC_PRO')?.name ?? PRICING_COMPARISON_TABS[1]!.shortLabel;
  const enterpriseName =
    tierByCode.get('HOSPITAL_ENTERPRISE')?.name ?? PRICING_COMPARISON_TABS[2]!.shortLabel;
  const activeTier = tierByCode.get(activeTab.planCode) ?? tiers[1] ?? tiers[0];
  const displayMonthly = activeTier
    ? annual
      ? activeTier.annualMonthlyEquivalent
      : activeTier.monthlyPrice
    : 0;

  return (
    <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-white">
      <div className="border-b border-line bg-paper/55 px-4 py-3.5 sm:px-5">
        <h3 className="text-sm font-semibold text-ink">
          Perbandingan Lengkap Fitur Paket ({rows.length} Kapabilitas Utama)
        </h3>
        <p className="mt-0.5 text-xs text-ink-soft md:hidden">
          Pilih tab paket di bawah untuk meninjau cakupan fitur tanpa perlu menggeser layar.
        </p>
      </div>

      {/* Tampilan Mobile (< md): Segmented Switcher + Checklist Vertikal Bebas Scroll Horizontal */}
      <div className="p-4 md:hidden">
        <div
          role="tablist"
          aria-label="Pilih paket untuk membandingkan fitur"
          className="grid grid-cols-3 gap-1 rounded-xl border border-line-strong bg-paper p-1"
        >
          {PRICING_COMPARISON_TABS.map((tab) => {
            const active = tab.key === selectedKey;
            const liveLabel = tierByCode.get(tab.planCode)?.name ?? tab.shortLabel;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                title={liveLabel}
                onClick={() => setSelectedKey(tab.key)}
                className={cn(
                  'touch-press flex min-w-0 items-center justify-center rounded-lg px-2 py-2 text-xs font-semibold transition-all duration-200',
                  active
                    ? 'bg-forest-700 text-white shadow-xs'
                    : 'text-ink-soft hover:bg-white/60 hover:text-ink',
                )}
              >
                <span className="truncate">{liveLabel}</span>
              </button>
            );
          })}
        </div>

        {activeTier && (
          <div
            key={selectedKey}
            className="mt-3.5 animate-fade-in rounded-xl border border-forest-200 bg-forest-50/45 px-3.5 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-ink">{activeTier.name}</p>
                <p className="font-mono text-xs font-semibold tabular-nums text-forest-800">
                  {formatIdr(displayMonthly)} / bulan
                </p>
              </div>
              <Link
                href={
                  isBusinessUser
                    ? `/select-org?plan=${activeTier.id}&billing=${billingParam}`
                    : `/auth/register?type=business&plan=${activeTier.id}&billing=${billingParam}`
                }
                onClick={() => onSelectPlan(activeTier.id)}
                className="touch-press inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-white hover:bg-forest-800"
              >
                <span>Pilih {activeTier.name}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        <ul key={`list-${selectedKey}`} className="mt-3 animate-fade-in divide-y divide-line/80">
          {rows.map((row) => {
            const val = row[selectedKey];
            const unlockHint =
              val === false
                ? resolvePricingUnlockHint(row, { professionalName, enterpriseName })
                : null;
            return (
              <li
                key={row.feature}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug text-ink">{row.feature}</p>
                  {unlockHint && <p className="mt-0.5 text-[11px] text-ink-mute">{unlockHint}</p>}
                </div>
                <div className="shrink-0">
                  {typeof val === 'string' ? (
                    <span className="inline-flex whitespace-nowrap rounded-full bg-forest-50 px-2.5 py-1 font-mono text-xs font-semibold text-forest-800 ring-1 ring-forest-200/70">
                      {val}
                    </span>
                  ) : val ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-ok-50 px-2.5 py-1 text-xs font-semibold text-ok-600">
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Tersedia</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-paper-deep px-2.5 py-1 text-xs font-medium text-ink-mute">
                      <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Tidak</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Tampilan Desktop (`md+`): Tabel 4 Kolom Berdampingan */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-paper/35 text-xs uppercase tracking-wide text-ink-mute">
              <th className="px-5 py-3 font-semibold">Kapabilitas &amp; Batas Kuota</th>
              <th className="px-4 py-3 text-center font-semibold">{starterName}</th>
              <th className="px-4 py-3 text-center font-semibold text-forest-800">
                {professionalName}
              </th>
              <th className="px-4 py-3 text-center font-semibold">{enterpriseName}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.map((row) => (
              <tr key={row.feature} className="hover:bg-paper/25">
                <td className="px-5 py-3 font-medium text-ink">{row.feature}</td>
                {[row.starter, row.professional, row.enterprise].map((val, idx) => (
                  <td key={`${row.feature}-${idx}`} className="px-4 py-3 text-center">
                    {typeof val === 'string' ? (
                      <span className="font-mono text-xs font-semibold text-ink">{val}</span>
                    ) : val ? (
                      <Check className="mx-auto h-4 w-4 text-forest-700" aria-label="Tersedia" />
                    ) : (
                      <Minus
                        className="mx-auto h-4 w-4 text-ink-mute/50"
                        aria-label="Tidak tersedia"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
