import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { normalizeSupportedCouriers } from './ecommerce.constants';
import type { UpsertBranchPublicProfileDto } from './ecommerce.dto';
import type { BookingDepositType, CourierProvider } from './ecommerce.types';

const SOCIAL_HANDLE_REGEX = /^[A-Za-z0-9._]{1,80}$/;
const MAX_SHIPPING_OR_DP_IDR = 10_000_000;
const MIN_RADIUS_KM = 0.5;
const MAX_RADIUS_KM = 100;
const ORDER_RESERVATION_TTL_MS = 24 * 60 * 60 * 1000;
const MONEY_SCALE = 10_000n;

export function isPublicFqdnHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return false;
  // Tolak IPv6 literal (termasuk [::1], [fe80::1], dll.)
  if (host.startsWith('[') || host.endsWith(']') || host.includes(':')) {
    return false;
  }
  // Tolak localhost & domain jaringan privat/internal
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  // Tolak IPv4 literal (termasuk 127.0.0.1, 10.*, 192.168.*, 169.254.*, maupun IP literal lainnya)
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return false;
  }
  if (!host.includes('.')) {
    return false;
  }
  const labels = host.split('.');
  if (labels.some((label) => !label || label.startsWith('-') || label.endsWith('-'))) {
    return false;
  }
  const tld = labels[labels.length - 1] ?? '';
  if (!/^[a-z]{2,}$/.test(tld) && !/^xn--[a-z0-9-]{2,}$/.test(tld)) {
    return false;
  }
  return true;
}

export function validateOptionalHttpUrl(
  raw: string | undefined,
  maxLength: number,
  field: string,
  fieldLabel: string,
): string | null | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field }],
      message: `${fieldLabel} maksimal ${maxLength} karakter.`,
    });
  }
  if (/\s/.test(trimmed)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field }],
      message: `${fieldLabel} tidak boleh mengandung spasi dan harus berupa URL http:// atau https:// yang valid.`,
    });
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field }],
      message: `Format ${fieldLabel} tidak valid. Gunakan URL lengkap yang diawali https:// atau http://.`,
    });
  }
  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    !isPublicFqdnHostname(parsed.hostname)
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field }],
      message: `Format ${fieldLabel} tidak valid. Gunakan domain publik lengkap dengan https:// atau http:// (bukan localhost atau alamat IP).`,
    });
  }
  return trimmed;
}

export function validateOptionalSocialHandle(
  raw: string | undefined,
  field: string,
  fieldLabel: string,
): string | null | undefined {
  if (raw === undefined) return undefined;
  const trimmedRaw = raw.trim();
  if (!trimmedRaw) return null;
  const stripped = trimmedRaw.replace(/^@+/, '');
  if (!stripped || !SOCIAL_HANDLE_REGEX.test(stripped)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field }],
      message: `Username ${fieldLabel} tidak valid. Gunakan huruf, angka, titik (.), atau garis bawah (_) tanpa spasi (maks. 80 karakter).`,
    });
  }
  return stripped;
}

export interface ValidatedStoreProfileInput {
  couriers: CourierProvider[];
  deliveryRadiusKm: string | null;
  baseShippingFee: string;
  requireBookingDeposit: boolean;
  bookingDepositType: BookingDepositType;
  bookingDepositValue: string;
  videoUrl: string | null | undefined;
  websiteUrl: string | null | undefined;
  instagramHandle: string | null | undefined;
  tiktokHandle: string | null | undefined;
}

