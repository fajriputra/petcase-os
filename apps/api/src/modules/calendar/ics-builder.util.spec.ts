import {
  buildGoogleCalendarTemplateUrl,
  buildIcsFeedCalendar,
  buildIcsInvite,
  escapeIcsText,
  foldIcsLine,
} from './ics-builder.util';

describe('ics-builder.util', () => {
  const startsAt = new Date('2026-12-28T03:00:00.000Z');
  const endsAt = new Date('2026-12-28T04:00:00.000Z');
  const now = new Date('2026-12-26T07:00:00.000Z');

  it('escapes RFC 5545 special characters and folds long lines cleanly', () => {
    expect(escapeIcsText('Grooming, mandi; anti-kutu\nCabang A\\B')).toBe(
      'Grooming\\, mandi\\; anti-kutu\\nCabang A\\\\B',
    );
    const longLine = `DESCRIPTION:${'A'.repeat(120)}`;
    const folded = foldIcsLine(longLine);
    expect(folded).toContain('\r\n ');
    for (const part of folded.split('\r\n')) {
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
  });

  it('builds REQUEST invite with dual VALARM reminders and CRLF endings', () => {
    const ics = buildIcsInvite({
      method: 'REQUEST',
      now,
      event: {
        uid: 'appointment-123@pawsnora.com',
        summary: 'Grooming: Mochi (Klinik Nusantara)',
        description: 'Harap datang 10 menit sebelum jadwal.',
        location: 'Cabang Kemang, Jakarta Selatan',
        startsAt,
        endsAt,
        sequence: 1,
      },
    });

    expect(ics).toContain('METHOD:REQUEST\r\n');
    expect(ics).toContain('UID:appointment-123@pawsnora.com\r\n');
    expect(ics).toContain('DTSTART:20261228T030000Z\r\n');
    expect(ics).toContain('DTEND:20261228T040000Z\r\n');
    expect(ics).toContain('SEQUENCE:1\r\n');
    expect(ics).toContain('TRIGGER:-PT24H\r\n');
    expect(ics).toContain('TRIGGER:-PT1H\r\n');
  });

  it('builds CANCEL invite with STATUS:CANCELLED and no alarms', () => {
    const ics = buildIcsInvite({
      method: 'CANCEL',
      now,
      event: {
        uid: 'appointment-123@pawsnora.com',
        summary: 'Grooming: Mochi',
        startsAt,
        endsAt,
        sequence: 2,
      },
    });

    expect(ics).toContain('METHOD:CANCEL\r\n');
    expect(ics).toContain('STATUS:CANCELLED\r\n');
    expect(ics).not.toContain('BEGIN:VALARM');
  });

  it('builds all-day vaccination booster events in feed with H-7 and H-1 alarms', () => {
    const feed = buildIcsFeedCalendar({
      calendarName: 'Pawsnora — Jadwal Anabul',
      now,
      events: [
        {
          uid: 'vaccination-456@pawsnora.com',
          summary: 'Booster Vaksin Tricat: Mochi',
          startsAt: new Date('2027-01-15T00:00:00.000Z'),
          endsAt: new Date('2027-01-16T00:00:00.000Z'),
          allDay: true,
        },
      ],
    });

    expect(feed).toContain('METHOD:PUBLISH\r\n');
    expect(feed).toContain('DTSTART;VALUE=DATE:20270115\r\n');
    expect(feed).toContain('DTEND;VALUE=DATE:20270116\r\n');
    expect(feed).toContain('TRIGGER:-P7D\r\n');
    expect(feed).toContain('TRIGGER:-P1D\r\n');
  });

  it('generates valid 1-click Google Calendar template URL', () => {
    const url = buildGoogleCalendarTemplateUrl({
      title: 'Grooming: Mochi',
      startsAt,
      endsAt,
      location: 'Klinik Nusantara',
      details: 'Booking #BKG-001',
    });
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('action=TEMPLATE');
    expect(url).toContain('dates=20261228T030000Z%2F20261228T040000Z');
  });
});
