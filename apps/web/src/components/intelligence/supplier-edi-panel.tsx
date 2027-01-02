'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Code2,
  FileOutput,
  Info,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { EdiExportPoDrawer } from './edi-export-po-drawer';
import { EdiIngestDrawer } from './edi-ingest-drawer';
import { EdiPayloadDrawer } from './edi-payload-drawer';
import {
  EDI_DIRECTION_OPTIONS,
  EDI_MESSAGE_TYPE_OPTIONS,
  EDI_STATUS_FILTER_OPTIONS,
} from './intelligence.constants';
import type { SupplierEdiItem } from './intelligence.types';

export function SupplierEdiPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [exportPoOpen, setExportPoOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<SupplierEdiItem | null>(null);
  const [viewingPayload, setViewingPayload] = useState<SupplierEdiItem | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<SupplierEdiItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${directionFilter}|${typeFilter}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const ediQuery = useQuery({
    queryKey: [
      'intelligence',
      orgId,
      branchId,
      'edi',
      debouncedSearch.trim(),
      directionFilter,
      typeFilter,
      statusFilter,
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
      if (directionFilter) qs.set('direction', directionFilter);
      if (typeFilter) qs.set('message_type', typeFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<SupplierEdiItem[]>(
        `/intelligence/edi/messages?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return { items: extractList<SupplierEdiItem>(res.data), meta: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/intelligence/edi/messages/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Dokumen EDI masuk berhasil dihapus.');
      setDeletingMessage(null);
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'edi'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus dokumen EDI.')),
  });

  const items = ediQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(ediQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Pertukaran Dokumen Elektronik Pemasok (${meta.totalItems})`}
        description="Ekspor PO terstruktur ke pemasok (PO Keluar) atau catat pengiriman (ASN) dan faktur masuk."
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<FileOutput className="h-3.5 w-3.5" />}
                onClick={() => setExportPoOpen(true)}
              >
                Ekspor PO ke EDI
              </Button>
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setEditingMessage(null);
                  setIngestOpen(true);
                }}
              >
                Catat EDI Masuk
              </Button>
            </div>
          ) : undefined
        }
      >
        {/* Panduan ringkas bahasa sederhana */}
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-forest-200/80 bg-forest-50/50 px-3.5 py-2.5 text-xs text-forest-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>Cara pakai EDI Pemasok:</strong> Gunakan <strong>Ekspor PO ke EDI</strong>{' '}
            untuk menghasilkan file JSON pesanan resmi dari PO yang telah disetujui, lalu unduh dan
            kirim ke sistem pemasok. Saat pemasok mengirim pemberitahuan kirim (ASN) atau faktur,
            catat lewat <strong>Catat EDI Masuk</strong> agar riwayat pengadaan cabang terdokumentasi.
          </p>
        </div>

        {/* Baris filter */}
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_170px_185px_185px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor dokumen, PO, pemasok…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter arah dokumen EDI"
            value={directionFilter}
            options={EDI_DIRECTION_OPTIONS}
            onChange={(e) => setDirectionFilter(e.target.value)}
          />
          <Select
            aria-label="Filter jenis dokumen EDI"
            value={typeFilter}
            options={EDI_MESSAGE_TYPE_OPTIONS}
            onChange={(e) => setTypeFilter(e.target.value)}
          />
          <Select
            aria-label="Filter status dokumen EDI"
            value={statusFilter}
            options={EDI_STATUS_FILTER_OPTIONS}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </div>

        {ediQuery.isError ? (
          <ErrorState error={ediQuery.error} onRetry={() => void ediQuery.refetch()} />
        ) : ediQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada pesan EDI pemasok"
            description={
              search || directionFilter || typeFilter || statusFilter
                ? 'Tidak ada dokumen EDI yang cocok dengan filter saat ini.'
                : 'Ekspor PO ke format EDI atau catat Advance Ship Notice (ASN) & faktur pemasok di sini.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((m) => {
                const isInbound = m.direction === 'INBOUND';
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5 transition-colors hover:border-line-strong"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink">
                          {isInbound ? (
                            <ArrowDownLeft
                              className="h-3.5 w-3.5 text-ok-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="h-3.5 w-3.5 text-forest-700"
                              aria-hidden="true"
                            />
                          )}
                          {m.document_number}
                        </span>
                        <Badge tone={isInbound ? 'ok' : 'forest'}>
                          {formatEnumLabel(m.direction)}
                        </Badge>
                        <Badge tone="neutral">{formatEnumLabel(m.message_type)}</Badge>
                        <Badge tone={m.status === 'DISCREPANCY' ? 'warn' : 'neutral'}>
                          {formatEnumLabel(m.status)}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-soft">
                        {m.supplier_name ?? 'Pemasok'}
                        {m.po_number ? ` · PO ${m.po_number}` : ''} · {formatDateTime(m.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Code2 className="h-3.5 w-3.5" />}
                        onClick={() => setViewingPayload(m)}
                      >
                        Lihat JSON
                      </Button>
                      {canManage && isInbound && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Ubah dokumen ${m.document_number}`}
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditingMessage(m);
                              setIngestOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus dokumen ${m.document_number}`}
                            iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                            onClick={() => setDeletingMessage(m)}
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

      <EdiExportPoDrawer
        open={exportPoOpen}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setExportPoOpen(false)}
      />

      <EdiIngestDrawer
        open={ingestOpen}
        editing={editingMessage}
        orgId={orgId}
        branchId={branchId}
        onClose={() => {
          setIngestOpen(false);
          setEditingMessage(null);
        }}
      />

      <EdiPayloadDrawer message={viewingPayload} onClose={() => setViewingPayload(null)} />

      <ConfirmDialog
        open={Boolean(deletingMessage)}
        tone="danger"
        title="Hapus catatan EDI masuk?"
        description={
          <>
            Dokumen EDI <strong>{deletingMessage?.document_number}</strong> dari pemasok{' '}
            <strong>{deletingMessage?.supplier_name ?? '—'}</strong> akan dihapus permanen dari
            arsip cabang.
          </>
        }
        confirmLabel="Ya, Hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingMessage(null)}
        onConfirm={() => {
          if (deletingMessage) deleteMutation.mutate(deletingMessage.id);
        }}
      />
    </>
  );
}
