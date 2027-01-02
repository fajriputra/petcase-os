'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, CreditCard, Info, QrCode, Store } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AvailablePlan,
  CoolpayPaymentMethodOption,
  SubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
} from '@/components/settings/settings.types';
import { SubscriptionCheckoutInstructionCard } from '@/components/settings/subscription-checkout-instruction-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatIdr } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  COOLPAY_RETAIL_MAX_AMOUNT,
  SUBSCRIPTION_INTERVAL_OPTIONS,
} from './subscription-checkout.constants';

const FALLBACK_PAYMENT_METHODS: readonly CoolpayPaymentMethodOption[] = [
  {
    code: 'QRIS',
    label: 'QRIS Dinamis',
    group: 'QRIS',
    description: 'Semua Bank & E-Wallet',
  },
  {
    code: 'VA_BCA',
    label: 'Virtual Account BCA',
    group: 'Virtual Account Bank',
    description: 'myBCA, BCA Mobile & ATM BCA',
  },
  {
    code: 'VA_MANDIRI',
    label: 'Virtual Account Mandiri',
    group: 'Virtual Account Bank',
    description: "Livin' by Mandiri & ATM Mandiri",
  },
];

function getMethodMaxAmount(opt: CoolpayPaymentMethodOption): number | null {
  if (typeof opt.max_amount === 'number' && opt.max_amount > 0) {
    return opt.max_amount;
  }
  if (opt.code.startsWith('RETAIL_')) {
    return COOLPAY_RETAIL_MAX_AMOUNT;
  }
  return null;
}

function isMethodEligible(opt: CoolpayPaymentMethodOption, netAmount: number): boolean {
  const maxAmount = getMethodMaxAmount(opt);
  if (maxAmount !== null && netAmount > maxAmount) {
    return false;
  }
  if (typeof opt.min_amount === 'number' && opt.min_amount > 0 && netAmount < opt.min_amount) {
    return false;
  }
  return true;
}

function groupIcon(groupName: string) {
  if (groupName.toLowerCase().includes('qris') || groupName.toLowerCase().includes('dompet')) {
    return <QrCode className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />;
  }
  if (groupName.toLowerCase().includes('gerai') || groupName.toLowerCase().includes('retail')) {
    return <Store className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />;
  }
  return <Building2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />;
}

