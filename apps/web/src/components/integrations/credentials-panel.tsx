'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plug, Plus, RefreshCw, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { CredentialCreateForm } from './credential-create-form';
import { CredentialEditDrawer } from './credential-edit-drawer';
import type { IntegrationCredentialItem } from './integrations.types';

export function CredentialsPanel({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [editing, setEditing] = useState<IntegrationCredentialItem | null>(null);
  const [pendingToggle, setPendingToggle] = useState<IntegrationCredentialItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IntegrationCredentialItem | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const listQuery = useQuery({
    queryKey: [
      'integration-credentials',
      orgId,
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
      const res = await apiRequest<IntegrationCredentialItem[]>(
        `/integrations/credentials?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<IntegrationCredentialItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const toggleMut = useMutation({
    mutationFn: (cred: IntegrationCredentialItem) =>
      apiRequest(`/integrations/credentials/${cred.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !cred.is_active },
      }),
    onSuccess: async (_res, cred) => {
      setPendingToggle(null);
      toast.success(
        cred.is_active ? 'Kunci integrasi dinonaktifkan.' : 'Kunci integrasi diaktifkan kembali.',
      );
      await qc.invalidateQueries({ queryKey: ['integration-credentials', orgId] });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status kunci integrasi.'));
    },
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/integrations/credentials/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      });
    },
    onSuccess: async () => {
      toast.success('Kunci integrasi berhasil dihapus.');
      setPendingDelete(null);
      await qc.invalidateQueries({ queryKey: ['integration-credentials', orgId] });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus kunci integrasi.'));
    },
  });

  const items = listQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(listQuery.data?.meta, items.length);

  return (
    <Panel
      title={`Brankas Kunci Integrasi (${meta.totalItems})`}
      description="Seluruh rahasia API pembayaran, WhatsApp Cloud, email SMTP, dan kurir dienkripsi AES-256-GCM dan tidak pernah ditampilkan ulang."
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari label atau penyedia…"
              className="h-9 pl-9"
            />
          </div>
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            Kunci Integrasi
          </Button>
        </div>
      }
    >
      {listQuery.isError ? (
        <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
      ) : listQuery.isLoading && items.length === 0 ? (
        <Skeleton className="h-36 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Plug className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada kunci integrasi"
          description="Simpan kunci akses pembayaran, WhatsApp Cloud, SMTP, atau Biteship untuk menghubungkan fitur otomatis."
          action={
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Simpan Kunci Pertama
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {items.map((cred) => (
              <div
                key={cred.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-3.5 transition-colors hover:border-line-strong"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{cred.label}</span>
                      <Badge tone="forest">{formatEnumLabel(cred.provider)}</Badge>
                      <Badge tone="neutral">{cred.key_version}</Badge>
                      <Badge tone={cred.is_active ? 'ok' : 'neutral'}>
                        {cred.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                      <span className="inline-flex items-center gap-1 text-ok-600">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Terenkripsi AES-256-GCM
                      </span>
                      <span>
                        Dibuat {new Date(cred.created_at).toLocaleDateString('id-ID')}
                      </span>
                      {cred.rotated_at && (
                        <span className="inline-flex items-center gap-1 text-forest-700">
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          Dirotasi {formatDateTime(cred.rotated_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => setEditing(cred)}
                  >
                    Ubah / Rotasi
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={toggleMut.isPending}
                    onClick={() => {
                      if (cred.is_active) {
                        setPendingToggle(cred);
                      } else {
                        toggleMut.mutate(cred);
                      }
                    }}
                  >
                    {cred.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                    aria-label="Hapus kunci"
                    disabled={delMut.isPending}
                    iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => setPendingDelete(cred)}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            ))}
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

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="md"
        title="Simpan Kunci Integrasi"
        description="Kunci akses layanan pihak ketiga disimpan terenkripsi dan tidak pernah ditampilkan ulang."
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
            <Button type="submit" form="credential-create-form" loading={createSubmitting}>
              Simpan kunci
            </Button>
          </>
        }
      >
        <CredentialCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="credential-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <CredentialEditDrawer
        orgId={orgId}
        orgSlug={orgSlug}
        credential={editing}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMut.mutate(pendingToggle)}
        loading={toggleMut.isPending}
        tone="danger"
        title="Nonaktifkan kunci integrasi ini?"
        description={`Kunci "${pendingToggle?.label ?? ''}" akan dinonaktifkan sementara sehingga integrasi yang merujuk kunci ini berhenti menggunakan token tersebut hingga diaktifkan kembali.`}
        confirmLabel="Ya, nonaktifkan"
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) delMut.mutate(pendingDelete.id);
        }}
        loading={delMut.isPending}
        tone="danger"
        title="Hapus kunci integrasi?"
        description={
          pendingDelete
            ? `Kunci "${pendingDelete.label}" (${formatEnumLabel(pendingDelete.provider)}) akan dihapus permanen. Jika masih digunakan kanal WhatsApp, penghapusan akan ditolak.`
            : null
        }
        confirmLabel="Ya, hapus kunci"
      />
    </Panel>
  );
}
