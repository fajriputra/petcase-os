'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import type { PortalBookingItem, PortalOrderItem } from './portal.types';
import { PUBLIC_REVIEW_INITIAL } from './public.constants';
import { publicReviewSchema, type PublicReviewValues } from './public.schemas';
import type { BranchReviewItem, PublicDirectoryBranch } from './public.types';
import {
  REVIEW_QUICK_PRAISE_TAGS,
  REVIEW_STAR_LABELS,
  togglePraiseTagInComment,
} from './storefront-review.utils';
import { useStorefrontSessionProfile } from './storefront-session-autofill';

const STOREFRONT_REVIEW_FORM_ID = 'storefront-review-form';

export interface StorefrontReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: PublicDirectoryBranch;
}

interface BranchReferenceChip {
  code: string;
  label: string;
  kind: 'order' | 'booking';
}

/**
 * Fixed-Footer Drawer "Tulis Ulasan Anda":
 * - Pemilih 5 Bintang Interaktif animatif dengan label dinamis (1 Sangat Kurang -> 5 Sangat Memuaskan)
 * - Tag pujian cepat yang menempel rapi ke kolom komentar
 * - Autofill nama pelanggan & chip 1-klik nomor pesanan/booking cabang ini saat login
 */
export function StorefrontReviewDrawer({ open, onClose, profile }: StorefrontReviewDrawerProps) {
  const queryClient = useQueryClient();
  const sessionProfile = useStorefrontSessionProfile();
  const form = useZodForm(publicReviewSchema, PUBLIC_REVIEW_INITIAL);
  const setFormValue = form.setValue;
  const autofilledNameRef = useRef(false);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);

  // Autofill nama pelanggan saat drawer terbuka & sudah masuk akun (hanya bila masih kosong)
  useEffect(() => {
    if (!open || !sessionProfile.isAuthenticated) return;
    if (
      sessionProfile.customerName &&
      !autofilledNameRef.current &&
      !form.values.customer_name.trim()
    ) {
      autofilledNameRef.current = true;
      setFormValue('customer_name', sessionProfile.customerName);
    }
  }, [
    open,
    sessionProfile.isAuthenticated,
    sessionProfile.customerName,
    form.values.customer_name,
    setFormValue,
  ]);

  // Ambil riwayat pesanan & booking terbaru user saat login untuk chip verifikasi 1 klik
  const ordersQuery = useQuery<PortalOrderItem[]>({
    queryKey: ['portal', 'me', 'orders', 'review-chips'],
    enabled: open && sessionProfile.isAuthenticated,
    retry: false,
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        return (await apiRequest<PortalOrderItem[]>('/portal/me/orders?page=1&page_size=20')).data ?? [];
      } catch {
        return [];
      }
    },
  });

  const bookingsQuery = useQuery<PortalBookingItem[]>({
    queryKey: ['portal', 'me', 'bookings', 'review-chips'],
    enabled: open && sessionProfile.isAuthenticated,
    retry: false,
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        return (
          (await apiRequest<PortalBookingItem[]>('/portal/me/bookings?page=1&page_size=20'))
            .data ?? []
        );
      } catch {
        return [];
      }
    },
  });

  const branchReferenceChips = useMemo<BranchReferenceChip[]>(() => {
    const chips: BranchReferenceChip[] = [];
    const seen = new Set<string>();

    const REVIEWABLE_ORDER_STATUSES = new Set([
      'PAID',
      'PACKING',
      'READY_FOR_PICKUP',
      'SHIPPED',
      'COMPLETED',
    ]);
    const REVIEWABLE_BOOKING_STATUSES = new Set(['CONFIRMED', 'CONVERTED']);

    for (const order of ordersQuery.data ?? []) {
      if (
        order.organization_slug === profile.org_slug &&
        order.branch_code === profile.branch_code &&
        REVIEWABLE_ORDER_STATUSES.has(order.status) &&
        !seen.has(order.order_number)
      ) {
        seen.add(order.order_number);
        chips.push({
          code: order.order_number,
          label: 'Pesanan Online',
          kind: 'order',
        });
      }
    }

    for (const booking of bookingsQuery.data ?? []) {
      if (
        booking.organization_slug === profile.org_slug &&
        booking.branch_code === profile.branch_code &&
        REVIEWABLE_BOOKING_STATUSES.has(booking.status) &&
        !seen.has(booking.booking_code)
      ) {
        seen.add(booking.booking_code);
        chips.push({
          code: booking.booking_code,
          label: booking.service_name_snapshot || 'Booking Online',
          kind: 'booking',
        });
      }
    }

    return chips.slice(0, 6);
  }, [ordersQuery.data, bookingsQuery.data, profile.org_slug, profile.branch_code]);

  const mutation = useMutation({
    mutationFn: (values: PublicReviewValues) =>
      apiRequest<BranchReviewItem>('/public/reviews', {
        method: 'POST',
        body: {
          org_slug: profile.org_slug,
          branch_code: profile.branch_code,
          customer_name: values.customer_name,
          rating: Number(values.rating),
          source_reference: values.source_reference?.trim() || undefined,
          comment: values.comment || undefined,
        },
      }),
    onSuccess: () => {
      autofilledNameRef.current = false;
      form.reset({
        ...PUBLIC_REVIEW_INITIAL,
        customer_name: sessionProfile.customerName,
      });
      setHoveredStar(null);
      toast.success('Terima kasih! Ulasan Anda berhasil diterbitkan.');
      void queryClient.invalidateQueries({
        queryKey: ['public', 'branch', profile.org_slug, profile.branch_code],
      });
      void queryClient.invalidateQueries({
        queryKey: ['public', 'branch-reviews', profile.org_slug, profile.branch_code],
      });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim ulasan.')),
  });

  const selectedRating = Number.parseInt(form.values.rating || '5', 10) || 5;
  const activeDisplayStar = hoveredStar ?? selectedRating;
  const activeStarLabel = REVIEW_STAR_LABELS[activeDisplayStar] ?? 'Sangat Memuaskan';

  return (
    <Drawer
      open={open}
      size="md"
      title="Tulis Ulasan Anda"
      description={`Bagikan pengalaman Anda bersama ${profile.branch_name}. Sertakan kode transaksi untuk lencana Terverifikasi.`}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form={STOREFRONT_REVIEW_FORM_ID}
            loading={mutation.isPending}
            iconLeft={<Star className="h-4 w-4 fill-current" />}
          >
            Kirim Ulasan
          </Button>
        </>
      }
    >
      <form
        id={STOREFRONT_REVIEW_FORM_ID}
        noValidate
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="space-y-5"
      >
        {/* Pemilih 5 Bintang Interaktif */}
        <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/45 p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Bagaimana pengalaman Anda? <span className="text-rose-600">*</span>
          </p>

          <div
            role="radiogroup"
            aria-label="Pilih penilaian bintang 1 sampai 5"
            className="flex items-center justify-center gap-2"
            onMouseLeave={() => setHoveredStar(null)}
          >
            {[1, 2, 3, 4, 5].map((starValue) => {
              const isLit = starValue <= activeDisplayStar;
              const isSelected = starValue === selectedRating;
              return (
                <button
                  key={starValue}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${starValue} Bintang — ${REVIEW_STAR_LABELS[starValue]}`}
                  onMouseEnter={() => setHoveredStar(starValue)}
                  onClick={() => form.setValue('rating', String(starValue))}
                  className={cn(
                    'flex h-12 w-12 items-center justify-center rounded-xl border transition-all duration-150 hover:scale-105 active:scale-95',
                    isLit
                      ? 'border-amber-400 bg-white text-amber-400 shadow-sm ring-2 ring-amber-400/20'
                      : 'border-line bg-white/80 text-ink-mute hover:border-amber-300',
                  )}
                >
                  <Star
                    className={cn(
                      'h-6 w-6 transition-transform',
                      isLit && 'fill-current scale-105',
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-amber-800 shadow-sm ring-1 ring-amber-300/60">
            <span className="font-mono">{activeDisplayStar} / 5</span>
            <span className="text-amber-500">·</span>
            <span>{activeStarLabel}</span>
          </div>

          {form.errors.rating && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {form.errors.rating}
            </p>
          )}
        </div>

        {/* Nama Pelanggan */}
        <Field label="Nama Anda" htmlFor="rev-name" required error={form.errors.customer_name}>
          <Input
            id="rev-name"
            placeholder="Masukkan nama Anda"
            invalid={Boolean(form.errors.customer_name)}
            value={form.values.customer_name}
            onChange={(e) => form.setValue('customer_name', e.target.value)}
          />
        </Field>

        {/* Chip Referensi Transaksi Terverifikasi 1-Klik (khusus pengguna login yang punya riwayat di cabang ini) */}
        <div className="space-y-2.5">
          {branchReferenceChips.length > 0 && (
            <div className="space-y-2 rounded-xl border border-forest-200 bg-forest-50/55 p-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-forest-900">
                <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                <span>Pilih transaksi Anda di cabang ini (lencana Terverifikasi otomatis)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {branchReferenceChips.map((chip) => {
                  const isPicked =
                    (form.values.source_reference ?? '').trim().toUpperCase() ===
                    chip.code.toUpperCase();
                  return (
                    <button
                      key={chip.code}
                      type="button"
                      onClick={() =>
                        form.setValue('source_reference', isPicked ? '' : chip.code)
                      }
                      className={cn(
                        'touch-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        isPicked
                          ? 'border-forest-700 bg-forest-700 text-white'
                          : 'border-forest-200 bg-white text-forest-900 hover:border-forest-500',
                      )}
                    >
                      {isPicked && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span className="font-mono font-semibold">{chip.code}</span>
                      <span className={isPicked ? 'text-white/80' : 'text-ink-mute'}>
                        · {chip.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Field
            label="Kode pesanan / booking / struk (opsional)"
            htmlFor="rev-ref"
            hint="Diisi untuk verifikasi otomatis lencana Pembeli, Booking, atau Transaksi Kasir Terverifikasi."
          >
            <CodeInput
              id="rev-ref"
              mode="upper"
              placeholder="Contoh: ORD-261224-XXXXXX atau BKG-..."
              value={form.values.source_reference ?? ''}
              onValueChange={(next) => form.setValue('source_reference', next)}
            />
          </Field>
        </div>

        {/* Tag Pujian Cepat + Komentar */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
              <Sparkles className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Tambahkan kesan cepat ke komentar:</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {REVIEW_QUICK_PRAISE_TAGS.map((tag) => {
                const isIncluded = (form.values.comment ?? '')
                  .toLowerCase()
                  .includes(tag.toLowerCase());
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      form.setValue(
                        'comment',
                        togglePraiseTagInComment(form.values.comment ?? '', tag),
                      )
                    }
                    className={cn(
                      'touch-press inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all',
                      isIncluded
                        ? 'border-forest-700 bg-forest-50 text-forest-800 ring-1 ring-forest-600/20'
                        : 'border-line bg-paper/60 text-ink-soft hover:border-forest-500/60 hover:bg-white hover:text-ink',
                    )}
                  >
                    {isIncluded && <Check className="h-3 w-3 text-forest-700" aria-hidden="true" />}
                    <span>{tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Komentar Anda (opsional)" htmlFor="rev-comment">
            <Textarea
              id="rev-comment"
              rows={4}
              placeholder="Ceritakan pengalaman pelayanan dokter, kebersihan ruang tunggu, kenyamanan anabul, atau kecepatan pengiriman…"
              value={form.values.comment ?? ''}
              onChange={(e) => form.setValue('comment', e.target.value)}
            />
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
