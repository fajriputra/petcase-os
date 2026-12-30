'use client';

import { Check, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Textarea } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { formatEnumLabel } from '@/lib/format';
import type { AiAssistItem } from './intelligence.types';

export interface AiReviewDialogProps {
  log: AiAssistItem | null;
  decision: 'APPROVED' | 'REJECTED';
  loading: boolean;
  onClose: () => void;
  onConfirm: (input: { id: string; decision: 'APPROVED' | 'REJECTED'; review_notes?: string }) => void;
}

export function AiReviewDialog({
  log,
  decision,
  loading,
  onClose,
  onConfirm,
}: AiReviewDialogProps) {
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (log) {
      setNotes('');
    }
  }, [log, decision]);

  const isApprove = decision === 'APPROVED';

  return (
    <Drawer
      open={Boolean(log)}
      onClose={() => !loading && onClose()}
      size="md"
      title={isApprove ? 'Konfirmasi Persetujuan Draf AI' : 'Konfirmasi Penolakan Draf AI'}
      description="Keputusan verifikasi bersifat permanen pada log audit kepatuhan dan tidak dapat diubah kembali."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            variant={isApprove ? 'primary' : 'danger'}
            loading={loading}
            loadingText="Menyimpan…"
            iconLeft={isApprove ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            onClick={() => {
              if (!log) return;
              onConfirm({
                id: log.id,
                decision,
                review_notes: notes.trim() || undefined,
              });
            }}
          >
            {isApprove ? 'Ya, Setujui Draf' : 'Ya, Tolak Draf'}
          </Button>
        </>
      }
    >
      {log && (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">{formatEnumLabel(log.assist_kind)}</Badge>
              <Badge tone="neutral">{log.model_label}</Badge>
            </div>
            <p className="mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Ringkasan Masukan
            </p>
            <p className="mt-1 whitespace-pre-wrap text-ink-soft">{log.input_summary}</p>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Pratinjau Draf AI
            </p>
            <pre className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-white p-2.5 font-sans text-xs leading-relaxed text-ink">
              {log.draft_output}
            </pre>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-forest-200 bg-forest-50/60 p-3 text-xs text-forest-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <p>
              {isApprove
                ? 'Dengan menyetujui, Anda menyatakan isi draf telah diperiksa dokter hewan/staf berwenang sebelum dipakai dalam catatan klinis atau komunikasi pelanggan.'
                : 'Draf yang ditolak tetap tersimpan di arsip audit sebagai bukti pengawasan penggunaan AI.'}
            </p>
          </div>

          <Field
            label="Catatan Verifikasi (Opsional)"
            htmlFor="ai-review-notes"
            hint={`${notes.length} / 800 karakter`}
          >
            <Textarea
              id="ai-review-notes"
              rows={3}
              maxLength={800}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isApprove
                  ? 'Mis. Sudah diverifikasi sesuai temuan pemeriksaan fisik drh.'
                  : 'Mis. Perlu perbaikan instruksi dosis obat atau keluhan belum lengkap.'
              }
            />
          </Field>
        </div>
      )}
    </Drawer>
  );
}