export function validateStoreProfilePayload(
  dto: UpsertBranchPublicProfileDto,
): ValidatedStoreProfileInput {
  const couriers = normalizeSupportedCouriers(dto.supported_couriers ?? []);
  if (dto.accepts_ecommerce && couriers.length === 0) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      details: [{ field: 'supported_couriers', code: 'COURIER_REQUIRED' }],
      message: 'Pilih minimal 1 metode pengiriman/kurir ketika Belanja Toko Online aktif.',
    });
  }

  let deliveryRadiusKm: string | null = null;
  if (dto.delivery_radius_km !== undefined && dto.delivery_radius_km.trim() !== '') {
    const rad = Number(dto.delivery_radius_km);
    if (!Number.isFinite(rad) || rad < MIN_RADIUS_KM || rad > MAX_RADIUS_KM) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'delivery_radius_km' }],
        message: 'Radius layanan kurir cabang harus antara 0,5 km hingga 100 km.',
      });
    }
    deliveryRadiusKm = dto.delivery_radius_km.trim();
  }

  let baseShippingFee = '0';
  if (dto.base_shipping_fee !== undefined && dto.base_shipping_fee.trim() !== '') {
    const fee = Number(dto.base_shipping_fee);
    if (!Number.isFinite(fee) || fee < 0 || fee > MAX_SHIPPING_OR_DP_IDR) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'base_shipping_fee' }],
        message: 'Ongkir dasar kurir cabang harus antara Rp 0 hingga Rp 10.000.000.',
      });
    }
    baseShippingFee = dto.base_shipping_fee.trim();
  }

  const requireBookingDeposit = Boolean(dto.require_booking_deposit ?? false);
  const bookingDepositType: BookingDepositType =
    dto.booking_deposit_type === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED';
  const rawDpVal = dto.booking_deposit_value?.trim();
  const dpNum = rawDpVal !== undefined && rawDpVal !== '' ? Number(rawDpVal) : 0;

  if (requireBookingDeposit) {
    if (!Number.isFinite(dpNum) || dpNum <= 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Nominal atau persentase DP booking harus lebih besar dari 0 saat DP aktif.',
      });
    }
    if (bookingDepositType === 'PERCENTAGE' && (dpNum < 1 || dpNum > 100)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Persentase DP booking harus antara 1% hingga 100%.',
      });
    }
    if (bookingDepositType === 'FIXED' && dpNum > MAX_SHIPPING_OR_DP_IDR) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Nominal DP booking tetap maksimal Rp 10.000.000.',
      });
    }
  } else if (rawDpVal !== undefined && rawDpVal !== '') {
    if (!Number.isFinite(dpNum) || dpNum < 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Nilai DP booking tidak boleh negatif.',
      });
    }
    if (bookingDepositType === 'PERCENTAGE' && dpNum > 100) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Persentase DP booking maksimal 100%.',
      });
    }
    if (bookingDepositType === 'FIXED' && dpNum > MAX_SHIPPING_OR_DP_IDR) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        details: [{ field: 'booking_deposit_value' }],
        message: 'Nominal DP booking tetap maksimal Rp 10.000.000.',
      });
    }
  }

  const bookingDepositValue =
    rawDpVal !== undefined && rawDpVal !== '' && Number.isFinite(dpNum) ? rawDpVal : '0';

  const videoUrl = validateOptionalHttpUrl(dto.video_url, 500, 'video_url', 'URL video tur lokasi');
  const websiteUrl = validateOptionalHttpUrl(dto.website_url, 300, 'website_url', 'Website cabang');
  const instagramHandle = validateOptionalSocialHandle(
    dto.instagram_handle,
    'instagram_handle',
    'Instagram',
  );
  const tiktokHandle = validateOptionalSocialHandle(dto.tiktok_handle, 'tiktok_handle', 'TikTok');

  return {
    couriers,
    deliveryRadiusKm,
    baseShippingFee,
    requireBookingDeposit,
    bookingDepositType,
    bookingDepositValue,
    videoUrl,
    websiteUrl,
    instagramHandle,
    tiktokHandle,
  };
}

export function computeBookingDeposit(params: {
  grossPrice: number;
  discountAmount: number;
  requireBookingDeposit: boolean;
  depositType: BookingDepositType;
  depositValue: number;
}): { depositRequiredAmount: string; depositStatus: 'NOT_REQUIRED' | 'PENDING' } {
  const netPrice = Math.max(0, params.grossPrice - params.discountAmount);
  if (!params.requireBookingDeposit || netPrice <= 0) {
    return { depositRequiredAmount: '0.0000', depositStatus: 'NOT_REQUIRED' };
  }
  const safeVal = Math.max(0, params.depositValue);
  const computed =
    params.depositType === 'PERCENTAGE'
      ? Math.min(netPrice, Math.round((netPrice * safeVal) / 100))
      : Math.min(netPrice, safeVal);

  if (computed <= 0) {
    return { depositRequiredAmount: '0.0000', depositStatus: 'NOT_REQUIRED' };
  }
  return {
    depositRequiredAmount: computed.toFixed(4),
    depositStatus: 'PENDING',
  };
}

export function isStorefrontOrderPaymentExpired(params: {
  createdAt: Date | string;
  metaExpiresAt?: unknown;
  earliestReservationExpiresAt?: Date | string | null;
}): boolean {
  const now = Date.now();
  if (typeof params.metaExpiresAt === 'string' && params.metaExpiresAt.trim()) {
    const expMs = Date.parse(params.metaExpiresAt);
    if (!Number.isNaN(expMs) && expMs < now) return true;
  }
  if (params.earliestReservationExpiresAt) {
    const resExpMs = new Date(params.earliestReservationExpiresAt).getTime();
    if (!Number.isNaN(resExpMs) && resExpMs < now) return true;
  }
  const createdMs = new Date(params.createdAt).getTime();
  if (!Number.isNaN(createdMs) && now - createdMs > ORDER_RESERVATION_TTL_MS) {
    return true;
  }
  return false;
}

export function parseMoneyScaled(raw: string | number | null | undefined): bigint {
  if (raw === null || raw === undefined) return 0n;
  const trimmed = String(raw).trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return 0n;
  const whole = BigInt(match[1]!);
  const frac = BigInt((match[2] ?? '').slice(0, 4).padEnd(4, '0'));
  return whole * MONEY_SCALE + frac;
}

