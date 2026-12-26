/**
 * Generator iCalendar RFC 5545 (`.ics`) & tautan 1-klik Google Calendar tanpa dependensi eksternal.
 * Mendukung event bertanggal-waktu (UTC), event seharian (all-day untuk vaksin/boarding),
 * METHOD:REQUEST / CANCEL / PUBLISH, dan dual VALARM pengingat otomatis.
 */

export interface IcsAlarmSpec {
  /** Durasi mundur sebelum jadwal, mis. '-PT24H', '-PT1H', '-P7D', '-P1D'. */
  trigger: string;
  description: string;
}

export interface IcsEventInput {
  uid: string;
  summary: string;
  description?: string | null;
  location?: string | null;
  startsAt: Date;
  endsAt: Date;
  allDay?: boolean;
  status?: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED';
  sequence?: number;
  url?: string | null;
  organizerEmail?: string;
  organizerName?: string;
  attendeeEmail?: string;
  attendeeName?: string;
  alarms?: readonly IcsAlarmSpec[];
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Melipat baris panjang sesuai RFC 5545 bagian 3.1 (maks ~75 oktet per baris). */
export function foldIcsLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 74) {
    return line;
  }
  const chunks: string[] = [];
  let current = '';
  let maxBytes = 74;
  for (const ch of line) {
    const next = current + ch;
    if (Buffer.byteLength(next, 'utf8') > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ` ${ch}`;
      maxBytes = 74;
    } else {
      current = next;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n');
}

export function formatIcsUtc(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

export function formatIcsDateOnly(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}`;
}

function buildVEventLines(ev: IcsEventInput, dtStamp: string): string[] {
  const lines: string[] = [
    'BEGIN:VEVENT',
    `UID:${ev.uid}`,
    `DTSTAMP:${dtStamp}`,
  ];

  if (ev.allDay) {
    const startStr = formatIcsDateOnly(ev.startsAt);
    const endDate =
      ev.endsAt > ev.startsAt
        ? ev.endsAt
        : new Date(ev.startsAt.getTime() + 24 * 60 * 60 * 1000);
    lines.push(`DTSTART;VALUE=DATE:${startStr}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(endDate)}`);
  } else {
    const endSafe =
      ev.endsAt > ev.startsAt ? ev.endsAt : new Date(ev.startsAt.getTime() + 30 * 60 * 1000);
    lines.push(`DTSTART:${formatIcsUtc(ev.startsAt)}`);
    lines.push(`DTEND:${formatIcsUtc(endSafe)}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
  if (ev.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description.trim())}`);
  }
  if (ev.location?.trim()) {
    lines.push(`LOCATION:${escapeIcsText(ev.location.trim())}`);
  }
  if (ev.url?.trim()) {
    lines.push(`URL:${ev.url.trim()}`);
  }
  if (ev.organizerEmail?.trim()) {
    const cn = ev.organizerName ? `;CN=${escapeIcsText(ev.organizerName)}` : '';
    lines.push(`ORGANIZER${cn}:mailto:${ev.organizerEmail.trim()}`);
  }
  if (ev.attendeeEmail?.trim()) {
    const cn = ev.attendeeName ? `;CN=${escapeIcsText(ev.attendeeName)}` : '';
    lines.push(
      `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE${cn}:mailto:${ev.attendeeEmail.trim()}`,
    );
  }

  lines.push(`STATUS:${ev.status ?? 'CONFIRMED'}`);
  lines.push(`SEQUENCE:${Math.max(0, Math.floor(ev.sequence ?? 0))}`);

  const alarms =
    ev.status === 'CANCELLED'
      ? []
      : (ev.alarms ??
        (ev.allDay
          ? [
              { trigger: '-P7D', description: `Pengingat 7 hari lagi: ${ev.summary}` },
              { trigger: '-P1D', description: `Pengingat besok: ${ev.summary}` },
            ]
          : [
              { trigger: '-PT24H', description: `Pengingat H-1: ${ev.summary}` },
              { trigger: '-PT1H', description: `Pengingat 1 jam lagi: ${ev.summary}` },
            ]));

  for (const alarm of alarms) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:${alarm.trigger}`,
      `DESCRIPTION:${escapeIcsText(alarm.description)}`,
      'END:VALARM',
    );
  }

  lines.push('END:VEVENT');
  return lines;
}

/** Membangun satu berkas feed kalender lengkap (`METHOD:PUBLISH`) untuk langganan `webcal://`. */
export function buildIcsFeedCalendar(params: {
  calendarName: string;
  calendarDescription?: string;
  events: readonly IcsEventInput[];
  now?: Date;
}): string {
  const dtStamp = formatIcsUtc(params.now ?? new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pawsnora//Jadwal Layanan Hewan//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(params.calendarName)}`,
    'X-WR-TIMEZONE:Asia/Jakarta',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  if (params.calendarDescription) {
    lines.push(`X-WR-CALDESC:${escapeIcsText(params.calendarDescription)}`);
  }

  for (const ev of params.events) {
    lines.push(...buildVEventLines(ev, dtStamp));
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Membangun undangan kalender tunggal untuk lampiran email (`METHOD:REQUEST` atau `METHOD:CANCEL`). */
export function buildIcsInvite(params: {
  method: 'REQUEST' | 'CANCEL';
  event: IcsEventInput;
  now?: Date;
}): string {
  const dtStamp = formatIcsUtc(params.now ?? new Date());
  const ev: IcsEventInput =
    params.method === 'CANCEL' ? { ...params.event, status: 'CANCELLED' } : params.event;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pawsnora//Jadwal Layanan Hewan//ID',
    'CALSCALE:GREGORIAN',
    `METHOD:${params.method}`,
    ...buildVEventLines(ev, dtStamp),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Membangun tautan 1-klik "Tambahkan ke Google Calendar" (tanpa OAuth). */
export function buildGoogleCalendarTemplateUrl(params: {
  title: string;
  startsAt: Date;
  endsAt: Date;
  allDay?: boolean;
  details?: string | null;
  location?: string | null;
}): string {
  const dates = params.allDay
    ? `${formatIcsDateOnly(params.startsAt)}/${formatIcsDateOnly(
        params.endsAt > params.startsAt
          ? params.endsAt
          : new Date(params.startsAt.getTime() + 24 * 60 * 60 * 1000),
      )}`
    : `${formatIcsUtc(params.startsAt)}/${formatIcsUtc(
        params.endsAt > params.startsAt
          ? params.endsAt
          : new Date(params.startsAt.getTime() + 30 * 60 * 1000),
      )}`;

  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates,
  });
  if (params.details?.trim()) qs.set('details', params.details.trim());
  if (params.location?.trim()) qs.set('location', params.location.trim());
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}
