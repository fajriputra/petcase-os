'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, CheckCircle2, Search } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel, formatIdr } from '@/lib/format';
import { GL_ACCOUNT_TYPE_FILTER_OPTIONS } from './accounting.constants';
import type { TrialBalanceData } from './accounting.types';

interface TrialBalanceViewProps {
  orgId: string;
  fromDate: string;
  toDate: string;
  invalidRange: boolean;
}

export function TrialBalanceView({
  orgId,
  fromDate,
  toDate,
  invalidRange,
}: TrialBalanceViewProps) {
  const [search, setSearch] = useState('');
  const [accountType, setAccountType] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);

  const filterKey = `${fromDate}|${toDate}|${debouncedSearch.trim()}|${accountType}`;
  const pagination = useServerPagination(15, filterKey);

  const tbQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'trial-balance',
      fromDate,
      toDate,
      debouncedSearch.trim(),
      accountType,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: !invalidRange,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (accountType) qs.set('account_type', accountType);
      const res = await apiRequest<TrialBalanceData>(
        `/accounting/reports/trial-balance?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { report: res.data, meta: res.meta };
    },
  });

  const report = tbQuery.data?.report;
  const rows = report?.rows ?? [];
  const meta = pagination.resolveMeta(tbQuery.data?.meta, rows.length);
  const isBalanced = report?.is_balanced ?? true;

  return (
    <Panel
      title={`Neraca Saldo (${meta.totalItems} akun)`}
      description="Ringkasan mutasi Debit, Kredit, dan Saldo Akhir setiap akun buku besar."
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
              placeholder="Cari kode atau nama akun…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            value={accountType}
            options={GL_ACCOUNT_TYPE_FILTER_OPTIONS}
            onChange={(e) => setAccountType(e.target.value)}
            className="w-full sm:w-44"
            aria-label="Filter tipe akun neraca saldo"
          />
        </div>
      }
    >
      {tbQuery.isLoading && rows.length === 0 ? (
        <Skeleton className="h-56 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
          title="Tidak ada akun yang cocok"
          description="Coba ubah filter pencarian atau pastikan Bagan Akun sudah dimuat."
        />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <tr>
                  <th className="w-24 px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Akun</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3 text-right">Total Debit</th>
                  <th className="px-4 py-3 text-right">Total Kredit</th>
                  <th className="px-4 py-3 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.account_id} className="hover:bg-paper/35">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                      {row.account_code}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-ink">{row.account_name}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Badge tone="neutral">{formatEnumLabel(row.account_type)}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                      {formatIdr(row.total_debit)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                      {formatIdr(row.total_credit)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-forest-800">
                      {formatIdr(row.ending_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...meta}
              pageSizeOptions={[15, 30, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-sm ${
              isBalanced
                ? 'border-forest-700/20 bg-forest-50/70'
                : 'border-danger-500/30 bg-danger-50/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">Total Keseluruhan Buku Besar</span>
              <Badge tone={isBalanced ? 'ok' : 'danger'}>
                <span className="inline-flex items-center gap-1">
                  {isBalanced ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isBalanced ? 'Seimbang' : 'Tidak Seimbang'}
                </span>
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-6 font-mono text-sm">
              <div>
                <span className="font-sans text-xs text-ink-mute">Total Debit: </span>
                <strong className="text-forest-900">{formatIdr(report?.total_debit ?? '0')}</strong>
              </div>
              <div>
                <span className="font-sans text-xs text-ink-mute">Total Kredit: </span>
                <strong className="text-forest-900">
                  {formatIdr(report?.total_credit ?? '0')}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
