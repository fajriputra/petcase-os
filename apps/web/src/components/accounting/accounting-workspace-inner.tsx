'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Download, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { getWebEnv } from '@/lib/env';
import { extractList } from '@/lib/extract-list';
import { formatEnumLabel, formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  ACCOUNTING_TABS,
  type AccountingTabId,
  GL_ACCOUNT_TYPE_OPTIONS,
} from './accounting.constants';
import type {
  BalanceSheetData,
  EfakturItem,
  GlAccountItem,
  GlJournalItem,
  ProfitLossData,
  TrialBalanceData,
} from './accounting.types';

export function AccountingWorkspaceInner({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<AccountingTabId>('coa');
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState('EXPENSE');
  const [jDate, setJDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [jDesc, setJDesc] = useState('');
  const [debitAccId, setDebitAccId] = useState('');
  const [creditAccId, setCreditAccId] = useState('');
  const [jAmount, setJAmount] = useState('');
  const [journalStatus, setJournalStatus] = useState('');
  const [efSerial, setEfSerial] = useState('');
  const [efBuyer, setEfBuyer] = useState('');
  const [efDpp, setEfDpp] = useState('');
  const journalPagination = useServerPagination(10, journalStatus);
  const efakturPagination = useServerPagination(10);

  const accountsQuery = useQuery({
    queryKey: ['accounting', orgId, 'accounts'],
    queryFn: async () =>
      extractList<GlAccountItem>(
        (await apiRequest<unknown>('/accounting/accounts', { organizationId: orgId })).data,
      ),
  });

  const journalsQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'journals',
      journalStatus,
      journalPagination.page,
      journalPagination.pageSize,
    ],
    enabled: tab === 'journals',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(journalPagination.page),
        page_size: String(journalPagination.pageSize),
      });
      if (journalStatus) qs.set('status', journalStatus);
      const res = await apiRequest<unknown>(`/accounting/journals?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<GlJournalItem>(res.data), meta: res.meta };
    },
  });

  const tbQuery = useQuery({
    queryKey: ['accounting', orgId, 'trial-balance'],
    enabled: tab === 'reports',
    queryFn: async () =>
      (
        await apiRequest<TrialBalanceData>('/accounting/reports/trial-balance', {
          organizationId: orgId,
        })
      ).data,
  });

  const plQuery = useQuery({
    queryKey: ['accounting', orgId, 'profit-loss'],
    enabled: tab === 'reports',
    queryFn: async () =>
      (
        await apiRequest<ProfitLossData>('/accounting/reports/profit-loss', {
          organizationId: orgId,
        })
      ).data,
  });

  const bsQuery = useQuery({
    queryKey: ['accounting', orgId, 'balance-sheet'],
    enabled: tab === 'reports',
    queryFn: async () =>
      (
        await apiRequest<BalanceSheetData>('/accounting/reports/balance-sheet', {
          organizationId: orgId,
        })
      ).data,
  });

  const efakturQuery = useQuery({
    queryKey: ['accounting', orgId, 'efaktur', efakturPagination.page, efakturPagination.pageSize],
    enabled: tab === 'efaktur',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(efakturPagination.page),
        page_size: String(efakturPagination.pageSize),
      });
      const res = await apiRequest<unknown>(`/accounting/efaktur?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<EfakturItem>(res.data), meta: res.meta };
    },
  });

  const journalItems = journalsQuery.data?.items ?? [];
  const journalMeta = journalPagination.resolveMeta(journalsQuery.data?.meta, journalItems.length);
  const efakturItems = efakturQuery.data?.items ?? [];
  const efakturMeta = efakturPagination.resolveMeta(efakturQuery.data?.meta, efakturItems.length);

  const seedCoaMutation = useMutation({
    mutationFn: () =>
      apiRequest('/accounting/accounts/seed-defaults', {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: () => {
      toast.success('Bagan Akun standar Indonesia berhasil dibuat.');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memuat COA standar.')),
  });

  const createAccMutation = useMutation({
    mutationFn: () =>
      apiRequest('/accounting/accounts', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: accCode.trim(),
          name: accName.trim(),
          account_type: accType,
          normal_balance: accType === 'ASSET' || accType === 'EXPENSE' ? 'DEBIT' : 'CREDIT',
        },
      }),
    onSuccess: () => {
      toast.success('Akun buku besar baru ditambahkan.');
      setAccCode('');
      setAccName('');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'accounts'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambah akun.')),
  });

  const createJournalMutation = useMutation({
    mutationFn: () =>
      apiRequest('/accounting/journals', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          entry_date: jDate,
          description: jDesc.trim(),
          lines: [
            { account_id: debitAccId, debit: jAmount, credit: '0', memo: jDesc.trim() },
            { account_id: creditAccId, debit: '0', credit: jAmount, memo: jDesc.trim() },
          ],
        },
      }),
    onSuccess: () => {
      toast.success('Draf jurnal double-entry tersimpan seimbang.');
      setJDesc('');
      setJAmount('');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal membuat jurnal.')),
  });

  const postJournalMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/accounting/journals/${id}/post`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: () => {
      toast.success('Jurnal berhasil diposting ke Buku Besar (immutable).');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memposting jurnal.')),
  });

  const reverseJournalMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/accounting/journals/${id}/reverse`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: () => {
      toast.success('Jurnal pembalik berhasil diterbitkan.');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal membalik jurnal.')),
  });

  const autoPostMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ total_journals_created: number }>('/accounting/journals/auto-post-invoices', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (res) => {
      toast.success(
        `${res.data.total_journals_created} jurnal otomatis terbentuk dari faktur & biaya.`,
      );
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal melakukan auto-post faktur.')),
  });

  const createEfakturMutation = useMutation({
    mutationFn: () =>
      apiRequest('/accounting/efaktur', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          faktur_serial_number: efSerial.trim(),
          buyer_name: efBuyer.trim(),
          tax_period: new Date().toISOString().slice(0, 7),
          dpp_amount: efDpp,
        },
      }),
    onSuccess: () => {
      toast.success('Data e-Faktur PPN 11% berhasil dicatat.');
      setEfSerial('');
      setEfBuyer('');
      setEfDpp('');
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'efaktur'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mencatat e-Faktur.')),
  });

  const accountOptions = (accountsQuery.data ?? []).map((a) => ({
    value: a.id,
    label: `${a.code} — ${a.name}`,
  }));

  async function downloadEfakturCsv() {
    const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL;
    const res = await fetch(`${base}/accounting/efaktur/export.csv`, {
      credentials: 'include',
      headers: { 'X-Organization-Id': orgId },
    });
    if (!res.ok) {
      toast.error('Gagal mengunduh CSV e-Faktur.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `efaktur-djp-${new Date().toISOString().slice(0, 7)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {ACCOUNTING_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.id
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-white text-ink-soft hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'coa' && (
        <Panel
          title={`Bagan Akun (${(accountsQuery.data ?? []).length} akun)`}
          actions={
            canManage && (
              <Button
                type="button"
                size="sm"
                loading={seedCoaMutation.isPending}
                onClick={() => seedCoaMutation.mutate()}
              >
                Muat COA Standar
              </Button>
            )
          }
        >
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-4">
              <Field label="Kode Akun" htmlFor="coa-code">
                <Input
                  id="coa-code"
                  value={accCode}
                  onChange={(e) => setAccCode(e.target.value)}
                  placeholder="Mis. 5205"
                />
              </Field>
              <Field label="Nama Akun" htmlFor="coa-name">
                <Input
                  id="coa-name"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Mis. Beban Listrik & Air"
                />
              </Field>
              <Field label="Tipe Akun" htmlFor="coa-type">
                <Select
                  id="coa-type"
                  value={accType}
                  options={GL_ACCOUNT_TYPE_OPTIONS}
                  placeholder="Pilih tipe akun…"
                  onChange={(e) => setAccType(e.target.value)}
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  loading={createAccMutation.isPending}
                  disabled={!accCode.trim() || !accName.trim()}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => createAccMutation.mutate()}
                >
                  Tambah Akun
                </Button>
              </div>
            </div>
          )}

          {accountsQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (accountsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              title="Bagan Akun masih kosong"
              description="Klik 'Muat COA Standar Indonesia' untuk membuat akun Kas, Bank/QRIS, Persediaan, PPN, dan Pendapatan secara otomatis."
            />
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line bg-white">
              {(accountsQuery.data ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-mono font-semibold text-forest-800">{a.code}</span>{' '}
                    <span className="text-ink">{a.name}</span>
                  </div>
                  <Badge tone="neutral">
                    {formatEnumLabel(a.account_type)} · {formatEnumLabel(a.normal_balance)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'journals' && (
        <Panel
          title={`Jurnal Umum Double-Entry (${journalMeta.totalItems})`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={journalStatus}
                onChange={(e) => setJournalStatus(e.target.value)}
                className="w-40"
                aria-label="Filter status jurnal"
              >
                <option value="">Semua status</option>
                <option value="DRAFT">Draf</option>
                <option value="POSTED">Diposting</option>
                <option value="REVERSED">Dibalik</option>
              </Select>
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={autoPostMutation.isPending}
                  iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => autoPostMutation.mutate()}
                >
                  Auto-Post Faktur & Biaya
                </Button>
              )}
            </div>
          }
        >
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Tanggal" htmlFor="j-date">
                <Input
                  id="j-date"
                  type="date"
                  value={jDate}
                  onChange={(e) => setJDate(e.target.value)}
                  placeholder="Pilih tanggal…"
                />
              </Field>
              <Field label="Akun Debit" htmlFor="j-debit">
                <Select
                  id="j-debit"
                  value={debitAccId}
                  options={accountOptions}
                  placeholder="Pilih akun debit…"
                  onChange={(e) => setDebitAccId(e.target.value)}
                />
              </Field>
              <Field label="Akun Kredit" htmlFor="j-credit">
                <Select
                  id="j-credit"
                  value={creditAccId}
                  options={accountOptions}
                  placeholder="Pilih akun kredit…"
                  onChange={(e) => setCreditAccId(e.target.value)}
                />
              </Field>
              <Field label="Nominal (Rp)" htmlFor="j-amount">
                <Input
                  id="j-amount"
                  value={jAmount}
                  onChange={(e) => setJAmount(e.target.value)}
                  placeholder="Mis. 500000"
                />
              </Field>
              <Field label="Keterangan" htmlFor="j-desc">
                <Input
                  id="j-desc"
                  value={jDesc}
                  onChange={(e) => setJDesc(e.target.value)}
                  placeholder="Uraian transaksi jurnal…"
                />
              </Field>
              <div className="sm:col-span-2 lg:col-span-5">
                <Button
                  type="button"
                  size="sm"
                  loading={createJournalMutation.isPending}
                  disabled={!debitAccId || !creditAccId || !jAmount || !jDesc.trim()}
                  onClick={() => createJournalMutation.mutate()}
                >
                  Simpan Draf Jurnal
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {journalItems.map((j) => (
              <div
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-ink">{j.entry_number}</span>
                    <Badge
                      tone={
                        j.status === 'POSTED' ? 'ok' : j.status === 'REVERSED' ? 'danger' : 'warn'
                      }
                    >
                      {formatEnumLabel(j.status)}
                    </Badge>
                    <span className="text-xs text-ink-mute">{j.entry_date}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">{j.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-forest-800">
                    {formatIdr(j.total_debit)}
                  </span>
                  {canManage && j.status === 'DRAFT' && (
                    <Button
                      type="button"
                      size="sm"
                      iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => postJournalMutation.mutate(j.id)}
                    >
                      Posting
                    </Button>
                  )}
                  {canManage && j.status === 'POSTED' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() => reverseJournalMutation.mutate(j.id)}
                    >
                      Balik Jurnal
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {journalItems.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...journalMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={journalPagination.setPage}
                onPageSizeChange={journalPagination.setPageSize}
              />
            </div>
          )}
        </Panel>
      )}

      {tab === 'reports' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="Laporan Laba Rugi (Profit & Loss)">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-soft">Total Pendapatan</span>
                  <span className="font-mono font-semibold text-ink">
                    {formatIdr(plQuery.data?.total_revenue ?? '0')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-soft">Total Beban</span>
                  <span className="font-mono font-semibold text-ink">
                    {formatIdr(plQuery.data?.total_expense ?? '0')}
                  </span>
                </div>
                <div className="flex justify-between border-t border-line pt-2 font-semibold">
                  <span>Laba / Rugi Bersih</span>
                  <span className="font-mono text-forest-800">
                    {formatIdr(plQuery.data?.net_income ?? '0')}
                  </span>
                </div>
              </div>
            </Panel>

            <Panel
              title="Neraca (Balance Sheet)"
              actions={
                bsQuery.data && (
                  <Badge tone={bsQuery.data.is_balanced ? 'ok' : 'danger'}>
                    {bsQuery.data.is_balanced ? 'Seimbang' : 'Tidak Seimbang'}
                  </Badge>
                )
              }
            >
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-soft">Total Aset</span>
                  <span className="font-mono font-semibold">
                    {formatIdr(bsQuery.data?.total_assets ?? '0')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-soft">Total Liabilitas</span>
                  <span className="font-mono">
                    {formatIdr(bsQuery.data?.total_liabilities ?? '0')}
                  </span>
                </div>
                <div className="flex justify-between border-t border-line pt-2 font-semibold">
                  <span>Liabilitas + Ekuitas</span>
                  <span className="font-mono text-forest-800">
                    {formatIdr(bsQuery.data?.liabilities_plus_equity ?? '0')}
                  </span>
                </div>
              </div>
            </Panel>
          </div>

          <Panel
            title="Neraca Saldo (Trial Balance)"
            actions={
              tbQuery.data && (
                <Badge tone={tbQuery.data.is_balanced ? 'ok' : 'danger'}>
                  Debit {formatIdr(tbQuery.data.total_debit)} · Kredit{' '}
                  {formatIdr(tbQuery.data.total_credit)}
                </Badge>
              )
            }
          >
            <div className="divide-y divide-line text-sm">
              {(tbQuery.data?.rows ?? []).map((r) => (
                <div key={r.account_id} className="flex justify-between py-2">
                  <span>
                    <strong className="font-mono text-forest-800">{r.account_code}</strong>{' '}
                    {r.account_name}
                  </span>
                  <span className="font-mono">{formatIdr(r.ending_balance)}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'efaktur' && (
        <Panel
          title="e-Faktur Pajak Pertambahan Nilai (PPN DJP)"
          actions={
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Download className="h-3.5 w-3.5" />}
              onClick={() => void downloadEfakturCsv()}
            >
              Ekspor CSV DJP
            </Button>
          }
        >
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-4">
              <Field label="No. Seri Faktur Pajak" htmlFor="ef-ser">
                <Input
                  id="ef-ser"
                  value={efSerial}
                  onChange={(e) => setEfSerial(e.target.value)}
                  placeholder="010.000-26.00000001"
                />
              </Field>
              <Field label="Nama Pembeli / WP" htmlFor="ef-buy">
                <Input
                  id="ef-buy"
                  value={efBuyer}
                  onChange={(e) => setEfBuyer(e.target.value)}
                  placeholder="Nama pelanggan atau PT…"
                />
              </Field>
              <Field label="DPP (Rp)" htmlFor="ef-dpp">
                <Input
                  id="ef-dpp"
                  value={efDpp}
                  onChange={(e) => setEfDpp(e.target.value)}
                  placeholder="Mis. 1000000"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  loading={createEfakturMutation.isPending}
                  disabled={!efSerial.trim() || !efBuyer.trim() || !efDpp}
                  onClick={() => createEfakturMutation.mutate()}
                >
                  Terbitkan e-Faktur
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {efakturItems.map((ef) => (
              <div
                key={ef.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-ink">
                    {ef.faktur_serial_number} · Masa {ef.tax_period}
                  </p>
                  <p className="text-xs text-ink-soft">{ef.buyer_name}</p>
                </div>
                <div className="text-right font-mono text-xs">
                  <p>DPP: {formatIdr(ef.dpp_amount)}</p>
                  <p className="font-semibold text-forest-800">PPN: {formatIdr(ef.ppn_amount)}</p>
                </div>
              </div>
            ))}
          </div>
          {efakturItems.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...efakturMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={efakturPagination.setPage}
                onPageSizeChange={efakturPagination.setPageSize}
              />
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
