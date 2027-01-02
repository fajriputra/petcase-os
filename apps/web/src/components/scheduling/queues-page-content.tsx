'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
  ListOrdered,
  Megaphone,
  Monitor,
  Plus,
  QrCode,
  Search,
  Timer,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ClinicQrCheckinDrawer } from '@/components/patients/clinic-qr-checkin-drawer';
import { QueueTicketCard } from '@/components/scheduling/queue-ticket-card';
import { QueueTicketCreateForm } from '@/components/scheduling/queue-ticket-create-form';
import {
  QUEUE_SERVICE_OPTIONS,
  QUEUE_STATUS_LABELS,
} from '@/components/scheduling/scheduling.constants';
import type { QueueTicketItem } from '@/components/scheduling/scheduling.types';
import { getLocalIsoDate } from '@/components/scheduling/scheduling.utils';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';

type KpiFilter = '' | 'WAITING' | 'ACTIVE' | 'COMPLETED' | 'CALLED' | 'IN_SERVICE' | 'SKIPPED' | 'CANCELLED';

export function QueuesPageContent({
  orgId,
  orgSlug,
  branchId,
  branchCode,
  timeZone = 'Asia/Jakarta',
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchCode?: string;
  timeZone?: string;
  can: (p: string) => boolean;
}) {
  const queryClient = useQueryClient();
  const todayWib = getLocalIsoDate(new Date(), timeZone);
  const [queueDate, setQueueDate] = useState(() => getLocalIsoDate(new Date(), timeZone));
  const [serviceType, setServiceType] = useState('');
  const [statusFilter, setStatusFilter] = useState<KpiFilter>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [qrCheckinOpen, setQrCheckinOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const canManage = can('scheduling.appointment.manage');
  const canScanQr = canManage || can('patient.manage') || can('customer.manage');

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const filterKey = `${queueDate}|${serviceType}|${statusFilter}|${debouncedSearch.trim()}`;
  const pagination = useServerPagination(20, filterKey);

  // Overview query untuk KPI akurat, tombol "Panggil Berikutnya", & Mode Layar TV
  const overviewQuery = useQuery({
    queryKey: ['queues', orgId, branchId, 'overview', queueDate, serviceType],
    enabled: Boolean(branchId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        queue_date: queueDate,
        page: '1',
        page_size: '100',
      });
      if (serviceType) qs.set('service_type', serviceType);
      const res = await apiRequest<{ items: QueueTicketItem[] }>(`/queues?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items ?? [], total: res.meta?.total ?? res.data.items?.length ?? 0 };
    },
  });

  // Main paginated query (mengirimkan filter q, status tunggal, page & page_size ke server)
  const serverStatusParam = statusFilter === 'ACTIVE' ? '' : statusFilter;
  const listQuery = useQuery({
    queryKey: [
      'queues',
      orgId,
      branchId,
      'list',
      queueDate,
      serviceType,
      serverStatusParam,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        queue_date: queueDate,
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (serviceType) qs.set('service_type', serviceType);
      if (serverStatusParam) qs.set('status', serverStatusParam);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<{ items: QueueTicketItem[] }>(`/queues?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items ?? [], pagination: res.meta };
    },
  });

  const overviewItems = useMemo(() => overviewQuery.data?.items ?? [], [overviewQuery.data?.items]);

  // Urutkan antrean WAITING berdasarkan prioritas tertinggi lalu waktu masuk terlama
  const waitingQueueSorted = useMemo(
    () =>
      overviewItems
        .filter((t) => t.status === 'WAITING')
        .sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }),
    [overviewItems],
  );

  const nextToCall = waitingQueueSorted[0] ?? null;

  const activeOverviewTickets = useMemo(
    () =>
      overviewItems
        .filter((t) => t.status === 'CALLED' || t.status === 'IN_SERVICE')
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'CALLED' ? -1 : 1;
          const aTime = new Date(a.called_at ?? a.created_at).getTime();
          const bTime = new Date(b.called_at ?? b.created_at).getTime();
          return bTime - aTime;
        }),
    [overviewItems],
  );

  const kpi = useMemo(() => {
    const waitingCount = overviewItems.filter(
      (t) => t.status === 'WAITING' || t.status === 'SKIPPED',
    ).length;
    const activeCount = activeOverviewTickets.length;
    const completedCount = overviewItems.filter((t) => t.status === 'COMPLETED').length;
    const waitingOnly = overviewItems.filter((t) => t.status === 'WAITING');
    const avgWaitMinutes =
      waitingOnly.length > 0
        ? Math.round(
            waitingOnly.reduce(
              (acc, t) => acc + Math.max(0, (nowMs - new Date(t.created_at).getTime()) / 60_000),
              0,
            ) / waitingOnly.length,
          )
        : 0;
    const criticalCount = waitingOnly.filter((t) => t.priority >= 9).length;
    return {
      waitingCount,
      activeCount,
      completedCount,
      totalCount: overviewQuery.data?.total ?? overviewItems.length,
      avgWaitMinutes,
      criticalCount,
    };
  }, [overviewItems, overviewQuery.data?.total, activeOverviewTickets.length, nowMs]);

  const callNextMutation = useMutation({
    mutationFn: (ticket: QueueTicketItem) =>
      apiRequest<QueueTicketItem>(`/queues/${ticket.id}/call`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (_res, ticket) => {
      toast.success(`Memanggil antrean ${ticket.ticket_number} (${ticket.pet_name}).`);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memanggil antrean berikutnya.')),
  });

  const rawListItems = listQuery.data?.items ?? [];
  const displayedItems = useMemo(() => {
    if (statusFilter === 'ACTIVE') {
      const needle = debouncedSearch.trim().toLowerCase();
      if (!needle) return activeOverviewTickets;
      return activeOverviewTickets.filter(
        (t) =>
          t.ticket_number.toLowerCase().includes(needle) ||
          t.pet_name.toLowerCase().includes(needle) ||
          (t.owner_name ?? '').toLowerCase().includes(needle),
      );
    }
    return rawListItems;
  }, [rawListItems, statusFilter, activeOverviewTickets, debouncedSearch]);

  const waitingCol = displayedItems.filter((t) => t.status === 'WAITING' || t.status === 'SKIPPED');
  const activeCol = displayedItems.filter((t) => t.status === 'CALLED' || t.status === 'IN_SERVICE');
  const finishedCol = displayedItems.filter(
    (t) => t.status === 'COMPLETED' || t.status === 'CANCELLED',
  );

  const meta =
    statusFilter === 'ACTIVE'
      ? {
          currentPage: 1,
          totalPages: 1,
          totalItems: displayedItems.length,
          pageSize: pagination.pageSize,
        }
      : pagination.resolveMeta(listQuery.data?.pagination, rawListItems.length);
  const isBoardMode = statusFilter === '';

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards (Klik-Filter) */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'WAITING' ? '' : 'WAITING'))}
          className={cn(
            'flex items-center justify-between rounded-xl border p-4 text-left transition-all',
            statusFilter === 'WAITING'
              ? 'border-warn-500 bg-warn-50/60 ring-2 ring-warn-500/20'
              : 'border-line bg-white hover:border-line-strong',
          )}
        >
          <div>
            <p className="text-xs font-medium text-ink-soft">Menunggu</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              {kpi.waitingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-mute">
              {kpi.criticalCount > 0 ? `${kpi.criticalCount} kasus darurat` : 'Klik untuk fokus'}
            </p>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-warn-50 text-warn-600">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'ACTIVE' ? '' : 'ACTIVE'))}
          className={cn(
            'flex items-center justify-between rounded-xl border p-4 text-left transition-all',
            statusFilter === 'ACTIVE'
              ? 'border-forest-600 bg-forest-50/70 ring-2 ring-forest-600/20'
              : 'border-line bg-white hover:border-line-strong',
          )}
        >
          <div>
            <p className="text-xs font-medium text-ink-soft">Dipanggil / Dilayani</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-forest-800">
              {kpi.activeCount}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-mute">Aktif di ruang layanan</p>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'COMPLETED' ? '' : 'COMPLETED'))}
          className={cn(
            'flex items-center justify-between rounded-xl border p-4 text-left transition-all',
            statusFilter === 'COMPLETED'
              ? 'border-ok-600 bg-ok-50/70 ring-2 ring-ok-600/20'
              : 'border-line bg-white hover:border-line-strong',
          )}
        >
          <div>
            <p className="text-xs font-medium text-ink-soft">Selesai</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              {kpi.completedCount}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-mute">
              dari {kpi.totalCount} tiket hari ini
            </p>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ok-50 text-ok-600">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('')}
          className={cn(
            'flex items-center justify-between rounded-xl border p-4 text-left transition-all',
            statusFilter === ''
              ? 'border-forest-600/40 bg-paper ring-1 ring-forest-600/15'
              : 'border-line bg-white hover:border-line-strong',
          )}
        >
          <div>
            <p className="text-xs font-medium text-ink-soft">Rata-rata Tunggu</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              {kpi.avgWaitMinutes > 0 ? `${kpi.avgWaitMinutes} mnt` : 'Lancar'}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-mute">
              {statusFilter ? 'Klik untuk tampilkan semua' : 'Semua status ditampilkan'}
            </p>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-paper-deep text-ink-soft">
            <Timer className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Primary Action & Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-line bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {canManage && branchId && (
              <Button
                type="button"
                disabled={!nextToCall || callNextMutation.isPending}
                loading={callNextMutation.isPending}
                onClick={() => {
                  if (nextToCall) callNextMutation.mutate(nextToCall);
                }}
              >
                <Megaphone className="h-4 w-4" aria-hidden="true" />
                {nextToCall
                  ? `Panggil Berikutnya (${nextToCall.ticket_number})`
                  : 'Panggil Berikutnya'}
              </Button>
            )}
            <a
              href={`/org/${encodeURIComponent(orgSlug)}/queues/tv${(() => {
                const qs = new URLSearchParams();
                if (branchCode) qs.set('branch', branchCode);
                if (serviceType) qs.set('service', serviceType);
                if (queueDate) qs.set('date', queueDate);
                const q = qs.toString();
                return q ? `?${q}` : '';
              })()}`}
              target="pawsnora-queue-tv"
              rel="noopener noreferrer"
              className="touch-press inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink shadow-xs transition-colors hover:bg-paper-deep"
            >
              <Monitor className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <span>Buka Layar TV (Monitor 2)</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </a>
          </div>

          {(canManage || canScanQr) && branchId && (
            <div className="flex flex-wrap items-center gap-2">
              {canScanQr && (
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<QrCode className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setQrCheckinOpen(true)}
                >
                  Pindai QR Pawrent
                </Button>
              )}
              {canManage && (
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setCreateOpen(true)}
                >
                  Tiket Walk-In
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-2.5 border-t border-line/70 pt-3 sm:grid-cols-2 xl:grid-cols-[1fr_180px_180px_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. tiket, nama hewan, atau pemilik…"
              className="pl-9"
              aria-label="Cari antrean"
            />
          </div>

          <Select
            placeholder="Semua layanan"
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            aria-label="Filter jenis layanan antrean"
          >
            <option value="">Semua layanan</option>
            {QUEUE_SERVICE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>

          <Select
            placeholder="Semua status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as KpiFilter)}
            aria-label="Filter status antrean"
          >
            <option value="">Semua status</option>
            <option value="ACTIVE">Dipanggil &amp; Dilayani</option>
            {Object.entries(QUEUE_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={queueDate}
              onChange={(e) => setQueueDate(e.target.value)}
              className="w-full sm:w-40"
              aria-label="Tanggal antrean"
            />
            {queueDate !== todayWib && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setQueueDate(todayWib)}
              >
                Hari Ini
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Queue Board / Filtered List */}
      {listQuery.isLoading && displayedItems.length === 0 ? (
        <p className="text-sm text-ink-soft">Memuat papan antrean cabang…</p>
      ) : displayedItems.length === 0 ? (
        <EmptyState
          framed
          icon={<ListOrdered className="h-5 w-5" aria-hidden="true" />}
          title={
            debouncedSearch.trim() || statusFilter || serviceType
              ? 'Tidak ada tiket antrean yang cocok'
              : 'Belum ada antrean pada tanggal ini'
          }
          description={
            debouncedSearch.trim() || statusFilter || serviceType
              ? 'Coba ubah filter layanan, status, atau kata kunci pencarian.'
              : 'Terbitkan tiket walk-in baru atau lakukan check-in dari halaman Janji Temu.'
          }
          action={
            debouncedSearch.trim() || statusFilter || serviceType ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setServiceType('');
                  setStatusFilter('');
                }}
              >
                Reset filter
              </Button>
            ) : canManage && branchId ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCreateOpen(true)}
              >
                Tiket Walk-In
              </Button>
            ) : undefined
          }
        />
      ) : isBoardMode ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <section className="space-y-3 rounded-xl border border-line/80 bg-paper/40 p-3.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                Menunggu &amp; Dilewati
              </h3>
              <span className="rounded-full bg-warn-50 px-2.5 py-0.5 font-mono text-xs font-bold text-warn-600">
                {waitingCol.length}
              </span>
            </div>
            {waitingCol.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong/80 bg-paper-deep/55 px-4 py-6 text-center text-xs text-ink-mute">
                Tidak ada pasien menunggu pada halaman ini.
              </p>
            ) : (
              waitingCol.map((t) => (
                <QueueTicketCard
                  key={t.id}
                  orgId={orgId}
                  orgSlug={orgSlug}
                  branchId={branchId}
                  ticket={t}
                  canManage={canManage}
                  nowMs={nowMs}
                />
              ))
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-forest-200/80 bg-forest-50/30 p-3.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-forest-800">
                Dipanggil / Dilayani
              </h3>
              <span className="rounded-full bg-forest-100 px-2.5 py-0.5 font-mono text-xs font-bold text-forest-800">
                {activeCol.length}
              </span>
            </div>
            {activeCol.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong/80 bg-paper-deep/55 px-4 py-6 text-center text-xs text-ink-mute">
                Belum ada tiket yang sedang dipanggil atau dilayani.
              </p>
            ) : (
              activeCol.map((t) => (
                <QueueTicketCard
                  key={t.id}
                  orgId={orgId}
                  orgSlug={orgSlug}
                  branchId={branchId}
                  ticket={t}
                  canManage={canManage}
                  nowMs={nowMs}
                />
              ))
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-line/80 bg-paper/40 p-3.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-mute">
                Selesai / Dibatalkan
              </h3>
              <span className="rounded-full bg-paper-deep px-2.5 py-0.5 font-mono text-xs font-bold text-ink-soft">
                {finishedCol.length}
              </span>
            </div>
            {finishedCol.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong/80 bg-paper-deep/55 px-4 py-6 text-center text-xs text-ink-mute">
                Belum ada tiket selesai pada halaman ini.
              </p>
            ) : (
              finishedCol.map((t) => (
                <QueueTicketCard
                  key={t.id}
                  orgId={orgId}
                  orgSlug={orgSlug}
                  branchId={branchId}
                  ticket={t}
                  canManage={canManage}
                  nowMs={nowMs}
                />
              ))
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {displayedItems.map((t) => (
            <QueueTicketCard
              key={t.id}
              orgId={orgId}
              orgSlug={orgSlug}
              branchId={branchId}
              ticket={t}
              canManage={canManage}
              nowMs={nowMs}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta.totalItems > 0 && (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <TablePagination
            {...meta}
            pageSizeOptions={[12, 20, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}

      <ClinicQrCheckinDrawer
        open={qrCheckinOpen}
        onClose={() => setQrCheckinOpen(false)}
        orgId={orgId}
        branchId={branchId}
        defaultCreateQueue
      />

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="md"
        title="Buat Tiket Antrean Walk-In"
        description="Nomor antrean dibuat berurutan otomatis berdasarkan layanan aktif dan tingkat triase cabang."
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
            <Button
              type="submit"
              form="queue-ticket-create-form"
              loading={createSubmitting}
              disabled={!branchId}
            >
              Terbitkan tiket
            </Button>
          </>
        }
      >
        <QueueTicketCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          embedded
          formId="queue-ticket-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>
    </div>
  );
}
