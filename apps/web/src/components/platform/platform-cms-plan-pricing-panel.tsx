'use client';

import { ArrowRight, Save, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { entitlementLabel, formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type {
  PlatformCmsPlanPricingPanelProps,
  PlatformPlanDraft,
  PlatformPlanEntry,
} from './platform-console.types';

const ENTERPRISE_CODE = 'HOSPITAL_ENTERPRISE';

function formatQuotaLabel(val: number | null): string {
  return val === null ? 'Tanpa Batas (Unlimited)' : String(val);
}

export function PlatformCmsPlanPricingPanel({
  plans,
  drafts,
  savingPlanCode,
  onUpdateDraft,
  onSavePlan,
}: PlatformCmsPlanPricingPanelProps) {
  const [confirmPlan, setConfirmPlan] = useState<{
    plan: PlatformPlanEntry;
    draft: PlatformPlanDraft;
  } | null>(null);
  const [planErrors, setPlanErrors] = useState<Record<string, Record<string, string>>>({});

  function validateAndRequestSave(plan: PlatformPlanEntry, draft: PlatformPlanDraft) {
    const isEnterprise = plan.code === ENTERPRISE_CODE;
    const errs: Record<string, string> = {};

    if (draft.name.trim().length < 2) {
      errs.name = 'Nama paket minimal 2 karakter.';
    }
    const priceNum = Number(draft.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 999_999_999) {
      errs.price = 'Harga bulanan harus lebih dari Rp 0 dan maksimal Rp 999.999.999.';
    }
    if (!isEnterprise || !draft.unlimitedBranches) {
      const br = Number(draft.maxBranches);
      if (!Number.isInteger(br) || br < 1 || br > 500) {
        errs.maxBranches = 'Maksimum cabang harus bilangan bulat 1–500.';
      }
    }
    if (!isEnterprise || !draft.unlimitedStaff) {
      const st = Number(draft.maxStaff);
      if (!Number.isInteger(st) || st < 1 || st > 5000) {
        errs.maxStaff = 'Maksimum staf harus bilangan bulat 1–5000.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setPlanErrors((prev) => ({ ...prev, [plan.code]: errs }));
      toast.error(`Periksa kembali input paket ${plan.name}.`);
      return;
    }

    setPlanErrors((prev) => ({ ...prev, [plan.code]: {} }));
    setConfirmPlan({ plan, draft });
  }

  return (
    <Panel
      title="Harga & Kuota Paket Langganan SaaS"
      description="Perubahan harga langsung tercermin di Beranda & Checkout. Perubahan kuota cabang/staf otomatis disinkronkan ke semua organisasi aktif pada paket terkait (tanpa menimpa override kustom)."
    >
      <div className="space-y-4">
        {plans.map((plan) => {
          const draft = drafts[plan.code];
          if (!draft) return null;

          const isEnterprise = plan.code === ENTERPRISE_CODE;
          const isSavingThis = savingPlanCode === plan.code;
          const errs = planErrors[plan.code] ?? {};

          const numericPrice = Number(draft.price);
          const validPrice = Number.isFinite(numericPrice) && numericPrice > 0;
          const annualTotal = validPrice ? numericPrice * 10 : 0;
          const annualMonthlyEq = validPrice ? Math.round(annualTotal / 12) : 0;
          const annualSavings = validPrice ? numericPrice * 2 : 0;

          const origBranches = plan.max_branches;
          const origStaff = plan.max_staff;
          const nextBranches = isEnterprise && draft.unlimitedBranches ? null : Number(draft.maxBranches);
          const nextStaff = isEnterprise && draft.unlimitedStaff ? null : Number(draft.maxStaff);
          const isDirty =
            draft.name.trim() !== plan.name ||
            draft.description.trim() !== (plan.description ?? '') ||
            Math.round(numericPrice) !== Math.round(Number(plan.price_amount)) ||
            nextBranches !== origBranches ||
            nextStaff !== origStaff;

          return (
            <div
              key={plan.code}
              className="space-y-4 rounded-xl border border-line bg-paper/35 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono text-xs font-semibold text-forest-800">
                    {plan.code}
                  </span>
                  {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
                </div>
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Save className="h-3.5 w-3.5" />}
                  loading={isSavingThis}
                  disabled={savingPlanCode !== null && !isSavingThis}
                  onClick={() => validateAndRequestSave(plan, draft)}
                >
                  Simpan Paket
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Nama Paket" htmlFor={`plan-name-${plan.code}`} error={errs.name}>
                  <Input
                    id={`plan-name-${plan.code}`}
                    value={draft.name}
                    onChange={(e) => onUpdateDraft(plan.code, { ...draft, name: e.target.value })}
                  />
                </Field>
                <Field
                  label="Harga Bulanan (Rp)"
                  htmlFor={`plan-price-${plan.code}`}
                  error={errs.price}
                >
                  <Input
                    id={`plan-price-${plan.code}`}
                    type="number"
                    min={1}
                    max={999999999}
                    value={draft.price}
                    onChange={(e) => onUpdateDraft(plan.code, { ...draft, price: e.target.value })}
                  />
                </Field>
                <div className="space-y-1.5">
                  <Field
                    label="Maks Cabang"
                    htmlFor={`plan-br-${plan.code}`}
                    error={errs.maxBranches}
                  >
                    <Input
                      id={`plan-br-${plan.code}`}
                      type="number"
                      min={1}
                      max={500}
                      disabled={isEnterprise && draft.unlimitedBranches}
                      placeholder={isEnterprise && draft.unlimitedBranches ? 'Unlimited' : '1'}
                      value={isEnterprise && draft.unlimitedBranches ? '' : draft.maxBranches}
                      onChange={(e) =>
                        onUpdateDraft(plan.code, { ...draft, maxBranches: e.target.value })
                      }
                    />
                  </Field>
                  {isEnterprise && (
                    <CheckboxField
                      name={`plan-unlim-br-${plan.code}`}
                      label="Tanpa batas cabang"
                      checked={draft.unlimitedBranches}
                      onChange={(e) =>
                        onUpdateDraft(plan.code, {
                          ...draft,
                          unlimitedBranches: e.target.checked,
                          maxBranches: e.target.checked ? '' : draft.maxBranches || '25',
                        })
                      }
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <Field label="Maks Staf" htmlFor={`plan-st-${plan.code}`} error={errs.maxStaff}>
                    <Input
                      id={`plan-st-${plan.code}`}
                      type="number"
                      min={1}
                      max={5000}
                      disabled={isEnterprise && draft.unlimitedStaff}
                      placeholder={isEnterprise && draft.unlimitedStaff ? 'Unlimited' : '5'}
                      value={isEnterprise && draft.unlimitedStaff ? '' : draft.maxStaff}
                      onChange={(e) =>
                        onUpdateDraft(plan.code, { ...draft, maxStaff: e.target.value })
                      }
                    />
                  </Field>
                  {isEnterprise && (
                    <CheckboxField
                      name={`plan-unlim-st-${plan.code}`}
                      label="Tanpa batas staf"
                      checked={draft.unlimitedStaff}
                      onChange={(e) =>
                        onUpdateDraft(plan.code, {
                          ...draft,
                          unlimitedStaff: e.target.checked,
                          maxStaff: e.target.checked ? '' : draft.maxStaff || '200',
                        })
                      }
                    />
                  )}
                </div>
              </div>

              {/* Pratinjau Harga Bulanan & Tahunan Live */}
              {validPrice && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-forest-200 bg-forest-50/50 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="text-ink-mute">Bulanan: </span>
                    <span className="font-mono font-semibold text-ink">
                      {formatIdr(numericPrice)}/bln
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-mute">Tahunan (×10, Hemat 2 Bulan): </span>
                    <span className="font-mono font-semibold text-forest-800">
                      {formatIdr(annualTotal)}/thn
                    </span>
                    <span className="ml-1.5 text-ink-soft">
                      (≈ {formatIdr(annualMonthlyEq)}/bln · Hemat {formatIdr(annualSavings)})
                    </span>
                  </div>
                </div>
              )}

              <Field label="Deskripsi Singkat" htmlFor={`plan-desc-${plan.code}`}>
                <Input
                  id={`plan-desc-${plan.code}`}
                  value={draft.description}
                  onChange={(e) =>
                    onUpdateDraft(plan.code, { ...draft, description: e.target.value })
                  }
                />
              </Field>

              {/* Chips Modul Aktif */}
              {plan.enabled_modules.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                    <Sparkles className="h-3 w-3 text-forest-700" aria-hidden="true" />
                    <span>Modul Termasuk ({plan.enabled_modules.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.enabled_modules.map((modCode) => (
                      <Badge key={modCode} tone="forest">
                        {entitlementLabel(modCode)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ConfirmDialog Before -> After Diff */}
      <ConfirmDialog
        open={Boolean(confirmPlan)}
        title={`Simpan perubahan paket ${confirmPlan?.plan.code ?? ''}?`}
        description={
          confirmPlan ? (
            <div className="space-y-3 text-xs">
              <div className="space-y-2 rounded-lg border border-line bg-paper/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-mute">Nama</span>
                  <span className="font-medium text-ink">
                    {confirmPlan.plan.name}{' '}
                    <ArrowRight className="mx-1 inline h-3 w-3 text-ink-mute" />{' '}
                    {confirmPlan.draft.name.trim()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-mute">Harga Bulanan</span>
                  <span className="font-mono font-medium text-ink">
                    {formatIdr(confirmPlan.plan.price_amount)}{' '}
                    <ArrowRight className="mx-1 inline h-3 w-3 text-ink-mute" />{' '}
                    {formatIdr(confirmPlan.draft.price)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-mute">Harga Tahunan (×10)</span>
                  <span className="font-mono font-medium text-forest-800">
                    {formatIdr(Number(confirmPlan.plan.price_amount) * 10)}{' '}
                    <ArrowRight className="mx-1 inline h-3 w-3 text-ink-mute" />{' '}
                    {formatIdr(Number(confirmPlan.draft.price) * 10)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-mute">Maks Cabang</span>
                  <span className="font-mono font-medium text-ink">
                    {formatQuotaLabel(confirmPlan.plan.max_branches)}{' '}
                    <ArrowRight className="mx-1 inline h-3 w-3 text-ink-mute" />{' '}
                    {formatQuotaLabel(
                      confirmPlan.plan.code === ENTERPRISE_CODE &&
                        confirmPlan.draft.unlimitedBranches
                        ? null
                        : Number(confirmPlan.draft.maxBranches),
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-mute">Maks Staf</span>
                  <span className="font-mono font-medium text-ink">
                    {formatQuotaLabel(confirmPlan.plan.max_staff)}{' '}
                    <ArrowRight className="mx-1 inline h-3 w-3 text-ink-mute" />{' '}
                    {formatQuotaLabel(
                      confirmPlan.plan.code === ENTERPRISE_CODE && confirmPlan.draft.unlimitedStaff
                        ? null
                        : Number(confirmPlan.draft.maxStaff),
                    )}
                  </span>
                </div>
              </div>
              <p className="leading-relaxed text-ink-soft">
                Perubahan kuota cabang dan staf akan{' '}
                <strong>disinkronkan otomatis ke semua organisasi aktif</strong> pada paket ini
                (tanpa menimpa batas override/addon kustom milik organisasi).
              </p>
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, simpan & sinkronkan"
        loading={Boolean(confirmPlan && savingPlanCode === confirmPlan.plan.code)}
        onCancel={() => setConfirmPlan(null)}
        onConfirm={() => {
          if (confirmPlan) {
            const code = confirmPlan.plan.code;
            setConfirmPlan(null);
            onSavePlan(code);
          }
        }}
      />
    </Panel>
  );
}
