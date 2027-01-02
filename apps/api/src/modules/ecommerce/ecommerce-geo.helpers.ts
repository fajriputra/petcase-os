export interface GeoBoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface IndonesiaTimezoneInfo {
  code: 'WIB' | 'WITA' | 'WIT';
  offsetHours: number;
}

export interface BranchOpenStatus {
  is_open_now: boolean;
  open_status_label: string;
  today_hours_label: string | null;
}

interface RawOperatingHour {
  day_of_week?: unknown;
  is_closed?: unknown;
  open_time?: unknown;
  close_time?: unknown;
}

const WIT_PROVINCE_KEYWORDS = ['papua', 'maluku'];
const WITA_PROVINCE_KEYWORDS = [
  'bali',
  'nusa tenggara',
  'sulawesi',
  'gorontalo',
  'kalimantan selatan',
  'kalimantan timur',
  'kalimantan utara',
];

/**
 * Menentukan zona waktu Indonesia (WIB/WITA/WIT) berdasarkan provinsi atau bujur (longitude).
 */
export function resolveIndonesiaTimezone(
  longitude?: number | null,
  province?: string | null,
): IndonesiaTimezoneInfo {
  const normalizedProv = (province ?? '').trim().toLowerCase();
  if (normalizedProv) {
    if (WIT_PROVINCE_KEYWORDS.some((kw) => normalizedProv.includes(kw))) {
      return { code: 'WIT', offsetHours: 9 };
    }
    if (WITA_PROVINCE_KEYWORDS.some((kw) => normalizedProv.includes(kw))) {
      return { code: 'WITA', offsetHours: 8 };
    }
  }
  if (typeof longitude === 'number' && Number.isFinite(longitude)) {
    if (longitude >= 127.5) return { code: 'WIT', offsetHours: 9 };
    if (longitude >= 115.0) return { code: 'WITA', offsetHours: 8 };
  }
  return { code: 'WIB', offsetHours: 7 };
}

function parseTimeToMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatHm(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match || !match[1] || !match[2]) return null;
  const rawHour = Number(match[1]);
  const minutes = match[2];
  if (!Number.isInteger(rawHour) || rawHour < 0 || rawHour > 24) return null;
  const normalizedHour = rawHour === 24 ? 0 : rawHour;
  const period = normalizedHour >= 12 ? 'PM' : 'AM';
  const hour12 = normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  return `${String(hour12).padStart(2, '0')}:${minutes} ${period}`;
}

/**
 * Mengevaluasi apakah cabang sedang buka saat ini berdasarkan `is_24_hours` dan `operating_hours_json`
 * dalam zona waktu lokal cabang (WIB / WITA / WIT).
 */
