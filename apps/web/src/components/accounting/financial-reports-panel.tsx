'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Calendar, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { TabBar } from '@/components/ui/tab-bar';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import {
  printBalanceSheetReportA4,
  printProfitLossReportA4,
  printTrialBalanceReportA4,
} from '@/lib/print-accounting-report';
import { toast } from '@/stores/toast.store';
import {
  DATE_RANGE_PRESETS,
  FINANCIAL_REPORT_TABS,
  type DateRangePresetId,
  type FinancialReportTabId,
} from './accounting.constants';
import type { BalanceSheetData, ProfitLossData, TrialBalanceData } from './accounting.types';
import { downloadAuthenticatedCsv, getDateRangePreset } from './accounting.utils';
import { BalanceSheetView } from './balance-sheet-view';
import { ProfitLossView } from './profit-loss-view';
import { TrialBalanceView } from './trial-balance-view';

interface FinancialReportsPanelProps {
  orgId: string;
  orgName: string;
  branchId: string | undefined;
}

export function FinancialReportsPanel({
  orgId,
  orgName,
  branchId,
}: FinancialReportsPanelProps) {
  const qc = useQueryClient();
  const [activeReport, setActiveReport] = useState<FinancialReportTabId>('profit-loss');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activePreset, setActivePreset] = useState<DateRangePresetId | 'all'>('all');
  const [exportingCsv, setExportingCsv] = useState(false);
  const [printingA4, setPrintingA4] = useState(false);

  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  const plQuery = useQuery({
    queryKey: ['accounting', orgId, 'profit-loss', fromDate, toDate],
    enabled: activeReport === 'profit-loss' && !invalidRange,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return (
        await apiRequest<ProfitLossData>(`/accounting/reports/profit-loss${suffix}`, {
          organizationId: orgId,
        })
      ).data;
    },
  });

  const bsQuery = useQuery({
    queryKey: ['accounting', orgId, 'balance-sheet', toDate],
    enabled: activeReport === 'balance-sheet' && !invalidRange,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (toDate) qs.set('as_of', toDate);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return (
        await apiRequest<BalanceSheetData>(`/accounting/reports/balance-sheet${suffix}`, {
          organizationId: orgId,
        })
      ).data;
    },
  });

  function applyPreset(preset: DateRangePresetId) {
    const range = getDateRangePreset(preset);
    setFromDate(range.from);
    setToDate(range.to);
    setActivePreset(preset);
  }

  function clearDateRange() {
    setFromDate('');
    setToDate('');
    setActivePreset('all');
  }

  async function handleExportCsv() {
    if (invalidRange) {
      toast.error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setExportingCsv(true);
    try {
      const qs = new URLSearchParams({ report: activeReport });
      if (activeReport === 'balance-sheet') {
        if (toDate) qs.set('as_of', toDate);
      } else {
        if (fromDate) qs.set('from', fromDate);
        if (toDate) qs.set('to', toDate);
      }
      await downloadAuthenticatedCsv({
        path: `/accounting/reports/export.csv?${qs.toString()}`,
        organizationId: orgId,
        branchId,
        fallbackFilename: `laporan-${activeReport}.csv`,
      });
      toast.success('Laporan CSV berhasil diunduh.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengekspor laporan CSV.');
    } finally {
      setExportingCsv(false);
    }
  }

  async function handlePrintA4() {
    if (invalidRange) {
      toast.error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setPrintingA4(true);
    const cachedOrg = qc
      .getQueryData<MyOrganizationSummary[]>(['me', 'organizations'])
      ?.find((o) => o.organization_id === orgId);
    const cachedUser = qc.getQueryData<CurrentUser>(['me']);
    const currencyCode = cachedOrg?.currency_code || 'IDR';
    const preparedByName = cachedUser?.full_name ?? null;
    try {
      if (activeReport === 'profit-loss') {
        const data = plQuery.data;
        if (!data) {
          toast.error('Data Laba Rugi belum siap dicetak.');
          return;
        }
        printProfitLossReportA4({
          orgName,
          fromDate: data.from_date,
          toDate: data.to_date,
          currencyCode,
          preparedByName,
          revenues: data.revenues,
          expenses: data.expenses,
          totalRevenue: data.total_revenue,
          totalExpense: data.total_expense,
          netIncome: data.net_income,
        });
        return;
      }

      if (activeReport === 'balance-sheet') {
        const data = bsQuery.data;
        if (!data) {
          toast.error('Data Neraca belum siap dicetak.');
          return;
        }
        printBalanceSheetReportA4({
          orgName,
          asOfDate: data.as_of_date,
          currencyCode,
          preparedByName,
          assets: data.assets,
          liabilities: data.liabilities,
          equities: data.equities,
          retainedEarnings: data.retained_earnings,
          totalAssets: data.total_assets,
          totalLiabilities: data.total_liabilities,
          totalEquity: data.total_equity,
          liabilitiesPlusEquity: data.liabilities_plus_equity,
          isBalanced: data.is_balanced,
        });
        return;
      }

      // Neraca Saldo: ambil seluruh baris (all=true) agar cetakan A4 menampilkan buku besar utuh
      const qs = new URLSearchParams({ all: 'true' });
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiRequest<TrialBalanceData>(
        `/accounting/reports/trial-balance?${qs.toString()}`,
        { organizationId: orgId },
      );
      printTrialBalanceReportA4({
        orgName,
        fromDate: res.data.from_date,
        toDate: res.data.to_date,
        currencyCode,
        preparedByName,
        totalDebit: res.data.total_debit,
        totalCredit: res.data.total_credit,
        isBalanced: res.data.is_balanced,
        rows: res.data.rows,
      });
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal menyiapkan cetakan A4 laporan keuangan.'));
    } finally {
      setPrintingA4(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(23,33,29,0.04)] space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Periode Laporan
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="report-from" className="text-xs text-ink-mute">
                  Dari
                </label>
                <Input
                  id="report-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setActivePreset('all');
                  }}
                  className="h-9 w-40"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="report-to" className="text-xs text-ink-mute">
                  {activeReport === 'balance-sheet' ? 'Per Tanggal' : 'Sampai'}
                </label>
                <Input
                  id="report-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setActivePreset('all');
                  }}
                  className="h-9 w-40"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={printingA4}
              disabled={invalidRange}
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => void handlePrintA4()}
            >
              Cetak A4
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={exportingCsv}
              disabled={invalidRange}
              iconLeft={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleExportCsv()}
            >
              Ekspor CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-3">
          {DATE_RANGE_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-forest-700 text-white'
                    : 'border border-line bg-paper/60 text-ink-soft hover:bg-paper-deep hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={clearDateRange}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              activePreset === 'all' && !fromDate && !toDate
                ? 'bg-forest-700 text-white'
                : 'border border-line bg-paper/60 text-ink-soft hover:bg-paper-deep hover:text-ink'
            }`}
          >
            Semua Periode
          </button>
          {activeReport === 'balance-sheet' && (
            <span className="ml-auto text-xs text-ink-mute">
              Neraca menghitung posisi saldo kumulatif hingga tanggal <strong>Per Tanggal</strong>.
            </span>
          )}
        </div>

        {invalidRange && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-danger-500/30 bg-danger-50 px-3 py-2 text-xs text-danger-700"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tanggal akhir tidak boleh lebih awal dari tanggal mulai.</span>
          </div>
        )}
      </div>

      <TabBar
        tabs={FINANCIAL_REPORT_TABS}
        activeTab={activeReport}
        onChange={setActiveReport}
      />

      {activeReport === 'profit-loss' && (
        <ProfitLossView data={plQuery.data} isLoading={plQuery.isLoading} />
      )}

      {activeReport === 'balance-sheet' && (
        <BalanceSheetView data={bsQuery.data} isLoading={bsQuery.isLoading} />
      )}

      {activeReport === 'trial-balance' && (
        <TrialBalanceView
          orgId={orgId}
          fromDate={fromDate}
          toDate={toDate}
          invalidRange={invalidRange}
        />
      )}
    </div>
  );
}
