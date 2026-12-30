'use client';

import { TrendingDown, TrendingUp } from 'lucide-react';
import { Skeleton } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { formatIdr } from '@/lib/format';
import type { ProfitLossData } from './accounting.types';

interface ProfitLossViewProps {
  data: ProfitLossData | undefined;
  isLoading: boolean;
}

export function ProfitLossView({ data, isLoading }: ProfitLossViewProps) {
  if (isLoading && !data) {
    return <Skeleton className="h-64 w-full" />;
  }

  const totalRevenue = Number(data?.total_revenue ?? 0);
  const totalExpense = Number(data?.total_expense ?? 0);
  const netIncome = Number(data?.net_income ?? 0);
  const marginPct = totalRevenue > 0 ? ((netIncome / totalRevenue) * 100).toFixed(1) : '0.0';
  const isProfit = netIncome >= 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Total Pendapatan
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
            {formatIdr(totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            {(data?.revenues ?? []).length} akun pendapatan
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">Total Beban</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
            {formatIdr(totalExpense)}
          </p>
          <p className="mt-1 text-xs text-ink-mute">{(data?.expenses ?? []).length} akun beban</p>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            isProfit
              ? 'border-forest-700/25 bg-forest-50/70'
              : 'border-danger-500/30 bg-danger-50/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
              Laba / Rugi Bersih
            </p>
            {isProfit ? (
              <TrendingUp className="h-4 w-4 text-forest-700" aria-hidden="true" />
            ) : (
              <TrendingDown className="h-4 w-4 text-danger-600" aria-hidden="true" />
            )}
          </div>
          <p
            className={`mt-1.5 font-mono text-xl font-bold ${
              isProfit ? 'text-forest-800' : 'text-danger-700'
            }`}
          >
            {formatIdr(netIncome)}
          </p>
          <p className="mt-1 text-xs font-medium text-ink-soft">Margin Bersih: {marginPct}%</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Pendapatan (Revenue)" flush>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <tr>
                  <th className="w-24 px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Nama Akun</th>
                  <th className="px-4 py-2.5 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.revenues ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-xs text-ink-mute">
                      Belum ada akun pendapatan pada Bagan Akun.
                    </td>
                  </tr>
                ) : (
                  (data?.revenues ?? []).map((row) => (
                    <tr key={row.account_id} className="hover:bg-paper/35">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                        {row.account_code}
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.account_name}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                        {formatIdr(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t-2 border-line bg-paper/70 font-semibold">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-ink">
                    Total Pendapatan
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-forest-800">
                    {formatIdr(totalRevenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>

        <Panel title="Beban (Expense)" flush>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <tr>
                  <th className="w-24 px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Nama Akun</th>
                  <th className="px-4 py-2.5 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.expenses ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-xs text-ink-mute">
                      Belum ada akun beban pada Bagan Akun.
                    </td>
                  </tr>
                ) : (
                  (data?.expenses ?? []).map((row) => (
                    <tr key={row.account_id} className="hover:bg-paper/35">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                        {row.account_code}
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.account_name}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                        {formatIdr(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t-2 border-line bg-paper/70 font-semibold">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-ink">
                    Total Beban
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                    {formatIdr(totalExpense)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
