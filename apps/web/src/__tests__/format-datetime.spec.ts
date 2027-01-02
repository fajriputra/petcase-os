import { describe, expect, it } from 'vitest';
import { formatDateTime, formatHmToAmPm, formatTimeAmPm } from '@/lib/format';

describe('formatDateTime, formatTimeAmPm & formatHmToAmPm', () => {
  it('memformat jam 24-jam HH:mm dan HH:mm:ss ke AM/PM secara akurat', () => {
    expect(formatHmToAmPm('00:00')).toBe('12:00 AM');
    expect(formatHmToAmPm('08:00')).toBe('08:00 AM');
    expect(formatHmToAmPm('08:30:00')).toBe('08:30 AM');
    expect(formatHmToAmPm('12:00')).toBe('12:00 PM');
    expect(formatHmToAmPm('12:45')).toBe('12:45 PM');
    expect(formatHmToAmPm('20:30')).toBe('08:30 PM');
    expect(formatHmToAmPm('23:59')).toBe('11:59 PM');
    expect(formatHmToAmPm('24:00')).toBe('12:00 AM');
  });

  it('aman untuk nilai yang sudah ber-AM/PM, kosong, null, atau undefined', () => {
    expect(formatHmToAmPm('08:00 AM')).toBe('08:00 AM');
    expect(formatHmToAmPm('8:30 pm')).toBe('08:30 PM');
    expect(formatHmToAmPm('')).toBe('-');
    expect(formatHmToAmPm('   ')).toBe('-');
    expect(formatHmToAmPm(null)).toBe('-');
    expect(formatHmToAmPm(undefined)).toBe('-');
  });

  it('memformat timestamp ke format jam AM/PM sesuai zona waktu', () => {
    // 2027-01-01T02:30:00.000Z = 09:30 AM WIB (UTC+7)
    expect(formatTimeAmPm('2027-01-01T02:30:00.000Z', 'Asia/Jakarta')).toBe('09:30 AM');
    // 2027-01-01T09:45:00.000Z = 05:45 PM WITA (UTC+8)
    expect(formatTimeAmPm('2027-01-01T09:45:00.000Z', 'Asia/Makassar')).toBe('05:45 PM');
    expect(formatTimeAmPm(null)).toBe('-');
    expect(formatTimeAmPm(undefined)).toBe('-');
  });

  it('memformat tanggal dan jam secara konsisten dengan AM/PM', () => {
    const wib = formatDateTime('2027-01-01T02:30:00.000Z', 'Asia/Jakarta');
    expect(wib).toContain('2027');
    expect(wib).toContain('09:30 AM');

    const wita = formatDateTime('2027-01-01T09:45:00.000Z', 'Asia/Makassar');
    expect(wita).toContain('2027');
    expect(wita).toContain('05:45 PM');

    expect(formatDateTime(null)).toBe('-');
    expect(formatDateTime(undefined)).toBe('-');
  });
});
