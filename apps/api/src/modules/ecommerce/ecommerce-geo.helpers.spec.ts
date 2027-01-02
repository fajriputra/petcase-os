import {
  computeGeoBoundingBox,
  evaluateBranchOpenStatus,
  resolveIndonesiaTimezone,
} from './ecommerce-geo.helpers';

describe('ecommerce-geo.helpers', () => {
  it('mengenali zona waktu Indonesia WIB, WITA, dan WIT dengan akurat', () => {
    expect(resolveIndonesiaTimezone(106.8456, 'DKI Jakarta')).toEqual({
      code: 'WIB',
      offsetHours: 7,
    });
    expect(resolveIndonesiaTimezone(115.2126, 'Bali')).toEqual({
      code: 'WITA',
      offsetHours: 8,
    });
    expect(resolveIndonesiaTimezone(140.7181, 'Papua')).toEqual({
      code: 'WIT',
      offsetHours: 9,
    });
  });

  it('menandai cabang 24 jam selalu buka kecuali hari ini secara eksplisit ditandai tutup', () => {
    const openStatus = evaluateBranchOpenStatus({
      is24Hours: true,
      operatingHoursJson: [],
      now: new Date('2026-12-25T20:30:00Z'), // 03:30 WIB
    });
    expect(openStatus.is_open_now).toBe(true);
    expect(openStatus.open_status_label).toBe('Buka 24 Jam');

    // 2026-12-27 adalah hari Minggu (day_of_week = 0)
    const closedSunday = evaluateBranchOpenStatus({
      is24Hours: true,
      province: 'DKI Jakarta',
      operatingHoursJson: [
        { day_of_week: 0, is_closed: true, open_time: null, close_time: null },
        { day_of_week: 1, is_closed: false, open_time: '00:00', close_time: '23:59' },
      ],
      now: new Date('2026-12-27T11:00:00Z'), // 18:00 WIB Minggu
    });
    expect(closedSunday.is_open_now).toBe(false);
    expect(closedSunday.open_status_label).toBe('Tutup hari ini');
    expect(closedSunday.today_hours_label).toBe('Tutup');
  });

  it('menghitung status buka/tutup berdasarkan jadwal hari lokal WIB', () => {
    // 2026-12-25 adalah hari Jumat (day_of_week = 5)
    // 04:00 UTC = 11:00 WIB (sedang buka)
    const openNow = evaluateBranchOpenStatus({
      is24Hours: false,
      province: 'DKI Jakarta',
      longitude: 106.82,
      operatingHoursJson: [
        { day_of_week: 5, is_closed: false, open_time: '08:00', close_time: '21:00' },
      ],
      now: new Date('2026-12-25T04:00:00Z'),
    });
    expect(openNow.is_open_now).toBe(true);
    expect(openNow.open_status_label).toBe('Buka · Tutup 09:00 PM WIB');
    expect(openNow.today_hours_label).toBe('08:00 AM – 09:00 PM WIB');

    // 15:00 UTC = 22:00 WIB (sudah tutup)
    const closedNow = evaluateBranchOpenStatus({
      is24Hours: false,
      province: 'DKI Jakarta',
      longitude: 106.82,
      operatingHoursJson: [
        { day_of_week: 5, is_closed: false, open_time: '08:00', close_time: '21:00' },
      ],
      now: new Date('2026-12-25T15:00:00Z'),
    });
    expect(closedNow.is_open_now).toBe(false);
    expect(closedNow.open_status_label).toContain('Tutup');
    expect(closedNow.today_hours_label).toBe('08:00 AM – 09:00 PM WIB');

    // Fallback tanpa rincian jam operasional juga memakai format AM/PM
    const fallbackOpen = evaluateBranchOpenStatus({
      is24Hours: false,
      province: 'Bali',
      operatingHoursJson: [],
      now: new Date('2026-12-25T02:00:00Z'), // 10:00 WITA
    });
    expect(fallbackOpen.is_open_now).toBe(true);
    expect(fallbackOpen.open_status_label).toBe('Buka · Tutup 08:00 PM WITA');
    expect(fallbackOpen.today_hours_label).toBe('08:00 AM – 08:00 PM WITA');
  });

  it('mendukung cabang tutup hari libur dan jam melewati tengah malam', () => {
    const closedDay = evaluateBranchOpenStatus({
      is24Hours: false,
      province: 'Jawa Barat',
      operatingHoursJson: [{ day_of_week: 5, is_closed: true, open_time: null, close_time: null }],
      now: new Date('2026-12-25T05:00:00Z'),
    });
    expect(closedDay.is_open_now).toBe(false);
    expect(closedDay.open_status_label).toBe('Tutup hari ini');

    // Kamis (4) buka 18:00 - 02:00; cek Jumat (5) jam 01:00 WIB (= Kamis 18:00 UTC)
    const overnight = evaluateBranchOpenStatus({
      is24Hours: false,
      province: 'DKI Jakarta',
      operatingHoursJson: [
        { day_of_week: 4, is_closed: false, open_time: '18:00', close_time: '02:00' },
        { day_of_week: 5, is_closed: false, open_time: '09:00', close_time: '17:00' },
      ],
      now: new Date('2026-12-24T18:00:00Z'),
    });
    expect(overnight.is_open_now).toBe(true);
    expect(overnight.open_status_label).toBe('Buka · Tutup 02:00 AM WIB');
    expect(overnight.today_hours_label).toBe('06:00 PM – 02:00 AM WIB');
  });

  it('menghitung bounding box spasial yang mencakup radius secara simetris', () => {
    const box = computeGeoBoundingBox(-6.2088, 106.8456, 10);
    expect(box.minLat).toBeLessThan(-6.2088);
    expect(box.maxLat).toBeGreaterThan(-6.2088);
    expect(box.minLng).toBeLessThan(106.8456);
    expect(box.maxLng).toBeGreaterThan(106.8456);
    expect(box.maxLat - box.minLat).toBeCloseTo(20 / 111.32, 2);
  });
});
