'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { normalizeTrialBillingInterval, normalizeTrialPlanCode } from '@/lib/trial-intent';
import type { BranchRow } from '@/components/branches/branches.types';
import type {
  AvailablePlan,
  EntitlementItem,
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
import {
  entitlementLabel,
  formatCurrencyString,
  formatDateTime,
  subscriptionStatusLabel,
} from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { cn } from '@/lib/cn';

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
  const [pendingPlan, setPendingPlan] = useState<AvailablePlan | null>(null);
  const [downgradeMode, setDowngradeMode] = useState<'IMMEDIATE' | 'END_OF_PERIOD'>('IMMEDIATE');
  const [checkoutTargetPlan, setCheckoutTargetPlan] = useState<string | undefined>(
    urlRequestedPlan,
  );

  const subQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
    queryFn: async () =>
      (await apiRequest<SubscriptionCurrent>('/subscription/current', { organizationId: orgId }))
        .data,
    retry: false,
  });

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
      toast.success('Jadwal downgrade paket telah dibatalkan. Paket aktif Anda tetap dilanjutkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
      });
    },
    onError: (err) =>
      toast.error(describeApiError(err, 'Gagal membatalkan jadwal downgrade paket.')),
  });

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
              onClick={() => cancelScheduledMutation.mutate()}
            >
              Batalkan Jadwal Downgrade
            </Button>
          )}
        </div>
      )}

      {current && usage && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-line bg-white p-5">
            <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-mute">
              Paket saat ini
            </span>
            <p className="mt-2 font-display text-2xl text-ink">{current.plan.name}</p>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone="forest">{subscriptionStatusLabel(current.status)}</Badge>
              <span className="font-mono text-xs text-ink-mute">
                {formatCurrencyString(current.plan.price_amount, current.plan.currency_code)}/bln
              </span>
            </div>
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
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {current.available_plans.map((p) => {
              const isCurrent = p.code === current.plan.code;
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
                    <p className="mt-2 font-mono text-base font-semibold tabular-nums text-ink">
                      {formatCurrencyString(p.price_amount, p.currency_code)}
                      <span className="text-xs font-normal text-ink-mute"> / bulan</span>
                    </p>
                    {p.annual_price_amount && (
                      <p className="mt-0.5 text-[11px] font-medium text-forest-700">
                        Tahunan {formatCurrencyString(p.annual_price_amount, p.currency_code)}/thn ·
                        Hemat {p.annual_free_months ?? 2} bulan
                      </p>
                    )}
                    {(p.max_branches !== undefined || p.max_staff !== undefined) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {p.max_branches != null && (
                          <Badge tone="neutral">
                            {p.max_branches === 1 ? '1 Cabang' : `Hingga ${p.max_branches} Cabang`}
                          </Badge>
                        )}
                        {p.max_staff != null && (
                          <Badge tone="neutral">Hingga {p.max_staff} Staf</Badge>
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
                            disabled={isCurrent || isScheduledTarget || emailUnverified}
                            onClick={() => {
                              if (requiresCheckout) {
                                setCheckoutTargetPlan(p.code);
                                document
                                  .getElementById('subscription-checkout-section')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                toast.info(
                                  `Paket ${p.name} dipilih. Selesaikan pembayaran di panel checkout Midtrans di bawah untuk aktivasi otomatis.`,
                                );
                              } else {
                                setDowngradeMode('IMMEDIATE');
                                setPendingPlan(p);
                              }
                            }}
                          >
                            {isCurrent
                              ? 'Paket saat ini'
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

      {canManage && subQuery.data && subQuery.data.available_plans.length > 0 && (
        <div id="subscription-checkout-section">
          <SubscriptionCheckoutPanel
            orgId={orgId}
            plans={subQuery.data.available_plans}
            defaultPlanCode={subQuery.data.plan.code}
            selectedPlanCode={checkoutTargetPlan}
            defaultBillingInterval={urlRequestedBilling}
            currentSubscriptionStatus={subQuery.data.status}
            currentPlanPrice={subQuery.data.plan.price_amount}
            currentPlanName={subQuery.data.plan.name}
            prorationCreditAvailable={subQuery.data.proration_credit_available}
            remainingDays={subQuery.data.remaining_days}
          />
        </div>
      )}

      <SubscriptionInvoiceHistoryPanel orgId={orgId} />

      <Panel
        title={`Daftar entitlement aktif (${entQuery.data ? `${entQuery.data.length} fitur` : 'memuat…'})`}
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
          <div className="flex flex-wrap gap-2">
            {entQuery.data?.map((e) => (
              <span
                key={e.feature_code}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium',
                  e.is_enabled
                    ? 'border-forest-200 bg-forest-50 text-forest-800'
                    : 'border-line bg-paper/60 text-ink-mute line-through',
                )}
              >
                {e.is_enabled && <CheckCircle2 className="h-3.5 w-3.5 text-forest-700" />}
                <span>{entitlementLabel(e.feature_code)}</span>
                {e.limit_value !== null && (
                  <span className="font-mono text-[11px] opacity-80">({e.limit_value})</span>
                )}
              </span>
            ))}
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
                const targetMax = pendingPlan.max_branches ?? null;
                const excessCount =
                  targetMax !== null ? Math.max(0, activeBranches.length - targetMax) : 0;
                const deactivatedPreview =
                  excessCount > 0 && targetMax !== null
                    ? activeBranches
                        .filter((b) => b.id !== primaryBranch?.id)
                        .slice(Math.max(0, targetMax - 1))
                    : [];

                const currentModules = new Set(
                  (entQuery.data ?? [])
                    .filter((e) => e.feature_code.startsWith('module.') && e.is_enabled)
                    .map((e) => e.feature_code),
                );
                const targetModules = new Set(pendingPlan.enabled_modules ?? []);
                const disabledModules = [...currentModules].filter((m) => !targetModules.has(m));

                return (
                  <div className="space-y-2 text-xs">
                    {excessCount > 0 && (
                      <div className="rounded-lg border border-amber-300/70 bg-amber-50/75 px-3 py-2 text-amber-950">
                        <p className="font-semibold">
                          Penyesuaian Kuota Cabang Otomatis (maks {targetMax} cabang aktif):
                        </p>
                        <p className="mt-0.5">
                          <strong>Cabang Utama ({primaryBranch?.name ?? 'Utama'})</strong> tetap
                          aktif. {excessCount} cabang lainnya (
                          {deactivatedPreview.map((b) => b.name).join(', ')}) akan otomatis{' '}
                          <strong>dinonaktifkan</strong> tanpa menghapus data historis dan dapat
                          diaktifkan kembali saat upgrade.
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
    </div>
  );
}
