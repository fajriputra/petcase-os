'use client';

import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import { saveTrialIntent, type TrialPlanCode } from '@/lib/trial-intent';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { HOME_DEFAULT_COOLPAY_BADGES, HOME_PRICING_COMPARISON } from './home.constants';
import type { CanonicalPlanCode, HomePricingComparisonRow, HomePricingTier } from './home.types';
import { HomePricingComparison } from './home-pricing-comparison';

const CANONICAL_PLAN_ORDER: readonly CanonicalPlanCode[] = [
  'PETSHOP_STARTER',
  'CLINIC_PRO',
  'HOSPITAL_ENTERPRISE',
];

export function HomePricingSection() {
  const annual = usePublicPreferencesStore((s) => s.pricingAnnual);
  const setAnnual = usePublicPreferencesStore((s) => s.setPricingAnnual);
  const { data: user } = useOptionalSession();
  const billingParam = annual ? 'YEARLY' : 'MONTHLY';

  const siteConfigQuery = usePublicSiteConfig();

  const livePlans = siteConfigQuery.data?.plans;
  const presentationItems = siteConfigQuery.data?.plan_presentations?.items;

  const presentationByCode = useMemo(
    () => new Map((presentationItems ?? []).map((item) => [item.code, item])),
    [presentationItems],
  );

  const tiers = useMemo<readonly HomePricingTier[]>(() => {
    if (!livePlans || livePlans.length === 0) {
      return [];
    }
    const byCode = new Map(livePlans.map((p) => [p.code, p]));
    const resolved: HomePricingTier[] = [];

    for (const code of CANONICAL_PLAN_ORDER) {
      const live = byCode.get(code);
      if (!live) continue;
      const pres = presentationByCode.get(code);
      const monthly = Number(live.price_amount);
      const annualTotal = Number(live.annual_price_amount);
      const annualMonthlyEq = Number(live.annual_monthly_equivalent);
      const annualSavings = Number(live.annual_savings_amount);
      const resolvedName = live.name?.trim() || code;

      resolved.push({
        id: code,
        name: resolvedName,
        subtitle: live.description?.trim() || '',
        popular: Boolean(pres?.popular),
        monthlyPrice: Number.isFinite(monthly) ? monthly : 0,
        annualTotal: Number.isFinite(annualTotal) ? annualTotal : 0,
        annualMonthlyEquivalent: Number.isFinite(annualMonthlyEq) ? annualMonthlyEq : 0,
        annualSavings: Number.isFinite(annualSavings) ? annualSavings : 0,
        branchLimit:
          live.max_branches === null
            ? 'Cabang Tanpa Batas'
            : live.max_branches === 1
              ? '1 Cabang Operasional'
              : `Hingga ${live.max_branches} Cabang`,
        staffLimit:
          live.max_staff === null
            ? 'Staf Tanpa Batas'
            : `Hingga ${live.max_staff} Anggota Tim`,
        features: Array.isArray(pres?.features) ? pres.features : [],
        ctaLabel: "Coba Gratis 14 Hari",
      });
    }

    return resolved;
  }, [livePlans, presentationByCode]);

  const paymentMethodBadges = useMemo<readonly string[]>(() => {
    const enabled = siteConfigQuery.data?.coolpay_enabled_methods;
    if (!enabled || enabled.length === 0) return HOME_DEFAULT_COOLPAY_BADGES;
    return enabled.map((m) => m.label);
  }, [siteConfigQuery.data?.coolpay_enabled_methods]);

  const comparisonRows = useMemo<readonly HomePricingComparisonRow[]>(() => {
    const byCode = new Map((livePlans ?? []).map((p) => [p.code, p]));
    const starter = byCode.get('PETSHOP_STARTER');
    const pro = byCode.get('CLINIC_PRO');
    const enterprise = byCode.get('HOSPITAL_ENTERPRISE');

    const starterHardware = presentationByCode.get('PETSHOP_STARTER')?.hardware_tier_label?.trim();
    const proHardware = presentationByCode.get('CLINIC_PRO')?.hardware_tier_label?.trim();
    const enterpriseHardware = presentationByCode
      .get('HOSPITAL_ENTERPRISE')
      ?.hardware_tier_label?.trim();

    const formatBranchQuota = (
      plan: NonNullable<typeof livePlans>[number] | undefined,
      fallbackVal: string | boolean,
    ): string | boolean =>
      plan
        ? plan.max_branches === null
          ? 'Cabang Tanpa Batas'
          : `${plan.max_branches} Cabang`
        : fallbackVal;

    const formatStaffQuota = (
      plan: NonNullable<typeof livePlans>[number] | undefined,
      fallbackVal: string | boolean,
    ): string | boolean =>
      plan
        ? plan.max_staff === null
          ? 'Staf Tanpa Batas'
          : `${plan.max_staff} Orang`
        : fallbackVal;

    const hasRequiredModules = (
      plan: NonNullable<typeof livePlans>[number] | undefined,
      requiredModules: readonly string[],
      fallbackVal: string | boolean,
    ): string | boolean => {
      if (!plan || !Array.isArray(plan.enabled_modules)) return fallbackVal;
      const enabledSet = new Set(plan.enabled_modules);
      return requiredModules.every((mod) => enabledSet.has(mod));
    };

    return HOME_PRICING_COMPARISON.map((row) => {
      if (row.feature === 'Batas Cabang Operasional') {
        return {
          ...row,
          starter: formatBranchQuota(starter, row.starter),
          professional: formatBranchQuota(pro, row.professional),
          enterprise: formatBranchQuota(enterprise, row.enterprise),
        };
      }
      if (row.feature === 'Batas Anggota Tim & Dokter') {
        return {
          ...row,
          starter: formatStaffQuota(starter, row.starter),
          professional: formatStaffQuota(pro, row.professional),
          enterprise: formatStaffQuota(enterprise, row.enterprise),
        };
      }
      if (row.hardwareTierRow) {
        return {
          ...row,
          starter: starterHardware || row.starter,
          professional: proHardware || row.professional,
          enterprise: enterpriseHardware || row.enterprise,
        };
      }
      if (row.requiredModules && row.requiredModules.length > 0) {
        return {
          ...row,
          starter: hasRequiredModules(starter, row.requiredModules, row.starter),
          professional: hasRequiredModules(pro, row.requiredModules, row.professional),
          enterprise: hasRequiredModules(enterprise, row.requiredModules, row.enterprise),
        };
      }
      return row;
    });
  }, [livePlans, presentationByCode]);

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
          <div className="inline-flex max-w-full shrink-0 items-center self-start overflow-x-auto rounded-xl border border-line-strong bg-paper p-1 sm:self-auto">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={cn(
                'touch-press whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-200 sm:px-3.5',
                !annual ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
              )}
            >
              Bayar Bulanan
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={cn(
                'touch-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-200 sm:px-3.5',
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

        {/* Kartu Paket */}
        {siteConfigQuery.isLoading && tiers.length === 0 ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-96 w-full rounded-2xl" />
            ))}
          </div>
        ) : tiers.length > 0 ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {tiers.map((tier) => {
              const displayMonthly = annual ? tier.annualMonthlyEquivalent : tier.monthlyPrice;
              return (
                <div
                  key={tier.id}
                  className={cn(
                    'card-interactive flex flex-col justify-between rounded-2xl border p-5 sm:p-6',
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
                    {tier.subtitle && <p className="mt-1 text-xs text-ink-soft">{tier.subtitle}</p>}

                    <div
                      key={billingParam}
                      className="mt-5 animate-fade-in border-b border-line pb-5"
                    >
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

                    {tier.features.length > 0 && (
                      <ul className="mt-5 space-y-2.5 text-sm text-ink">
                        {tier.features.map((feat, idx) => (
                          <li key={`${tier.id}-f-${idx}`} className="flex items-start gap-2">
                            <Check
                              className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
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
                      'touch-press mt-6 inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-all duration-200',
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
        ) : (
          <div className="mt-8 rounded-2xl border border-line bg-paper/40 p-6 text-center text-sm text-ink-soft">
            Informasi paket langganan sedang dimuat. Silakan muat ulang halaman beberapa saat lagi.
          </div>
        )}

        {/* Metode Pembayaran yang Didukung */}
        <div className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/45 px-4 py-3 text-xs text-ink-soft">
          <span className="font-semibold text-ink">Metode Pembayaran yang Didukung:</span>
          {paymentMethodBadges.map((method) => (
            <span
              key={method}
              className="rounded-full border border-line bg-white px-2.5 py-0.5 text-ink"
            >
              {method}
            </span>
          ))}
        </div>

        {/* Perbandingan Lengkap Kapabilitas (Mobile Switcher + Desktop Table) */}
        {tiers.length > 0 && (
          <HomePricingComparison
            rows={comparisonRows}
            tiers={tiers}
            annual={annual}
            billingParam={billingParam}
            isBusinessUser={Boolean(user && user.principal_type !== 'PORTAL_CUSTOMER')}
            onSelectPlan={(planCode) =>
              saveTrialIntent({
                planCode: planCode as TrialPlanCode,
                billingInterval: billingParam,
              })
            }
          />
        )}
      </div>
    </section>
  );
}
