'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { GL_ACCOUNT_TYPE_FILTER_OPTIONS } from './accounting.constants';
import type { GlAccountItem, GlAccountsMeta } from './accounting.types';
import { CoaFormDrawer } from './coa-form-drawer';

interface CoaPanelProps {
  orgId: string;
  canManage: boolean;
}

export function CoaPanel({ orgId, canManage }: CoaPanelProps) {
  const qc = useQueryClient();

  const [coaSearch, setCoaSearch] = useState('');
  const [coaTypeFilter, setCoaTypeFilter] = useState('');
  const debouncedCoaSearch = useDebouncedValue(coaSearch, 350);
  const coaFilterKey = `${debouncedCoaSearch.trim()}|${coaTypeFilter}`;
  const coaPagination = useServerPagination(10, coaFilterKey);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<GlAccountItem | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<GlAccountItem | null>(null);

  const coaMetaQuery = useQuery({
    queryKey: ['accounting', orgId, 'accounts', 'meta'],
    queryFn: async () =>
      (
        await apiRequest<GlAccountsMeta>('/accounting/accounts/meta', {
          organizationId: orgId,
        })
      ).data,
  });

  const coaQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'accounts',
      'paged',
      debouncedCoaSearch.trim(),
      coaTypeFilter,
      coaPagination.page,
      coaPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(coaPagination.page),
        page_size: String(coaPagination.pageSize),
      });
      if (debouncedCoaSearch.trim()) qs.set('q', debouncedCoaSearch.trim());
      if (coaTypeFilter) qs.set('account_type', coaTypeFilter);
      const res = await apiRequest<unknown>(`/accounting/accounts?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<GlAccountItem>(res.data), meta: res.meta };
    },
  });

  const seedCoaMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ seeded_count: number; accounts: GlAccountItem[] }>(
        '/accounting/accounts/seed-defaults',
        {
          method: 'POST',
          organizationId: orgId,
          body: {},
        },
      ),
    onSuccess: (res) => {
      const count = res.data.seeded_count;
      if (count > 0) {
        toast.success(`${count} akun COA standar Indonesia berhasil dimuat.`);
      } else {
        toast.success('Seluruh 11 akun COA standar Indonesia sudah aktif.');
      }
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memuat COA standar.')),
  });

  const deleteAccMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean; id: string }>(`/accounting/accounts/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Akun buku besar berhasil dihapus.');
      setDeletingAccount(null);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'accounts'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus akun buku besar.')),
  });

  const coaItems = coaQuery.data?.items ?? [];
  const coaMeta = coaPagination.resolveMeta(coaQuery.data?.meta, coaItems.length);
  const seedMeta = coaMetaQuery.data;

  function openCreateDrawer() {
    setEditingAccount(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(account: GlAccountItem) {
    setEditingAccount(account);
    setDrawerOpen(true);
  }

  return (
    <>
      <Panel
        title={`Bagan Akun (${coaMeta.totalItems} akun)`}
        description="Daftar akun buku besar standar PSAK Indonesia untuk pencatatan jurnal dan laporan keuangan."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={coaSearch}
                onChange={(e) => setCoaSearch(e.target.value)}
                placeholder="Cari kode atau nama akun…"
                className="h-9 pl-9"
              />
            </div>
            <Select
              value={coaTypeFilter}
              options={GL_ACCOUNT_TYPE_FILTER_OPTIONS}
              onChange={(e) => setCoaTypeFilter(e.target.value)}
              className="w-full sm:w-44"
              aria-label="Filter tipe akun"
            />

            {seedMeta?.all_standard_seeded ? (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                COA Standar Aktif ({seedMeta.standard_seeded_count}/{seedMeta.standard_total_count})
              </span>
            ) : (
              canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={seedCoaMutation.isPending}
                  onClick={() => seedCoaMutation.mutate()}
                >
                  Muat COA Standar
                </Button>
              )
            )}

            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={openCreateDrawer}
              >
                Tambah Akun COA
              </Button>
            )}
          </div>
        }
      >
        {coaQuery.isLoading && coaItems.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : coaItems.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title={
              coaSearch.trim() || coaTypeFilter
                ? 'Tidak ada akun yang cocok dengan filter'
                : 'Bagan Akun masih kosong'
            }
            description={
              coaSearch.trim() || coaTypeFilter
                ? 'Coba ubah kata kunci pencarian atau pilih tipe akun lainnya.'
                : "Klik 'Muat COA Standar' untuk membuat 11 akun PSAK (Kas, Bank/QRIS, Piutang, Persediaan, PPN, Pendapatan, & Beban) secara otomatis."
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama Akun</th>
                    <th className="px-4 py-3">Klasifikasi</th>
                    <th className="px-4 py-3">Status</th>
                    {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {coaItems.map((account) => (
                    <tr
                      key={account.id}
                      className="transition-colors hover:bg-paper/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-forest-800">
                        {account.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{account.name}</span>
                          {account.is_system && <Badge tone="forest">Sistem</Badge>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge tone="neutral">
                          {formatEnumLabel(account.account_type)} ·{' '}
                          {formatEnumLabel(account.normal_balance)}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge tone={account.is_active ? 'ok' : 'danger'}>
                          {account.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      {canManage && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              iconLeft={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => openEditDrawer(account)}
                            >
                              Edit
                            </Button>
                            {!account.is_system && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => setDeletingAccount(account)}
                              >
                                Hapus
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...coaMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={coaPagination.setPage}
                onPageSizeChange={coaPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <CoaFormDrawer
        open={drawerOpen}
        orgId={orgId}
        account={editingAccount}
        meta={seedMeta}
        onClose={() => setDrawerOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingAccount)}
        tone="danger"
        title="Hapus Akun Buku Besar?"
        description={
          deletingAccount
            ? `Akun ${deletingAccount.code} — ${deletingAccount.name} akan dihapus secara permanen. Jika akun sudah dipakai di transaksi jurnal atau biaya, sistem akan menolak penghapusan dan menyarankan menonaktifkan akun.`
            : ''
        }
        confirmLabel="Ya, Hapus Akun"
        loading={deleteAccMutation.isPending}
        onCancel={() => setDeletingAccount(null)}
        onConfirm={() => deletingAccount && deleteAccMutation.mutate(deletingAccount.id)}
      />
    </>
  );
}
