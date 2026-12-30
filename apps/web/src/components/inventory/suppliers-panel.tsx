'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type { SupplierItem } from './inventory.types';
import { SupplierFormDrawer } from './supplier-form-drawer';

export function SuppliersPanel({
  orgId,
  canManageSuppliers,
}: {
  orgId: string;
  canManageSuppliers: boolean;
}) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<SupplierItem | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const suppliersQuery = useQuery({
    queryKey: [
      'procurement',
      orgId,
      'suppliers',
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: canManageSuppliers,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<{ items: SupplierItem[] }>(`/suppliers?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const items = extractList<SupplierItem>(suppliersQuery.data?.data);
  const meta = pagination.resolveMeta(suppliersQuery.data?.meta, items.length);

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/suppliers/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Pemasok berhasil dihapus.');
      setDeletingSupplier(null);
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, 'suppliers'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus pemasok.'));
      setDeletingSupplier(null);
    },
  });

  return (
    <>
      <Panel
        title={`Daftar Pemasok / Supplier (${meta.totalItems})`}
        description="Kelola data pemasok resmi obat hewan, pakan, dan bahan habis pakai."
        actions={
          canManageSuppliers ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingSupplier(null);
                setDrawerOpen(true);
              }}
            >
              Tambah Pemasok
            </Button>
          ) : undefined
        }
      >
        {!canManageSuppliers ? (
          <Alert tone="info">
            Peran Anda belum memiliki izin <code>procurement.supplier.manage</code> untuk melihat
            atau mengelola master pemasok.
          </Alert>
        ) : (
          <>
            <div className="mb-4">
              <div className="relative w-full sm:max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode, nama, email, atau telepon…"
                  className="pl-9"
                />
              </div>
            </div>

            {suppliersQuery.isLoading && items.length === 0 ? (
              <p className="text-sm text-ink-soft">Memuat daftar pemasok…</p>
            ) : suppliersQuery.isError ? (
              <ErrorState error={suppliersQuery.error} onRetry={() => void suppliersQuery.refetch()} />
            ) : items.length === 0 ? (
              <EmptyState
                compact
                icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
                title={
                  debouncedSearch.trim() ? 'Pemasok tidak ditemukan' : 'Belum ada pemasok terdaftar'
                }
                description={
                  debouncedSearch.trim()
                    ? 'Coba ubah kata kunci pencarian.'
                    : 'Tambahkan pemasok untuk mulai membuat Purchase Order (PO).'
                }
              />
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
                  {items.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-forest-800">
                            {s.code}
                          </span>
                          <span className="font-semibold text-ink">{s.name}</span>
                          <Badge tone={s.is_active === false ? 'neutral' : 'forest'}>
                            {s.is_active === false ? 'Nonaktif' : 'Aktif'}
                          </Badge>
                        </div>
                        <p className="text-xs text-ink-soft">
                          {[s.phone, s.email, s.tax_id ? `NPWP: ${s.tax_id}` : null]
                            .filter(Boolean)
                            .join(' · ') || 'Belum ada kontak tercatat'}
                        </p>
                        {s.address && <p className="text-xs text-ink-mute">{s.address}</p>}
                      </div>

                      {canManageSuppliers && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditingSupplier(s);
                              setDrawerOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus pemasok ${s.name}`}
                            onClick={() => setDeletingSupplier(s)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                          </Button>
                        </div>
                      )}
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
          </>
        )}
      </Panel>

      <SupplierFormDrawer
        open={drawerOpen}
        orgId={orgId}
        editingSupplier={editingSupplier}
        onClose={() => {
          setDrawerOpen(false);
          setEditingSupplier(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingSupplier)}
        tone="danger"
        title="Hapus pemasok ini?"
        description={
          deletingSupplier ? (
            <>
              Pemasok <strong>{deletingSupplier.name}</strong> ({deletingSupplier.code}) akan
              dihapus permanen. Jika pemasok sudah memiliki riwayat PO, penerimaan, atau retur,
              penghapusan akan ditolak dan Anda dapat menonaktifkannya lewat tombol{' '}
              <strong>Ubah</strong>.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus pemasok"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingSupplier(null)}
        onConfirm={() => {
          if (deletingSupplier) deleteMutation.mutate(deletingSupplier.id);
        }}
      />
    </>
  );
}
