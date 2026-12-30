'use client';

import { useMutation } from '@tanstack/react-query';
import { ShieldCheck, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Textarea } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import type { BranchReviewItem } from './public.types';

export interface PortalReviewTarget {
  org_slug: string;
  branch_code: string;
  branch_name: string;
  verified_source_type: 'ONLINE_ORDER' | 'ONLINE_BOOKING' | 'CLINIC_VISIT' | 'POS_SALE';
  source_reference: string;
  subtitle: string;
}

const SOURCE_LABELS: Readonly<Record<PortalReviewTarget['verified_source_type'], string>> = {
  ONLINE_ORDER: 'Pembeli Terverifikasi',
  ONLINE_BOOKING: 'Booking Terverifikasi',
  CLINIC_VISIT: 'Kunjungan Klinik Terverifikasi',
  POS_SALE: 'Transaksi Kasir Terverifikasi',
};

export function PortalReviewModal({
  target,
  onClose,
  onSubmitted,
}: {
  target: PortalReviewTarget | null;
  onClose: () => void;
  onSubmitted?: (sourceReference: string) => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  useEffect(() => {
    setRating(5);
    setComment('');
  }, [target?.source_reference, target?.branch_code]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) throw new Error('Target ulasan belum dipilih.');
      return apiRequest<BranchReviewItem>('/portal/me/reviews', {
        method: 'POST',
        body: {
          org_slug: target.org_slug,
          branch_code: target.branch_code,
          rating,
          comment: comment.trim() || undefined,
          verified_source_type: target.verified_source_type,
          source_reference: target.source_reference,
        },
      });
    },
    onSuccess: () => {
      toast.success('Terima kasih! Ulasan terverifikasi Anda telah diterbitkan di halaman cabang.');
      if (target) onSubmitted?.(target.source_reference);
      setRating(5);
      setComment('');
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim ulasan.')),
  });

  return (
    <Drawer
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Beri Ulasan untuk ${target.branch_name}` : 'Beri Ulasan'}
      description={target?.subtitle}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Terbitkan Ulasan ★
          </Button>
        </>
      }
    >
      {target && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50/55 p-3.5 text-xs">
            <Badge tone="ok">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {SOURCE_LABELS[target.verified_source_type]}
            </Badge>
            <span className="font-mono text-ink-soft">Ref: {target.source_reference}</span>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-medium text-ink">Berapa bintang pengalaman Anda?</p>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((starValue) => (
                <button
                  key={starValue}
                  type="button"
                  aria-label={`Beri ${starValue} bintang`}
                  onClick={() => setRating(starValue)}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-xl border transition-all',
                    starValue <= rating
                      ? 'border-warn-500 bg-warn-50 text-warn-500'
                      : 'border-line bg-white text-ink-mute hover:border-line-strong',
                  )}
                >
                  <Star
                    className={cn('h-5 w-5', starValue <= rating && 'fill-current')}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-ink">{rating} / 5</span>
            </div>
          </div>

          <Field label="Ceritakan pengalaman Anda (opsional)" htmlFor="portal-review-comment">
            <Textarea
              id="portal-review-comment"
              rows={4}
              placeholder="Contoh: Dokter sangat telaten menjelaskan kondisi anabul, ruang tunggu bersih & pengiriman cepat…"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </Field>
        </div>
      )}
    </Drawer>
  );
}
