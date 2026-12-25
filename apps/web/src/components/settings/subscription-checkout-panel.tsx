'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Info } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AvailablePlan,
  SubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
} from '@/components/settings/settings.types';
import { SubscriptionCheckoutInstructionCard } from '@/components/settings/subscription-checkout-instruction-card';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatIdr } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  SUBSCRIPTION_INTERVAL_OPTIONS,
  SUBSCRIPTION_PAYMENT_METHOD_OPTIONS,
} from './subscription-checkout.constants';

export function SubscriptionCheckoutPanel({
  orgId,
  plans,
  defaultPlanCode,
  selectedPlanCode,
  defaultBillingInterval,
  currentSubscriptionStatus,
  currentPlanPrice,
  currentPlanName,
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
  prorationCreditAvailable?: string;
  remainingDays?: number;
}) {
  const queryClient = useQueryClient();
  const [planCode, setPlanCode] = useState(selectedPlanCode || defaultPlanCode);
  const [interval, setInterval] = useState<'MONTHLY' | 'YEARLY'>(
    defaultBillingInterval ?? 'MONTHLY',
  );
  const [method, setMethod] = useState('QRIS');
  const hydratedFormRef = useRef(false);
  const lastReconciledStampRef = useRef<number>(0);

  const optionsQueryKey = useMemo(
    () => tenantQueryKey(orgId, null, 'subscription-checkout-options'),
    [orgId],
  );

  useEffect(() => {
    if (selectedPlanCode) {
      setPlanCode(selectedPlanCode);
    }
  }, [selectedPlanCode]);

  // Tanpa polling 5 detik: disinkronkan real-time via SSE (`subscription.updated`) & saat kembali fokus ke tab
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

  // Saat pengguna kembali dari tab _blank (GoPay / ShopeePay / Sandbox Midtrans),
  // lakukan 1x rekonsiliasi status ke Midtrans tanpa polling berkala.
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

  // Jika rekonsiliasi Midtrans saat load/refresh/focus mendeteksi Settlement/Expired/Cancelled/Deny,
  // langsung perbarui seluruh paket, modul sidebar, cabang, & tampilkan notifikasi.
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

  // Sinkronkan pilihan form dengan tagihan PENDING aktif saat pertama kali halaman dibuka
  useEffect(() => {
    if (hydratedFormRef.current || !optionsQuery.data) return;
    hydratedFormRef.current = true;
    const pending = optionsQuery.data.active_pending_checkout;
    if (pending) {
      if (!selectedPlanCode && pending.plan_code) {
        setPlanCode(pending.plan_code);
      }
      if (pending.billing_interval) {
        setInterval(pending.billing_interval);
      }
      if (pending.payment_method) {
        setMethod(pending.payment_method);
      }
    }
  }, [optionsQuery.data, selectedPlanCode]);

  const methodOptions = useMemo(() => {
    const dynamic = optionsQuery.data?.payment_methods;
    if (dynamic && dynamic.length > 0) {
      return dynamic.map((item) => ({ value: item.code, label: item.label }));
    }
    return SUBSCRIPTION_PAYMENT_METHOD_OPTIONS;
  }, [optionsQuery.data?.payment_methods]);

  const selectedMethodMeta = useMemo(
    () => optionsQuery.data?.payment_methods.find((item) => item.code === method),
    [optionsQuery.data?.payment_methods, method],
  );

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiRequest<SubscriptionCheckoutResult>('/subscription/checkout', {
        method: 'POST',
        organizationId: orgId,
        body: {
          plan_code: planCode || defaultPlanCode,
          billing_interval: interval,
          payment_method: method,
        },
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<SubscriptionCheckoutOptions>(optionsQueryKey, (prev) => ({
        provider: prev?.provider ?? 'MIDTRANS',
        mode: prev?.mode ?? res.data.mode,
        is_production: prev?.is_production ?? false,
        payment_methods: prev?.payment_methods ?? [],
        active_pending_checkout: res.data,
      }));
      const replacedCount = res.data.cancelled_previous_orders?.length ?? 0;
      toast.success(
        replacedCount > 0
          ? 'Tagihan lama otomatis dibatalkan di Midtrans & instruksi pembayaran baru telah diterbitkan.'
          : 'Instruksi pembayaran langganan berhasil diterbitkan. Paket aktif otomatis setelah Settlement.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-invoices'),
      });
    },
    onError: (e: unknown) =>
      toast.error(describeApiError(e, 'Gagal menerbitkan instruksi pembayaran Midtrans.')),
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
      queryClient.setQueryData<SubscriptionCheckoutOptions | undefined>(optionsQueryKey, (prev) =>
        prev ? { ...prev, active_pending_checkout: null } : prev,
      );
      if (vars.reason === 'TTL_EXPIRED') {
        toast.info(
          'Waktu pembayaran habis. Tagihan otomatis kedaluwarsa (Expired) dan dibatalkan di Midtrans.',
        );
      } else {
        toast.success('Tagihan sebelumnya telah dibatalkan (Cancelled) di Midtrans.');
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
  const effectivePlanCode = planCode || defaultPlanCode;
  const hasSelectionChanged = Boolean(
    activeCheckout &&
    ((activeCheckout.plan_code && effectivePlanCode !== activeCheckout.plan_code) ||
      (activeCheckout.billing_interval && interval !== activeCheckout.billing_interval) ||
      method !== activeCheckout.payment_method),
  );

  const planOptions = plans.map((p) => ({ value: p.code, label: p.name }));
  const activePlan = plans.find((p) => p.code === effectivePlanCode);
  const monthlyNumeric = Number(activePlan?.price_amount ?? 0);
  const baseEstimatedTotal =
    interval === 'YEARLY'
      ? Number(activePlan?.annual_price_amount ?? monthlyNumeric * 10)
      : monthlyNumeric;
  const estimatedSavings = interval === 'YEARLY' ? monthlyNumeric * 2 : 0;

  const isMidCycleUpgrade =
    currentSubscriptionStatus === 'ACTIVE' && monthlyNumeric > Number(currentPlanPrice ?? 0);
  const rawProration = isMidCycleUpgrade ? Math.round(Number(prorationCreditAvailable ?? 0)) : 0;
  const appliedProrationCredit =
    rawProration > 0 ? Math.min(rawProration, Math.max(0, baseEstimatedTotal - 10_000)) : 0;
  const estimatedTotal = Math.max(0, baseEstimatedTotal - appliedProrationCredit);

  const resultMethodLabel = useMemo(() => {
    if (!activeCheckout) return '';
    return (
      methodOptions.find((opt) => opt.value === activeCheckout.payment_method)?.label ??
      activeCheckout.payment_method
    );
  }, [methodOptions, activeCheckout]);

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
      description="Pembayaran langganan diproses otomatis melalui Midtrans. Pilih paket, siklus tagihan, dan metode pembayaran yang Anda inginkan."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Paket Pilihan" htmlFor="chk-plan">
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
        <Field
          label="Metode Pembayaran"
          htmlFor="chk-method"
          hint={selectedMethodMeta?.description}
        >
          <Select
            id="chk-method"
            value={method}
            options={methodOptions}
            loading={optionsQuery.isLoading}
            placeholder="Pilih metode Midtrans…"
            searchPlaceholder="Cari QRIS, VA bank, e-wallet…"
            onChange={(e) => setMethod(e.target.value)}
          />
        </Field>
      </div>

      {isPendingBill && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-forest-200 bg-forest-50/50 px-3.5 py-2.5 text-xs text-forest-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" />
          <p className="leading-relaxed">
            {hasSelectionChanged
              ? 'Pilihan paket, siklus, atau metode pembayaran berubah. Klik tombol di bawah untuk membatalkan tagihan sebelumnya di Midtrans secara otomatis dan menerbitkan instruksi pembayaran yang baru.'
              : 'Anda dapat mengganti paket, siklus, atau metode pembayaran kapan saja sebelum melunasi. Tagihan sebelumnya akan otomatis dibatalkan di Midtrans saat tagihan baru diterbitkan.'}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 px-4 py-3 text-sm">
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
          {estimatedSavings > 0 && (
            <p className="text-xs font-medium text-forest-700">
              Hemat {formatIdr(estimatedSavings)} (bayar 10 bulan untuk 12 bulan)
            </p>
          )}
        </div>
        <Button
          type="button"
          loading={checkoutMutation.isPending}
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
    </Panel>
  );
}
