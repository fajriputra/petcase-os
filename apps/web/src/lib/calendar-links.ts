export interface GoogleCalendarUrlInput {
  title: string;
  startsAt: string | Date;
  endsAt?: string | Date | null;
  allDay?: boolean;
  details?: string | null;
  location?: string | null;
  defaultDurationMinutes?: number;
}

function toUtcCompact(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

function toDateOnlyCompact(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}`;
}

/**
 * Membangun URL 1-klik resmi Google Calendar (`action=TEMPLATE`) yang langsung
 * mengisi judul, tanggal/jam, lokasi cabang, dan catatan layanan tanpa butuh OAuth.
 */
export function buildGoogleCalendarUrl(input: GoogleCalendarUrlInput): string {
  const start = input.startsAt instanceof Date ? input.startsAt : new Date(input.startsAt);
  if (Number.isNaN(start.getTime())) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  }

  let dates: string;
  if (input.allDay) {
    const rawEnd = input.endsAt
      ? input.endsAt instanceof Date
        ? input.endsAt
        : new Date(input.endsAt)
      : null;
    const end =
      rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd > start
        ? rawEnd
        : new Date(start.getTime() + 24 * 60 * 60 * 1000);
    dates = `${toDateOnlyCompact(start)}/${toDateOnlyCompact(end)}`;
  } else {
    const fallbackMs = Math.max(15, input.defaultDurationMinutes ?? 60) * 60_000;
    const rawEnd = input.endsAt
      ? input.endsAt instanceof Date
        ? input.endsAt
        : new Date(input.endsAt)
      : null;
    const end =
      rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd > start
        ? rawEnd
        : new Date(start.getTime() + fallbackMs);
    dates = `${toUtcCompact(start)}/${toUtcCompact(end)}`;
  }

  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title,
    dates,
  });
  if (input.details?.trim()) qs.set('details', input.details.trim());
  if (input.location?.trim()) qs.set('location', input.location.trim());
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}
