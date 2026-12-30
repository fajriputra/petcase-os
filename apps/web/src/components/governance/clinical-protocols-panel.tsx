'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Layers, Pencil, Plus, Save, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import {
  PROTOCOL_CATEGORY_META,
  PROTOCOL_CATEGORY_OPTIONS,
  PROTOCOL_STATUS_FILTER_OPTIONS,
} from './governance.constants';
import type { ClinicalProtocolItem } from './governance.types';
import { ProtocolCreateForm } from './protocol-create-form';
import { ProtocolVersionsDrawer } from './protocol-versions-drawer';

const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'Semua kategori' },
  ...PROTOCOL_CATEGORY_OPTIONS,
];

export function ClinicalProtocolsPanel({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);

  const [viewingProtocolId, setViewingProtocolId] = useState<string | null>(null);
  const [editingProtocol, setEditingProtocol] = useState<ClinicalProtocolItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<
    'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA'
  >('TRIAGE');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editTouched, setEditTouched] = useState(false);

  const [deletingProtocol, setDeletingProtocol] = useState<ClinicalProtocolItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${categoryFilter}|${activeFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const protocolsQuery = useQuery({
    queryKey: [
      'clinical-protocols',
      orgId,
      debouncedSearch.trim(),
      categoryFilter,
      activeFilter,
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
      if (categoryFilter) qs.set('category', categoryFilter);
      if (activeFilter) qs.set('is_active', activeFilter);
      const res = await apiRequest<ClinicalProtocolItem[]>(`/clinical-protocols?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<ClinicalProtocolItem>(res.data), meta: res.meta };
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingProtocol) throw new Error('Protokol tidak dipilih.');
      return apiRequest(`/clinical-protocols/${editingProtocol.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          title: editTitle.trim(),
          category: editCategory,
          is_active: editIsActive,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Protokol & SOP berhasil diperbarui.');
      setEditingProtocol(null);
      await qc.invalidateQueries({ queryKey: ['clinical-protocols', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memperbarui protokol.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/clinical-protocols/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: async () => {
      toast.success('Protokol & SOP berhasil dihapus.');
      setDeletingProtocol(null);
      await qc.invalidateQueries({ queryKey: ['clinical-protocols', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus protokol.')),
  });

  function openEditDrawer(protocol: ClinicalProtocolItem) {
    setEditingProtocol(protocol);
    setEditTitle(protocol.title);
    setEditCategory(protocol.category);
    setEditIsActive(protocol.is_active);
    setEditTouched(false);
  }

  const items = protocolsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(protocolsQuery.data?.meta, items.length);
  const activeViewingProtocol = items.find((p) => p.id === viewingProtocolId) ?? null;

  return (
    <>
      <Panel
        title={`Protokol & SOP Internal Klinik (${meta.totalItems})`}
        description="Standar operasional yang disusun, direvisi, dan disetujui oleh tim dokter hewan Anda."
        actions={
          canManage ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Protokol Baru
            </Button>
          ) : undefined
        }
      >
        <div className="mb-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_210px_170px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau judul SOP…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter kategori protokol"
            value={categoryFilter}
            options={CATEGORY_FILTER_OPTIONS}
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <Select
            aria-label="Filter status aktif protokol"
            value={activeFilter}
            options={PROTOCOL_STATUS_FILTER_OPTIONS}
            onChange={(e) => setActiveFilter(e.target.value)}
          />
        </div>

        {protocolsQuery.isError ? (
          <ErrorState error={protocolsQuery.error} onRetry={() => void protocolsQuery.refetch()} />
        ) : protocolsQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-36 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada protokol tercatat"
            description={
              search || categoryFilter || activeFilter
                ? 'Tidak ada protokol yang cocok dengan filter saat ini.'
                : 'Tambahkan SOP atau panduan kerja agar tim memiliki acuan klinis yang seragam.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((p) => {
                const catMeta = PROTOCOL_CATEGORY_META[p.category] ?? {
                  label: p.category,
                  tone: 'forest' as const,
                };
                const activeVersion = p.versions.find((v) => !v.retired_at) ?? p.versions[0] ?? null;

                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          {p.code}
                        </span>
                        <span className="font-semibold text-ink">{p.title}</span>
                        <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
                        <Badge tone={p.is_active ? 'ok' : 'neutral'}>
                          {p.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-soft">
                        {p.versions.length > 0 ? (
                          <>
                            <strong>{p.versions.length} versi</strong> tersimpan
                            {activeVersion
                              ? ` · Terbaru v${activeVersion.version_number} (efektif ${activeVersion.effective_from})`
                              : ''}
                          </>
                        ) : (
                          'Belum ada versi isi SOP yang diterbitkan'
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Layers className="h-3.5 w-3.5" />}
                        onClick={() => setViewingProtocolId(p.id)}
                      >
                        Versi SOP
                      </Button>
                      {canManage && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => openEditDrawer(p)}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                            onClick={() => setDeletingProtocol(p)}
                          >
                            Hapus
                          </Button>
                        </>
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

      {/* Drawer Tambah Protokol */}
      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="md"
        title="Tambah Protokol & SOP Klinik"
        description="Catat standar operasional yang berlaku di seluruh cabang."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createSubmitting}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="protocol-create-form" loading={createSubmitting}>
              Simpan protokol
            </Button>
          </>
        }
      >
        <ProtocolCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="protocol-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      {/* Drawer Ubah Protokol */}
      <Drawer
        open={Boolean(editingProtocol)}
        onClose={() => !updateMutation.isPending && setEditingProtocol(null)}
        size="md"
        title={editingProtocol ? `Ubah SOP · ${editingProtocol.code}` : 'Ubah Protokol & SOP'}
        description="Perbarui judul, kategori, atau status aktif protokol internal."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={updateMutation.isPending}
              onClick={() => setEditingProtocol(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              loading={updateMutation.isPending}
              iconLeft={<Save className="h-4 w-4" />}
              onClick={() => {
                setEditTouched(true);
                if (editTitle.trim().length < 3) return;
                updateMutation.mutate();
              }}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field
            label="Judul Protokol"
            htmlFor="edit-proto-title"
            required
            error={
              editTouched && editTitle.trim().length < 3
                ? 'Judul protokol minimal 3 karakter.'
                : undefined
            }
          >
            <Input
              id="edit-proto-title"
              maxLength={200}
              hasError={editTouched && editTitle.trim().length < 3}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </Field>

          <Field label="Kategori Protokol" htmlFor="edit-proto-cat">
            <Select
              id="edit-proto-cat"
              value={editCategory}
              options={PROTOCOL_CATEGORY_OPTIONS}
              onChange={(e) =>
                setEditCategory(
                  e.target.value as 'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA',
                )
              }
            />
          </Field>

          <CheckboxField
            name="protocol_is_active"
            checked={editIsActive}
            onChange={(e) => setEditIsActive(e.target.checked)}
            label="Protokol aktif"
            description="Nonaktifkan protokol yang sudah tidak berlaku agar arsip versi kepatuhan tetap terjaga."
          />
        </div>
      </Drawer>

      {/* Drawer Kelola & Baca Versi SOP */}
      <ProtocolVersionsDrawer
        protocol={activeViewingProtocol}
        orgId={orgId}
        canManage={canManage}
        onClose={() => setViewingProtocolId(null)}
      />

      {/* Dialog Konfirmasi Hapus Protokol */}
      <ConfirmDialog
        open={Boolean(deletingProtocol)}
        tone="danger"
        title="Hapus protokol & SOP?"
        description={
          deletingProtocol && deletingProtocol.versions.length > 0 ? (
            <>
              Protokol <strong>{deletingProtocol.title}</strong> sudah memiliki{' '}
              <strong>{deletingProtocol.versions.length} versi tersimpan</strong>. Penghapusan akan
              ditolak sistem demi arsip kepatuhan — gunakan opsi <strong>Ubah → Nonaktifkan</strong>{' '}
              jika SOP ini sudah tidak berlaku.
            </>
          ) : (
            <>
              Protokol <strong>{deletingProtocol?.title}</strong> (
              <code>{deletingProtocol?.code}</code>) akan dihapus permanen.
            </>
          )
        }
        confirmLabel="Ya, Hapus Protokol"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingProtocol(null)}
        onConfirm={() => {
          if (deletingProtocol) deleteMutation.mutate(deletingProtocol.id);
        }}
      />
    </>
  );
}
