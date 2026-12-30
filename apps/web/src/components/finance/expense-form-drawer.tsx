'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createExpenseInitialValues } from './finance.constants';
import { createExpenseSchema, getTodayWibDate, type CreateExpenseValues } from './finance.schemas';
import type { ExpenseCategoryOption, ExpenseListItem } from './finance.types';

export interface ExpenseFormDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  branchId: string | undefined;
  categories: ExpenseCategoryOption[];
  editingExpense: ExpenseListItem | null;
}

export function ExpenseFormDrawer({
  open,
  onClose,
  orgId,
  branchId,
  categories,
  editingExpense,
}: ExpenseFormDrawerProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingExpense);
  const form = useZodForm(createExpenseSchema, createExpenseInitialValues());
  const [selectedCoaId, setSelectedCoaId] = useState<string | null>(null);
  const todayWib = getTodayWibDate();

  const { reset } = form;

  useEffect(() => {
    if (!open) return;
    if (editingExpense) {
      reset({
        category: editingExpense.category,
        description: editingExpense.description,
        amount: String(Number(editingExpense.amount)),
        incurred_date: editingExpense.incurred_date.slice(0, 10),
        vendor_name: editingExpense.vendor_name ?? '',
      });
      setSelectedCoaId(editingExpense.coa_account_id ?? null);
    } else {
      reset(createExpenseInitialValues());
      setSelectedCoaId(null);
    }
  }, [open, editingExpense, reset]);

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.name,
        label: c.label,
      })),
    [categories],
  );

  const saveMutation = useMutation({
    mutationFn: (v: CreateExpenseValues) => {
      const payload = {
        category: v.category.trim(),
        coa_account_id: selectedCoaId || null,
        description: v.description.trim(),
        amount: v.amount.trim(),
        incurred_date: v.incurred_date?.trim() || todayWib,
        vendor_name: v.vendor_name?.trim() || null,
      };
      if (editingExpense) {
        return apiRequest(`/expenses/${editingExpense.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: payload,
        });
      }
      return apiRequest('/expenses', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          ...payload,
          coa_account_id: selectedCoaId || undefined,
          vendor_name: v.vendor_name?.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEditing
          ? 'Catatan biaya operasional berhasil diperbarui.'
          : 'Biaya operasional berhasil dicatat dan terhubung ke kategori beban COA.',
      );
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'expenses'] });
    },
    onError: (err) =>
      toast.error(
        describeApiError(
          err,
          isEditing ? 'Gagal memperbarui biaya operasional.' : 'Gagal mencatat biaya operasional.',
        ),
      ),
  });

  return (
    <Drawer
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      size="md"
      title={isEditing ? 'Ubah Biaya Operasional' : 'Catat Biaya Operasional'}
      description="Pilih akun beban COA dan tanggal biaya agar pencatatan konsisten dengan Jurnal Umum dan Laba Rugi."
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
            form="expense-form"
            loading={saveMutation.isPending}
            iconLeft={isEditing ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEditing ? 'Simpan Perubahan' : 'Simpan Biaya'}
          </Button>
        </>
      }
    >
      <form
        id="expense-form"
        noValidate
        onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
        className="space-y-4"
      >
        <Field
          label="Kategori Beban (COA)"
          htmlFor="exp-cat"
          required
          error={form.errors.category}
        >
          <Combobox
            id="exp-cat"
            placeholder="Pilih akun beban COA…"
            searchPlaceholder="Cari beban listrik, gaji, sewa…"
            value={form.values.category}
            options={categoryOptions}
            onValueChange={(nextName) => {
              form.setValue('category', nextName);
              const matched = categories.find((c) => c.name === nextName);
              setSelectedCoaId(matched?.coa_account_id ?? null);
            }}
          />
        </Field>

        <Field
          label="Tanggal Biaya"
          htmlFor="exp-date"
          required
          hint="Maksimal hari ini; tanggal pada periode akuntansi tertutup akan ditolak."
          error={form.errors.incurred_date}
        >
          <Input
            id="exp-date"
            type="date"
            max={todayWib}
            invalid={Boolean(form.errors.incurred_date)}
            value={form.values.incurred_date ?? todayWib}
            onChange={(e) => form.setValue('incurred_date', e.target.value)}
          />
        </Field>

        <Field label="Deskripsi" htmlFor="exp-desc" required error={form.errors.description}>
          <Input
            id="exp-desc"
            placeholder="Tagihan PLN Desember"
            invalid={Boolean(form.errors.description)}
            value={form.values.description}
            onChange={(e) => form.setValue('description', e.target.value)}
          />
        </Field>

        <Field label="Nominal (Rp)" htmlFor="exp-amt" required error={form.errors.amount}>
          <Input
            id="exp-amt"
            type="number"
            min="1"
            step="any"
            placeholder="450000"
            invalid={Boolean(form.errors.amount)}
            value={form.values.amount}
            onChange={(e) => form.setValue('amount', e.target.value)}
          />
        </Field>

        <Field label="Vendor / Penerima (opsional)" htmlFor="exp-vendor">
          <Input
            id="exp-vendor"
            placeholder="PLN / Supplier / Pemilik Ruko"
            value={form.values.vendor_name ?? ''}
            onChange={(e) => form.setValue('vendor_name', e.target.value)}
          />
        </Field>
      </form>
    </Drawer>
  );
}
