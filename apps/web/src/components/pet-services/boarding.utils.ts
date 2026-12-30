import type { BoardingStayItem } from './pet-services.types';

const DAY_MS = 86_400_000;

export const UNZONED_BUCKET_ID = '__UNZONED__';

export function computeBoardingNights(checkedInAt: string, now: Date = new Date()): number {
  const start = new Date(checkedInAt);
  if (Number.isNaN(start.getTime())) return 1;
  const diffMs = Math.max(0, now.getTime() - start.getTime());
  return Math.max(1, Math.ceil(diffMs / DAY_MS));
}

export interface BoardingCheckoutSummary {
  nights: number;
  dailyRate: number;
  subtotal: number;
  depositPaid: number;
  depositApplied: number;
  netPayable: number;
  currencyCode: string;
}

export function computeBoardingCheckoutSummary(
  stay: BoardingStayItem,
  now: Date = new Date(),
): BoardingCheckoutSummary {
  const nights = computeBoardingNights(stay.checked_in_at, now);
  const dailyRate = Number(stay.daily_rate ?? 0);
  const safeRate = Number.isFinite(dailyRate) && dailyRate > 0 ? dailyRate : 0;
  const subtotal = nights * safeRate;
  const depositPaidRaw = Number(stay.deposit_paid_amount ?? 0);
  const depositPaid = Number.isFinite(depositPaidRaw) && depositPaidRaw > 0 ? depositPaidRaw : 0;
  const depositApplied = Math.min(depositPaid, subtotal);
  const netPayable = Math.max(0, subtotal - depositApplied);

  return {
    nights,
    dailyRate: safeRate,
    subtotal,
    depositPaid,
    depositApplied,
    netPayable,
    currencyCode: stay.currency_code || 'IDR',
  };
}

export function formatBoardingDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatBoardingDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—';
  const fmt = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}
