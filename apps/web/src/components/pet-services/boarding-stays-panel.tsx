'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BedDouble,
  ClipboardList,
  History,
  LogOut,
  Receipt,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { BoardingCheckoutDrawer } from './boarding-checkout-drawer';
import { BoardingDailyLogDrawer } from './boarding-daily-log-drawer';
import { computeBoardingNights, formatBoardingDateTime } from './boarding.utils';
import type { BoardingStayItem } from './pet-services.types';

type StayTabMode = 'ACTIVE' | 'CHECKED_OUT';

export function BoardingStaysPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
  canIssueInvoice = false,
  canRecordPayment = false,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
}) {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<StayTabMode>('ACTIVE');
  const [logStayId, setLogStayId] = useState<string | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<BoardingStayItem | null>(null);
  const stayPagination = useServerPagination(10, viewMode);

  const staysQuery = useQuery({
    queryKey: [
      'boarding-stays',
      orgId,
      branchId,
      viewMode,
      stayPagination.page,
      stayPagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        status: viewMode,
        page: String(stayPagination.page),
        page_size: String(stayPagination.pageSize),
      });
      if (viewMode === 'ACTIVE') {
        qs.set('active_only', 'true');
      }
      return apiRequest<BoardingStayItem[]>(`/boarding-stays?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['boarding-stays', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['invoices'] }),
      qc.invalidateQueries({ queryKey: ['payments'] }),
      qc.invalidateQueries({ queryKey: ['cash-sessions'] }),
    ]);
  };

  const stays = staysQuery.data?.data ?? [];
  const stayMeta = stayPagination.resolveMeta(staysQuery.data?.meta, stays.length);

  return (
    <div className="space-y-6">
      <Panel
        title={
          viewMode === 'ACTIVE'
            ? `Hewan Sedang Menginap (${stayMeta.totalItems})`
            : `Riwayat Check-Out Penitipan (${stayMeta.totalItems})`
        }
        description={
          viewMode === 'ACTIVE'
            ? 'Pantau tamu yang sedang menginap, catat laporan & foto harian, serta selesaikan check-out beserta penerbitan faktur otomatis.'
            : 'Riwayat tamu penitipan yang sudah check-out beserta catatan pulang dan tautan faktur.'
        }
        actions={
          <div
            role="tablist"
            aria-label="Filter status sesi menginap"
            className="inline-flex rounded-lg border border-line-strong bg-paper p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'ACTIVE'}
              onClick={() => setViewMode('ACTIVE')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'ACTIVE'
                  ? 'bg-white text-forest-800 shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sedang Menginap</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'CHECKED_OUT'}
              onClick={() => setViewMode('CHECKED_OUT')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'CHECKED_OUT'
                  ? 'bg-white text-forest-800 shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Riwayat Check-Out</span>
            </button>
          </div>
        }
      >
        {staysQuery.isLoading && stays.length === 0 ? (
          <div className="rounded-xl border border-line bg-paper/30 p-8 text-center text-sm text-ink-mute">
            Memuat daftar sesi menginap…
          </div>
        ) : stays.length === 0 ? (
          <EmptyState
            compact
            icon={
              viewMode === 'ACTIVE' ? (
                <BedDouble className="h-5 w-5" aria-hidden="true" />
              ) : (
                <History className="h-5 w-5" aria-hidden="true" />
              )
            }
            title={
              viewMode === 'ACTIVE'
                ? 'Belum ada hewan yang sedang menginap'
                : 'Belum ada riwayat check-out'
            }
            description={
              viewMode === 'ACTIVE'
                ? 'Hewan yang sudah check-in dari daftar reservasi akan tampil di sini bersama laporan hariannya.'
                : 'Sesi menginap yang telah diselesaikan (check-out) akan tersimpan di tab ini.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {stays.map((stay) => {
                const logsCount = stay.daily_logs_count ?? stay.daily_logs?.length ?? 0;
                const nights = computeBoardingNights(
                  stay.checked_in_at,
                  stay.checked_out_at ? new Date(stay.checked_out_at) : new Date(),
                );
                const depositPaid = Number(stay.deposit_paid_amount ?? 0);
                const isActive = !stay.checked_out_at;

                return (
                  <div
                    key={stay.id}
                    className="rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">
                            {stay.pet_name ?? stay.pet_id}
                          </span>
                          {stay.customer_name && (
                            <span className="text-xs text-ink-soft">· {stay.customer_name}</span>
                          )}
                          <Badge tone={isActive ? 'forest' : 'ok'}>
                            {isActive ? 'Menginap' : 'Check-Out'}
                          </Badge>
                          {logsCount === 0 && isActive ? (
                            <Badge tone="warn">
                              <span className="inline-flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />0 laporan
                                harian
                              </span>
                            </Badge>
                          ) : (
                            <Badge tone="neutral">{logsCount} laporan harian</Badge>
                          )}
                          {depositPaid > 0 && (
                            <Badge tone="ok">
                              DP {formatMoney(String(depositPaid), stay.currency_code ?? 'IDR')}
                            </Badge>
                          )}
                          {stay.invoice_number && (
                            <Link
                              href={`/org/${orgSlug}/finance/invoices`}
                              className="inline-flex items-center gap-1 rounded-full border border-forest-200 bg-forest-50 px-2.5 py-0.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-100"
                              title="Lihat faktur di menu Keuangan"
                            >
                              <Receipt className="h-3 w-3" aria-hidden="true" />
                              <span>{stay.invoice_number}</span>
                            </Link>
                          )}
                        </div>

                        <p className="text-xs text-ink-soft">
                          <span className="font-medium text-ink">
                            {stay.zone_name ? `${stay.zone_name} — ` : ''}
                            {stay.room_name ?? 'Kamar'}
                          </span>{' '}
                          <span className="font-mono text-[11px] text-ink-mute">
                            ({stay.room_code})
                          </span>
                          {stay.daily_rate && (
                            <>
                              {' '}
                              · {formatMoney(stay.daily_rate, stay.currency_code ?? 'IDR')}/malam ·{' '}
                              {nights} malam
                            </>
                          )}
                        </p>

                        <p className="text-xs text-ink-mute">
                          Masuk: {formatBoardingDateTime(stay.checked_in_at)}
                          {stay.checked_out_at && (
                            <> · Keluar: {formatBoardingDateTime(stay.checked_out_at)}</>
                          )}
                        </p>

                        {stay.check_in_assessment && (
                          <p className="text-xs text-ink-soft">
                            <strong className="text-ink">Kondisi Masuk:</strong>{' '}
                            {stay.check_in_assessment}
                          </p>
                        )}
                        {stay.check_out_notes && (
                          <p className="text-xs text-ink-soft">
                            <strong className="text-ink">Catatan Pulang:</strong>{' '}
                            {stay.check_out_notes}
                          </p>
                        )}
                      </div>

                      {canManage && isActive && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setLogStayId(stay.id)}
                          >
                            Catat Laporan
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            iconLeft={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setCheckoutTarget(stay)}
                          >
                            Check-Out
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
                {...stayMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={stayPagination.setPage}
                onPageSizeChange={stayPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <BoardingDailyLogDrawer
        stayId={logStayId}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setLogStayId(null)}
        onSaved={invalidateAll}
      />

      <BoardingCheckoutDrawer
        stay={checkoutTarget}
        orgId={orgId}
        branchId={branchId}
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setCheckoutTarget(null)}
        onOpenDailyLog={(stayId) => {
          setCheckoutTarget(null);
          setLogStayId(stayId);
        }}
        onCheckedOut={invalidateAll}
      />
    </div>
  );
}
