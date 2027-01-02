import { QUEUE_TRIAGE_LEVELS, type QueueTriageLevel } from './scheduling.constants';
import type { CreateQueueTicketValues } from './scheduling.schemas';

export function mapCategoryToQueueServiceType(
  category: string,
): CreateQueueTicketValues['service_type'] {
  const upper = category.toUpperCase();
  if (upper === 'GROOMING') return 'GROOMING';
  if (
    upper === 'CONSULTATION' ||
    upper === 'VACCINATION' ||
    upper === 'SURGERY' ||
    upper === 'DIAGNOSTIC'
  ) {
    return 'CLINICAL';
  }
  return 'WALK_IN';
}

/**
 * Mengembalikan tanggal ISO `YYYY-MM-DD` sesuai zona waktu Indonesia Barat (`Asia/Jakarta`),
 * menghindari pergeseran tanggal UTC (`toISOString()`) pada jam 00:00–06:59 WIB.
 */
export function getLocalIsoDate(date: Date = new Date(), timeZone = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(date);
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function getTriageLevel(priority: number): QueueTriageLevel {
  if (priority >= 9) return QUEUE_TRIAGE_LEVELS[0]!;
  if (priority >= 6) return QUEUE_TRIAGE_LEVELS[1]!;
  if (priority >= 2) return QUEUE_TRIAGE_LEVELS[2]!;
  return QUEUE_TRIAGE_LEVELS[3]!;
}

export function formatQueueWaitTime(
  createdAt: string,
  nowMs: number,
): { minutes: number; label: string; severity: 'normal' | 'warn' | 'danger' } {
  const startMs = new Date(createdAt).getTime();
  if (Number.isNaN(startMs)) {
    return { minutes: 0, label: 'Baru masuk', severity: 'normal' };
  }
  const minutes = Math.max(0, Math.floor((nowMs - startMs) / 60_000));
  const severity: 'normal' | 'warn' | 'danger' =
    minutes >= 40 ? 'danger' : minutes >= 20 ? 'warn' : 'normal';
  if (minutes < 1) {
    return { minutes: 0, label: 'Baru masuk', severity: 'normal' };
  }
  if (minutes < 60) {
    return { minutes, label: `Menunggu ${minutes} mnt`, severity };
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return {
    minutes,
    label: rem > 0 ? `Menunggu ${hours}j ${rem}m` : `Menunggu ${hours} jam`,
    severity,
  };
}
