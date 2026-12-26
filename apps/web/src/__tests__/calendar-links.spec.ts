import { describe, expect, it } from 'vitest';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';

describe('buildGoogleCalendarUrl', () => {
  it('membangun tautan Google Calendar bertanggal-waktu dengan durasi bawaan 60 menit', () => {
    const url = buildGoogleCalendarUrl({
      title: 'Grooming: Mochi',
      startsAt: '2026-12-28T03:00:00.000Z',
      location: 'Klinik Nusantara, Jakarta Selatan',
      details: 'Booking #BKG-001',
    });

    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('action=TEMPLATE');
    expect(url).toContain('dates=20261228T030000Z%2F20261228T040000Z');
    expect(url).toContain('location=Klinik+Nusantara');
  });

  it('membangun tautan event seharian (all-day) untuk pengingat booster vaksin', () => {
    const url = buildGoogleCalendarUrl({
      title: 'Booster Vaksin Tricat: Mochi',
      startsAt: '2027-01-15',
      allDay: true,
    });

    expect(url).toContain('dates=20270115%2F20270116');
  });
});
