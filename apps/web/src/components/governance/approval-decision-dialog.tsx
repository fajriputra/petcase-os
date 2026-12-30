'use client';

import { Check, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Textarea } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import type { ApprovalRequestItem } from './governance.types';

export function ApprovalDecisionDialog({
  request,
  action,
  loading,
  onClose,
  onConfirm,
}: {
  request: ApprovalRequestItem | null;
  action: 'approve' | 'reject';
  loading: boolean;
  onClose: () => void;
  onConfirm: (input: { id: string; action: 'approve' | 'reject'; comment?: string }) => void;
}) {
  const [comment, setComment] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (request) {
      setComment('');
      setTouched(false);
    }
  }, [request, action]);

  const isApprove = action === 'approve';
  const trimmedComment = comment.trim();
  const rejectNeedsReason = !isApprove && trimmedComment.length < 3;

  function handleSubmit() {
    setTouched(true);
    if (!request || rejectNeedsReason) return;
    onConfirm({
      id: request.id,
      action,
      comment: trimmedComment || undefined,
    });
  }

  return (
    <Drawer
      open={Boolean(request)}
      onClose={() => !loading && onClose()}
      size="md"
      title={isApprove ? 'Konfirmasi Persetujuan Pengajuan' : 'Konfirmasi Penolakan Pengajuan'}
      description="Keputusan Anda dicatat permanen pada linimasa persetujuan (append-only) dan tidak dapat dihapus."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            variant={isApprove ? 'primary' : 'danger'}
            loading={loading}
            loadingText="Memproses…"
            iconLeft={isApprove ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            onClick={handleSubmit}
          >
            {isApprove ? 'Ya, Setujui Pengajuan' : 'Ya, Tolak Pengajuan'}
          </Button>
        </>
      }
    >
      {request && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink">
                {request.workflow_name ?? formatEnumLabel(request.target_type)}
              </span>
              <Badge tone="forest">{formatEnumLabel(request.target_type)}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-ink-soft">
              <div>
                <p className="text-[11px] text-ink-mute">Pemohon</p>
                <p className="font-medium text-ink">{request.requester_name ?? '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-ink-mute">Tahap Saat Ini</p>
                <p className="font-medium text-ink">
                  Tahap {request.current_step_order}
                  {request.current_approver_role_name
                    ? ` (${request.current_approver_role_name})`
                    : ''}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] text-ink-mute">Waktu Diajukan</p>
                <p>{formatDateTime(request.requested_at)}</p>
              </div>
            </div>
          </div>

          {!isApprove && (
            <div className="flex items-start gap-2.5 rounded-xl border border-danger-600/20 bg-danger-50/70 p-3 text-xs text-danger-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Penolakan akan menghentikan seluruh sisa tahap alur persetujuan ini. Mohon tulis
                alasan penolakan agar pemohon dapat menindaklanjuti perbaikan.
              </p>
            </div>
          )}

          <Field
            label={isApprove ? 'Catatan Keputusan (Opsional)' : 'Alasan Penolakan'}
            htmlFor="approval-decision-comment"
            required={!isApprove}
            error={
              touched && rejectNeedsReason
                ? 'Tuliskan alasan penolakan minimal 3 karakter.'
                : undefined
            }
            hint={`${comment.length} / 1.000 karakter`}
          >
            <Textarea
              id="approval-decision-comment"
              rows={4}
              maxLength={1000}
              hasError={touched && rejectNeedsReason}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isApprove
                  ? 'Mis. Anggaran sesuai rencana pengadaan bulan ini.'
                  : 'Mis. Harga satuan melebihi batas negosiasi pemasok, mohon ajukan ulang.'
              }
            />
          </Field>
        </div>
      )}
    </Drawer>
  );
}
