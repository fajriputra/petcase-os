'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, Clock, CreditCard, Lock, Sparkles, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BranchRow } from '@/components/branches/branches.types';
import type {
  AvailablePlan,
  EntitlementItem,
  SubscriptionCheckoutOptions,
  SubscriptionCurrent,
  UsageSummary,
} from '@/components/settings/settings.types';
import { SubscriptionCheckoutPanel } from '@/components/settings/subscription-checkout-panel';
import { SubscriptionInvoiceHistoryPanel } from '@/components/settings/subscription-invoice-history-panel';
import { SubscriptionMeterBar } from '@/components/settings/subscription-meter-bar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import type { CurrentUser } from '@/components/workspace-shell';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  entitlementLabel,
  formatCurrencyString,
  formatDateTime,
  subscriptionStatusLabel,
} from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { normalizeTrialBillingInterval, normalizeTrialPlanCode } from '@/lib/trial-intent';
import { toast } from '@/stores/toast.store';

function computeDaysRemaining(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  return Math.max(0, Math.ceil((target - Date.now()) / 86_400_000));
}

export function SubscriptionPageContent({
  orgId,
  user,
  canManage,
}: {
  orgId: string;
  user: CurrentUser | undefined;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const urlRequestedPlan = normalizeTrialPlanCode(searchParams.get('plan'));
  const urlRequestedBilling = normalizeTrialBillingInterval(searchParams.get('billing'));
  const [planGridInterval, setPlanGridInterval] = useState<'MONTHLY' | 'YEARLY'>(
    urlRequestedBilling ?? 'MONTHLY',
  );
  const [pendingPlan, setPendingPlan] = useState<AvailablePlan | null>(null);
  const [downgradeMode, setDowngradeMode] = useState<'IMMEDIATE' | 'END_OF_PERIOD'>('IMMEDIATE');
  const [confirmCancelScheduled, setConfirmCancelScheduled] = useState(false);
  const [checkoutTargetPlan, setCheckoutTargetPlan] = useState<string | undefined>(
    urlRequestedPlan,
  );
  const [checkoutTargetInterval, setCheckoutTargetInterval] = useState<'MONTHLY' | 'YEARLY'>(
    urlRequestedBilling ?? 'MONTHLY',
  );
  const [showCheckoutPanel, setShowCheckoutPanel] = useState(
    Boolean(urlRequestedPlan || urlRequestedBilling),
  );
  const [scrollToCheckoutTick, setScrollToCheckoutTick] = useState(0);
  const lastReconciledStampRef = useRef<number>(0);

  const subQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
    queryFn: async () =>
      (await apiRequest<SubscriptionCurrent>('/subscription/current', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const checkoutOptionsQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-options'),
    enabled: canManage,
    refetchOnWindowFocus: true,
    queryFn: async () =>
      (
        await apiRequest<SubscriptionCheckoutOptions>('/subscription/checkout-options', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  const hasPendingCheckout = Boolean(checkoutOptionsQuery.data?.active_pending_checkout);
  const shouldShowCheckout = showCheckoutPanel || hasPendingCheckout;

  useEffect(() => {
    if (scrollToCheckoutTick === 0 || !shouldShowCheckout) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById('subscription-checkout-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollToCheckoutTick, shouldShowCheckout]);

  useEffect(() => {
    if (shouldShowCheckout) return;
    const evt = checkoutOptionsQuery.data?.last_reconciled_event;
    if (!evt || checkoutOptionsQuery.dataUpdatedAt === lastReconciledStampRef.current) return;
    lastReconciledStampRef.current = checkoutOptionsQuery.dataUpdatedAt;

    if (evt.status === 'SETTLEMENT') {
      toast.success(
        evt.plan_name
          ? `Pembayaran lunas (Settlement)! Paket ${evt.plan_name} kini AKTIF dan modul terbuka otomatis.`
          : 'Pembayaran lunas (Settlement)! Paket langganan Anda kini AKTIF.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-entitlements'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-invoices'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'branches'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'organization-overview'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    }
  }, [
    checkoutOptionsQuery.data?.last_reconciled_event,
    checkoutOptionsQuery.dataUpdatedAt,
    orgId,
    queryClient,
    shouldShowCheckout,
  ]);

  const entQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-entitlements'),
    queryFn: async () =>
      (await apiRequest<EntitlementItem[]>('/subscription/entitlements', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
    queryFn: async () =>
      (await apiRequest<UsageSummary>('/subscription/usage', { organizationId: orgId })).data,
    retry: false,
  });

  const branchesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'branches'),
    queryFn: async () =>
      (await apiRequest<BranchRow[]>('/branches', { organizationId: orgId })).data,
    retry: false,
  });

  const changePlanMutation = useMutation({
    mutationFn: (params: { planCode: string; mode: 'IMMEDIATE' | 'END_OF_PERIOD' }) =>
      apiRequest<{
        scheduled?: boolean;
        effective_at?: string;
        plan_name?: string;
        deactivated_branches?: Array<{ id: string; code: string; name: string }>;
      }>('/subscription/change-plan', {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `change-plan-${orgId}-${params.planCode}-${params.mode}-${Date.now()}`,
        body: { plan_code: params.planCode, mode: params.mode },
      }),
    onSuccess: (res) => {
      setPendingPlan(null);
      const deactivated = res.data?.deactivated_branches ?? [];
      if (res.data?.scheduled) {
        toast.success(
          `Downgrade ke paket ${res.data.plan_name ?? ''} dijadwalkan untuk akhir periode berjalan.`,
        );
      } else if (deactivated.length > 0) {
        toast.success(
          `Paket beralih ke ${res.data?.plan_name ?? ''}. Modul disinkronkan & ${deactivated.length} cabang non-utama otomatis dinonaktifkan (Cabang Utama tetap aktif).`,
        );
      } else {
        toast.success(
          'Paket langganan diperbarui dan seluruh modul & kuota cabang telah disinkronkan secara real-time.',
        );
      }
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-entitlements'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'branches'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'organization-overview'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      setPendingPlan(null);
      toast.error(describeApiError(err, 'Gagal mengubah paket langganan.'));
    },
  });

  const cancelScheduledMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ cancelled: boolean }>('/subscription/scheduled-change', {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setConfirmCancelScheduled(false);
      toast.success('Jadwal downgrade paket telah dibatalkan. Paket aktif Anda tetap dilanjutkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
      });
    },
    onError: (err) => {
      setConfirmCancelScheduled(false);
      toast.error(describeApiError(err, 'Gagal membatalkan jadwal downgrade paket.'));
    },
  });

  const entitlementGroups = useMemo(() => {
    const all = entQuery.data ?? [];
    const active = all.filter((e) => e.is_enabled);
    const locked = all.filter((e) => !e.is_enabled);
    return { active, locked };
  }, [entQuery.data]);

  if (subQuery.isLoading || usageQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (subQuery.isError) {
    return (
      <Panel>
        <ErrorState error={subQuery.error} onRetry={() => void subQuery.refetch()} />
      </Panel>
    );
  }

  const current = subQuery.data;
  const usage = usageQuery.data;
  const emailUnverified = Boolean(user && !user.email_verified_at);

  const periodDeadlineIso =
    current?.status === 'TRIALING' && current.trial_ends_at
      ? current.trial_ends_at
      : (current?.status === 'PAST_DUE' || current?.status === 'GRACE_PERIOD') &&
          current.grace_ends_at
        ? current.grace_ends_at
        : current?.current_period_end ?? null;
  const periodDaysLeft = computeDaysRemaining(periodDeadlineIso);
  const periodLabel =
    current?.status === 'TRIALING'
      ? 'Uji coba berakhir'
      : current?.status === 'PAST_DUE' || current?.status === 'GRACE_PERIOD'
        ? 'Masa tenggang berakhir'
        : 'Aktif hingga';

  return (
    <div className="space-y-6">
      <Alert tone="info">
        Perlindungan data: Apabila langganan ditangguhkan atau berakhir, rekam medis dan faktur
        historis tetap dapat dibaca dan diekspor minimal 365 hari.
      </Alert>

      {current?.scheduled_plan_change && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/70 px-4 py-3 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Downgrade terjadwal ke paket {current.scheduled_plan_change.plan_name} (
                {formatCurrencyString(
                  current.scheduled_plan_change.price_amount,
                  current.scheduled_plan_change.currency_code,
                )}
                /bln)
              </p>
              <p className="mt-0.5 text-xs text-amber-900/90">
                Paket <strong>{current.plan.name}</strong> Anda tetap aktif hingga{' '}
                <strong>{formatDateTime(current.scheduled_plan_change.effective_at)}</strong> tanpa
                biaya tambahan hari ini. Perubahan berlaku otomatis di akhir periode.
              </p>
            </div>
          </div>
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={cancelScheduledMutation.isPending}
              onClick={() => setConfirmCancelScheduled(true)}
            >
              Batalkan Downgrade
            </Button>
          )}
        </div>
      )}

      {current && usage && (
        <div className="grid gap-4 sm:grid-cols-3">
          {/* Hero Card Paket Saat Ini */}
          <div className="rounded-lg border border-forest-700/25 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-mute">
                Paket saat ini
              </span>
              <Badge
                tone={
                  current.status === 'ACTIVE'
                    ? 'ok'
                    : current.status === 'TRIALING'
                      ? 'forest'
                      : current.status === 'PAST_DUE' || current.status === 'GRACE_PERIOD'
                        ? 'warn'
                        : 'danger'
                }
              >
                {subscriptionStatusLabel(current.status)}
              </Badge>
            </div>
            <p className="mt-2 font-display text-2xl text-ink">{current.plan.name}</p>
            <p className="mt-1 font-mono text-xs text-ink-mute">
              {formatCurrencyString(current.plan.price_amount, current.plan.currency_code)}/bln
            </p>
            {periodDeadlineIso && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-line/80 bg-paper/45 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-ink-soft">
                  <Clock className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>
                    {periodLabel}:{' '}
                    <strong className="text-ink">{formatDateTime(periodDeadlineIso)}</strong>
                  </span>
                </span>
                {periodDaysLeft !== null && (
                  <Badge tone={periodDaysLeft <= 3 ? 'danger' : periodDaysLeft <= 7 ? 'warn' : 'forest'}>
                    {periodDaysLeft === 0 ? 'Berakhir hari ini' : `${periodDaysLeft} hari lagi`}
                  </Badge>
                )}
              </div>
            )}
          </div>

          <SubscriptionMeterBar
            label="Kuota cabang"
            used={usage.branches.used}
            limit={usage.branches.limit}
          />
          <SubscriptionMeterBar
            label="Kuota staf"
            used={usage.staff.used}
            limit={usage.staff.limit}
          />
        </div>
      )}

      {current && (
        <Panel
          title="Pilihan paket langganan"
          description={
            emailUnverified
              ? 'Verifikasi email Anda terlebih dahulu untuk mengaktifkan perubahan paket.'
              : 'Perubahan paket diproses dengan aman untuk mencegah tagihan ganda.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Toggle Bulanan / Tahunan (Hemat 2 Bulan) */}
              <div
                role="group"
                aria-label="Siklus tampilan harga paket"
                className="inline-flex items-center rounded-lg border border-line bg-paper-deep/60 p-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setPlanGridInterval('MONTHLY')}
                  className={cn(
                    'rounded-md px-3 py-1 font-medium transition-colors',
                    planGridInterval === 'MONTHLY'
                      ? 'bg-white text-forest-800 shadow-2xs ring-1 ring-line'
                      : 'text-ink-soft hover:text-ink',
                  )}
                >
                  Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setPlanGridInterval('YEARLY')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium transition-colors',
                    planGridInterval === 'YEARLY'
                      ? 'bg-white text-forest-800 shadow-2xs ring-1 ring-line'
                      : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <span>Tahunan</span>
                  <span className="rounded-full bg-forest-100 px-1.5 py-0.5 text-[10px] font-semibold text-forest-800">
                    Hemat 2 Bln
                  </span>
                </button>
              </div>

              {canManage && current.available_plans.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={shouldShowCheckout && !hasPendingCheckout ? 'secondary' : 'primary'}
                  disabled={emailUnverified && !hasPendingCheckout}
                  iconLeft={
                    shouldShowCheckout && !hasPendingCheckout ? (
                      <X className="h-3.5 w-3.5" />
                    ) : (
                      <CreditCard className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() => {
                    if (shouldShowCheckout && !hasPendingCheckout) {
                      setShowCheckoutPanel(false);
                    } else {
                      setCheckoutTargetInterval(planGridInterval);
                      setShowCheckoutPanel(true);
                      setScrollToCheckoutTick((tick) => tick + 1);
                    }
                  }}
                >
                  {hasPendingCheckout
                    ? 'Lihat Tagihan Aktif'
                    : shouldShowCheckout
                      ? 'Tutup Checkout'
                      : 'Perpanjang / Checkout'}
                </Button>
              )}
            </div>
          }
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {current.available_plans.map((p) => {
              const isCurrent = p.code === current.plan.code;
              const isYearlyView = planGridInterval === 'YEARLY';
              const monthlyNum = Number(p.price_amount);
              const annualTotalStr = p.annual_price_amount ?? (monthlyNum * 10).toFixed(4);
              const annualMonthlyEqStr =
                p.annual_monthly_equivalent ?? Math.round((monthlyNum * 10) / 12).toFixed(4);

              return (
                <div
                  key={p.code}
                  className={cn(
                    'flex flex-col justify-between rounded-lg border p-5',
                    isCurrent ? 'border-forest-700 bg-forest-50/40' : 'border-line bg-white',
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg text-ink">{p.name}</h3>
                      {isCurrent && <Badge tone="forest">Aktif</Badge>}
                    </div>

                    {isYearlyView ? (
                      <div className="mt-2 space-y-0.5">
                        <p className="font-mono text-base font-semibold tabular-nums text-ink">
                          {formatCurrencyString(annualTotalStr, p.currency_code)}
                          <span className="text-xs font-normal text-ink-mute"> / tahun</span>
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Setara {formatCurrencyString(annualMonthlyEqStr, p.currency_code)}/bln ·
                          Hemat {p.annual_free_months ?? 2} bulan
                        </p>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-0.5">
                        <p className="font-mono text-base font-semibold tabular-nums text-ink">
                          {formatCurrencyString(p.price_amount, p.currency_code)}
                          <span className="text-xs font-normal text-ink-mute"> / bulan</span>
                        </p>
                        <p className="text-[11px] font-medium text-forest-700">
                          Tahunan {formatCurrencyString(annualTotalStr, p.currency_code)}/thn ·
                          Hemat {p.annual_free_months ?? 2} bulan
                        </p>
                      </div>
                    )}

                    {(p.max_branches !== undefined || p.max_staff !== undefined) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {p.max_branches !== undefined && (
                          <Badge tone={p.max_branches === null ? 'forest' : 'neutral'}>
                            {p.max_branches === null
                              ? 'Cabang Tanpa Batas'
                              : p.max_branches === 1
                                ? '1 Cabang'
                                : `Hingga ${p.max_branches} Cabang`}
                          </Badge>
                        )}
                        {p.max_staff !== undefined && (
                          <Badge tone={p.max_staff === null ? 'forest' : 'neutral'}>
                            {p.max_staff === null
                              ? 'Staf Tanpa Batas'
                              : `Hingga ${p.max_staff} Staf`}
                          </Badge>
                        )}
                      </div>
                    )}
                    {p.description && (
                      <p className="mt-2 text-xs leading-relaxed text-ink-soft">{p.description}</p>
                    )}
                  </div>

                  {canManage && (
                    <div className="mt-5">
                      {(() => {
                        const isActiveSub = current.status === 'ACTIVE';
                        const isUpgrade =
                          Number(p.price_amount) > Number(current.plan.price_amount);
                        const requiresCheckout = !isActiveSub || isUpgrade;
                        const isScheduledTarget =
                          current.scheduled_plan_change?.plan_code === p.code;
                        return (
                          <Button
                            variant={isCurrent || isScheduledTarget ? 'secondary' : 'primary'}
                            size="sm"
                            className="w-full"
                            disabled={isScheduledTarget || emailUnverified}
                            onClick={() => {
                              if (isCurrent) {
                                setCheckoutTargetPlan(p.code);
                                setCheckoutTargetInterval(planGridInterval);
                                setShowCheckoutPanel(true);
                                setScrollToCheckoutTick((tick) => tick + 1);
                                toast.info(
                                  `Siap memperpanjang paket ${p.name} (${planGridInterval === 'YEARLY' ? 'Tahunan' : 'Bulanan'}).`,
                                );
                              } else if (requiresCheckout) {
                                setCheckoutTargetPlan(p.code);
                                setCheckoutTargetInterval(planGridInterval);
                                setShowCheckoutPanel(true);
                                setScrollToCheckoutTick((tick) => tick + 1);
                                toast.info(
                                  `Paket ${p.name} dipilih. Selesaikan pembayaran di panel checkout di bawah untuk aktivasi otomatis.`,
                                );
                              } else {
                                setDowngradeMode('IMMEDIATE');
                                setPendingPlan(p);
                              }
                            }}
                          >
                            {isCurrent
                              ? isActiveSub
                                ? isYearlyView
                                  ? 'Perpanjang Tahunan'
                                  : 'Perpanjang Paket Ini'
                                : 'Aktifkan via Checkout'
                              : isScheduledTarget
                                ? 'Downgrade Terjadwal'
                                : isUpgrade
                                  ? 'Upgrade via Checkout'
                                  : !isActiveSub
                                    ? 'Aktifkan via Checkout'
                                    : 'Downgrade Paket'}
                          </Button>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {canManage &&
        subQuery.data &&
        subQuery.data.available_plans.length > 0 &&
        shouldShowCheckout && (
          <div id="subscription-checkout-section">
            <SubscriptionCheckoutPanel
              orgId={orgId}
              plans={subQuery.data.available_plans}
              defaultPlanCode={subQuery.data.plan.code}
              selectedPlanCode={checkoutTargetPlan}
              defaultBillingInterval={checkoutTargetInterval}
              currentSubscriptionStatus={subQuery.data.status}
              currentPlanPrice={subQuery.data.plan.price_amount}
              currentPlanName={subQuery.data.plan.name}
              currentPeriodStart={subQuery.data.current_period_start}
              currentPeriodEnd={subQuery.data.current_period_end}
              prorationCreditAvailable={subQuery.data.proration_credit_available}
              remainingDays={subQuery.data.remaining_days}
            />
          </div>
        )}

      <SubscriptionInvoiceHistoryPanel orgId={orgId} plans={subQuery.data?.available_plans} />

      <Panel
        title="Modul & Hak Fitur Paket"
        description="Seluruh gerbang fitur ditegakkan langsung oleh guard backend pada setiap permintaan."
      >
        {entQuery.isLoading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-28" />
            ))}
          </div>
        ) : entQuery.isError ? (
          <ErrorState error={entQuery.error} onRetry={() => void entQuery.refetch()} />
        ) : (
          <div className="space-y-5">
            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-forest-800">
                Modul Aktif ({entitlementGroups.active.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {entitlementGroups.active.map((e) => (
                  <span
                    key={e.feature_code}
                    className="inline-flex items-center gap-1.5 rounded-md border border-forest-200 bg-forest-50 px-2.5 py-1 text-xs font-medium text-forest-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                    <span>{entitlementLabel(e.feature_code)}</span>
                    {e.limit_value !== null && (
                      <span className="font-mono text-[11px] opacity-80">({e.limit_value})</span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {entitlementGroups.locked.length > 0 && (
              <div className="border-t border-line pt-4">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-mute">
                  Tersedia di Paket Lebih Tinggi ({entitlementGroups.locked.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {entitlementGroups.locked.map((e) => (
                    <span
                      key={e.feature_code}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper/70 px-2.5 py-1 text-xs font-medium text-ink-soft"
                    >
                      <Lock className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                      <span>{entitlementLabel(e.feature_code)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingPlan)}
        title={`Downgrade ke ${pendingPlan?.name ?? ''}?`}
        description={
          pendingPlan && current ? (
            <div className="space-y-3 text-left">
              <p>
                Paket <strong>{current.plan.name}</strong> Anda sudah dibayar untuk periode
                berjalan, sehingga <strong>tidak ada tagihan tambahan hari ini</strong>.
                Perpanjangan berikutnya menggunakan tarif{' '}
                <strong>
                  {formatCurrencyString(pendingPlan.price_amount, pendingPlan.currency_code)} /
                  bulan
                </strong>
                .
              </p>

              <div className="space-y-2 rounded-lg border border-line bg-paper/45 p-3">
                <p className="text-xs font-semibold text-ink">Pilih waktu penerapan downgrade:</p>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-white p-2.5 text-xs">
                  <input
                    type="radio"
                    name="downgrade-mode"
                    className="mt-0.5 accent-forest-700"
                    checked={downgradeMode === 'IMMEDIATE'}
                    onChange={() => setDowngradeMode('IMMEDIATE')}
                  />
                  <span>
                    <strong className="text-ink">Terapkan Sekarang</strong> — Paket, modul sidebar,
                    dan kuota cabang langsung disesuaikan secara real-time hari ini.
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-white p-2.5 text-xs">
                  <input
                    type="radio"
                    name="downgrade-mode"
                    className="mt-0.5 accent-forest-700"
                    checked={downgradeMode === 'END_OF_PERIOD'}
                    onChange={() => setDowngradeMode('END_OF_PERIOD')}
                  />
                  <span>
                    <strong className="text-ink">Jadwalkan di Akhir Periode</strong> — Tetap nikmati
                    fitur {current.plan.name} hingga{' '}
                    <strong>
                      {current.current_period_end
                        ? formatDateTime(current.current_period_end)
                        : 'akhir periode'}
                    </strong>
                    , lalu beralih otomatis.
                  </span>
                </label>
              </div>

              {(() => {
                const activeBranches = (branchesQuery.data ?? []).filter((b) => b.is_active);
                const primaryBranch =
                  activeBranches.find((b) => b.is_primary) ?? activeBranches[0] ?? null;
                const targetMaxBranches = pendingPlan.max_branches ?? null;
                const excessBranchesCount =
                  targetMaxBranches !== null
                    ? Math.max(0, activeBranches.length - targetMaxBranches)
                    : 0;
                const deactivatedPreview =
                  excessBranchesCount > 0 && targetMaxBranches !== null
                    ? activeBranches
                        .filter((b) => b.id !== primaryBranch?.id)
                        .slice(Math.max(0, targetMaxBranches - 1))
                    : [];

                const activeStaffUsed = usage?.staff.used ?? 0;
                const targetMaxStaff = pendingPlan.max_staff ?? null;
                const excessStaffCount =
                  targetMaxStaff !== null ? Math.max(0, activeStaffUsed - targetMaxStaff) : 0;

                const currentModules = new Set(
                  (entQuery.data ?? [])
                    .filter((e) => e.feature_code.startsWith('module.') && e.is_enabled)
                    .map((e) => e.feature_code),
                );
                const targetModules = new Set(pendingPlan.enabled_modules ?? []);
                const disabledModules = [...currentModules].filter((m) => !targetModules.has(m));

                return (
                  <div className="space-y-2 text-xs">
                    {excessBranchesCount > 0 && (
                      <div className="rounded-lg border border-amber-300/70 bg-amber-50/75 px-3 py-2 text-amber-950">
                        <p className="font-semibold">
                          Penyesuaian Kuota Cabang Otomatis (maks {targetMaxBranches} cabang aktif):
                        </p>
                        <p className="mt-0.5">
                          <strong>Cabang Utama ({primaryBranch?.name ?? 'Utama'})</strong> tetap
                          aktif. {excessBranchesCount} cabang lainnya (
                          {deactivatedPreview.map((b) => b.name).join(', ')}) akan otomatis{' '}
                          <strong>dinonaktifkan</strong> tanpa menghapus data historis dan dapat
                          diaktifkan kembali saat upgrade.
                        </p>
                      </div>
                    )}
                    {excessStaffCount > 0 && (
                      <div className="rounded-lg border border-danger-500/35 bg-danger-50/55 px-3 py-2 text-danger-700">
                        <p className="font-semibold">
                          Peringatan Kuota Staf ({activeStaffUsed} aktif vs maks {targetMaxStaff}{' '}
                          staf):
                        </p>
                        <p className="mt-0.5">
                          Terdapat <strong>{excessStaffCount} staf melebihi kuota</strong> paket{' '}
                          {pendingPlan.name}. Staf yang ada tidak dihapus otomatis, namun Anda tidak
                          dapat mengundang atau mengaktifkan staf baru sebelum jumlah staf berada di
                          dalam kuota.
                        </p>
                      </div>
                    )}
                    {disabledModules.length > 0 && (
                      <div className="rounded-lg border border-line bg-paper/50 px-3 py-2 text-ink-soft">
                        <p className="font-semibold text-ink">
                          Modul yang otomatis ditutup ({disabledModules.length}):
                        </p>
                        <p className="mt-0.5">
                          {disabledModules.map((m) => entitlementLabel(m)).join(', ')}.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : null
        }
        confirmLabel={
          downgradeMode === 'IMMEDIATE'
            ? 'Ya, terapkan downgrade sekarang'
            : 'Ya, jadwalkan downgrade'
        }
        loading={changePlanMutation.isPending}
        onCancel={() => setPendingPlan(null)}
        onConfirm={() => {
          if (pendingPlan) {
            changePlanMutation.mutate({ planCode: pendingPlan.code, mode: downgradeMode });
          }
        }}
      />

      <ConfirmDialog
        open={confirmCancelScheduled && Boolean(current?.scheduled_plan_change)}
        tone="primary"
        title="Batalkan jadwal downgrade paket?"
        description={
          current?.scheduled_plan_change ? (
            <>
              Jadwal downgrade ke paket{' '}
              <strong>{current.scheduled_plan_change.plan_name}</strong> yang berlaku pada{' '}
              <strong>{formatDateTime(current.scheduled_plan_change.effective_at)}</strong> akan
              dibatalkan. Paket aktif Anda (<strong>{current.plan.name}</strong>) akan tetap
              dilanjutkan.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, batalkan downgrade"
        loading={cancelScheduledMutation.isPending}
        onCancel={() => setConfirmCancelScheduled(false)}
        onConfirm={() => cancelScheduledMutation.mutate()}
      />
    </div>
  );
}
