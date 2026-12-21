'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AvailablePlan,
  EntitlementItem,
  SubscriptionCurrent,
  UsageSummary,
} from '@/components/settings/settings.types';
import { SubscriptionCheckoutPanel } from '@/components/settings/subscription-checkout-panel';
import { SubscriptionMeterBar } from '@/components/settings/subscription-meter-bar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import type { CurrentUser } from '@/components/workspace-shell';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { entitlementLabel, formatCurrencyString, subscriptionStatusLabel } from '@/lib/format';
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
  const [pendingPlan, setPendingPlan] = useState<AvailablePlan | null>(null);
  const [checkoutTargetPlan, setCheckoutTargetPlan] = useState<string | undefined>(undefined);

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

  const changePlanMutation = useMutation({
    mutationFn: (planCode: string) =>
      apiRequest('/subscription/change-plan', {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `change-plan-${orgId}-${planCode}-${Date.now()}`,
        body: { plan_code: planCode },
      }),
    onSuccess: () => {
      setPendingPlan(null);
      toast.success('Paket langganan diperbarui dan seluruh entitlement modul telah disinkronkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-entitlements'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      setPendingPlan(null);
      toast.error(describeApiError(err, 'Gagal mengubah paket langganan.'));
    },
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
                        const isUpgrade =
                          Number(p.price_amount) > Number(current.plan.price_amount);
                        return (
                          <Button
                            variant={isCurrent ? 'secondary' : 'primary'}
                            size="sm"
                            className="w-full"
                            disabled={isCurrent || emailUnverified}
                            onClick={() => {
                              if (isUpgrade) {
                                setCheckoutTargetPlan(p.code);
                                document
                                  .getElementById('subscription-checkout-section')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                toast.info(
                                  `Paket ${p.name} dipilih. Selesaikan pembayaran di panel checkout di bawah untuk aktivasi otomatis.`,
                                );
                              } else {
                                setPendingPlan(p);
                              }
                            }}
                          >
                            {isCurrent
                              ? 'Paket saat ini'
                              : isUpgrade
                                ? 'Upgrade via Checkout'
                                : 'Beralih ke paket ini'}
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
          />
        </div>
      )}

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
        title={`Beralih ke ${pendingPlan?.name ?? ''}?`}
        description={
          pendingPlan ? (
            <>
              Biaya paket baru adalah{' '}
              <strong>
                {formatCurrencyString(pendingPlan.price_amount, pendingPlan.currency_code)} / bulan
              </strong>
              . Kuota cabang, kuota staf, serta daftar modul aktif akan langsung disinkronkan.
            </>
          ) : null
        }
        confirmLabel="Ya, beralih paket"
        loading={changePlanMutation.isPending}
        onCancel={() => setPendingPlan(null)}
        onConfirm={() => {
          if (pendingPlan) {
            changePlanMutation.mutate(pendingPlan.code);
          }
        }}
      />
    </div>
  );
}