export function evaluateBranchOpenStatus(params: {
  is24Hours: boolean;
  operatingHoursJson: unknown;
  longitude?: number | null;
  province?: string | null;
  now?: Date;
}): BranchOpenStatus {
  const tz = resolveIndonesiaTimezone(params.longitude, params.province);
  const now = params.now ?? new Date();
  const localMs = now.getTime() + tz.offsetHours * 3600 * 1000;
  const localDate = new Date(localMs);
  const todayDay = localDate.getUTCDay(); // 0 = Minggu ... 6 = Sabtu
  const currentMinutes = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();

  const rawList = Array.isArray(params.operatingHoursJson)
    ? (params.operatingHoursJson as RawOperatingHour[])
    : [];

  const byDay = new Map<number, RawOperatingHour>();
  for (const row of rawList) {
    const day = Number(row.day_of_week);
    if (Number.isInteger(day) && day >= 0 && day <= 6) {
      byDay.set(day, row);
    }
  }

  const todayRow = byDay.get(todayDay);

  if (params.is24Hours) {
    // Hormati penutupan eksplisit hari ini pada Jam Operasional 7 Hari (mis. libur hari Minggu)
    if (todayRow?.is_closed === true) {
      return {
        is_open_now: false,
        open_status_label: 'Tutup hari ini',
        today_hours_label: 'Tutup',
      };
    }
    return {
      is_open_now: true,
      open_status_label: 'Buka 24 Jam',
      today_hours_label: 'Buka 24 Jam',
    };
  }

  if (rawList.length === 0) {
    // Fallback wajar bila profil publik belum menyimpan rincian jam: 08:00 AM–08:00 PM lokal
    const fallbackOpen = currentMinutes >= 8 * 60 && currentMinutes < 20 * 60;
    return {
      is_open_now: fallbackOpen,
      open_status_label: fallbackOpen
        ? `Buka · Tutup 08:00 PM ${tz.code}`
        : `Tutup · Buka 08:00 AM ${tz.code}`,
      today_hours_label: `08:00 AM – 08:00 PM ${tz.code}`,
    };
  }

  // Periksa jadwal hari sebelumnya bila melewati tengah malam (mis. 18:00 - 02:00)
  const yesterdayDay = (todayDay + 6) % 7;
  const yesterdayRow = byDay.get(yesterdayDay);
  if (yesterdayRow && !yesterdayRow.is_closed) {
    const yOpen = parseTimeToMinutes(yesterdayRow.open_time);
    const yClose = parseTimeToMinutes(yesterdayRow.close_time);
    if (yOpen !== null && yClose !== null && yClose <= yOpen && currentMinutes < yClose) {
      const closeLabel = formatHm(yesterdayRow.close_time) ?? '';
      return {
        is_open_now: true,
        open_status_label: `Buka · Tutup ${closeLabel} ${tz.code}`,
        today_hours_label: `${formatHm(yesterdayRow.open_time) ?? ''} – ${closeLabel} ${tz.code}`,
      };
    }
  }

  if (!todayRow || todayRow.is_closed) {
    return {
      is_open_now: false,
      open_status_label: 'Tutup hari ini',
      today_hours_label: 'Tutup',
    };
  }

  const openMin = parseTimeToMinutes(todayRow.open_time);
  const closeMin = parseTimeToMinutes(todayRow.close_time);
  const openLabel = formatHm(todayRow.open_time);
  const closeLabel = formatHm(todayRow.close_time);

  if (openMin === null || closeMin === null || !openLabel || !closeLabel) {
    return {
      is_open_now: false,
      open_status_label: 'Jadwal tidak tersedia',
      today_hours_label: null,
    };
  }

  const hoursRange = `${openLabel} – ${closeLabel} ${tz.code}`;
  const isOvernight = closeMin <= openMin;
  const isOpen = isOvernight
    ? currentMinutes >= openMin || currentMinutes < closeMin
    : currentMinutes >= openMin && currentMinutes < closeMin;

  if (isOpen) {
    return {
      is_open_now: true,
      open_status_label: `Buka · Tutup ${closeLabel} ${tz.code}`,
      today_hours_label: hoursRange,
    };
  }

  if (currentMinutes < openMin) {
    return {
      is_open_now: false,
      open_status_label: `Tutup · Buka ${openLabel} ${tz.code}`,
      today_hours_label: hoursRange,
    };
  }

  return {
    is_open_now: false,
    open_status_label: `Tutup · Buka besok`,
    today_hours_label: hoursRange,
  };
}

/**
 * Menghitung bounding box koordinat (minLat/maxLat/minLng/maxLng) untuk pre-filter indeks PostgreSQL
 * sebelum perhitungan Haversine akurat.
 */
export function computeGeoBoundingBox(lat: number, lng: number, radiusKm: number): GeoBoundingBox {
  const safeRadius = Math.max(0.25, Math.min(radiusKm, 2000));
  const latDelta = safeRadius / 111.32;
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.05);
  const lngDelta = safeRadius / (111.32 * cosLat);
  return {
    minLat: Math.max(-90, lat - latDelta),
    maxLat: Math.min(90, lat + latDelta),
    minLng: Math.max(-180, lng - lngDelta),
    maxLng: Math.min(180, lng + lngDelta),
  };
}