export function formatMoneyScaled(scaled: bigint): string {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  const whole = abs / MONEY_SCALE;
  const frac = abs % MONEY_SCALE;
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(4, '0')}`;
}

export interface StorefrontInvoiceLineDraftInput {
  description: string;
  quantity: string;
  unitPriceScaled: bigint;
  lineGrossScaled: bigint;
  isShipping?: boolean;
}

export interface AllocatedStorefrontInvoiceLine {
  description: string;
  quantity: string;
  unitPriceScaled: bigint;
  lineGrossScaled: bigint;
  discountScaled: bigint;
  lineTotalScaled: bigint;
  isShipping: boolean;
}

export interface StorefrontInvoiceAllocationResult {
  lines: AllocatedStorefrontInvoiceLine[];
  subtotalScaled: bigint;
  discountTotalScaled: bigint;
  grandTotalScaled: bigint;
}

/**
 * Mengalokasikan diskon voucher ke baris item faktur menggunakan aritmetika eksak BigInt (skala 10^4)
 * secara proporsional dengan sisa pembulatan tepat pada baris item diskon terakhir, sehingga:
 *   SUM(line.discountScaled) === discountTotalScaled
 *   SUM(line.lineTotalScaled) === grandTotalScaled
 *   0n <= line.discountScaled <= line.lineGrossScaled
 */
export function allocateStorefrontInvoiceLines(params: {
  itemLines: StorefrontInvoiceLineDraftInput[];
  shippingLine: StorefrontInvoiceLineDraftInput | null;
  orderDiscountScaled: bigint;
  fallbackTotalScaled: bigint;
  fallbackDescription: string;
}): StorefrontInvoiceAllocationResult {
  const normalizedItems: AllocatedStorefrontInvoiceLine[] = params.itemLines.map((item) => {
    const gross = item.lineGrossScaled > 0n ? item.lineGrossScaled : 0n;
    return {
      description: item.description,
      quantity: item.quantity,
      unitPriceScaled: item.unitPriceScaled > 0n ? item.unitPriceScaled : 0n,
      lineGrossScaled: gross,
      discountScaled: 0n,
      lineTotalScaled: gross,
      isShipping: false,
    };
  });

  let itemsGrossSum = 0n;
  const positiveIndices: number[] = [];
  for (let i = 0; i < normalizedItems.length; i++) {
    const gross = normalizedItems[i]!.lineGrossScaled;
    if (gross > 0n) {
      itemsGrossSum += gross;
      positiveIndices.push(i);
    }
  }

  const clampedDiscount =
    params.orderDiscountScaled > 0n
      ? params.orderDiscountScaled <= itemsGrossSum
        ? params.orderDiscountScaled
        : itemsGrossSum
      : 0n;

  if (clampedDiscount > 0n && itemsGrossSum > 0n && positiveIndices.length > 0) {
    let remaining = clampedDiscount;
    for (const idx of positiveIndices) {
      const line = normalizedItems[idx]!;
      const share = (clampedDiscount * line.lineGrossScaled) / itemsGrossSum;
      line.discountScaled = share;
      remaining -= share;
    }
    // Serap sisa pembulatan eksak mulai dari baris item diskon terakhir (tetap <= lineGrossScaled)
    for (let k = positiveIndices.length - 1; k >= 0 && remaining > 0n; k--) {
      const line = normalizedItems[positiveIndices[k]!]!;
      const capacity = line.lineGrossScaled - line.discountScaled;
      const add = remaining < capacity ? remaining : capacity;
      line.discountScaled += add;
      remaining -= add;
    }
    for (const line of normalizedItems) {
      line.lineTotalScaled = line.lineGrossScaled - line.discountScaled;
    }
  }

  const lines: AllocatedStorefrontInvoiceLine[] = [...normalizedItems];

  if (params.shippingLine && params.shippingLine.lineGrossScaled > 0n) {
    const shipGross = params.shippingLine.lineGrossScaled;
    lines.push({
      description: params.shippingLine.description,
      quantity: params.shippingLine.quantity,
      unitPriceScaled: shipGross,
      lineGrossScaled: shipGross,
      discountScaled: 0n,
      lineTotalScaled: shipGross,
      isShipping: true,
    });
  }

  if (lines.length === 0) {
    const fallbackGross = params.fallbackTotalScaled > 0n ? params.fallbackTotalScaled : 0n;
    lines.push({
      description: params.fallbackDescription,
      quantity: '1',
      unitPriceScaled: fallbackGross,
      lineGrossScaled: fallbackGross,
      discountScaled: 0n,
      lineTotalScaled: fallbackGross,
      isShipping: false,
    });
  }

  let subtotalScaled = 0n;
  let discountTotalScaled = 0n;
  let grandTotalScaled = 0n;
  for (const line of lines) {
    subtotalScaled += line.lineGrossScaled;
    discountTotalScaled += line.discountScaled;
    grandTotalScaled += line.lineTotalScaled;
  }

  return {
    lines,
    subtotalScaled,
    discountTotalScaled,
    grandTotalScaled,
  };
}
