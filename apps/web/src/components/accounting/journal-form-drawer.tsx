'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { journalFormSchema } from './accounting.schemas';
import type { GlAccountItem, GlJournalItem } from './accounting.types';
import {
  formatLocalDateIso,
  normalizeMoneyInputString,
  parseScaledMoney,
  scaledMoneyToNumber,
  stripDecimalTrailingZeros,
} from './accounting.utils';

interface DraftLineRow {
  key: string;
  account_id: string;
  debit: string;
  credit: string;
  memo: string;
}

interface JournalFormDrawerProps {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  journal: GlJournalItem | null;
  onClose: () => void;
}

function makeEmptyLine(index: number): DraftLineRow {
  return {
    key: `line-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    account_id: '',
    debit: '',
    credit: '',
    memo: '',
  };
}

export function JournalFormDrawer({
  open,
  orgId,
  branchId,
  journal,
  onClose,
}: JournalFormDrawerProps) {
  const qc = useQueryClient();
  const isEdit = Boolean(journal);

  const [entryDate, setEntryDate] = useState(() => formatLocalDateIso(new Date()));
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<DraftLineRow[]>(() => [makeEmptyLine(1), makeEmptyLine(2)]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (journal) {
      setEntryDate(journal.entry_date);
      setDescription(journal.description);
      const mapped = journal.lines.map((l, idx) => ({
        key: l.id || `edit-${idx}`,
        account_id: l.account_id,
        debit: Number(l.debit) > 0 ? stripDecimalTrailingZeros(l.debit) : '',
        credit: Number(l.credit) > 0 ? stripDecimalTrailingZeros(l.credit) : '',
        memo: l.memo ?? '',
      }));
      setLines(mapped.length >= 2 ? mapped : [makeEmptyLine(1), makeEmptyLine(2)]);
    } else {
      setEntryDate(formatLocalDateIso(new Date()));
      setDescription('');
      setLines([makeEmptyLine(1), makeEmptyLine(2)]);
    }
  }, [open, journal]);

  const activeAccountsQuery = useQuery({
    queryKey: ['accounting', orgId, 'accounts', 'active-options'],
    enabled: open,
    queryFn: async () =>
      extractList<GlAccountItem>(
        (
          await apiRequest<unknown>('/accounting/accounts?is_active=true', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const accountOptions = useMemo(
    () =>
      (activeAccountsQuery.data ?? []).map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name}`,
      })),
    [activeAccountsQuery.data],
  );

  const summary = useMemo(() => {
    let totalDebit = 0n;
    let totalCredit = 0n;
    let hasInvalidLine = false;
    const debitAccounts = new Set<string>();
    const creditAccounts = new Set<string>();

    for (const line of lines) {
      const dVal = parseScaledMoney(line.debit);
      const cVal = parseScaledMoney(line.credit);
      if (dVal === null || cVal === null) {
        hasInvalidLine = true;
        continue;
      }
      if (!line.account_id || (dVal === 0n && cVal === 0n) || (dVal > 0n && cVal > 0n)) {
        hasInvalidLine = true;
      }
      totalDebit += dVal;
      totalCredit += cVal;
      if (line.account_id) {
        if (dVal > 0n) debitAccounts.add(line.account_id);
        if (cVal > 0n) creditAccounts.add(line.account_id);
      }
    }

    let hasOppositeDuplicate = false;
    for (const accId of debitAccounts) {
      if (creditAccounts.has(accId)) {
        hasOppositeDuplicate = true;
        break;
      }
    }

    const diff = totalDebit >= totalCredit ? totalDebit - totalCredit : totalCredit - totalDebit;
    const isBalanced = totalDebit > 0n && totalDebit === totalCredit;
    const isValidToSubmit =
      description.trim().length >= 3 &&
      /^\d{4}-\d{2}-\d{2}$/.test(entryDate) &&
      lines.length >= 2 &&
      !hasInvalidLine &&
      !hasOppositeDuplicate &&
      isBalanced;

    return {
      totalDebitNum: scaledMoneyToNumber(totalDebit),
      totalCreditNum: scaledMoneyToNumber(totalCredit),
      diffNum: scaledMoneyToNumber(diff),
      isBalanced,
      hasOppositeDuplicate,
      isValidToSubmit,
    };
  }, [lines, description, entryDate]);

  const createMutation = useMutation({
    mutationFn: (payload: {
      entry_date: string;
      description: string;
      lines: Array<{ account_id: string; debit: string; credit: string; memo?: string }>;
    }) =>
      apiRequest<GlJournalItem>('/accounting/journals', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      }),
    onSuccess: (res) => {
      toast.success(`Draf jurnal ${res.data.entry_number} tersimpan seimbang.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
      onClose();
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan draf jurnal.')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      entry_date: string;
      description: string;
      lines: Array<{ account_id: string; debit: string; credit: string; memo?: string }>;
    }) =>
      apiRequest<GlJournalItem>(`/accounting/journals/${payload.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          entry_date: payload.entry_date,
          description: payload.description,
          lines: payload.lines,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Draf jurnal ${res.data.entry_number} berhasil diperbarui.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId] });
      onClose();
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memperbarui draf jurnal.')),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  function updateLine(key: string, patch: Partial<DraftLineRow>) {
    setFormError(null);
    setLines((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        return { ...row, ...patch };
      }),
    );
  }

  function handleDebitChange(key: string, raw: string) {
    const normalized = normalizeMoneyInputString(raw);
    const hasPositive = Number(normalized) > 0;
    updateLine(key, {
      debit: normalized,
      ...(hasPositive ? { credit: '' } : {}),
    });
  }

  function handleCreditChange(key: string, raw: string) {
    const normalized = normalizeMoneyInputString(raw);
    const hasPositive = Number(normalized) > 0;
    updateLine(key, {
      credit: normalized,
      ...(hasPositive ? { debit: '' } : {}),
    });
  }

  function addLine() {
    setLines((prev) => [...prev, makeEmptyLine(prev.length + 1)]);
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length <= 2 ? prev : prev.filter((row) => row.key !== key)));
  }

  function handleSubmit() {
    const parsed = journalFormSchema.safeParse({
      entry_date: entryDate,
      description,
      lines: lines.map((l) => ({
        account_id: l.account_id,
        debit: l.debit || '0',
        credit: l.credit || '0',
        memo: l.memo,
      })),
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setFormError(firstIssue?.message ?? 'Periksa kembali baris jurnal Anda.');
      return;
    }

    const payloadLines = parsed.data.lines.map((l) => ({
      account_id: l.account_id,
      debit: l.debit && Number(l.debit) > 0 ? l.debit : '0',
      credit: l.credit && Number(l.credit) > 0 ? l.credit : '0',
      memo: l.memo?.trim() || undefined,
    }));

    setFormError(null);
    if (isEdit && journal) {
      updateMutation.mutate({
        id: journal.id,
        entry_date: parsed.data.entry_date,
        description: parsed.data.description,
        lines: payloadLines,
      });
    } else {
      createMutation.mutate({
        entry_date: parsed.data.entry_date,
        description: parsed.data.description,
        lines: payloadLines,
      });
    }
  }

  return (
    <Drawer
      open={open}
      onClose={() => !isPending && onClose()}
      size="lg"
      title={
        isEdit && journal
          ? `Edit Draf Jurnal ${journal.entry_number}`
          : 'Catat Jurnal Umum Double-Entry'
      }
      description="Tambahkan minimal 2 baris akun. Total Debit dan Total Kredit wajib seimbang sebelum disimpan sebagai draf."
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <div>
              <span className="text-ink-mute">Total Debit: </span>
              <strong className="font-mono text-ink">{formatIdr(summary.totalDebitNum)}</strong>
            </div>
            <div>
              <span className="text-ink-mute">Total Kredit: </span>
              <strong className="font-mono text-ink">{formatIdr(summary.totalCreditNum)}</strong>
            </div>
            {summary.isBalanced ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Seimbang
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-danger-50 px-2.5 py-0.5 font-semibold text-danger-600 ring-1 ring-inset ring-danger-600/20">
                Selisih {formatIdr(summary.diffNum)}
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" disabled={isPending} onClick={onClose}>
              Batal
            </Button>
            <Button
              type="button"
              loading={isPending}
              disabled={!summary.isValidToSubmit}
              iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              onClick={handleSubmit}
            >
              {isEdit ? 'Simpan Perubahan' : 'Simpan Draf Jurnal'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tanggal Jurnal" htmlFor="jrn-date" required>
            <Input
              id="jrn-date"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Deskripsi Jurnal" htmlFor="jrn-desc" required>
              <Input
                id="jrn-desc"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Mis. Setoran modal awal pemilik atau pemindahan kas ke bank"
              />
            </Field>
          </div>
        </div>

        {summary.hasOppositeDuplicate && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Akun yang sama tidak boleh dicatat pada sisi Debit dan Kredit sekaligus dalam satu
              jurnal.
            </span>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Baris Jurnal ({lines.length})</h3>
              <p className="text-xs text-ink-mute">
                Isi nominal di kolom Debit atau Kredit pada tiap baris (mengisi salah satu akan
                mengosongkan sisi lawannya).
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={addLine}
            >
              Tambah Baris
            </Button>
          </div>

          <div className="space-y-3">
            {lines.map((row, idx) => (
              <div
                key={row.key}
                className="rounded-xl border border-line bg-paper/35 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                    Baris #{idx + 1}
                  </span>
                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeLine(row.key)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-danger-600 transition-colors hover:bg-danger-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus Baris
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Field label="Akun COA Aktif" htmlFor={`jrn-acc-${idx}`} required>
                      <Combobox
                        id={`jrn-acc-${idx}`}
                        value={row.account_id}
                        options={accountOptions}
                        loading={activeAccountsQuery.isLoading}
                        placeholder="Pilih akun COA…"
                        searchPlaceholder="Cari kode atau nama akun…"
                        emptyText="Akun tidak ditemukan."
                        noOptionsText="Belum ada akun COA aktif."
                        onValueChange={(val) => updateLine(row.key, { account_id: val })}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Debit (Rp)" htmlFor={`jrn-debit-${idx}`}>
                      <Input
                        id={`jrn-debit-${idx}`}
                        inputMode="decimal"
                        value={row.debit}
                        onChange={(e) => handleDebitChange(row.key, e.target.value)}
                        placeholder="0"
                        className="font-mono text-right"
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Kredit (Rp)" htmlFor={`jrn-credit-${idx}`}>
                      <Input
                        id={`jrn-credit-${idx}`}
                        inputMode="decimal"
                        value={row.credit}
                        onChange={(e) => handleCreditChange(row.key, e.target.value)}
                        placeholder="0"
                        className="font-mono text-right"
                      />
                    </Field>
                  </div>
                </div>

                <Field label="Memo Baris (Opsional)" htmlFor={`jrn-memo-${idx}`}>
                  <Input
                    id={`jrn-memo-${idx}`}
                    value={row.memo}
                    onChange={(e) => updateLine(row.key, { memo: e.target.value })}
                    placeholder="Keterangan tambahan baris ini…"
                  />
                </Field>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
