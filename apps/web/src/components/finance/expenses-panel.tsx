'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { ExpenseFormDrawer } from './expense-form-drawer';
import type { ExpenseCategoryOption, ExpenseListItem, ExpensesPanelProps } from './finance.types';

export function ExpensesPanel({ orgId, branchId, canManage }: ExpensesPanelProps) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseListItem | null>(null);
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

  const deleteMutation = useMutation({
    mutationFn: (expenseId: string) =>
      apiRequest(`/expenses/${expenseId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Catatan biaya operasional berhasil dihapus.');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'expenses'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus biaya operasional.')),
  });

  function openCreateDrawer() {
    setEditingExpense(null);
    setFormOpen(true);
  }

  function openEditDrawer(expense: ExpenseListItem) {
    setEditingExpense(expense);
    setFormOpen(true);
  }

  const items = query.data?.data.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <>
      <Panel
        title="Biaya operasional cabang"
        description="Kategori biaya terhubung ke Bagan Akun (COA) Beban agar laporan Laba Rugi tetap konsisten. Biaya yang sudah masuk Jurnal Umum terkunci otomatis."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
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
            {canManage && (
              <Button size="sm" iconLeft={<Plus className="h-4 w-4" />} onClick={openCreateDrawer}>
                Catat Biaya
              </Button>
            )}
          </div>
        }
      >
        {query.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada biaya operasional"
            description="Catat pengeluaran operasional cabang agar arus kas dan Laba Rugi tetap terpantau."
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line text-sm">
              {items.map((e) => {
                const locked = Boolean(e.is_posted_to_gl);
                const lockTooltip = locked
                  ? `Sudah dijurnal${e.journal_entry_number ? ` (${e.journal_entry_number})` : ''}. Balik jurnal di menu Jurnal Umum sebelum mengubah atau menghapus.`
                  : undefined;

                return (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                        {e.coa_account_code && <Badge tone="neutral">{e.coa_account_code}</Badge>}
                        <span>
                          {formatEnumLabel(e.category)} — {e.description}
                        </span>
                        {locked && (
                          <span
                            title={lockTooltip}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25"
                          >
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Sudah Dijurnal
                            {e.journal_entry_number ? ` · ${e.journal_entry_number}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-mute">
                        {e.incurred_date}
                        {e.vendor_name ? ` · ${e.vendor_name}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-danger-600">
                        {formatMoney(e.amount, e.currency_code)}
                      </span>
                      {canManage && (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={locked}
                            title={lockTooltip ?? 'Ubah biaya'}
                            aria-label={`Ubah biaya ${e.description}`}
                            onClick={() => openEditDrawer(e)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={locked}
                            title={lockTooltip ?? 'Hapus biaya'}
                            aria-label={`Hapus biaya ${e.description}`}
                            className="text-danger-600 hover:bg-danger-50 disabled:text-ink-mute"
                            onClick={() => setDeleteTarget(e)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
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

      <ExpenseFormDrawer
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingExpense(null);
        }}
        orgId={orgId}
        branchId={branchId}
        categories={categoriesQuery.data ?? []}
        editingExpense={editingExpense}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Biaya Operasional?"
        description={
          deleteTarget ? (
            <>
              Catatan biaya <strong>{deleteTarget.description}</strong> sebesar{' '}
              <strong className="font-mono">
                {formatMoney(deleteTarget.amount, deleteTarget.currency_code)}
              </strong>{' '}
              akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </>
          ) : null
        }
        confirmLabel="Ya, Hapus Biaya"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </>
  );
}
