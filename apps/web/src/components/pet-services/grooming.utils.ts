import type {
  GroomingBookingItem,
  GroomingChecklistStageValue,
  GroomingProgressActionTarget,
} from './pet-services.types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Konversi Date / ISO timestamp menjadi string `YYYY-MM-DDTHH:mm` (zona waktu lokal browser). */
export function toDateTimeLocalValue(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Hitung waktu selesai lokal (`YYYY-MM-DDTHH:mm`) dari waktu mulai lokal + durasi menit layanan. */
export function computeGroomingEndLocalValue(
  startLocalValue: string,
  durationMinutes: number | undefined,
): string {
  if (!startLocalValue || !durationMinutes || durationMinutes <= 0) return '';
  const start = new Date(startLocalValue);
  if (Number.isNaN(start.getTime())) return '';
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  return toDateTimeLocalValue(end);
}

/** Format rentang jadwal grooming yang ringkas dan mudah dibaca. */
export function formatGroomingScheduleRange(
  startsIso: string,
  endsIso: string,
): { dateLabel: string; timeLabel: string } {
  const start = new Date(startsIso);
  const end = new Date(endsIso);
  if (Number.isNaN(start.getTime())) {
    return { dateLabel: '—', timeLabel: '' };
  }
  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const timeLabel = Number.isNaN(end.getTime())
    ? timeFmt.format(start)
    : `${timeFmt.format(start)}–${timeFmt.format(end)}`;
  return { dateLabel, timeLabel };
}

/**
 * Deteksi sub-tahap grooming terakhir (`DRYING` / `READY_FOR_PICKUP`) saat status booking `IN_PROGRESS`.
 */
export function resolveGroomingSubStage(
  booking: GroomingBookingItem,
): GroomingChecklistStageValue | null {
  if (booking.status !== 'IN_PROGRESS') return null;
  const phases = (booking.checklists ?? []).map((c) => c.phase);
  if (phases.includes('READY_FOR_PICKUP')) return 'READY_FOR_PICKUP';
  if (phases.includes('DRYING')) return 'DRYING';
  return null;
}

/**
 * Daftar opsi transisi / progres yang valid untuk sebuah booking grooming.
 */
export function getAvailableGroomingActions(
  booking: GroomingBookingItem,
): GroomingProgressActionTarget[] {
  if (booking.status === 'BOOKED') {
    return [
      { mode: 'STATUS', status: 'CHECKED_IN', label: 'Check-In', tone: 'primary' },
      { mode: 'STATUS', status: 'NO_SHOW', label: 'Tidak Hadir', tone: 'danger' },
      { mode: 'STATUS', status: 'CANCELLED', label: 'Batalkan', tone: 'danger' },
    ];
  }
  if (booking.status === 'CHECKED_IN') {
    return [
      { mode: 'STATUS', status: 'IN_PROGRESS', label: 'Mulai Grooming', tone: 'primary' },
      { mode: 'STATUS', status: 'CANCELLED', label: 'Batalkan', tone: 'danger' },
    ];
  }
  if (booking.status === 'IN_PROGRESS') {
    return [
      { mode: 'CHECKLIST', phase: 'DRYING', label: 'Pengeringan', tone: 'primary' },
      { mode: 'CHECKLIST', phase: 'READY_FOR_PICKUP', label: 'Siap Diambil', tone: 'primary' },
      { mode: 'STATUS', status: 'COMPLETED', label: 'Selesai', tone: 'primary' },
    ];
  }
  return [];
}

/**
 * Tentukan tombol aksi utama berikutnya untuk kartu/baris antrean grooming.
 */
export function getDefaultGroomingNextAction(
  booking: GroomingBookingItem,
): GroomingProgressActionTarget | null {
  if (booking.status === 'BOOKED') {
    return { mode: 'STATUS', status: 'CHECKED_IN', label: 'Check-In', tone: 'primary' };
  }
  if (booking.status === 'CHECKED_IN') {
    return { mode: 'STATUS', status: 'IN_PROGRESS', label: 'Mulai Grooming', tone: 'primary' };
  }
  if (booking.status === 'IN_PROGRESS') {
    const subStage = resolveGroomingSubStage(booking);
    if (!subStage) {
      return { mode: 'CHECKLIST', phase: 'DRYING', label: 'Pengeringan', tone: 'primary' };
    }
    if (subStage === 'DRYING') {
      return { mode: 'CHECKLIST', phase: 'READY_FOR_PICKUP', label: 'Siap Diambil', tone: 'primary' };
    }
    return { mode: 'STATUS', status: 'COMPLETED', label: 'Selesai', tone: 'primary' };
  }
  return null;
}

export function isSameProgressTarget(
  a: GroomingProgressActionTarget | null,
  b: GroomingProgressActionTarget | null,
): boolean {
  if (!a || !b || a.mode !== b.mode) return false;
  if (a.mode === 'STATUS' && b.mode === 'STATUS') return a.status === b.status;
  if (a.mode === 'CHECKLIST' && b.mode === 'CHECKLIST') return a.phase === b.phase;
  return false;
}
