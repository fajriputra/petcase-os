'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plug, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { IntegrationCredentialItem } from './integrations.types';

export function CredentialsPanel({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const qc = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<IntegrationCredentialItem | null>(null);

  const listQuery = useQuery({
    queryKey: ['integration-credentials', orgId],
    queryFn: async () =>
      (
        await apiRequest<IntegrationCredentialItem[]>('/integrations/credentials', {
          organizationId: orgId,
        })
      ).data,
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
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus kunci integrasi.')),
  });

  return (
    <Panel
      title="Brankas Kunci Integrasi"
      description="Kelola kunci akses pembayaran, email, dan layanan pihak ketiga secara terlindungi."
      actions={
        <Link
          href={`/org/${orgSlug}/settings/integrations/credentials/new`}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Tambah Kunci
        </Link>
      }
    >
      {!listQuery.isLoading && (listQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<Plug className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada kunci integrasi"
          description="Simpan kunci akses pembayaran atau layanan eksternal untuk menghubungkan fitur otomatis."
        />
      ) : (
        <div className="space-y-2.5">
          {(listQuery.data ?? []).map((cred) => (
            <div
              key={cred.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{cred.label}</span>
                    <Badge tone="forest">{formatEnumLabel(cred.provider)}</Badge>
                    <Badge tone="ok">Tersimpan Aman</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Ditambahkan {new Date(cred.created_at).toLocaleDateString('id-ID')}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Hapus kunci"
                disabled={delMut.isPending}
                onClick={() => setPendingDelete(cred)}
              >
                <Trash2 className="h-4 w-4 text-danger-600" />
              </Button>
            </div>
          ))}
        </div>
      )}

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
            ? `Kunci "${pendingDelete.label}" (${formatEnumLabel(pendingDelete.provider)}) akan dihapus permanen. Layanan terkait tidak lagi terhubung hingga kunci baru ditambahkan.`
            : null
        }
        confirmLabel="Ya, hapus kunci"
      />
    </Panel>
  );
}
