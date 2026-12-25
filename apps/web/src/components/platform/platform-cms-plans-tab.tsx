'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PlatformCmsMidtransPanel } from './platform-cms-midtrans-panel';
import { PlatformCmsPlanPricingPanel } from './platform-cms-plan-pricing-panel';
import type { PlatformCmsTabProps, PlatformPlanDraft } from './platform-console.types';
import { buildInitialPlansDraft } from './platform-console.utils';

export function PlatformCmsPlansTab({ settings }: PlatformCmsTabProps) {
  const queryClient = useQueryClient();
  const [enabledMidtrans, setEnabledMidtrans] = useState<string[]>(() =>
    settings.midtrans_enabled_methods.map((m) => m.code),
  );
  const [plansDraft, setPlansDraft] = useState<Record<string, PlatformPlanDraft>>(() =>
    buildInitialPlansDraft(settings.plans),
  );

  const saveMidtransMutation = useMutation({
    mutationFn: () =>
      apiRequest('/platform/cms/settings/midtrans_payment_methods', {
        method: 'PUT',
        body: { value: { enabled_codes: enabledMidtrans } },
      }),
    onSuccess: () => {
      toast.success(
        'Channel pembayaran Midtrans berhasil diperbarui & otomatis sinkron ke Checkout SaaS dan Beranda.',
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan metode pembayaran.')),
  });

  const savePlanMutation = useMutation({
    mutationFn: (code: string) => {
      const draft = plansDraft[code]!;
      return apiRequest(`/platform/plans/${code}`, {
        method: 'PATCH',
        body: {
          name: draft.name.trim(),
          description: draft.description.trim(),
          price_amount: draft.price.trim(),
          max_branches: Math.max(1, Number(draft.maxBranches) || 1),
          max_staff: Math.max(1, Number(draft.maxStaff) || 5),
        },
      });
    },
    onSuccess: (_res, code) => {
      toast.success(`Paket ${code} berhasil diperbarui secara live.`);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'subscription-plans'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui paket langganan.')),
  });

  function toggleMethod(code: string) {
    setEnabledMidtrans((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  return (
    <div className="space-y-6">
      <PlatformCmsMidtransPanel
        settings={settings}
        enabledCodes={enabledMidtrans}
        saving={saveMidtransMutation.isPending}
        onToggle={toggleMethod}
        onSave={() => saveMidtransMutation.mutate()}
      />
      <PlatformCmsPlanPricingPanel
        plans={settings.plans}
        drafts={plansDraft}
        saving={savePlanMutation.isPending}
        onUpdateDraft={(code, next) => setPlansDraft((prev) => ({ ...prev, [code]: next }))}
        onSavePlan={(code) => savePlanMutation.mutate(code)}
      />
    </div>
  );
}
