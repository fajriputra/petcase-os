import crypto from 'node:crypto';
import { normalizeSupportedCouriers } from './ecommerce.constants';
import { evaluateBranchOpenStatus } from './ecommerce-geo.helpers';
import type { BookingDepositType, PublicDirectoryBranchView } from './ecommerce.types';

export function normalizeIdPhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0062')) return `62${digits.slice(4)}`;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

/**
 * Menghitung jarak permukaan bumi (Haversine) dalam kilometer antara dua koordinat GPS.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(r * c * 100) / 100;
}

export function generatePublicCode(prefix: 'ORD' | 'BKG'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export function mapDirectoryRow(
  row: Record<string, unknown>,
  origin?: { lat: number; lng: number },
): PublicDirectoryBranchView {
  const latStr = row.latitude != null ? String(row.latitude) : null;
  const lngStr = row.longitude != null ? String(row.longitude) : null;
  const lngNum = lngStr !== null && Number.isFinite(Number(lngStr)) ? Number(lngStr) : null;
  let distanceKm: number | null = null;
  if (row.distance_km != null && Number.isFinite(Number(row.distance_km))) {
    distanceKm = Math.round(Number(row.distance_km) * 100) / 100;
  } else if (origin && latStr !== null && lngStr !== null) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      distanceKm = haversineDistanceKm(origin.lat, origin.lng, lat, lng);
    }
  }
  const openStatus = evaluateBranchOpenStatus({
    is24Hours: Boolean(row.is_24_hours),
    operatingHoursJson: row.operating_hours_json,
    longitude: lngNum,
    province: row.province ? String(row.province) : null,
  });
  const rawCouriers = row.supported_couriers_json;
  const supportedCouriers = Array.isArray(rawCouriers)
    ? normalizeSupportedCouriers(rawCouriers.map((item) => String(item)))
    : ['SELF_PICKUP'];
  const rawDepositType = String(row.booking_deposit_type ?? 'FIXED').toUpperCase();
  const bookingDepositType: BookingDepositType =
    rawDepositType === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED';

  return {
    id: String(row.id),
    organization_id: String(row.organization_id),
    branch_id: String(row.branch_id),
    org_slug: String(row.org_slug),
    org_name: String(row.org_name),
    business_type: String(row.business_type),
    branch_code: String(row.branch_code),
    branch_name: String(row.branch_name),
    address: row.address ? String(row.address) : null,
    city: row.city ? String(row.city) : null,
    province: row.province ? String(row.province) : null,
    district: row.district ? String(row.district) : null,
    subdistrict: row.subdistrict ? String(row.subdistrict) : null,
    postal_code: row.postal_code ? String(row.postal_code) : null,
    biteship_area_id: row.biteship_area_id ? String(row.biteship_area_id) : null,
    phone: row.phone ? String(row.phone) : null,
    latitude: latStr,
    longitude: lngStr,
    distance_km: distanceKm,
    is_24_hours: Boolean(row.is_24_hours),
    is_emergency_ready: Boolean(row.is_emergency_ready),
    is_open_now: openStatus.is_open_now,
    open_status_label: openStatus.open_status_label,
    today_hours_label: openStatus.today_hours_label,
    is_listed: Boolean(row.is_listed),
    headline: row.headline ? String(row.headline) : null,
    description: row.description ? String(row.description) : null,
    accepts_online_booking: Boolean(row.accepts_online_booking),
    accepts_ecommerce: Boolean(row.accepts_ecommerce),
    require_booking_deposit: Boolean(row.require_booking_deposit),
    booking_deposit_type: bookingDepositType,
    booking_deposit_value: String(row.booking_deposit_value ?? '0.0000'),
    delivery_radius_km: row.delivery_radius_km != null ? String(row.delivery_radius_km) : null,
    supported_couriers: supportedCouriers,
    base_shipping_fee: String(row.base_shipping_fee ?? '0.0000'),
    average_rating: String(row.average_rating ?? '0.00'),
    review_count: Number(row.review_count ?? 0),
  };
}
