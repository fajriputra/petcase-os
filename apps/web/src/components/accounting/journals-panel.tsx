'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
import { formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  JOURNAL_SOURCE_FILTER_OPTIONS,
  JOURNAL_STATUS_FILTER_OPTIONS,
} from './accounting.constants';
import type { AutoPostInvoicesResult, GlJournalItem } from './accounting.types';
import {
  formatJournalSourceLabel,
  formatJournalStatusLabel,
  formatShortDateId,
} from './accounting.utils';
import { JournalDetailDrawer } from './journal-detail-drawer';
import { JournalFormDrawer } from './journal-form-drawer';
import { JournalGuideBanner } from './journal-guide-banner';

interface JournalsPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

type JournalConfirmAction =
  | { kind: 'post'; journal: GlJournalItem }
  | { kind: 'reverse'; journal: GlJournalItem }
  | { kind: 'delete'; journal: GlJournalItem }
  | null;

export function JournalsPanel({ orgId, branchId, canManage }: JournalsPanelProps) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);

  const filterKey = `${debouncedSearch.trim()}|${statusFilter}|${sourceFilter}|${fromDate}|${toDate}`;
  const pagination = useServerPagination(10, filterKey);

  const [formOpen, setFormOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<GlJournalItem | null>(null);
  const [detailJournal, setDetailJournal] = useState<GlJournalItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<JournalConfirmAction>(null);

  const journalsQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'journals',
      debouncedSearch.trim(),
      statusFilter,
      sourceFilter,
      fromDate,
      toDate,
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
      if (statusFilter) qs.set('status', statusFilter);
      if (sourceFilter) qs.set('source_type', sourceFilter);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiRequest<unknown>(`/accounting/journals?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<GlJournalItem>(res.data), meta: res.meta };
    },
  });

  const autoPostMutation = useMutation({
    mutationFn: () =>
      apiRequest<AutoPostInvoicesResult>('/accounting/journals/auto-post-invoices', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (res) => {
      const d = res.data;
      const skipped = d.skipped_closed_period_count ?? 0;
      if (d.total_journals_created === 0) {
        if (skipped > 0) {
          toast.info(
            `Tidak ada jurnal baru diposting (${skipped} transaksi dilewati karena periode akuntansi sudah ditutup).`,
          );
        } else {
          toast.info('Semua faktur penjualan dan beban operasional sudah terposting ke buku besar.');
        }
      } else {
        const skippedNote =
          skipped > 0 ? ` (${skipped} dilewati karena periode tertutup)` : '';
        toast.success(
          `Auto-Post selesai: ${d.posted_invoices_count} faktur dan ${d.posted_expenses_count} biaya berhasil diposting${skippedNote}.`,
        );
      }
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal melakukan auto-post faktur & biaya.')),
  });

  const postMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<GlJournalItem>(`/accounting/journals/${id}/post`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: (res) => {
      toast.success(`Jurnal ${res.data.entry_number} berhasil diposting ke Buku Besar.`);
      setConfirmAction(null);
      if (detailJournal?.id === res.data.id) setDetailJournal(res.data);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memposting jurnal.')),
  });

  const reverseMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<GlJournalItem>(`/accounting/journals/${id}/reverse`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: (res) => {
      toast.success(`Jurnal pembalik ${res.data.entry_number} berhasil diterbitkan.`);
      setConfirmAction(null);
      setDetailJournal(null);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal membalik jurnal.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean; id: string }>(`/accounting/journals/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: (_, id) => {
      toast.success('Draf jurnal berhasil dihapus.');
      setConfirmAction(null);
      if (detailJournal?.id === id) setDetailJournal(null);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus draf jurnal.')),
  });

  const journalItems = journalsQuery.data?.items ?? [];
  const journalMeta = pagination.resolveMeta(journalsQuery.data?.meta, journalItems.length);
  const hasFilters = Boolean(search.trim() || statusFilter || sourceFilter || fromDate || toDate);

  function resetFilters() {
    setSearch('');
    setStatusFilter('');
    setSourceFilter('');
    setFromDate('');
    setToDate('');
  }

  function openCreateDrawer() {
    setEditingJournal(null);
    setFormOpen(true);
  }

  function openEditDrawer(j: GlJournalItem) {
    setDetailJournal(null);
    setEditingJournal(j);
    setFormOpen(true);
  }

  const isConfirmPending =
    postMutation.isPending || reverseMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-4">
      <JournalGuideBanner />

      <Panel
        title={`Jurnal Umum Double-Entry (${journalMeta.totalItems})`}
        description="Daftar entri buku besar dengan rincian baris Debit & Kredit yang selalu seimbang."
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={autoPostMutation.isPending}
                iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => autoPostMutation.mutate()}
              >
                Auto-Post Faktur &amp; Biaya
              </Button>
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={openCreateDrawer}
              >
                Catat Jurnal Umum
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. jurnal atau deskripsi…"
              className="h-9 pl-9"
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              value={statusFilter}
              options={JOURNAL_STATUS_FILTER_OPTIONS}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status jurnal"
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              value={sourceFilter}
              options={JOURNAL_SOURCE_FILTER_OPTIONS}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter sumber jurnal"
            />
          </div>
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Tanggal mulai"
              title="Dari tanggal"
              className="h-9"
            />
            <span className="text-xs text-ink-mute">s/d</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Tanggal akhir"
              title="Sampai tanggal"
              className="h-9"
            />
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={resetFilters}
                title="Reset semua filter"
                iconLeft={<X className="h-3.5 w-3.5" />}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {journalsQuery.isLoading && journalItems.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : journalItems.length === 0 ? (
          <EmptyState
            compact
            icon={<FileText className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters ? 'Tidak ada jurnal yang sesuai filter' : 'Belum ada jurnal umum'}
            description={
              hasFilters
                ? 'Coba ubah rentang tanggal, status, atau kata kunci pencarian.'
                : 'Buat jurnal manual baru atau gunakan Auto-Post untuk menarik jurnal otomatis dari faktur & biaya.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th className="px-4 py-3">No. Jurnal &amp; Tanggal</th>
                    <th className="px-4 py-3">Deskripsi &amp; Sumber</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total Nominal</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {journalItems.map((j) => {
                    const isDraft = j.status === 'DRAFT';
                    const isPosted = j.status === 'POSTED';
                    const isReversal = j.source_type === 'REVERSAL';
                    return (
                      <tr
                        key={j.id}
                        className="cursor-pointer transition-colors hover:bg-paper/45"
                        onClick={() => setDetailJournal(j)}
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-mono font-semibold text-ink">{j.entry_number}</p>
                          <p className="text-xs text-ink-mute">{formatShortDateId(j.entry_date)}</p>
                        </td>
                        <td className="max-w-md px-4 py-3">
                          <p className="line-clamp-2 font-medium text-ink">{j.description}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-mute">
                            <Badge tone={isReversal ? 'ochre' : 'neutral'}>
                              {formatJournalSourceLabel(j.source_type)}
                            </Badge>
                            <span>{j.lines.length} baris akun</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge
                            tone={
                              j.status === 'POSTED'
                                ? 'ok'
                                : j.status === 'REVERSED'
                                  ? 'danger'
                                  : 'warn'
                            }
                          >
                            {formatJournalStatusLabel(j.status)}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-forest-800">
                          {formatIdr(j.total_debit)}
                        </td>
                        <td
                          className="whitespace-nowrap px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              iconLeft={<Eye className="h-3.5 w-3.5" />}
                              onClick={() => setDetailJournal(j)}
                            >
                              Detail
                            </Button>

                            {canManage && isDraft && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  iconLeft={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => openEditDrawer(j)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => setConfirmAction({ kind: 'post', journal: j })}
                                >
                                  Posting
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                  iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                                  onClick={() => setConfirmAction({ kind: 'delete', journal: j })}
                                >
                                  Hapus
                                </Button>
                              </>
                            )}

                            {canManage && isPosted && !isReversal && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                                onClick={() => setConfirmAction({ kind: 'reverse', journal: j })}
                              >
                                Balik Jurnal
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...journalMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <JournalFormDrawer
        open={formOpen}
        orgId={orgId}
        branchId={branchId}
        journal={editingJournal}
        onClose={() => setFormOpen(false)}
      />

      <JournalDetailDrawer
        open={Boolean(detailJournal)}
        journal={detailJournal}
        canManage={canManage}
        onClose={() => setDetailJournal(null)}
        onEdit={(j) => openEditDrawer(j)}
        onPost={(j) => setConfirmAction({ kind: 'post', journal: j })}
        onReverse={(j) => setConfirmAction({ kind: 'reverse', journal: j })}
        onDelete={(j) => setConfirmAction({ kind: 'delete', journal: j })}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        tone={confirmAction?.kind === 'delete' ? 'danger' : 'primary'}
        title={
          confirmAction?.kind === 'post'
            ? 'Posting Jurnal ke Buku Besar?'
            : confirmAction?.kind === 'reverse'
              ? 'Terbitkan Jurnal Pembalik?'
              : 'Hapus Draf Jurnal?'
        }
        description={
          confirmAction?.kind === 'post'
            ? `Jurnal ${confirmAction.journal.entry_number} (${formatIdr(confirmAction.journal.total_debit)}) akan diposting secara permanen ke Buku Besar dan langsung memengaruhi Laporan Keuangan. Setelah diposting, jurnal tidak dapat diubah atau dihapus.`
            : confirmAction?.kind === 'reverse'
              ? `Sistem akan membuat jurnal pembalik otomatis dengan sisi Debit dan Kredit tertukar untuk ${confirmAction.journal.entry_number} (${formatIdr(confirmAction.journal.total_debit)}), lalu menandai jurnal asal sebagai Dibalik.`
              : confirmAction
                ? `Draf jurnal ${confirmAction.journal.entry_number} akan dihapus secara permanen.`
                : ''
        }
        confirmLabel={
          confirmAction?.kind === 'post'
            ? 'Ya, Posting Jurnal'
            : confirmAction?.kind === 'reverse'
              ? 'Ya, Balik Jurnal'
              : 'Ya, Hapus Draf'
        }
        loading={isConfirmPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === 'post') {
            postMutation.mutate(confirmAction.journal.id);
          } else if (confirmAction.kind === 'reverse') {
            reverseMutation.mutate(confirmAction.journal.id);
          } else {
            deleteMutation.mutate(confirmAction.journal.id);
          }
        }}
      />
    </div>
  );
}
