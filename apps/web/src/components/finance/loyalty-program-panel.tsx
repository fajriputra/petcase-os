'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Calculator, RotateCcw, Save, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { DEFAULT_LOYALTY_TIERS } from './finance.constants';
import { validateLoyaltyProgramDraft } from './finance.schemas';
import type { LoyaltyProgramItem, LoyaltyTierConfig } from './finance.types';

const DEFAULT_PROGRAM_FORM = {
  name: 'Program Poin Pelanggan',
  points_per_currency_unit: '1',
  currency_unit_amount: '10000',
  point_redemption_value: '1000',
  is_active: true,
};

function formatCleanNumeric(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? String(n) : fallback;
}

export function LoyaltyProgramPanel({
  orgId,
  canManageLoyalty,
}: {
  orgId: string;
  canManageLoyalty: boolean;
}) {
  const queryClient = useQueryClient();
  const [programName, setProgramName] = useState(DEFAULT_PROGRAM_FORM.name);
  const [pointsPerUnit, setPointsPerUnit] = useState(DEFAULT_PROGRAM_FORM.points_per_currency_unit);
  const [currencyUnitAmount, setCurrencyUnitAmount] = useState(
    DEFAULT_PROGRAM_FORM.currency_unit_amount,
  );
  const [pointRedemptionValue, setPointRedemptionValue] = useState(
    DEFAULT_PROGRAM_FORM.point_redemption_value,
  );
  const [isActive, setIsActive] = useState(DEFAULT_PROGRAM_FORM.is_active);
  const [tiersDraft, setTiersDraft] = useState<LoyaltyTierConfig[]>(DEFAULT_LOYALTY_TIERS);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tierError, setTierError] = useState<string | null>(null);

  const loyaltyQuery = useQuery({
    queryKey: ['finance', orgId, 'loyalty-program'],
    enabled: canManageLoyalty,
    queryFn: async () =>
      (await apiRequest<LoyaltyProgramItem | null>('/loyalty/program', { organizationId: orgId }))
        .data,
  });

  useEffect(() => {
    const data = loyaltyQuery.data;
    if (!data) return;
    setProgramName(data.name || DEFAULT_PROGRAM_FORM.name);
    setPointsPerUnit(
      formatCleanNumeric(data.points_per_currency_unit, DEFAULT_PROGRAM_FORM.points_per_currency_unit),
    );
    setCurrencyUnitAmount(
      formatCleanNumeric(data.currency_unit_amount, DEFAULT_PROGRAM_FORM.currency_unit_amount),
    );
    setPointRedemptionValue(
      formatCleanNumeric(data.point_redemption_value, DEFAULT_PROGRAM_FORM.point_redemption_value),
    );
    setIsActive(Boolean(data.is_active));
    if (data.tiers_json && data.tiers_json.length > 0) {
      setTiersDraft(data.tiers_json);
    } else {
      setTiersDraft(DEFAULT_LOYALTY_TIERS);
    }
  }, [loyaltyQuery.data]);

  const saveLoyaltyMutation = useMutation({
    mutationFn: () =>
      apiRequest('/loyalty/program', {
        method: 'PUT',
        organizationId: orgId,
        body: {
          name: programName.trim(),
          points_per_currency_unit: pointsPerUnit.trim(),
          currency_unit_amount: currencyUnitAmount.trim(),
          point_redemption_value: pointRedemptionValue.trim(),
          tiers_json: tiersDraft.map((t) => ({
            code: t.code.trim().toUpperCase(),
            name: t.name.trim(),
            min_points: Math.trunc(Number(t.min_points) || 0),
            discount_percent: Math.trunc(Number(t.discount_percent) || 0),
            ...(t.perk_label?.trim() ? { perk_label: t.perk_label.trim() } : {}),
          })),
          is_active: isActive,
        },
      }),
    onSuccess: () => {
      setFieldErrors({});
      setTierError(null);
      toast.success('Pengaturan program loyalitas & level member berhasil disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'loyalty-program'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan program loyalitas.')),
  });

  function updateTierField(index: number, field: keyof LoyaltyTierConfig, value: string | number) {
    setTierError(null);
    setTiersDraft((prev) =>
      prev.map((tier, idx) => (idx === index ? { ...tier, [field]: value } : tier)),
    );
  }

  function handleSave() {
    const validation = validateLoyaltyProgramDraft({
      name: programName,
      points_per_currency_unit: pointsPerUnit,
      currency_unit_amount: currencyUnitAmount,
      point_redemption_value: pointRedemptionValue,
      is_active: isActive,
      tiers: tiersDraft,
    });
    setFieldErrors(validation.fieldErrors);
    setTierError(validation.tierError);
    if (Object.keys(validation.fieldErrors).length > 0 || validation.tierError) {
      toast.error('Periksa kembali pengaturan program loyalitas yang belum valid.');
      return;
    }
    saveLoyaltyMutation.mutate();
  }

  const simulation = useMemo(() => {
    const pts = Number(pointsPerUnit);
    const unitAmt = Number(currencyUnitAmount);
    const redeemVal = Number(pointRedemptionValue);
    if (
      !Number.isFinite(pts) ||
      pts <= 0 ||
      !Number.isFinite(unitAmt) ||
      unitAmt <= 0 ||
      !Number.isFinite(redeemVal) ||
      redeemVal <= 0
    ) {
      return null;
    }
    const sample100k = Math.floor((100_000 / unitAmt) * pts);
    const value100k = sample100k * redeemVal;
    const sample500k = Math.floor((500_000 / unitAmt) * pts);
    const value500k = sample500k * redeemVal;
    const effectiveRate = ((value100k / 100_000) * 100).toFixed(1).replace('.', ',');
    return { sample100k, value100k, sample500k, value500k, effectiveRate };
  }, [pointsPerUnit, currencyUnitAmount, pointRedemptionValue]);

  const isConfigured = Boolean(loyaltyQuery.data);

  return (
    <div className="space-y-6">
      <Panel
        title="Program loyalitas & Level Member"
        description="Atur aturan perolehan poin, nilai tukar poin, status aktif program, dan tingkatan level member (Bronze–Platinum) yang otomatis berlaku di Kasir POS."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={isActive ? 'forest' : 'neutral'}>
              {isConfigured ? (isActive ? 'Program Aktif' : 'Program Nonaktif') : 'Belum Aktif'}
            </Badge>
            {canManageLoyalty && (
              <Button
                type="button"
                size="sm"
                variant={isActive ? 'secondary' : 'primary'}
                onClick={() => setIsActive((prev) => !prev)}
              >
                {isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </Button>
            )}
          </div>
        }
      >
        {loyaltyQuery.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : loyaltyQuery.isError ? (
          <ErrorState error={loyaltyQuery.error} onRetry={() => void loyaltyQuery.refetch()} />
        ) : (
          <div className="space-y-6">
            {!isConfigured && (
              <div className="flex items-start gap-2.5 rounded-xl border border-forest-600/25 bg-forest-50/50 p-3.5 text-xs text-forest-900">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Program loyalitas belum diaktifkan</p>
                  <p className="mt-0.5 text-forest-800">
                    Sesuaikan skema poin dan 4 level member di bawah ini lalu klik{' '}
                    <strong>Simpan Pengaturan Program</strong> untuk mulai mengaktifkan poin
                    otomatis.
                  </p>
                </div>
              </div>
            )}

            {/* Pengaturan Utama Program */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-4">
                <Field
                  label="Nama Program Loyalitas"
                  htmlFor="lp-name"
                  required
                  error={fieldErrors.name}
                >
                  <Input
                    id="lp-name"
                    disabled={!canManageLoyalty}
                    invalid={Boolean(fieldErrors.name)}
                    placeholder="Contoh: Klub Sahabat Anabul"
                    value={programName}
                    onChange={(e) => {
                      setProgramName(e.target.value);
                      if (fieldErrors.name) {
                        setFieldErrors((prev) => ({ ...prev, name: '' }));
                      }
                    }}
                  />
                </Field>
              </div>

              <Field
                label="Poin Diperoleh"
                htmlFor="lp-points"
                required
                hint="Jumlah poin tiap kelipatan belanja."
                error={fieldErrors.points_per_currency_unit}
              >
                <Input
                  id="lp-points"
                  type="number"
                  min="0.01"
                  step="any"
                  disabled={!canManageLoyalty}
                  invalid={Boolean(fieldErrors.points_per_currency_unit)}
                  value={pointsPerUnit}
                  onChange={(e) => {
                    setPointsPerUnit(e.target.value);
                    if (fieldErrors.points_per_currency_unit) {
                      setFieldErrors((prev) => ({ ...prev, points_per_currency_unit: '' }));
                    }
                  }}
                />
              </Field>

              <Field
                label="Per Nominal Belanja (Rp)"
                htmlFor="lp-unit"
                required
                hint="Kelipatan transaksi (mis. Rp 10.000)."
                error={fieldErrors.currency_unit_amount}
              >
                <Input
                  id="lp-unit"
                  type="number"
                  min="1"
                  step="any"
                  disabled={!canManageLoyalty}
                  invalid={Boolean(fieldErrors.currency_unit_amount)}
                  value={currencyUnitAmount}
                  onChange={(e) => {
                    setCurrencyUnitAmount(e.target.value);
                    if (fieldErrors.currency_unit_amount) {
                      setFieldErrors((prev) => ({ ...prev, currency_unit_amount: '' }));
                    }
                  }}
                />
              </Field>

              <Field
                label="Nilai Tukar 1 Poin (Rp)"
                htmlFor="lp-redeem"
                required
                hint="Nilai rupiah saat 1 poin ditukar."
                error={fieldErrors.point_redemption_value}
              >
                <Input
                  id="lp-redeem"
                  type="number"
                  min="1"
                  step="any"
                  disabled={!canManageLoyalty}
                  invalid={Boolean(fieldErrors.point_redemption_value)}
                  value={pointRedemptionValue}
                  onChange={(e) => {
                    setPointRedemptionValue(e.target.value);
                    if (fieldErrors.point_redemption_value) {
                      setFieldErrors((prev) => ({ ...prev, point_redemption_value: '' }));
                    }
                  }}
                />
              </Field>

              {/* Kartu Simulasi Poin Live */}
              <div className="rounded-xl border border-forest-600/20 bg-forest-50/45 p-3.5 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-forest-900">
                  <Calculator className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  Simulasi Poin
                </p>
                {simulation ? (
                  <div className="mt-1.5 space-y-1 text-forest-800">
                    <p>
                      Belanja <strong className="font-mono">Rp 100.000</strong> →{' '}
                      <strong className="font-mono">+{simulation.sample100k} poin</strong>, senilai{' '}
                      <strong className="font-mono">
                        {formatMoney(String(simulation.value100k))}
                      </strong>
                    </p>
                    <p className="text-[11px] text-forest-700">
                      Belanja Rp 500.000 → +{simulation.sample500k} poin (
                      {formatMoney(String(simulation.value500k))}) · Efektif{' '}
                      {simulation.effectiveRate}%
                    </p>
                  </div>
                ) : (
                  <p className="mt-1.5 text-ink-mute">
                    Masukkan angka &gt; 0 pada pengaturan poin untuk melihat simulasi.
                  </p>
                )}
              </div>
            </div>

            {/* Tingkatan Level Member */}
            <div className="space-y-3 border-t border-line pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <Award className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  Tingkatan Level Member (Bronze–Platinum)
                </p>
                {canManageLoyalty && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setTiersDraft(DEFAULT_LOYALTY_TIERS);
                      setTierError(null);
                    }}
                  >
                    Reset Level Default
                  </Button>
                )}
              </div>

              {tierError && (
                <p
                  role="alert"
                  className="rounded-lg border border-danger-500/30 bg-danger-50 px-3.5 py-2 text-xs font-medium text-danger-600"
                >
                  {tierError}
                </p>
              )}

              <div className="space-y-3">
                {tiersDraft.map((tier, idx) => (
                  <div
                    key={`${tier.code}-${idx}`}
                    className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <Field label={`Nama Level (${tier.code})`} htmlFor={`tier-name-${idx}`}>
                        <Input
                          id={`tier-name-${idx}`}
                          disabled={!canManageLoyalty}
                          value={tier.name}
                          onChange={(e) => updateTierField(idx, 'name', e.target.value)}
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Min. Poin" htmlFor={`tier-min-${idx}`}>
                        <Input
                          id={`tier-min-${idx}`}
                          type="number"
                          min={0}
                          step={1}
                          disabled={!canManageLoyalty || idx === 0}
                          value={String(tier.min_points)}
                          onChange={(e) =>
                            updateTierField(
                              idx,
                              'min_points',
                              Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                            )
                          }
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Diskon (%)" htmlFor={`tier-disc-${idx}`}>
                        <Input
                          id={`tier-disc-${idx}`}
                          type="number"
                          min={0}
                          max={50}
                          step={1}
                          disabled={!canManageLoyalty}
                          value={String(tier.discount_percent)}
                          onChange={(e) =>
                            updateTierField(
                              idx,
                              'discount_percent',
                              Math.min(50, Math.max(0, Math.trunc(Number(e.target.value) || 0))),
                            )
                          }
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-5">
                      <Field label="Benefit Member" htmlFor={`tier-perk-${idx}`}>
                        <Input
                          id={`tier-perk-${idx}`}
                          placeholder="Benefit member (mis. Prioritas antrean grooming)"
                          disabled={!canManageLoyalty}
                          value={tier.perk_label ?? ''}
                          onChange={(e) => updateTierField(idx, 'perk_label', e.target.value)}
                        />
                      </Field>
                    </div>
                  </div>
                ))}
              </div>

              {canManageLoyalty && (
                <div className="flex justify-end pt-2">
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<Save className="h-3.5 w-3.5" />}
                    loading={saveLoyaltyMutation.isPending}
                    onClick={handleSave}
                  >
                    {isConfigured
                      ? 'Simpan Pengaturan Program & Level'
                      : 'Aktifkan & Simpan Program Loyalitas'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
