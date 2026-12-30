'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PlatformCmsMidtransPanel } from './platform-cms-midtrans-panel';
import { PlatformCmsPlanPricingPanel } from './platform-cms-plan-pricing-panel';
import type {
  PlatformCmsTabProps,
  PlatformPlanDraft,
  PlatformPlanUpdateResponse,
} from './platform-console.types';
import { buildInitialPlansDraft } from './platform-console.utils';

const ENTERPRISE_CODE = 'HOSPITAL_ENTERPRISE';

export function PlatformCmsPlansTab({
  settings,
  mode = 'all',
}: PlatformCmsTabProps & { mode?: 'payments' | 'plans' | 'all' }) {
  const queryClient = useQueryClient();
  const [enabledMidtrans, setEnabledMidtrans] = useState<string[]>(() =>
    settings.midtrans_enabled_methods.map((m) => m.code),
  );
  const [plansDraft, setPlansDraft] = useState<Record<string, PlatformPlanDraft>>(() =>
    buildInitialPlansDraft(settings.plans),
  );
  const [savingPlanCode, setSavingPlanCode] = useState<string | null>(null);

  useEffect(() => {
    setEnabledMidtrans(settings.midtrans_enabled_methods.map((m) => m.code));
  }, [settings.midtrans_enabled_methods]);

  useEffect(() => {
    setPlansDraft(buildInitialPlansDraft(settings.plans));
  }, [settings.plans]);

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
    mutationFn: async (code: string) => {
      setSavingPlanCode(code);
      const draft = plansDraft[code]!;
      const isEnterprise = code === ENTERPRISE_CODE;
      return (
        await apiRequest<PlatformPlanUpdateResponse>(`/platform/plans/${code}`, {
          method: 'PATCH',
          body: {
            name: draft.name.trim(),
            description: draft.description.trim(),
            price_amount: draft.price.trim(),
            max_branches:
              isEnterprise && draft.unlimitedBranches
                ? null
                : Math.max(1, Number(draft.maxBranches) || 1),
            max_staff:
              isEnterprise && draft.unlimitedStaff
                ? null
                : Math.max(1, Number(draft.maxStaff) || 5),
          },
        })
      ).data;
    },
    onSuccess: (updated, code) => {
      const syncedCount = updated.synced_organizations_count ?? 0;
      toast.success(
        syncedCount > 0
          ? `Paket ${code} berhasil diperbarui & kuota otomatis disinkronkan ke ${syncedCount} organisasi aktif.`
          : `Paket ${code} berhasil diperbarui secara live.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'subscription-plans'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui paket langganan.')),
    onSettled: () => setSavingPlanCode(null),
  });

  function toggleMethod(code: string) {
    setEnabledMidtrans((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  return (
    <div className="space-y-6">
      {(mode === 'all' || mode === 'payments') && (
        <PlatformCmsMidtransPanel
          settings={settings}
          enabledCodes={enabledMidtrans}
          saving={saveMidtransMutation.isPending}
          onToggle={toggleMethod}
          onSetCodes={setEnabledMidtrans}
          onSave={() => saveMidtransMutation.mutate()}
        />
      )}
      {(mode === 'all' || mode === 'plans') && (
        <PlatformCmsPlanPricingPanel
          plans={settings.plans}
          drafts={plansDraft}
          savingPlanCode={savingPlanCode}
          onUpdateDraft={(code, next) => setPlansDraft((prev) => ({ ...prev, [code]: next }))}
          onSavePlan={(code) => savePlanMutation.mutate(code)}
        />
      )}
    </div>
  );
}
