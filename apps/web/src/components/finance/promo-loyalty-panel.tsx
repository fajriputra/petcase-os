'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Plus, Receipt, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { DEFAULT_LOYALTY_TIERS, VOUCHER_CREATE_INITIAL } from './finance.constants';
import { createVoucherSchema, type CreateVoucherValues } from './finance.schemas';
import type { LoyaltyProgramItem, LoyaltyTierConfig, PromoVoucherItem } from './finance.types';

interface PromoLoyaltyPanelProps {
  orgId: string;
  canManageVoucher: boolean;
  canManageLoyalty: boolean;
}

interface BranchOptionRef {
  id: string;
  code: string;
  name: string;
}

export function PromoLoyaltyPanel({
  orgId,
  canManageVoucher,
  canManageLoyalty,
}: PromoLoyaltyPanelProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(createVoucherSchema, VOUCHER_CREATE_INITIAL);
  const [tiersDraft, setTiersDraft] = useState<LoyaltyTierConfig[]>(DEFAULT_LOYALTY_TIERS);

  const branchesQuery = useQuery({
    queryKey: ['finance', orgId, 'branches-lite'],
    enabled: canManageVoucher,
    queryFn: async () =>
      (await apiRequest<BranchOptionRef[]>('/branches', { organizationId: orgId })).data,
  });

  const vouchersQuery = useQuery({
    queryKey: ['finance', orgId, 'vouchers'],
    enabled: canManageVoucher,
    queryFn: async () =>
      (
        await apiRequest<{ items: PromoVoucherItem[] }>('/promos/vouchers', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const loyaltyQuery = useQuery({
    queryKey: ['finance', orgId, 'loyalty-program'],
    enabled: canManageLoyalty,
    queryFn: async () =>
      (await apiRequest<LoyaltyProgramItem | null>('/loyalty/program', { organizationId: orgId }))
        .data,
  });

  useEffect(() => {
    if (loyaltyQuery.data?.tiers_json && loyaltyQuery.data.tiers_json.length > 0) {
      setTiersDraft(loyaltyQuery.data.tiers_json);
    }
  }, [loyaltyQuery.data]);

  const createVoucherMutation = useMutation({
    mutationFn: (v: CreateVoucherValues) =>
      apiRequest('/promos/vouchers', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code.trim(),
          name: v.name.trim(),
          branch_id: v.branch_id ? v.branch_id : undefined,
          discount_type: v.discount_type,
          discount_value: v.discount_value,
          min_order_amount: v.min_order_amount ? v.min_order_amount : undefined,
          usage_limit_total: v.usage_limit_total ? Number(v.usage_limit_total) : undefined,
          usage_limit_per_customer: v.usage_limit_per_customer
            ? Number(v.usage_limit_per_customer)
            : undefined,
          starts_at: new Date(v.starts_at).toISOString(),
          ends_at: new Date(v.ends_at).toISOString(),
        },
      }),
    onSuccess: () => {
      toast.success('Voucher promo berhasil dibuat.');
      form.reset(VOUCHER_CREATE_INITIAL);
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'vouchers'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuat voucher promo.')),
  });

  const saveLoyaltyMutation = useMutation({
    mutationFn: (tiers: LoyaltyTierConfig[]) =>
      apiRequest('/loyalty/program', {
        method: 'PUT',
        organizationId: orgId,
        body: {
          name: loyaltyQuery.data?.name ?? 'Program Poin Pelanggan',
          points_per_currency_unit: loyaltyQuery.data?.points_per_currency_unit ?? '1',
          currency_unit_amount: loyaltyQuery.data?.currency_unit_amount ?? '10000.0000',
          point_redemption_value: loyaltyQuery.data?.point_redemption_value ?? '1000.0000',
          tiers_json: tiers,
          is_active: true,
        },
      }),
    onSuccess: () => {
      toast.success('Program loyalitas & level member berhasil disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'loyalty-program'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan program loyalitas.')),
  });

  function updateTierField(index: number, field: keyof LoyaltyTierConfig, value: string | number) {
    setTiersDraft((prev) =>
      prev.map((tier, idx) => (idx === index ? { ...tier, [field]: value } : tier)),
    );
  }

  const branchOptions = [
    { value: '', label: 'Berlaku di Semua Cabang' },
    ...(branchesQuery.data ?? []).map((b) => ({
      value: b.id,
      label: `${b.name} (${b.code})`,
    })),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Voucher & promo diskon per cabang"
        description="Atur kode diskon global maupun khusus cabang tertentu lengkap dengan kuota total & kuota per pelanggan."
      >
        {canManageVoucher && (
          <form
            noValidate
            onSubmit={form.handleSubmit((v) => createVoucherMutation.mutate(v))}
            className="mb-4 space-y-3 rounded-lg border border-line bg-paper-deep/40 p-3.5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Kode voucher"
                htmlFor="v-code"
                required
                hint="Peka huruf besar/kecil (mis. PROMO15 ≠ promo15)"
                error={form.errors.code}
              >
                <Input
                  id="v-code"
                  placeholder="PROMO10"
                  invalid={Boolean(form.errors.code)}
                  value={form.values.code}
                  onChange={(e) => form.setValue('code', e.target.value)}
                />
              </Field>
              <Field label="Nama promo" htmlFor="v-name" required error={form.errors.name}>
                <Input
                  id="v-name"
                  placeholder="Diskon Akhir Tahun"
                  invalid={Boolean(form.errors.name)}
                  value={form.values.name}
                  onChange={(e) => form.setValue('name', e.target.value)}
                />
              </Field>
              <Field label="Cakupan cabang" htmlFor="v-branch">
                <Select
                  id="v-branch"
                  placeholder="Pilih cabang berlaku…"
                  options={branchOptions}
                  value={form.values.branch_id ?? ''}
                  onChange={(e) => form.setValue('branch_id', e.target.value)}
                />
              </Field>
              <Field label="Tipe diskon" htmlFor="v-type">
                <Select
                  placeholder="Pilih tipe diskon…"
                  id="v-type"
                  value={form.values.discount_type}
                  options={[
                    { value: 'PERCENTAGE', label: 'Persentase (%)' },
                    { value: 'FIXED_AMOUNT', label: 'Nominal Tetap (Rp)' },
                  ]}
                  onChange={(e) =>
                    form.setValue(
                      'discount_type',
                      e.target.value as CreateVoucherValues['discount_type'],
                    )
                  }
                />
              </Field>
              <Field
                label="Nilai diskon"
                htmlFor="v-val"
                required
                error={form.errors.discount_value}
              >
                <Input
                  placeholder="Contoh: 10 atau 25000"
                  id="v-val"
                  invalid={Boolean(form.errors.discount_value)}
                  value={form.values.discount_value}
                  onChange={(e) => form.setValue('discount_value', e.target.value)}
                />
              </Field>
              <Field
                label="Minimal belanja (Rp)"
                htmlFor="v-min"
                error={form.errors.min_order_amount}
              >
                <Input
                  id="v-min"
                  placeholder="Kosongkan jika tanpa minimal"
                  invalid={Boolean(form.errors.min_order_amount)}
                  value={form.values.min_order_amount ?? ''}
                  onChange={(e) => form.setValue('min_order_amount', e.target.value)}
                />
              </Field>
              <Field
                label="Kuota total pemakaian"
                htmlFor="v-total"
                error={form.errors.usage_limit_total}
              >
                <Input
                  id="v-total"
                  placeholder="Contoh: 100 (kosong = tanpa batas)"
                  invalid={Boolean(form.errors.usage_limit_total)}
                  value={form.values.usage_limit_total ?? ''}
                  onChange={(e) => form.setValue('usage_limit_total', e.target.value)}
                />
              </Field>
              <Field
                label="Batas per pelanggan"
                htmlFor="v-percust"
                error={form.errors.usage_limit_per_customer}
              >
                <Input
                  id="v-percust"
                  placeholder="Contoh: 1 kali/pelanggan"
                  invalid={Boolean(form.errors.usage_limit_per_customer)}
                  value={form.values.usage_limit_per_customer ?? ''}
                  onChange={(e) => form.setValue('usage_limit_per_customer', e.target.value)}
                />
              </Field>
              <Field label="Mulai berlaku" htmlFor="v-start" required error={form.errors.starts_at}>
                <Input
                  id="v-start"
                  type="date"
                  value={form.values.starts_at}
                  onChange={(e) => form.setValue('starts_at', e.target.value)}
                />
              </Field>
              <Field label="Berakhir pada" htmlFor="v-end" required error={form.errors.ends_at}>
                <Input
                  id="v-end"
                  type="date"
                  value={form.values.ends_at}
                  onChange={(e) => form.setValue('ends_at', e.target.value)}
                />
              </Field>
            </div>
            <Button size="sm" type="submit" loading={createVoucherMutation.isPending}>
              <Plus className="h-3.5 w-3.5" />
              Buat voucher
            </Button>
          </form>
        )}

        {!vouchersQuery.data || vouchersQuery.data.length === 0 ? (
          <EmptyState
            compact
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada voucher promo"
            description="Buat kode promo untuk menarik kunjungan dan meningkatkan transaksi."
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {vouchersQuery.data.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-forest-800">{v.code}</span>
                    <Badge tone={v.branch_id ? 'ochre' : 'neutral'}>
                      {v.branch_name ? `Khusus ${v.branch_name}` : 'Semua Cabang'}
                    </Badge>
                  </div>
                  <div className="text-xs text-ink-soft">{v.name}</div>
                  <div className="mt-0.5 text-[11px] text-ink-mute">
                    Terpakai {v.usage_count}
                    {v.usage_limit_total ? ` / ${v.usage_limit_total}` : ' (tanpa batas)'}
                    {v.usage_limit_per_customer
                      ? ` · Maks ${v.usage_limit_per_customer}x/pelanggan`
                      : ''}
                    {v.min_order_amount ? ` · Min ${formatMoney(v.min_order_amount)}` : ''}
                  </div>
                </div>
                <Badge tone={v.is_active ? 'forest' : 'neutral'}>
                  {v.discount_type === 'PERCENTAGE'
                    ? `${Number(v.discount_value)}%`
                    : formatMoney(v.discount_value)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Program loyalitas & Level Member"
        description="Poin bertambah otomatis di POS dan diskon level member (Bronze–Platinum) aktif otomatis saat scan QR member."
      >
        {loyaltyQuery.data ? (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-lg border border-line bg-paper-deep/30 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">{loyaltyQuery.data.name}</span>
                <Badge tone={loyaltyQuery.data.is_active ? 'forest' : 'neutral'}>
                  {loyaltyQuery.data.is_active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>
              <p className="text-xs text-ink-soft">
                Perolehan: {Number(loyaltyQuery.data.points_per_currency_unit)} poin setiap belanja{' '}
                {formatMoney(loyaltyQuery.data.currency_unit_amount)} · Nilai tukar: 1 poin ={' '}
                {formatMoney(loyaltyQuery.data.point_redemption_value)}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <Award className="h-3.5 w-3.5 text-forest-700" />
                  Tingkatan Level Member (Bronze–Platinum)
                </p>
              </div>
              <div className="space-y-2">
                {tiersDraft.map((tier, idx) => (
                  <div
                    key={tier.code}
                    className="grid gap-2 rounded-lg border border-line bg-white p-3 sm:grid-cols-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-ink">{tier.name}</p>
                      <p className="font-mono text-[10px] text-ink-mute">{tier.code}</p>
                    </div>
                    <Field label="Min. Poin" htmlFor={`tier-min-${idx}`}>
                      <Input
                        id={`tier-min-${idx}`}
                        type="number"
                        min={0}
                        placeholder="0"
                        disabled={!canManageLoyalty}
                        value={String(tier.min_points)}
                        onChange={(e) =>
                          updateTierField(
                            idx,
                            'min_points',
                            Math.max(0, Number(e.target.value) || 0),
                          )
                        }
                      />
                    </Field>
                    <Field label="Diskon Otomatis (%)" htmlFor={`tier-disc-${idx}`}>
                      <Input
                        id={`tier-disc-${idx}`}
                        type="number"
                        min={0}
                        max={50}
                        placeholder="0"
                        disabled={!canManageLoyalty}
                        value={String(tier.discount_percent)}
                        onChange={(e) =>
                          updateTierField(
                            idx,
                            'discount_percent',
                            Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                          )
                        }
                      />
                    </Field>
                    <div className="sm:col-span-3">
                      <Input
                        placeholder="Benefit member (mis. Prioritas antrean grooming)"
                        disabled={!canManageLoyalty}
                        value={tier.perk_label ?? ''}
                        onChange={(e) => updateTierField(idx, 'perk_label', e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {canManageLoyalty && (
                <Button
                  size="sm"
                  iconLeft={<Save className="h-3.5 w-3.5" />}
                  loading={saveLoyaltyMutation.isPending}
                  onClick={() => saveLoyaltyMutation.mutate(tiersDraft)}
                >
                  Simpan Level & Benefit Member
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-ink-mute">
              Program loyalitas & tingkatan member belum diaktifkan.
            </p>
            {canManageLoyalty && (
              <Button
                size="sm"
                loading={saveLoyaltyMutation.isPending}
                onClick={() => saveLoyaltyMutation.mutate(DEFAULT_LOYALTY_TIERS)}
              >
                Aktifkan Program Poin & 4 Level Member
              </Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
