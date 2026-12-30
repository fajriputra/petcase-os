'use client';

import { CheckCircle2, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Badge } from '@/components/ui/panel';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import type { GlJournalItem } from './accounting.types';
import {
  formatJournalSourceLabel,
  formatJournalStatusLabel,
  formatShortDateId,
} from './accounting.utils';

interface JournalDetailDrawerProps {
  open: boolean;
  journal: GlJournalItem | null;
  canManage: boolean;
  onClose: () => void;
  onEdit?: (journal: GlJournalItem) => void;
  onPost?: (journal: GlJournalItem) => void;
  onReverse?: (journal: GlJournalItem) => void;
  onDelete?: (journal: GlJournalItem) => void;
}

export function JournalDetailDrawer({
  open,
  journal,
  canManage,
  onClose,
  onEdit,
  onPost,
  onReverse,
  onDelete,
}: JournalDetailDrawerProps) {
  const isDraft = journal?.status === 'DRAFT';
  const isPosted = journal?.status === 'POSTED';
  const isReversal = journal?.source_type === 'REVERSAL';
  const canReverse = Boolean(canManage && isPosted && !isReversal);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title={journal ? `Detail Jurnal ${journal.entry_number}` : 'Detail Jurnal Umum'}
      description={journal?.description}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {journal && canManage && isDraft && (
              <>
                {onEdit && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => onEdit(journal)}
                  >
                    Edit Draf
                  </Button>
                )}
                {onDelete && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                    iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => onDelete(journal)}
                  >
                    Hapus Draf
                  </Button>
                )}
                {onPost && (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                    onClick={() => onPost(journal)}
                  >
                    Posting Jurnal
                  </Button>
                )}
              </>
            )}
            {journal && canReverse && onReverse && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => onReverse(journal)}
              >
                Balik Jurnal
              </Button>
            )}
          </div>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {journal && (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-xl border border-line bg-paper/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Nomor Jurnal
              </p>
              <p className="mt-0.5 font-mono font-semibold text-ink">{journal.entry_number}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Status &amp; Sumber
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={
                    journal.status === 'POSTED'
                      ? 'ok'
                      : journal.status === 'REVERSED'
                        ? 'danger'
                        : 'warn'
                  }
                >
                  {formatJournalStatusLabel(journal.status)}
                </Badge>
                <Badge tone={isReversal ? 'ochre' : 'neutral'}>
                  {formatJournalSourceLabel(journal.source_type)}
                </Badge>
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Tanggal Jurnal
              </p>
              <p className="mt-0.5 font-medium text-ink">{formatShortDateId(journal.entry_date)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                Waktu Posting
              </p>
              <p className="mt-0.5 text-ink-soft">
                {journal.posted_at ? formatDateTime(journal.posted_at) : 'Belum diposting (Draf)'}
              </p>
            </div>
          </div>

          {journal.status === 'REVERSED' && (
            <div className="rounded-xl border border-danger-500/25 bg-danger-50/70 px-4 py-3 text-xs text-danger-700">
              Jurnal ini telah dibalik oleh jurnal pembalik dan bersifat permanen (<em>immutable</em>
              ).
              {journal.reversed_by_entry_id && (
                <span className="ml-1 font-mono">
                  (ID Pembalik: {journal.reversed_by_entry_id.slice(0, 8)}…)
                </span>
              )}
            </div>
          )}

          {isReversal && (
            <div className="rounded-xl border border-warn-500/30 bg-warn-50/70 px-4 py-3 text-xs text-warn-700">
              Ini adalah <strong>Jurnal Pembalik</strong> otomatis dari jurnal sebelumnya sehingga
              tidak dapat dibalik ulang.
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-center">#</th>
                  <th className="px-3 py-2.5">Akun Buku Besar</th>
                  <th className="px-3 py-2.5">Memo</th>
                  <th className="px-3 py-2.5 text-right">Debit</th>
                  <th className="px-3 py-2.5 text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {journal.lines.map((line) => {
                  const hasDebit = Number(line.debit) > 0;
                  const hasCredit = Number(line.credit) > 0;
                  return (
                    <tr key={line.id}>
                      <td className="px-3 py-2.5 text-center font-mono text-xs text-ink-mute">
                        {line.line_no}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-ink">
                          <span className="font-mono font-semibold text-forest-800">
                            {line.account_code}
                          </span>{' '}
                          — {line.account_name}
                        </div>
                        <p className="text-[11px] text-ink-mute">
                          {formatEnumLabel(line.account_type)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-soft">{line.memo || '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ink">
                        {hasDebit ? formatIdr(line.debit) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ink">
                        {hasCredit ? formatIdr(line.credit) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-line bg-paper/70 font-semibold">
                <tr>
                  <td colSpan={3} className="px-3 py-2.5 text-right text-xs uppercase text-ink-mute">
                    Total Jurnal
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-forest-800">
                    {formatIdr(journal.total_debit)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-forest-800">
                    {formatIdr(journal.total_credit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Drawer>
  );
}
