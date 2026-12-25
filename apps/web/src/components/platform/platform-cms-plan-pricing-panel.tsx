'use client';

import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { PlatformCmsPlanPricingPanelProps, PlatformPlanEntry } from './platform-console.types';

export function PlatformCmsPlanPricingPanel({
  plans,
  drafts,
  saving,
  onUpdateDraft,
  onSavePlan,
}: PlatformCmsPlanPricingPanelProps) {
  return (
    <Panel
      title="Harga & Kuota Paket Langganan SaaS"
      description="Perubahan harga dan kuota cabang/staf langsung tercermin di Beranda, Onboarding, dan Checkout."
    >
      <div className="space-y-4">
        {plans.map((plan: PlatformPlanEntry) => {
          const draft = drafts[plan.code];
          if (!draft) return null;
          return (
            <div
              key={plan.code}
              className="space-y-3 rounded-xl border border-line bg-paper/35 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-all font-mono text-xs font-semibold text-forest-800">
                  {plan.code}
                </span>
                <Button
                  size="sm"
                  iconLeft={<Save className="h-3.5 w-3.5" />}
                  loading={saving}
                  onClick={() => onSavePlan(plan.code)}
                >
                  Simpan Paket
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Nama Paket" htmlFor={`plan-name-${plan.code}`}>
                  <Input
                    id={`plan-name-${plan.code}`}
                    value={draft.name}
                    onChange={(e) => onUpdateDraft(plan.code, { ...draft, name: e.target.value })}
                  />
                </Field>
                <Field label="Harga Bulanan (Rp)" htmlFor={`plan-price-${plan.code}`}>
                  <Input
                    id={`plan-price-${plan.code}`}
                    type="number"
                    value={draft.price}
                    onChange={(e) => onUpdateDraft(plan.code, { ...draft, price: e.target.value })}
                  />
                </Field>
                <Field label="Maks Cabang" htmlFor={`plan-br-${plan.code}`}>
                  <Input
                    id={`plan-br-${plan.code}`}
                    type="number"
                    value={draft.maxBranches}
                    onChange={(e) =>
                      onUpdateDraft(plan.code, { ...draft, maxBranches: e.target.value })
                    }
                  />
                </Field>
                <Field label="Maks Staf" htmlFor={`plan-st-${plan.code}`}>
                  <Input
                    id={`plan-st-${plan.code}`}
                    type="number"
                    value={draft.maxStaff}
                    onChange={(e) =>
                      onUpdateDraft(plan.code, { ...draft, maxStaff: e.target.value })
                    }
                  />
                </Field>
              </div>
              <Field label="Deskripsi Singkat" htmlFor={`plan-desc-${plan.code}`}>
                <Input
                  id={`plan-desc-${plan.code}`}
                  value={draft.description}
                  onChange={(e) =>
                    onUpdateDraft(plan.code, { ...draft, description: e.target.value })
                  }
                />
              </Field>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
