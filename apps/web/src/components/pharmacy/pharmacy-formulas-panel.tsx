'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import { PharmacyFormulaDrawer } from './pharmacy-formula-drawer';
import { formatIngredientsList } from './pharmacy.schemas';
import type { CompoundingFormulaItem, PharmacyFormulasPanelProps } from './pharmacy.types';

export function PharmacyFormulasPanel({
  orgId,
  branchId,
  canManageFormulas,
}: PharmacyFormulasPanelProps) {
  const qc = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingFormula, setEditingFormula] = useState<CompoundingFormulaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CompoundingFormulaItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const formulasQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      'compounding-formulas',
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<{ items: CompoundingFormulaItem[] }>(
        `/pharmacy/compounding/formulas?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
    },
  });

  const items = extractList<CompoundingFormulaItem>(formulasQuery.data?.data);
  const meta = pagination.resolveMeta(formulasQuery.data?.meta, items.length);

  function openCreateDrawer() {
    setEditingFormula(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(formula: CompoundingFormulaItem) {
    setEditingFormula(formula);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setEditingFormula(null);
    setDrawerOpen(false);
  }

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/pharmacy/compounding/formulas/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Formula obat racikan berhasil dihapus.');
      setDeleteTarget(null);
      setDeleteError(null);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'compounding-formulas'] });
    },
    onError: (e) => {
      const fallback =
        e instanceof ApiClientError && e.status === 409
          ? 'Formula tidak dapat dihapus karena masih memiliki riwayat batch peracikan.'
          : 'Gagal menghapus formula racikan.';
      const msg =
        e instanceof ApiClientError && e.status === 409 && e.message
          ? e.message
          : describeApiError(e, fallback);
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  return (
    <>
      <Panel
        title={`Formula Obat Racikan (${meta.totalItems})`}
        description="Standar komposisi bahan aktif, kekuatan dosis, masa Beyond-Use Date (BUD), dan panduan peracikan."
        actions={
          canManageFormulas ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={openCreateDrawer}
            >
              Tambah Formula
            </Button>
          ) : undefined
        }
      >
        <div className="mb-4">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama formula racikan…"
              className="pl-9"
              aria-label="Cari formula racikan"
            />
          </div>
        </div>

        {formulasQuery.isError ? (
          <ErrorState error={formulasQuery.error} onRetry={() => void formulasQuery.refetch()} />
        ) : formulasQuery.isLoading && items.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar formula racikan…</p>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim()
                ? 'Formula racikan tidak ditemukan'
                : 'Belum ada formula racikan'
            }
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian.'
                : 'Buat formula racikan standar untuk mempercepat pencatatan batch dan perhitungan BUD.'
            }
            action={
              canManageFormulas && !debouncedSearch.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={openCreateDrawer}
                >
                  Tambah Formula
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((f) => {
                const ingredientsText = formatIngredientsList(f.ingredients_json);
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-line bg-white px-4 py-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-forest-800">
                            {f.code}
                          </span>
                          <span className="font-semibold text-ink">{f.name}</span>
                          <Badge tone="neutral">{f.dosage_form}</Badge>
                          <Badge tone="forest">BUD: {f.beyond_use_days} hari</Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">
                          Kekuatan: <strong>{f.strength_label}</strong>
                          {ingredientsText ? ` · Komposisi: ${ingredientsText}` : ''}
                        </p>
                        {f.instructions && (
                          <p className="mt-1 text-xs text-ink-mute">Instruksi: {f.instructions}</p>
                        )}
                      </div>
                      {canManageFormulas && (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => openEditDrawer(f)}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(f);
                            }}
                          >
                            Hapus
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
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

      <PharmacyFormulaDrawer
        open={drawerOpen}
        editingFormula={editingFormula}
        orgId={orgId}
        branchId={branchId}
        onClose={closeDrawer}
        onSaved={(isEdit) => {
          closeDrawer();
          if (!isEdit) pagination.setPage(1);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus formula obat racikan?"
        description={
          <div className="space-y-3">
            <p>
              Formula{' '}
              <strong className="text-ink">
                {deleteTarget?.code} — {deleteTarget?.name}
              </strong>{' '}
              akan dihapus dari daftar master racikan.
            </p>
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel="Ya, hapus formula"
        loading={deleteMut.isPending}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deleteTarget) {
            setDeleteError(null);
            deleteMut.mutate(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
