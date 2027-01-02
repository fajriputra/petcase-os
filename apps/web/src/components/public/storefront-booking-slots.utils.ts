import { formatEnumLabel } from '@/lib/format';

export const BOOKING_TIME_SLOTS = [
  '08:30',
  '09:30',
  '10:30',
  '11:30',
  '13:00',
  '14:30',
  '16:00',
  '17:30',
  '19:00',
] as const;

/** Mengubah slot `HH:mm` (24 jam) menjadi tampilan `hh:mm AM/PM` yang jelas. */
export function formatBookingSlotAmPm(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return timeStr;
  const hh = Number.parseInt(match[1] ?? '', 10);
  const mm = match[2] ?? '00';
  if (!Number.isFinite(hh) || hh < 0 || hh > 23) return timeStr;
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hour12).padStart(2, '0')}:${mm} ${period}`;
}

export interface QuickBookingDateOption {
  /** Format lokal YYYY-MM-DD */
  dateValue: string;
  /** Label ringkas seperti "Hari Ini", "Besok", atau nama hari singkat ("Kam") */
  badgeLabel: string;
  /** Tanggal singkat seperti "31 Des" */
  dayMonthLabel: string;
  /** Nama hari singkat Indonesia seperti "Kam" */
  weekdayShort: string;
  isToday: boolean;
  isTomorrow: boolean;
}

const SHORT_WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const SERVICE_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  CONSULTATION: 'Konsultasi Dokter',
  VACCINATION: 'Vaksinasi',
  GROOMING: 'Grooming',
  BOARDING: 'Penitipan / Hotel',
  SURGERY: 'Tindakan Bedah',
  DIAGNOSTIC: 'Pemeriksaan Lab',
  LAB: 'Laboratorium',
  LABORATORY: 'Laboratorium',
  DENTAL: 'Perawatan Gigi',
  EMERGENCY: 'Gawat Darurat',
  WELLNESS: 'Cek Kesehatan',
  CHECKUP: 'Pemeriksaan Umum',
  STERILIZATION: 'Sterilisasi',
  HOSPITALIZATION: 'Rawat Inap',
  HOME_VISIT: 'Kunjungan Rumah',
  SPA: 'Perawatan & Spa',
  GENERAL: 'Layanan Umum',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Konversi objek Date ke format input lokal `YYYY-MM-DD` tanpa pergeseran UTC. */
export function toLocalDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Menghasilkan daftar pil tanggal cepat (default 7 hari ke depan).
 * Jika jam saat ini sudah melewati slot terakhir (19:00), mulai dari Besok agar langsung relevan.
 */
export function generateQuickBookingDates(
  now: Date = new Date(),
  count = 7,
): QuickBookingDateOption[] {
  const startOffset = now.getHours() >= 19 ? 1 : 0;
  const todayStr = toLocalDateInputValue(now);

  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowStr = toLocalDateInputValue(tomorrowDate);

  const result: QuickBookingDateOption[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + startOffset + i);
    const dateValue = toLocalDateInputValue(d);
    const weekdayShort = SHORT_WEEKDAYS_ID[d.getDay()] ?? '';
    const monthShort = SHORT_MONTHS_ID[d.getMonth()] ?? '';
    const isToday = dateValue === todayStr;
    const isTomorrow = dateValue === tomorrowStr;

    result.push({
      dateValue,
      badgeLabel: isToday ? 'Hari Ini' : isTomorrow ? 'Besok' : weekdayShort,
      dayMonthLabel: `${d.getDate()} ${monthShort}`,
      weekdayShort,
      isToday,
      isTomorrow,
    });
  }
  return result;
}

/** Cek apakah slot jam sudah terlewat untuk tanggal yang dipilih (dengan buffer 15 menit). */
export function isTimeSlotPastForDate(
  dateStr: string,
  timeStr: string,
  now: Date = new Date(),
): boolean {
  if (!dateStr || !timeStr) return false;
  const todayStr = toLocalDateInputValue(now);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;

  const [hhRaw, mmRaw] = timeStr.split(':');
  const hh = Number.parseInt(hhRaw ?? '', 10);
  const mm = Number.parseInt(mmRaw ?? '', 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false;

  const slotDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
  const bufferMs = 15 * 60_000;
  return slotDate.getTime() <= now.getTime() + bufferMs;
}

/** Gabungkan tanggal `YYYY-MM-DD` dan jam `HH:mm` menjadi nilai lokal `YYYY-MM-DDTHH:mm`. */
export function composeLocalDateTimeValue(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!cleanDate || !cleanTime) return '';
  return `${cleanDate}T${cleanTime}`;
}

/** Pisahkan nilai `YYYY-MM-DDTHH:mm` menjadi tanggal dan jam. */
export function parseLocalDateTimeValue(value: string): { date: string; time: string } {
  const trimmed = value.trim();
  if (!trimmed) return { date: '', time: '' };
  const [date = '', rawTime = ''] = trimmed.split('T');
  const time = rawTime.slice(0, 5);
  return { date, time };
}

/** Format tampilan tanggal Bahasa Indonesia yang hangat (mis. "Kamis, 31 Des 2026"). */
export function formatBookingDateLong(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return dateStr;
  const localDate = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(localDate);
}

/** Konversi kode kategori layanan mentah menjadi label ramah Bahasa Indonesia. */
export function formatServiceCategoryLabel(category: string | null | undefined): string {
  if (!category || !category.trim()) return 'Layanan Cabang';
  const upper = category.trim().toUpperCase();
  return SERVICE_CATEGORY_LABELS[upper] ?? formatEnumLabel(category);
}
