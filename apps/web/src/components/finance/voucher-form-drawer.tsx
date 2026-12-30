'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import {
  CodeInput,
  CurrencyInput,
  Field,
  Input,
  PercentInput,
  Select,
} from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { VOUCHER_CREATE_INITIAL, createVoucherInitialValues } from './finance.constants';
import { createVoucherSchema, type CreateVoucherValues } from './finance.schemas';
import type { PromoVoucherItem } from './finance.types';

interface BranchOptionRef {
  id: string;
  code: string;
  name: string;
}

function isoToWibDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export interface VoucherFormDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  editingVoucher: PromoVoucherItem | null;
}

export function VoucherFormDrawer({
  open,
  onClose,
  orgId,
  editingVoucher,
}: VoucherFormDrawerProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingVoucher);
  const isUsed = Boolean(editingVoucher && editingVoucher.usage_count > 0);
  const form = useZodForm(createVoucherSchema, VOUCHER_CREATE_INITIAL);

  const { reset } = form;

  useEffect(() => {
    if (!open) return;
    if (editingVoucher) {
      reset({
        code: editingVoucher.code,
        name: editingVoucher.name,
        branch_id: editingVoucher.branch_id ?? '',
        discount_type:
          editingVoucher.discount_type === 'FIXED_AMOUNT' ? 'FIXED_AMOUNT' : 'PERCENTAGE',
        discount_value: String(Number(editingVoucher.discount_value)),
        max_discount_amount: editingVoucher.max_discount_amount
          ? String(Number(editingVoucher.max_discount_amount))
          : '',
        min_order_amount: editingVoucher.min_order_amount
          ? String(Number(editingVoucher.min_order_amount))
          : '',
        usage_limit_total:
          editingVoucher.usage_limit_total !== null &&
          editingVoucher.usage_limit_total !== undefined
            ? String(editingVoucher.usage_limit_total)
            : '',
        usage_limit_per_customer:
          editingVoucher.usage_limit_per_customer !== null &&
          editingVoucher.usage_limit_per_customer !== undefined
            ? String(editingVoucher.usage_limit_per_customer)
            : '',
        starts_at: isoToWibDate(editingVoucher.starts_at),
        ends_at: isoToWibDate(editingVoucher.ends_at),
        is_active: editingVoucher.is_active,
      });
    } else {
      reset(createVoucherInitialValues());
    }
  }, [open, editingVoucher, reset]);

  const branchesQuery = useQuery({
    queryKey: ['finance', orgId, 'branches-lite'],
    enabled: open,
    queryFn: async () =>
      (await apiRequest<BranchOptionRef[]>('/branches', { organizationId: orgId })).data,
  });

  const saveMutation = useMutation({
    mutationFn: (v: CreateVoucherValues) => {
      const startDate = v.starts_at.slice(0, 10);
      const endDate = v.ends_at.slice(0, 10);
      const startsAtIso = `${startDate}T00:00:00+07:00`;
      const endsAtIso = `${endDate}T23:59:59+07:00`;

      const isPercentage = v.discount_type === 'PERCENTAGE';
      const maxDiscountClean = isPercentage && v.max_discount_amount?.trim()
        ? v.max_discount_amount.trim()
        : null;
      const minOrderClean = v.min_order_amount?.trim() || null;
      const totalLimitClean = v.usage_limit_total?.trim() ? Number(v.usage_limit_total) : null;
      const perCustClean = v.usage_limit_per_customer?.trim()
        ? Number(v.usage_limit_per_customer)
        : null;

      if (editingVoucher) {
        return apiRequest(`/promos/vouchers/${editingVoucher.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(isUsed ? {} : { code: v.code.trim(), discount_type: v.discount_type }),
            name: v.name.trim(),
            branch_id: v.branch_id ? v.branch_id : null,
            discount_value: v.discount_value.trim(),
            max_discount_amount: maxDiscountClean,
            min_order_amount: minOrderClean,
            usage_limit_total: totalLimitClean,
            usage_limit_per_customer: perCustClean,
            starts_at: startsAtIso,
            ends_at: endsAtIso,
            is_active: v.is_active ?? true,
          },
        });
      }

      return apiRequest('/promos/vouchers', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: v.code.trim(),
          name: v.name.trim(),
          branch_id: v.branch_id ? v.branch_id : undefined,
          discount_type: v.discount_type,
          discount_value: v.discount_value.trim(),
          max_discount_amount: maxDiscountClean ?? undefined,
          min_order_amount: minOrderClean ?? undefined,
          usage_limit_total: totalLimitClean ?? undefined,
          usage_limit_per_customer: perCustClean ?? undefined,
          starts_at: startsAtIso,
          ends_at: endsAtIso,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEditing ? 'Voucher promo berhasil diperbarui.' : 'Voucher promo berhasil dibuat.',
      );
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'vouchers'] });
    },
    onError: (err) =>
      toast.error(
        describeApiError(
          err,
          isEditing ? 'Gagal memperbarui voucher promo.' : 'Gagal membuat voucher promo.',
        ),
      ),
  });

  const branchOptions = [
    { value: '', label: 'Berlaku di Semua Cabang' },
    ...(branchesQuery.data ?? []).map((b) => ({
      value: b.id,
      label: `${b.name} (${b.code})`,
    })),
  ];

  const isPercentage = form.values.discount_type === 'PERCENTAGE';

  return (
    <Drawer
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      size="lg"
      title={isEditing ? `Ubah Voucher ${editingVoucher?.code}` : 'Buat Voucher Promo Baru'}
      description="Atur kode promo, tipe & batas potongan diskon, kuota pemakaian, dan masa berlaku voucher."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="voucher-form"
            loading={saveMutation.isPending}
            iconLeft={isEditing ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEditing ? 'Simpan Perubahan' : 'Simpan Voucher'}
          </Button>
        </>
      }
    >
      <form
        id="voucher-form"
        noValidate
        onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Kode voucher"
            htmlFor="v-code"
            required
            hint={
              isUsed
                ? 'Terkunci karena voucher sudah pernah digunakan dalam transaksi.'
                : '3–40 karakter tanpa spasi, peka huruf besar/kecil (mis. PROMO15 ≠ promo15).'
            }
            error={form.errors.code}
          >
            <CodeInput
              id="v-code"
              mode="promo"
              placeholder="PROMO10"
              disabled={isUsed}
              invalid={Boolean(form.errors.code)}
              value={form.values.code}
              onValueChange={(v) => form.setValue('code', v)}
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

          <Field
            label="Tipe diskon"
            htmlFor="v-type"
            hint={isUsed ? 'Terkunci karena voucher sudah pernah digunakan.' : undefined}
          >
            <Select
              id="v-type"
              placeholder="Pilih tipe diskon…"
              disabled={isUsed}
              value={form.values.discount_type}
              options={[
                { value: 'PERCENTAGE', label: 'Persentase (%)' },
                { value: 'FIXED_AMOUNT', label: 'Nominal Tetap (Rp)' },
              ]}
              onChange={(e) => {
                const nextType = e.target.value as CreateVoucherValues['discount_type'];
                form.setValue('discount_type', nextType);
                if (nextType === 'FIXED_AMOUNT') {
                  form.setValue('max_discount_amount', '');
                }
              }}
            />
          </Field>

          <Field
            label={isPercentage ? 'Nilai diskon (%)' : 'Nilai diskon (Rp)'}
            htmlFor="v-val"
            required
            hint={isPercentage ? 'Rentang 1 hingga 100%' : 'Nominal potongan langsung (Rp)'}
            error={form.errors.discount_value}
          >
            {isPercentage ? (
              <PercentInput
                id="v-val"
                placeholder="Contoh: 15"
                invalid={Boolean(form.errors.discount_value)}
                value={form.values.discount_value}
                onValueChange={(v) => form.setValue('discount_value', v)}
              />
            ) : (
              <CurrencyInput
                id="v-val"
                placeholder="Contoh: 25000"
                invalid={Boolean(form.errors.discount_value)}
                value={form.values.discount_value}
                onValueChange={(v) => form.setValue('discount_value', v)}
              />
            )}
          </Field>

          {isPercentage && (
            <Field
              label="Maksimal Potongan (Rp)"
              htmlFor="v-max-disc"
              hint="Opsional — batasi potongan maksimal untuk diskon persentase."
              error={form.errors.max_discount_amount}
            >
              <CurrencyInput
                id="v-max-disc"
                placeholder="Contoh: 50000 (kosong = tanpa batas)"
                invalid={Boolean(form.errors.max_discount_amount)}
                value={form.values.max_discount_amount ?? ''}
                onValueChange={(v) => form.setValue('max_discount_amount', v)}
              />
            </Field>
          )}

          <Field
            label="Minimal belanja (Rp)"
            htmlFor="v-min"
            error={form.errors.min_order_amount}
          >
            <CurrencyInput
              id="v-min"
              placeholder="Kosongkan jika tanpa minimal"
              invalid={Boolean(form.errors.min_order_amount)}
              value={form.values.min_order_amount ?? ''}
              onValueChange={(v) => form.setValue('min_order_amount', v)}
            />
          </Field>

          <Field
            label="Kuota total pemakaian"
            htmlFor="v-total"
            hint={
              isUsed
                ? `Minimal ${editingVoucher?.usage_count} (sesuai jumlah yang sudah terpakai).`
                : undefined
            }
            error={form.errors.usage_limit_total}
          >
            <Input
              id="v-total"
              type="number"
              min={isUsed ? String(editingVoucher?.usage_count ?? 1) : '1'}
              step="1"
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
              type="number"
              min="1"
              step="1"
              placeholder="Contoh: 1 kali/pelanggan"
              invalid={Boolean(form.errors.usage_limit_per_customer)}
              value={form.values.usage_limit_per_customer ?? ''}
              onChange={(e) => form.setValue('usage_limit_per_customer', e.target.value)}
            />
          </Field>

          <Field
            label="Mulai berlaku"
            htmlFor="v-start"
            required
            hint="Aktif mulai 00:00 WIB pada tanggal ini."
            error={form.errors.starts_at}
          >
            <Input
              id="v-start"
              type="date"
              invalid={Boolean(form.errors.starts_at)}
              value={form.values.starts_at}
              onChange={(e) => form.setValue('starts_at', e.target.value)}
            />
          </Field>

          <Field
            label="Berakhir pada"
            htmlFor="v-end"
            required
            hint="Berlaku hingga 23:59 WIB pada tanggal ini (promo 1 hari diperbolehkan)."
            error={form.errors.ends_at}
          >
            <Input
              id="v-end"
              type="date"
              min={form.values.starts_at || undefined}
              invalid={Boolean(form.errors.ends_at)}
              value={form.values.ends_at}
              onChange={(e) => form.setValue('ends_at', e.target.value)}
            />
          </Field>
        </div>

        {isEditing && (
          <div className="flex items-center justify-between rounded-xl border border-line bg-paper/45 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-ink">Status Voucher</p>
              <p className="text-xs text-ink-mute">
                Voucher nonaktif tidak dapat digunakan di kasir POS maupun toko online.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={form.values.is_active ? 'primary' : 'secondary'}
              onClick={() => form.setValue('is_active', !form.values.is_active)}
            >
              {form.values.is_active ? 'Aktif' : 'Nonaktif'}
            </Button>
          </div>
        )}
      </form>
    </Drawer>
  );
}
