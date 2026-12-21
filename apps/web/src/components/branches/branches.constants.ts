import type { OperatingHourRow } from './branches.types';

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export function defaultWeekHours(): OperatingHourRow[] {
  return DAY_NAMES.map((_, day) => ({
    day_of_week: day,
    is_closed: false,
    open_time: '08:00',
    close_time: '20:00',
  }));
}

export function normalizeWeekHours(rows: OperatingHourRow[]): OperatingHourRow[] {
  const byDay = new Map(rows.map((r) => [r.day_of_week, r]));
  return DAY_NAMES.map((_, day) => {
    const found = byDay.get(day);
    if (!found) {
      return { day_of_week: day, is_closed: false, open_time: '08:00', close_time: '20:00' };
    }
    return {
      day_of_week: day,
      is_closed: found.is_closed,
      open_time: found.open_time ? found.open_time.slice(0, 5) : '08:00',
      close_time: found.close_time ? found.close_time.slice(0, 5) : '20:00',
    };
  });
}
