'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Receipt, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { EXPENSE_CREATE_INITIAL } from './finance.constants';
import { createExpenseSchema, type CreateExpenseValues } from './finance.schemas';
import type { ExpenseCategoryOption, ExpenseListItem, ExpensesPanelProps } from './finance.types';

export function ExpensesPanel({ orgId, branchId, canManage }: ExpensesPanelProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(createExpenseSchema, EXPENSE_CREATE_INITIAL);
  const [selectedCoaId, setSelectedCoaId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const categoriesQuery = useQuery({
    queryKey: ['finance', orgId, branchId, 'expense-categories'],
    enabled: Boolean(branchId),
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ items: ExpenseCategoryOption[] }>('/expenses/categories', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  const categoryOptions = useMemo(
    () =>
      (categoriesQuery.data ?? []).map((c) => ({
        value: c.name,
        label: c.label,
      })),
    [categoriesQuery.data],
  );

  const query = useQuery({
    queryKey: [
      'finance',
      orgId,
      branchId,
      'expenses',
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<{ items: ExpenseListItem[] }>(`/expenses?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const mutation = useMutation({
    mutationFn: (v: CreateExpenseValues) =>
      apiRequest('/expenses', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          category: v.category.trim(),
          coa_account_id: selectedCoaId || undefined,
          description: v.description.trim(),
          amount: v.amount.trim(),
          vendor_name: v.vendor_name?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Biaya operasional berhasil dicatat dan terhubung ke kategori beban COA.');
      form.reset(EXPENSE_CREATE_INITIAL);
      setSelectedCoaId(null);
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'expenses'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat biaya operasional.')),
  });

  const items = query.data?.data.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <Panel
      title="Biaya operasional cabang"
      description="Kategori biaya terhubung ke Bagan Akun (COA) Beban agar laporan Laba Rugi tetap konsisten."
      actions={
        <div className="relative w-full sm:w-60">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari deskripsi, COA, vendor…"
            className="h-9 pl-9"
          />
        </div>
      }
    >
      {canManage && (
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="mb-5 grid gap-3 rounded-lg border border-line bg-paper-deep/40 p-4 sm:grid-cols-4 sm:items-end"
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
                const matched = (categoriesQuery.data ?? []).find((c) => c.name === nextName);
                setSelectedCoaId(matched?.coa_account_id ?? null);
              }}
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
              placeholder="450000"
              invalid={Boolean(form.errors.amount)}
              value={form.values.amount}
              onChange={(e) => form.setValue('amount', e.target.value)}
            />
          </Field>
          <Button type="submit" loading={mutation.isPending}>
            <Plus className="h-4 w-4" />
            Catat biaya
          </Button>
        </form>
      )}

      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada biaya operasional"
          description="Catat pengeluaran operasional cabang agar arus kas dan Laba Rugi tetap terpantau."
        />
      ) : (
        <div className="space-y-3">
          <ul className="divide-y divide-line text-sm">
            {items.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                    {e.coa_account_code && <Badge tone="neutral">{e.coa_account_code}</Badge>}
                    <span>
                      {formatEnumLabel(e.category)} — {e.description}
                    </span>
                  </div>
                  <div className="text-xs text-ink-mute">
                    {e.incurred_date}
                    {e.vendor_name ? ` · ${e.vendor_name}` : ''}
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-danger-600">
                  {formatMoney(e.amount, e.currency_code)}
                </span>
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...meta}
              pageSizeOptions={[10, 25, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
