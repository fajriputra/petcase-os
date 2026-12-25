'use client';

import { ArrowRight, Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/panel';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import { saveTrialIntent, type TrialPlanCode } from '@/lib/trial-intent';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import {
  HOME_DEFAULT_MIDTRANS_BADGES,
  HOME_PRICING_COMPARISON,
  HOME_PRICING_TIERS,
} from './home.constants';
import type { HomePricingComparisonRow, HomePricingTier } from './home.types';

export function HomePricingSection() {
  const annual = usePublicPreferencesStore((s) => s.pricingAnnual);
  const setAnnual = usePublicPreferencesStore((s) => s.setPricingAnnual);
  const { data: user } = useOptionalSession();
  const billingParam = annual ? 'YEARLY' : 'MONTHLY';

  const siteConfigQuery = usePublicSiteConfig();

  const livePlans = siteConfigQuery.data?.plans;

  const tiers = useMemo<readonly HomePricingTier[]>(() => {
    if (!livePlans || livePlans.length === 0) {
      return HOME_PRICING_TIERS;
    }
    const byCode = new Map(livePlans.map((p) => [p.code, p]));
    return HOME_PRICING_TIERS.map((fallback) => {
      const live = byCode.get(fallback.id);
      if (!live) return fallback;
      const monthly = Number(live.price_amount);
      const annualTotal = Number(live.annual_price_amount);
      const annualMonthlyEq = Number(live.annual_monthly_equivalent);
      const annualSavings = Number(live.annual_savings_amount);
      return {
        ...fallback,
        name: live.name || fallback.name,
        subtitle: live.description || fallback.subtitle,
        monthlyPrice: Number.isFinite(monthly) ? monthly : fallback.monthlyPrice,
        annualTotal: Number.isFinite(annualTotal) ? annualTotal : fallback.annualTotal,
        annualMonthlyEquivalent: Number.isFinite(annualMonthlyEq)
          ? annualMonthlyEq
          : fallback.annualMonthlyEquivalent,
        annualSavings: Number.isFinite(annualSavings) ? annualSavings : fallback.annualSavings,
        branchLimit:
          live.max_branches !== null
            ? live.max_branches === 1
              ? '1 Cabang Operasional'
              : `Hingga ${live.max_branches} Cabang`
            : fallback.branchLimit,
        staffLimit:
          live.max_staff !== null ? `Hingga ${live.max_staff} Anggota Tim` : fallback.staffLimit,
      };
    });
  }, [livePlans]);

  const paymentMethodBadges = useMemo<readonly string[]>(() => {
    const enabled = siteConfigQuery.data?.midtrans_enabled_methods;
    if (!enabled || enabled.length === 0) return HOME_DEFAULT_MIDTRANS_BADGES;
    return enabled.map((m) => m.label);
  }, [siteConfigQuery.data?.midtrans_enabled_methods]);

  const comparisonRows = useMemo<readonly HomePricingComparisonRow[]>(() => {
    if (!livePlans || livePlans.length === 0) return HOME_PRICING_COMPARISON;
    const byCode = new Map(livePlans.map((p) => [p.code, p]));
    const starter = byCode.get('PETSHOP_STARTER');
    const pro = byCode.get('CLINIC_PRO');
    const enterprise = byCode.get('HOSPITAL_ENTERPRISE');

    return HOME_PRICING_COMPARISON.map((row) => {
      if (row.feature === 'Batas Cabang Operasional') {
        return {
          ...row,
          starter: starter?.max_branches != null ? `${starter.max_branches} Cabang` : row.starter,
          professional: pro?.max_branches != null ? `${pro.max_branches} Cabang` : row.professional,
          enterprise:
            enterprise?.max_branches != null ? `${enterprise.max_branches} Cabang` : row.enterprise,
        };
      }
      if (row.feature === 'Batas Anggota Tim & Dokter') {
        return {
          ...row,
          starter: starter?.max_staff != null ? `${starter.max_staff} Orang` : row.starter,
          professional: pro?.max_staff != null ? `${pro.max_staff} Orang` : row.professional,
          enterprise:
            enterprise?.max_staff != null ? `${enterprise.max_staff} Orang` : row.enterprise,
        };
      }
      return row;
    });
  }, [livePlans]);

  return (
    <section id="pricing" className="scroll-mt-20 border-y border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              Harga Transparan
            </p>
            <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
              Pilih Paket yang Pas dengan Ukuran Usaha Anda
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">
              Mulai dengan uji coba gratis 14 hari tanpa kartu kredit. Upgrade atau ganti siklus
              tagihan kapan saja tanpa denda.
            </p>
          </div>

          {/* Toggle Bulanan vs Tahunan */}
          <div className="inline-flex shrink-0 items-center rounded-xl border border-line-strong bg-paper p-1">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={cn(
                'whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                !annual ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
              )}
            >
              Bayar Bulanan
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                annual ? 'bg-forest-700 text-white shadow-sm' : 'text-ink-soft hover:text-ink',
              )}
            >
              <span>Bayar Tahunan</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                  annual ? 'bg-paper/20 text-white' : 'bg-forest-100 text-forest-800',
                )}
              >
                Hemat 2 Bulan
              </span>
            </button>
          </div>
        </div>

        {/* 3 Kartu Paket */}
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {tiers.map((tier) => {
            const displayMonthly = annual ? tier.annualMonthlyEquivalent : tier.monthlyPrice;
            return (
              <div
                key={tier.id}
                className={cn(
                  'flex flex-col justify-between rounded-2xl border p-6',
                  tier.popular
                    ? 'border-forest-700 bg-forest-50/45 shadow-sm ring-1 ring-forest-700/20'
                    : 'border-line bg-paper/35',
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-semibold text-ink">{tier.name}</h3>
                    {tier.popular && <Badge tone="forest">Paling Populer</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">{tier.subtitle}</p>

                  <div className="mt-5 border-b border-line pb-5">
                    <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                      {formatIdr(displayMonthly)}
                      <span className="text-xs font-normal text-ink-mute"> / bulan</span>
                    </p>
                    {annual ? (
                      <p className="mt-1 text-xs text-forest-700">
                        Ditagih {formatIdr(tier.annualTotal)}/tahun · Hemat{' '}
                        {formatIdr(tier.annualSavings)} (2 bulan gratis)
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-ink-mute">
                        Ditagih bulanan, batal kapan saja
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{tier.branchLimit}</Badge>
                      <Badge tone="neutral">{tier.staffLimit}</Badge>
                    </div>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-sm text-ink">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={
                    user && user.principal_type !== 'PORTAL_CUSTOMER'
                      ? `/select-org?plan=${tier.id}&billing=${billingParam}`
                      : `/auth/register?type=business&plan=${tier.id}&billing=${billingParam}`
                  }
                  onClick={() =>
                    saveTrialIntent({
                      planCode: tier.id as TrialPlanCode,
                      billingInterval: billingParam,
                    })
                  }
                  className={cn(
                    'mt-6 inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-colors',
                    tier.popular
                      ? 'bg-forest-700 text-white hover:bg-forest-800'
                      : 'border border-line-strong bg-white text-ink hover:bg-paper-deep',
                  )}
                >
                  <span>{tier.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Metode Pembayaran Midtrans Aktif */}
        <div className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/45 px-4 py-3 text-xs text-ink-soft">
          <span className="font-semibold text-ink">Metode Pembayaran Midtrans:</span>
          {paymentMethodBadges.map((method) => (
            <span
              key={method}
              className="rounded-full border border-line bg-white px-2.5 py-0.5 text-ink"
            >
              {method}
            </span>
          ))}
        </div>

        {/* Tabel Perbandingan 13 Baris */}
        <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-white">
          <div className="border-b border-line bg-paper/55 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-ink">
              Perbandingan Lengkap Fitur Paket (13 Kapabilitas Utama)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper/35 text-xs uppercase tracking-wide text-ink-mute">
                  <th className="px-5 py-3 font-semibold">Kapabilitas & Batas Kuota</th>
                  <th className="px-4 py-3 text-center font-semibold">Starter</th>
                  <th className="px-4 py-3 text-center font-semibold text-forest-800">
                    Klinik Hewan Pro
                  </th>
                  <th className="px-4 py-3 text-center font-semibold">RS & Jaringan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {comparisonRows.map((row) => (
                  <tr key={row.feature} className="hover:bg-paper/25">
                    <td className="px-5 py-3 font-medium text-ink">{row.feature}</td>
                    {[row.starter, row.professional, row.enterprise].map((val, idx) => (
                      <td key={`${row.feature}-${idx}`} className="px-4 py-3 text-center">
                        {typeof val === 'string' ? (
                          <span className="font-mono text-xs font-semibold text-ink">{val}</span>
                        ) : val ? (
                          <Check
                            className="mx-auto h-4 w-4 text-forest-700"
                            aria-label="Tersedia"
                          />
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
      </div>
    </section>
  );
}
