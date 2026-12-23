'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Info } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AvailablePlan,
  SubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
  SubscriptionCheckoutStatusResult,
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
}: {
  orgId: string;
  plans: AvailablePlan[];
  defaultPlanCode: string;
  selectedPlanCode?: string;
}) {
  const queryClient = useQueryClient();
  const [planCode, setPlanCode] = useState(selectedPlanCode || defaultPlanCode);
  const [interval, setInterval] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [method, setMethod] = useState('QRIS');
  const [result, setResult] = useState<SubscriptionCheckoutResult | null>(null);
  const hydratedPendingRef = useRef(false);

  useEffect(() => {
    if (selectedPlanCode) {
      setPlanCode(selectedPlanCode);
    }
  }, [selectedPlanCode]);

  const optionsQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-options'),
    queryFn: async () =>
      (
        await apiRequest<SubscriptionCheckoutOptions>('/subscription/checkout-options', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  // Pulihkan tagihan PENDING aktif setelah reload halaman agar pengguna tidak kehilangan instruksi pembayaran
  useEffect(() => {
    if (hydratedPendingRef.current || !optionsQuery.data) return;
    hydratedPendingRef.current = true;
    const pending = optionsQuery.data.active_pending_checkout;
    if (pending && !result) {
      setResult(pending);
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
  }, [optionsQuery.data, result, selectedPlanCode]);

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
      setResult(res.data);
      const replacedCount = res.data.cancelled_previous_orders?.length ?? 0;
      toast.success(
        replacedCount > 0
          ? 'Tagihan lama di Midtrans otomatis dibatalkan & instruksi pembayaran baru telah diterbitkan.'
          : 'Instruksi pembayaran langganan berhasil diterbitkan. Paket aktif otomatis setelah lunas.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-options'),
      });
    },
    onError: (e: unknown) =>
      toast.error(describeApiError(e, 'Gagal menerbitkan instruksi pembayaran Midtrans.')),
  });

  const cancelMutation = useMutation({
    mutationFn: (paymentReference: string) =>
      apiRequest<{ cancelled: boolean; payment_reference: string; order_id: string }>(
        `/subscription/checkout/${encodeURIComponent(paymentReference)}/cancel`,
        {
          method: 'POST',
          organizationId: orgId,
        },
      ),
    onSuccess: () => {
      setResult(null);
      toast.success('Tagihan sebelumnya telah dibatalkan di Midtrans.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-options'),
      });
    },
    onError: (e: unknown) =>
      toast.error(describeApiError(e, 'Gagal membatalkan tagihan langganan.')),
  });

  const statusQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-status', {
      ref: result?.payment_reference ?? '',
    }),
    enabled: Boolean(result?.payment_reference),
    refetchInterval: (query) => {
      const st = query.state.data?.settlement_status;
      return st === 'PAID' || st === 'EXPIRED' ? false : 5000;
    },
    queryFn: async () =>
      (
        await apiRequest<SubscriptionCheckoutStatusResult>(
          `/subscription/checkout/${encodeURIComponent(result!.payment_reference)}/status`,
          { organizationId: orgId },
        )
      ).data,
  });

  useEffect(() => {
    if (statusQuery.data?.settlement_status === 'PAID') {
      toast.success(`Pembayaran diterima! Paket ${statusQuery.data.active_plan_name} kini AKTIF.`);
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
        queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-options'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    }
  }, [statusQuery.data?.settlement_status, statusQuery.data?.active_plan_name, orgId, queryClient]);

  const settlementStatus = statusQuery.data?.settlement_status ?? 'PENDING';
  const isPendingBill = Boolean(result && settlementStatus === 'PENDING');
  const effectivePlanCode = planCode || defaultPlanCode;
  const hasSelectionChanged = Boolean(
    isPendingBill &&
    result &&
    ((result.plan_code && effectivePlanCode !== result.plan_code) ||
      (result.billing_interval && interval !== result.billing_interval) ||
      method !== result.payment_method),
  );

  const planOptions = plans.map((p) => ({ value: p.code, label: p.name }));
  const activePlan = plans.find((p) => p.code === effectivePlanCode);
  const monthlyNumeric = Number(activePlan?.price_amount ?? 0);
  const estimatedTotal =
    interval === 'YEARLY'
      ? Number(activePlan?.annual_price_amount ?? monthlyNumeric * 10)
      : monthlyNumeric;
  const estimatedSavings = interval === 'YEARLY' ? monthlyNumeric * 2 : 0;

  const resultMethodLabel = useMemo(() => {
    if (!result) return '';
    return (
      methodOptions.find((opt) => opt.value === result.payment_method)?.label ??
      result.payment_method
    );
  }, [methodOptions, result]);

  const submitLabel = hasSelectionChanged
    ? 'Batalkan Tagihan Lama & Terbitkan Baru'
    : isPendingBill
      ? 'Terbitkan Ulang Instruksi Pembayaran'
      : 'Terbitkan Instruksi Pembayaran';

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
              : 'Anda dapat tetap mengganti paket, siklus, atau metode pembayaran kapan saja sebelum melunasi. Tagihan sebelumnya akan otomatis di-expire di Midtrans saat tagihan baru diterbitkan.'}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 px-4 py-3 text-sm">
        <div>
          <p className="text-xs text-ink-soft">Estimasi tagihan yang diterbitkan</p>
          <p className="font-mono text-base font-bold tabular-nums text-ink">
            {formatIdr(estimatedTotal)}
            <span className="ml-1.5 text-xs font-normal text-ink-mute">
              / {interval === 'YEARLY' ? 'tahun (12 bulan)' : 'bulan'}
            </span>
          </p>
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

      {result && (
        <SubscriptionCheckoutInstructionCard
          result={result}
          methodLabel={resultMethodLabel}
          isProduction={Boolean(optionsQuery.data?.is_production)}
          settlementStatus={settlementStatus}
          cancelling={cancelMutation.isPending}
          onCancel={() => cancelMutation.mutate(result.payment_reference)}
        />
      )}
    </Panel>
  );
}
