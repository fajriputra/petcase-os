'use client';

import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { formatIdr } from '@/lib/format';
import type { BalanceSheetData } from './accounting.types';

interface BalanceSheetViewProps {
  data: BalanceSheetData | undefined;
  isLoading: boolean;
}

export function BalanceSheetView({ data, isLoading }: BalanceSheetViewProps) {
  if (isLoading && !data) {
    return <Skeleton className="h-64 w-full" />;
  }

  const isBalanced = data?.is_balanced ?? true;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-4 py-3 text-sm">
        <div>
          <p className="font-medium text-ink">Persamaan Neraca (Aset = Liabilitas + Ekuitas)</p>
          <p className="text-xs text-ink-mute">
            {data?.as_of_date
              ? `Posisi keuangan per tanggal ${data.as_of_date}`
              : 'Posisi keuangan akumulatif hingga hari ini'}
          </p>
        </div>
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">Total Aset</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-ink">
            {formatIdr(data?.total_assets ?? '0')}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            Total Liabilitas
          </p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-ink">
            {formatIdr(data?.total_liabilities ?? '0')}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">Total Ekuitas</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-ink">
            {formatIdr(data?.total_equity ?? '0')}
          </p>
        </div>
        <div className="rounded-xl border border-forest-700/25 bg-forest-50/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">Laba Ditahan</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-forest-800">
            {formatIdr(data?.retained_earnings ?? '0')}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Aset (Assets)" flush>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <tr>
                  <th className="w-24 px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Nama Akun</th>
                  <th className="px-4 py-2.5 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.assets ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-xs text-ink-mute">
                      Belum ada akun aset.
                    </td>
                  </tr>
                ) : (
                  (data?.assets ?? []).map((row) => (
                    <tr key={row.account_id} className="hover:bg-paper/35">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                        {row.account_code}
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.account_name}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                        {formatIdr(row.balance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t-2 border-line bg-forest-50/70 font-semibold">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-forest-900">
                    Total Aset
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-forest-800">
                    {formatIdr(data?.total_assets ?? '0')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Liabilitas (Liabilities)" flush>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th className="w-24 px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Nama Akun</th>
                    <th className="px-4 py-2.5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(data?.liabilities ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-xs text-ink-mute">
                        Belum ada akun liabilitas.
                      </td>
                    </tr>
                  ) : (
                    (data?.liabilities ?? []).map((row) => (
                      <tr key={row.account_id} className="hover:bg-paper/35">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                          {row.account_code}
                        </td>
                        <td className="px-4 py-2.5 text-ink">{row.account_name}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                          {formatIdr(row.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="border-t-2 border-line bg-paper/70 font-semibold">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-ink">
                      Total Liabilitas
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                      {formatIdr(data?.total_liabilities ?? '0')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Panel>

          <Panel title="Ekuitas &amp; Laba Ditahan (Equity)" flush>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th className="w-24 px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Nama Akun</th>
                    <th className="px-4 py-2.5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(data?.equities ?? []).map((row) => (
                    <tr key={row.account_id} className="hover:bg-paper/35">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-forest-800">
                        {row.account_code}
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.account_name}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                        {formatIdr(row.balance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-paper/30">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-ink-mute">
                      —
                    </td>
                    <td className="px-4 py-2.5 font-medium text-ink">
                      Laba Ditahan (Periode Berjalan)
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-forest-800">
                      {formatIdr(data?.retained_earnings ?? '0')}
                    </td>
                  </tr>
                </tbody>
                <tfoot className="border-t-2 border-line bg-paper/70 font-semibold">
                  <tr>
                    <td colSpan={2} className="px-4 py-2.5 text-ink">
                      Total Ekuitas
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-ink">
                      {formatIdr(data?.total_equity ?? '0')}
                    </td>
                  </tr>
                  <tr className="border-t border-line bg-forest-50/70">
                    <td colSpan={2} className="px-4 py-3 text-forest-900">
                      Total Liabilitas + Ekuitas
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-forest-800">
                      {formatIdr(data?.liabilities_plus_equity ?? '0')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