export function SubscriptionCheckoutPanel({
  orgId,
  plans,
  defaultPlanCode,
  selectedPlanCode,
  defaultBillingInterval,
  currentSubscriptionStatus,
  currentPlanPrice,
  currentPlanName,
  currentPeriodStart,
  currentPeriodEnd,
  prorationCreditAvailable,
  remainingDays,
}: {
  orgId: string;
  plans: AvailablePlan[];
  defaultPlanCode: string;
  selectedPlanCode?: string;
  defaultBillingInterval?: 'MONTHLY' | 'YEARLY';
  currentSubscriptionStatus?: string;
  currentPlanPrice?: string;
  currentPlanName?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  prorationCreditAvailable?: string;
  remainingDays?: number;
}) {
  const queryClient = useQueryClient();

  const isActiveSubscription = currentSubscriptionStatus === 'ACTIVE';
  const currentPriceNum = Number(currentPlanPrice ?? 0);

  // Ketika ACTIVE, sembunyikan paket lebih murah dari selector Checkout (arahkan ke tombol Downgrade)
  const checkoutEligiblePlans = useMemo(() => {
    if (!isActiveSubscription) return plans;
    const eligible = plans.filter((p) => Number(p.price_amount) >= currentPriceNum);
    return eligible.length > 0 ? eligible : plans;
  }, [plans, isActiveSubscription, currentPriceNum]);

  const hasHiddenLowerPlans = isActiveSubscription && checkoutEligiblePlans.length < plans.length;

  const resolvedDefaultPlan = useMemo(() => {
    if (selectedPlanCode && checkoutEligiblePlans.some((p) => p.code === selectedPlanCode)) {
      return selectedPlanCode;
    }
    if (checkoutEligiblePlans.some((p) => p.code === defaultPlanCode)) {
      return defaultPlanCode;
    }
    return checkoutEligiblePlans[0]?.code ?? defaultPlanCode;
  }, [selectedPlanCode, checkoutEligiblePlans, defaultPlanCode]);

  const [planCode, setPlanCode] = useState(resolvedDefaultPlan);
  const [interval, setInterval] = useState<'MONTHLY' | 'YEARLY'>(
    defaultBillingInterval ?? 'MONTHLY',
  );
  const [method, setMethod] = useState('');
  const [attemptNonce, setAttemptNonce] = useState<number>(() => Date.now());
  const hydratedFormRef = useRef(false);
  const lastReconciledStampRef = useRef<number>(0);

  const optionsQueryKey = useMemo(
    () => tenantQueryKey(orgId, null, 'subscription-checkout-options'),
    [orgId],
  );

  useEffect(() => {
    if (selectedPlanCode && checkoutEligiblePlans.some((p) => p.code === selectedPlanCode)) {
      setPlanCode(selectedPlanCode);
    }
  }, [selectedPlanCode, checkoutEligiblePlans]);

  useEffect(() => {
    if (defaultBillingInterval) {
      setInterval(defaultBillingInterval);
    }
  }, [defaultBillingInterval]);

  // Reset attempt nonce saat pilihan berubah agar setiap kombinasi checkout baru memakai idempotencyKey baru
  useEffect(() => {
    setAttemptNonce(Date.now());
  }, [planCode, interval, method]);

  const optionsQuery = useQuery({
    queryKey: optionsQueryKey,
    refetchOnWindowFocus: true,
    queryFn: async () =>
      (
        await apiRequest<SubscriptionCheckoutOptions>('/subscription/checkout-options', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  const activeCheckout = optionsQuery.data?.active_pending_checkout ?? null;

  useEffect(() => {
    if (!activeCheckout) return;
    const syncOnReturn = () => {
      if (document.visibilityState === 'visible') {
        void queryClient.invalidateQueries({ queryKey: optionsQueryKey });
      }
    };
    window.addEventListener('focus', syncOnReturn);
    document.addEventListener('visibilitychange', syncOnReturn);
    return () => {
      window.removeEventListener('focus', syncOnReturn);
      document.removeEventListener('visibilitychange', syncOnReturn);
    };
  }, [activeCheckout, optionsQueryKey, queryClient]);

  useEffect(() => {
    const evt = optionsQuery.data?.last_reconciled_event;
    if (!evt || optionsQuery.dataUpdatedAt === lastReconciledStampRef.current) return;
    lastReconciledStampRef.current = optionsQuery.dataUpdatedAt;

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
    } else if (evt.status === 'DENY') {
      toast.error(
        'Pembayaran ditolak (Deny) oleh penyedia pembayaran. Silakan pilih metode pembayaran lain.',
      );
    } else if (evt.status === 'EXPIRED') {
      toast.info('Tagihan sebelumnya telah kedaluwarsa (Expired). Silakan terbitkan tagihan baru.');
    } else if (evt.status === 'CANCELLED') {
      toast.info('Tagihan sebelumnya telah dibatalkan (Cancelled).');
    }
  }, [optionsQuery.data?.last_reconciled_event, optionsQuery.dataUpdatedAt, orgId, queryClient]);

  const effectivePlanCode = checkoutEligiblePlans.some((p) => p.code === planCode)
    ? planCode
    : resolvedDefaultPlan;
  const planOptions = checkoutEligiblePlans.map((p) => ({ value: p.code, label: p.name }));
  const activePlan = checkoutEligiblePlans.find((p) => p.code === effectivePlanCode);
  const monthlyNumeric = Number(activePlan?.price_amount ?? 0);
  const baseEstimatedTotal =
    interval === 'YEARLY'
      ? Number(activePlan?.annual_price_amount ?? monthlyNumeric * 10)
      : monthlyNumeric;
  const estimatedSavings = interval === 'YEARLY' ? monthlyNumeric * 2 : 0;

  const currentCycleDays = useMemo(() => {
    if (!currentPeriodStart || !currentPeriodEnd) return 0;
    const diff = Date.parse(currentPeriodEnd) - Date.parse(currentPeriodStart);
    return Number.isFinite(diff) ? Math.round(diff / 86_400_000) : 0;
  }, [currentPeriodStart, currentPeriodEnd]);

  const isMidCycleUpgrade = isActiveSubscription && monthlyNumeric > currentPriceNum;
  const isSamePlanMonthlyToYearly =
    isActiveSubscription &&
    effectivePlanCode === defaultPlanCode &&
    interval === 'YEARLY' &&
    currentCycleDays > 0 &&
    currentCycleDays < 300;
  const isSamePlanRenewalStack =
    isActiveSubscription &&
    effectivePlanCode === defaultPlanCode &&
    !isSamePlanMonthlyToYearly;

  const rawProration =
    isMidCycleUpgrade || isSamePlanMonthlyToYearly
      ? Math.round(Number(prorationCreditAvailable ?? 0))
      : 0;
  const appliedProrationCredit =
    rawProration > 0 ? Math.min(rawProration, Math.max(0, baseEstimatedTotal - 10_000)) : 0;
  const estimatedTotal = Math.max(0, baseEstimatedTotal - appliedProrationCredit);

  const availableMethods = useMemo<readonly CoolpayPaymentMethodOption[]>(() => {
    const dynamic = optionsQuery.data?.payment_methods;
    if (dynamic && dynamic.length > 0) return dynamic;
    return FALLBACK_PAYMENT_METHODS;
  }, [optionsQuery.data?.payment_methods]);

  // Auto-select metode pembayaran eligible (fallback otomatis ke QRIS atau opsi eligible pertama jika melebihi batas nominal)
  useEffect(() => {
    if (!optionsQuery.data) return;
    const enabledList = optionsQuery.data.payment_methods;
    const pending = optionsQuery.data.active_pending_checkout;

    if (!hydratedFormRef.current) {
      hydratedFormRef.current = true;
      if (pending) {
        if (
          !selectedPlanCode &&
          pending.plan_code &&
          checkoutEligiblePlans.some((p) => p.code === pending.plan_code)
        ) {
          setPlanCode(pending.plan_code);
        }
        if (!defaultBillingInterval && pending.billing_interval) {
          setInterval(pending.billing_interval);
        }
        if (pending.payment_method && enabledList.some((m) => m.code === pending.payment_method)) {
          setMethod(pending.payment_method);
          return;
        }
      }
    }

    const currentOpt = availableMethods.find((m) => m.code === method);
    if (currentOpt && isMethodEligible(currentOpt, estimatedTotal)) {
      return;
    }

    const eligibleList = availableMethods.filter((m) => isMethodEligible(m, estimatedTotal));
    const fallback = eligibleList.find((m) => m.code === 'QRIS') ?? eligibleList[0];
    if (fallback && fallback.code !== method) {
      setMethod(fallback.code);
    }
  }, [
    optionsQuery.data,
    selectedPlanCode,
    defaultBillingInterval,
    checkoutEligiblePlans,
    availableMethods,
    estimatedTotal,
    method,
  ]);

  const groupedPaymentMethods = useMemo(() => {
    const order = ['QRIS', 'Virtual Account Bank', 'Gerai Retail'];
    const map = new Map<string, CoolpayPaymentMethodOption[]>();
    for (const item of availableMethods) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    const orderedKeys = [
      ...order.filter((k) => map.has(k)),
      ...[...map.keys()].filter((k) => !order.includes(k)),
    ];
    return orderedKeys.map((group) => ({ group, items: map.get(group)! }));
  }, [availableMethods]);

  const effectiveMethod = useMemo(() => {
    const currentOpt = availableMethods.find((m) => m.code === method);
    if (currentOpt && isMethodEligible(currentOpt, estimatedTotal)) {
      return currentOpt.code;
    }
    const eligibleList = availableMethods.filter((m) => isMethodEligible(m, estimatedTotal));
    return (
      eligibleList.find((m) => m.code === 'QRIS')?.code ??
      eligibleList[0]?.code ??
      availableMethods[0]?.code ??
      'QRIS'
    );
  }, [availableMethods, estimatedTotal, method]);

  const checkoutMutation = useMutation({
    mutationFn: () => {
      const chosenPlan = planCode || resolvedDefaultPlan;
      return apiRequest<SubscriptionCheckoutResult>('/subscription/checkout', {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `sub-checkout-${orgId}-${chosenPlan}-${interval}-${effectiveMethod}-${attemptNonce}`,
        body: {
          plan_code: chosenPlan,
          billing_interval: interval,
          payment_method: effectiveMethod,
        },
      });
    },
    onSuccess: (res) => {
      setAttemptNonce(Date.now());
      queryClient.setQueryData<SubscriptionCheckoutOptions>(optionsQueryKey, (prev) => ({
        provider: prev?.provider ?? 'COOLPAY',
        mode: prev?.mode ?? res.data.mode,
        is_production: prev?.is_production ?? false,
        payment_methods: prev?.payment_methods ?? [],
        active_pending_checkout: res.data,
      }));
      const replacedCount = res.data.cancelled_previous_orders?.length ?? 0;
      toast.success(
        replacedCount > 0
          ? 'Tagihan lama otomatis dibatalkan di CoolPay & instruksi pembayaran baru telah diterbitkan.'
          : 'Instruksi pembayaran langganan berhasil diterbitkan. Paket aktif otomatis setelah Settlement.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-invoices'),
      });
    },
    onError: (e: unknown) =>
      toast.error(describeApiError(e, 'Gagal menerbitkan instruksi pembayaran CoolPay.')),
  });

  const terminateMutation = useMutation({
    mutationFn: (params: { paymentReference: string; reason: 'USER_CANCELLED' | 'TTL_EXPIRED' }) =>
      apiRequest<{ cancelled: boolean; status: string; payment_reference: string }>(
        `/subscription/checkout/${encodeURIComponent(params.paymentReference)}/cancel`,
        {
          method: 'POST',
          organizationId: orgId,
          body: { reason: params.reason },
        },
      ),
    onSuccess: (_res, vars) => {
      setAttemptNonce(Date.now());
      queryClient.setQueryData<SubscriptionCheckoutOptions | undefined>(optionsQueryKey, (prev) =>
        prev ? { ...prev, active_pending_checkout: null } : prev,
      );
      if (vars.reason === 'TTL_EXPIRED') {
        toast.info(
          'Waktu pembayaran habis. Tagihan otomatis kedaluwarsa (Expired) dan dibatalkan di CoolPay.',
        );
      } else {
        toast.success('Tagihan sebelumnya telah dibatalkan (Cancelled) di CoolPay.');
      }
      void queryClient.invalidateQueries({ queryKey: optionsQueryKey });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-invoices'),
      });
    },
    onError: (e: unknown) =>
      toast.error(describeApiError(e, 'Gagal memperbarui status pembatalan tagihan.')),
  });

  const isPendingBill = Boolean(activeCheckout);
  const hasSelectionChanged = Boolean(
    activeCheckout &&
      ((activeCheckout.plan_code && effectivePlanCode !== activeCheckout.plan_code) ||
        (activeCheckout.billing_interval && interval !== activeCheckout.billing_interval) ||
        effectiveMethod !== activeCheckout.payment_method),
  );

  const resultMethodLabel = useMemo(() => {
    if (!activeCheckout) return '';
    return (
      availableMethods.find((opt) => opt.code === activeCheckout.payment_method)?.label ??
      activeCheckout.payment_method
    );
  }, [availableMethods, activeCheckout]);

  const submitLabel = hasSelectionChanged
    ? 'Batalkan Tagihan Lama & Terbitkan Baru'
    : isPendingBill
      ? 'Terbitkan Ulang Instruksi Pembayaran'
      : 'Terbitkan Instruksi Pembayaran';

  const isCancelling =
    terminateMutation.isPending && terminateMutation.variables?.reason === 'USER_CANCELLED';
  const isExpiring =
    terminateMutation.isPending && terminateMutation.variables?.reason === 'TTL_EXPIRED';

  return (
    <Panel
      title="Checkout Langganan Pawsnora"
      description="Pembayaran langganan diproses otomatis secara real-time. Pilih paket, siklus tagihan, dan metode pembayaran yang Anda inginkan."
    >
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Paket Pilihan"
            htmlFor="chk-plan"
            hint={
              hasHiddenLowerPlans
                ? 'Untuk turun paket (downgrade), gunakan tombol "Downgrade Paket" pada kartu paket di atas tanpa pembayaran baru.'
                : undefined
            }
          >
            <Select
              id="chk-plan"
              value={effectivePlanCode}
              options={planOptions}
              placeholder="Pilih paket…"
              onChange={(e) => setPlanCode(e.target.value)}
            />
          </Field>
          <Field label="Siklus Tagihan" htmlFor="chk-interval">
            <Select
              id="chk-interval"
              value={interval}
              options={SUBSCRIPTION_INTERVAL_OPTIONS}
              placeholder="Pilih siklus…"
              onChange={(e) => setInterval(e.target.value as 'MONTHLY' | 'YEARLY')}
            />
          </Field>
        </div>

        {/* Kartu Kategori Metode Pembayaran */}
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-mute">
            Metode Pembayaran
          </p>
          {optionsQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {groupedPaymentMethods.map(({ group, items }) => (
                <div
                  key={group}
                  className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5"
                >
                  <div className="flex items-center gap-1.5 border-b border-line/70 pb-2 text-xs font-semibold text-ink">
                    {groupIcon(group)}
                    <span>{group}</span>
                  </div>
                  <div className="space-y-1.5">
                    {items.map((opt) => {
                      const eligible = isMethodEligible(opt, estimatedTotal);
                      const maxAmount = getMethodMaxAmount(opt);
                      const selected = eligible && effectiveMethod === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          disabled={!eligible}
                          onClick={() => {
                            if (eligible) setMethod(opt.code);
                          }}
                          className={cn(
                            'flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                            !eligible
                              ? 'cursor-not-allowed border-line/60 bg-paper/45 text-ink-mute opacity-70'
                              : selected
                                ? 'border-forest-700 bg-forest-50/70 text-forest-900 shadow-2xs'
                                : 'border-line/80 bg-white text-ink hover:border-line-strong hover:bg-paper/40',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-semibold leading-snug">{opt.label}</p>
                              {!eligible && maxAmount !== null && (
                                <span className="rounded bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                  {maxAmount === COOLPAY_RETAIL_MAX_AMOUNT
                                    ? 'Maks. Rp 2.500.000'
                                    : `Maks. ${formatIdr(maxAmount)}`}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-mute">
                              {opt.description}
                            </p>
                          </div>
                          {selected && (
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {isPendingBill && (
          <div className="flex items-start gap-2.5 rounded-xl border border-forest-200 bg-forest-50/50 px-3.5 py-2.5 text-xs text-forest-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" />
            <p className="leading-relaxed">
              {hasSelectionChanged
                ? 'Pilihan paket, siklus, atau metode pembayaran berubah. Klik tombol di bawah untuk membatalkan tagihan sebelumnya secara otomatis dan menerbitkan instruksi pembayaran yang baru.'
                : 'Anda dapat mengganti paket, siklus, atau metode pembayaran kapan saja sebelum melunasi. Tagihan sebelumnya akan otomatis dibatalkan saat tagihan baru diterbitkan.'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 px-4 py-3 text-sm">
          <div className="space-y-0.5">
            <p className="text-xs text-ink-soft">Estimasi tagihan bersih yang diterbitkan</p>
            <p className="font-mono text-base font-bold tabular-nums text-ink">
              {formatIdr(estimatedTotal)}
              <span className="ml-1.5 text-xs font-normal text-ink-mute">
                / {interval === 'YEARLY' ? 'tahun (12 bulan)' : 'bulan'}
              </span>
            </p>
            {appliedProrationCredit > 0 && (
              <p className="text-xs font-medium text-forest-700">
                Harga paket {formatIdr(baseEstimatedTotal)} · Potongan kredit prorata sisa{' '}
                {remainingDays ?? 1} hari ({currentPlanName ?? 'paket saat ini'}): -
                {formatIdr(appliedProrationCredit)}
              </p>
            )}
            {isSamePlanRenewalStack && (
              <p className="text-xs font-medium text-forest-700">
                Perpanjangan dini menambahkan +{interval === 'YEARLY' ? '365' : '30'} hari di atas
                sisa masa aktif Anda (hari berbayar tidak hangus).
              </p>
            )}
            {estimatedSavings > 0 && (
              <p className="text-xs font-medium text-forest-700">
                Hemat {formatIdr(estimatedSavings)} (bayar 10 bulan untuk 12 bulan)
              </p>
            )}
          </div>
          <Button
            type="button"
            loading={checkoutMutation.isPending}
            disabled={optionsQuery.isLoading}
            iconLeft={<CreditCard className="h-4 w-4" />}
            onClick={() => checkoutMutation.mutate()}
          >
            {submitLabel}
          </Button>
        </div>

        {activeCheckout && (
          <SubscriptionCheckoutInstructionCard
            result={activeCheckout}
            methodLabel={resultMethodLabel}
            isProduction={Boolean(optionsQuery.data?.is_production)}
            cancelling={isCancelling}
            expiring={isExpiring}
            onCancel={() =>
              terminateMutation.mutate({
                paymentReference: activeCheckout.payment_reference,
                reason: 'USER_CANCELLED',
              })
            }
            onExpired={() =>
              terminateMutation.mutate({
                paymentReference: activeCheckout.payment_reference,
                reason: 'TTL_EXPIRED',
              })
            }
          />
        )}
      </div>
    </Panel>
  );
}
