'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, Receipt, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { PromoVoucherItem } from './finance.types';
import { VoucherFormDrawer } from './voucher-form-drawer';

function formatWibShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function VouchersPanel({
  orgId,
  canManageVoucher,
}: {
  orgId: string;
  canManageVoucher: boolean;
}) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<PromoVoucherItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromoVoucherItem | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const vouchersQuery = useQuery({
    queryKey: [
      'finance',
      orgId,
      'vouchers',
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: canManageVoucher,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<{ items: PromoVoucherItem[] } | PromoVoucherItem[]>(
        `/promos/vouchers?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<PromoVoucherItem>(res.data), meta: res.meta };
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, nextActive }: { id: string; nextActive: boolean }) =>
      apiRequest(`/promos/vouchers/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: nextActive },
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.nextActive ? 'Voucher promo berhasil diaktifkan.' : 'Voucher promo dinonaktifkan.',
      );
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'vouchers'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengubah status voucher.')),
  });

  const deleteVoucherMutation = useMutation({
    mutationFn: (voucherId: string) =>
      apiRequest<{ id: string; action: 'DELETED' | 'DEACTIVATED'; message?: string }>(
        `/promos/vouchers/${voucherId}`,
        {
          method: 'DELETE',
          organizationId: orgId,
        },
      ),
    onSuccess: (res) => {
      if (res.data.action === 'DEACTIVATED') {
        toast.info(
          res.data.message ??
            'Voucher sudah pernah digunakan sehingga dinonaktifkan agar histori transaksi tetap aman.',
        );
      } else {
        toast.success('Voucher promo berhasil dihapus permanen.');
      }
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, 'vouchers'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus voucher promo.')),
  });

  function openCreateDrawer() {
    setEditingVoucher(null);
    setFormOpen(true);
  }

  function openEditDrawer(voucher: PromoVoucherItem) {
    setEditingVoucher(voucher);
    setFormOpen(true);
  }

  const items = vouchersQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(vouchersQuery.data?.meta, items.length);

  return (
    <div className="space-y-6">
      <Panel
        title="Voucher & promo diskon per cabang"
        description="Atur kode diskon global maupun khusus cabang tertentu lengkap dengan batas potongan maksimal, kuota total, dan kuota per pelanggan."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama voucher…"
                className="h-9 pl-9"
              />
            </div>
            {canManageVoucher && (
              <Button size="sm" iconLeft={<Plus className="h-4 w-4" />} onClick={openCreateDrawer}>
                Buat Voucher
              </Button>
            )}
          </div>
        }
      >
        {vouchersQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : vouchersQuery.isError ? (
          <ErrorState error={vouchersQuery.error} onRetry={() => void vouchersQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada voucher promo"
            description="Buat kode promo untuk menarik kunjungan dan meningkatkan transaksi."
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line text-sm">
              {items.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-forest-800">{v.code}</span>
                      <Badge tone={v.is_active ? 'forest' : 'neutral'}>
                        {v.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      <Badge tone={v.branch_id ? 'ochre' : 'neutral'}>
                        {v.branch_name ? `Khusus ${v.branch_name}` : 'Semua Cabang'}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-ink">{v.name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-ink-mute">
                      <span>
                        Terpakai {v.usage_count}
                        {v.usage_limit_total ? ` / ${v.usage_limit_total}` : ' (tanpa batas)'}
                      </span>
                      {v.usage_limit_per_customer && (
                        <span>· Maks {v.usage_limit_per_customer}x/pelanggan</span>
                      )}
                      {v.min_order_amount && Number(v.min_order_amount) > 0 && (
                        <span>· Min {formatMoney(v.min_order_amount)}</span>
                      )}
                      {v.discount_type === 'PERCENTAGE' &&
                        v.max_discount_amount &&
                        Number(v.max_discount_amount) > 0 && (
                          <span>· Maks pot. {formatMoney(v.max_discount_amount)}</span>
                        )}
                      <span>
                        · {formatWibShortDate(v.starts_at)} – {formatWibShortDate(v.ends_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={v.is_active ? 'ok' : 'neutral'} className="font-mono font-bold">
                      {v.discount_type === 'PERCENTAGE'
                        ? `${Number(v.discount_value)}%`
                        : formatMoney(v.discount_value)}
                    </Badge>

                    {canManageVoucher && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={
                            toggleActiveMutation.isPending &&
                            toggleActiveMutation.variables?.id === v.id
                          }
                          iconLeft={<Power className="h-3.5 w-3.5" />}
                          onClick={() =>
                            toggleActiveMutation.mutate({ id: v.id, nextActive: !v.is_active })
                          }
                        >
                          {v.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Ubah voucher ${v.code}`}
                          title="Ubah voucher"
                          onClick={() => openEditDrawer(v)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus voucher ${v.code}`}
                          title={
                            v.usage_count > 0
                              ? 'Nonaktifkan voucher (sudah pernah terpakai)'
                              : 'Hapus voucher'
                          }
                          className="text-danger-600 hover:bg-danger-50"
                          onClick={() => setDeleteTarget(v)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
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

      <VoucherFormDrawer
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingVoucher(null);
        }}
        orgId={orgId}
        editingVoucher={editingVoucher}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget && deleteTarget.usage_count > 0
            ? `Nonaktifkan Voucher ${deleteTarget.code}?`
            : `Hapus Voucher ${deleteTarget?.code ?? ''}?`
        }
        description={
          deleteTarget ? (
            deleteTarget.usage_count > 0 ? (
              <>
                Voucher <strong className="font-mono">{deleteTarget.code}</strong> sudah pernah
                digunakan dalam <strong>{deleteTarget.usage_count} transaksi</strong>. Untuk
                menjaga integritas histori nota &amp; faktur, voucher ini tidak akan dihapus
                permanen melainkan <strong>dinonaktifkan</strong> agar tidak dapat dipakai lagi.
              </>
            ) : (
              <>
                Voucher <strong className="font-mono">{deleteTarget.code}</strong> (
                {deleteTarget.name}) belum pernah digunakan dan akan dihapus permanen. Lanjutkan?
              </>
            )
          ) : null
        }
        confirmLabel={
          deleteTarget && deleteTarget.usage_count > 0 ? 'Ya, Nonaktifkan' : 'Ya, Hapus Voucher'
        }
        tone="danger"
        loading={deleteVoucherMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteVoucherMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
