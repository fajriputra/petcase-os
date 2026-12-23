'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, CreditCard } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AvailablePlan,
  SubscriptionCheckoutResult,
  SubscriptionCheckoutStatusResult,
} from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  SUBSCRIPTION_INTERVAL_OPTIONS,
  SUBSCRIPTION_PAYMENT_METHOD_OPTIONS,
  SUBSCRIPTION_PROVIDER_OPTIONS,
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
  const [interval, setInterval] = useState('MONTHLY');
  const [method, setMethod] = useState('QRIS');
  const [provider, setProvider] = useState('MIDTRANS');
  const [result, setResult] = useState<SubscriptionCheckoutResult | null>(null);

  useEffect(() => {
    if (selectedPlanCode) {
      setPlanCode(selectedPlanCode);
    }
  }, [selectedPlanCode]);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiRequest<SubscriptionCheckoutResult>('/subscription/checkout', {
        method: 'POST',
        organizationId: orgId,
        body: {
          plan_code: planCode || defaultPlanCode,
          billing_interval: interval,
          payment_method: method,
          provider,
        },
      }),
    onSuccess: (res) => {
      setResult(res.data);
      toast.success(
        'Instruksi pembayaran langganan berhasil diterbitkan. Paket aktif otomatis setelah lunas.',
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const statusQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-checkout-status', {
      ref: result?.payment_reference ?? '',
    }),
    enabled: Boolean(result?.payment_reference),
    refetchInterval: (query) => (query.state.data?.settlement_status === 'PAID' ? false : 5000),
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
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    }
  }, [statusQuery.data?.settlement_status, statusQuery.data?.active_plan_name, orgId, queryClient]);

  const isPaid = statusQuery.data?.settlement_status === 'PAID';
  const planOptions = plans.map((p) => ({ value: p.code, label: p.name }));
  const activePlan = plans.find((p) => p.code === (planCode || defaultPlanCode));
  const monthlyNumeric = Number(activePlan?.price_amount ?? 0);
  const estimatedTotal =
    interval === 'YEARLY'
      ? Number(activePlan?.annual_price_amount ?? monthlyNumeric * 10)
      : monthlyNumeric;
  const estimatedSavings = interval === 'YEARLY' ? monthlyNumeric * 2 : 0;

  return (
    <Panel
      title="Checkout Langganan via Payment Gateway"
      description="Terbitkan tagihan QRIS dinamis atau Virtual Account melalui Midtrans / Xendit."
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Paket Pilihan" htmlFor="chk-plan">
          <Select
            id="chk-plan"
            value={planCode || defaultPlanCode}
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
            onChange={(e) => setInterval(e.target.value)}
          />
        </Field>
        <Field label="Metode Pembayaran" htmlFor="chk-method">
          <Select
            id="chk-method"
            value={method}
            options={SUBSCRIPTION_PAYMENT_METHOD_OPTIONS}
            placeholder="Pilih metode…"
            onChange={(e) => setMethod(e.target.value)}
          />
        </Field>
        <Field label="Penyedia Gateway" htmlFor="chk-provider">
          <Select
            id="chk-provider"
            value={provider}
            options={SUBSCRIPTION_PROVIDER_OPTIONS}
            placeholder="Pilih penyedia…"
            onChange={(e) => setProvider(e.target.value)}
          />
        </Field>
      </div>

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
          Terbitkan Instruksi Pembayaran
        </Button>
      </div>

      {result && (
        <div className="mt-4 space-y-2.5 rounded-xl border border-forest-700/25 bg-forest-50/45 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono font-semibold text-ink">Ref: {result.payment_reference}</p>
            <div className="flex items-center gap-2">
              <Badge tone={isPaid ? 'ok' : 'warn'}>
                {isPaid ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Lunas & Aktif
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Menunggu Pembayaran
                  </span>
                )}
              </Badge>
              <Badge tone={result.mode === 'LIVE' ? 'ok' : 'forest'}>
                {result.provider} · {result.mode}
              </Badge>
            </div>
          </div>
          <p className="text-ink-soft">
            Nominal: <strong className="text-ink">{formatIdr(result.amount)}</strong> · Berlaku
            hingga {formatDateTime(result.expires_at)}
          </p>
          {!isPaid && result.va_number && (
            <p className="rounded-lg border border-line bg-white px-3 py-2 font-mono text-sm font-bold text-ink select-all">
              Virtual Account ({formatEnumLabel(result.payment_method)}): {result.va_number}
            </p>
          )}
          {!isPaid && result.qr_string && (
            <p className="break-all rounded-lg border border-line bg-white px-3 py-2 font-mono text-xs text-ink select-all">
              QRIS Payload: {result.qr_string}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
