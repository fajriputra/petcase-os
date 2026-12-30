'use client';

import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { COMMUNITY_REPORT_REASONS } from './community.constants';
import type { CommunityReportPayload, CommunityReportReason } from './community.types';

export interface CommunityReportDrawerProps {
  open: boolean;
  target: { type: 'POST'; id: string } | { type: 'COMMENT'; id: string } | null;
  onClose: () => void;
}

/**
 * Drawer fixed-footer untuk melaporkan postingan atau komentar yang melanggar etika komunitas.
 */
export function CommunityReportDrawer({ open, target, onClose }: CommunityReportDrawerProps) {
  const [reason, setReason] = useState<CommunityReportReason>('SPAM_JUDI_PENIPUAN');
  const [details, setDetails] = useState('');

  const mutation = useMutation({
    mutationFn: (payload: CommunityReportPayload) =>
      apiRequest('/community/reports', { method: 'POST', body: payload }),
    onSuccess: () => {
      toast.success('Terima kasih! Laporan Anda telah dikirim untuk ditinjau moderator.');
      setDetails('');
      setReason('SPAM_JUDI_PENIPUAN');
      onClose();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mengirim laporan. Silakan coba lagi.'));
    },
  });

  const handleSubmit = () => {
    if (!target) return;
    mutation.mutate({
      post_id: target.type === 'POST' ? target.id : undefined,
      comment_id: target.type === 'COMMENT' ? target.id : undefined,
      reason,
      details: details.trim() || undefined,
    });
  };

  return (
    <Drawer
      open={open}
      onClose={() => !mutation.isPending && onClose()}
      title={target?.type === 'COMMENT' ? 'Laporkan Komentar' : 'Laporkan Postingan'}
      description="Bantu kami menjaga Komunitas Pawsnora tetap aman, hangat, dan terpercaya bagi semua pemilik anabul."
      size="sm"
      footer={
        <>
          <Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            loading={mutation.isPending}
            loadingText="Mengirim…"
            iconLeft={<Flag className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmit}
          >
            Kirim Laporan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
            Pilih Alasan Laporan
          </legend>
          {COMMUNITY_REPORT_REASONS.map((item) => {
            const active = reason === item.code;
            return (
              <label
                key={item.code}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
                  active
                    ? 'border-danger-500/60 bg-danger-50/50 ring-1 ring-danger-500/20'
                    : 'border-line bg-white hover:bg-paper/60',
                )}
              >
                <input
                  type="radio"
                  name="report_reason"
                  value={item.code}
                  checked={active}
                  onChange={() => setReason(item.code)}
                  className="mt-0.5 h-4 w-4 accent-danger-600"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{item.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                    {item.description}
                  </p>
                </div>
              </label>
            );
          })}
        </fieldset>

        <div>
          <label
            htmlFor="community-report-details"
            className="mb-1.5 block text-xs font-semibold text-ink"
          >
            Detail Tambahan <span className="font-normal text-ink-mute">(opsional)</span>
          </label>
          <textarea
            id="community-report-details"
            rows={3}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Ceritakan konteks singkat agar tim moderator lebih mudah meninjau…"
            className="w-full resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
          />
          <p className="mt-1 text-right text-[11px] tabular-nums text-ink-mute">
            {details.length}/500
          </p>
        </div>
      </div>
    </Drawer>
  );
}
