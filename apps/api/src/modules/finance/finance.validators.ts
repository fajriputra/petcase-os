import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { LoyaltyTierConfig } from './finance.types';

const VOUCHER_CODE_REGEX = /^[A-Za-z0-9_-]{3,40}$/;

function throwBusinessRule(message: string, field?: string, detailCode?: string): never {
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'BUSINESS_RULE_VIOLATION',
    message,
    ...(field || detailCode
      ? {
          details: [
            {
              ...(field ? { field } : {}),
              ...(detailCode ? { code: detailCode } : {}),
              message,
            },
          ],
        }
      : {}),
  });
}

export const MONEY_SCALE = 10_000n;
export const QTY_SCALE = 1_000_000n;

export function parseMoneyScaled(raw: string | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return null;
  const whole = BigInt(match[1]!);
  const frac = BigInt((match[2] ?? '').slice(0, 4).padEnd(4, '0'));
  return whole * MONEY_SCALE + frac;
}

export function parseQtyMicros(raw: string | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return null;
  const whole = BigInt(match[1]!);
  const frac = BigInt((match[2] ?? '').slice(0, 6).padEnd(6, '0'));
  return whole * QTY_SCALE + frac;
}

export function formatMoneyScaled(scaled: bigint): string {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  const whole = abs / MONEY_SCALE;
  const frac = abs % MONEY_SCALE;
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(4, '0')}`;
}

export function computeLineGrossScaled(qtyMicros: bigint, unitPriceScaled: bigint): bigint {
  // qtyMicros (10^6) * unitPriceScaled (10^4) = 10^10 -> round half-up to 10^4
  return (qtyMicros * unitPriceScaled + 500_000n) / 1_000_000n;
}

export interface LineTaxCalculation {
  taxAmountScaled: bigint;
  lineTotalScaled: bigint;
  headerSubtotalContribScaled: bigint;
}

export function computeLineTaxScaled(params: {
  lineGrossScaled: bigint;
  discountScaled: bigint;
  taxRatePercentScaled: bigint;
  isInclusive: boolean;
}): LineTaxCalculation {
  const netBaseScaled =
    params.lineGrossScaled > params.discountScaled
      ? params.lineGrossScaled - params.discountScaled
      : 0n;
  if (params.taxRatePercentScaled <= 0n || netBaseScaled <= 0n) {
    return {
      taxAmountScaled: 0n,
      lineTotalScaled: netBaseScaled,
      headerSubtotalContribScaled: params.lineGrossScaled,
    };
  }
  if (params.isInclusive) {
    const denom = 1_000_000n + params.taxRatePercentScaled;
    const taxAmountScaled = (netBaseScaled * params.taxRatePercentScaled + denom / 2n) / denom;
    return {
      taxAmountScaled,
      lineTotalScaled: netBaseScaled,
      headerSubtotalContribScaled: params.lineGrossScaled - taxAmountScaled,
    };
  }
  const taxAmountScaled = (netBaseScaled * params.taxRatePercentScaled + 500_000n) / 1_000_000n;
  return {
    taxAmountScaled,
    lineTotalScaled: netBaseScaled + taxAmountScaled,
    headerSubtotalContribScaled: params.lineGrossScaled,
  };
}

export function allocateDiscountProportionally(
  lineGrossList: readonly bigint[],
  totalDiscount: bigint,
): bigint[] {
  const result = lineGrossList.map(() => 0n);
  if (totalDiscount <= 0n) return result;
  const grossSum = lineGrossList.reduce((acc, v) => acc + v, 0n);
  if (grossSum <= 0n) return result;
  const cappedTotal = totalDiscount > grossSum ? grossSum : totalDiscount;

  let distributed = 0n;
  for (let i = 0; i < lineGrossList.length; i++) {
    const g = lineGrossList[i]!;
    if (g <= 0n) continue;
    const share = (cappedTotal * g) / grossSum;
    const bounded = share > g ? g : share;
    result[i] = bounded;
    distributed += bounded;
  }

  let remainder = cappedTotal - distributed;
  for (let i = lineGrossList.length - 1; i >= 0 && remainder > 0n; i--) {
    const room = lineGrossList[i]! - result[i]!;
    if (room <= 0n) continue;
    const add = remainder < room ? remainder : room;
    result[i] = result[i]! + add;
    remainder -= add;
  }

  return result;
}

export function formatDateInTimeZone(date: Date, timeZone = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

export function assertValidExpensePayload(input: {
  category: string;
  description: string;
  amount: string;
  incurredDate: string;
  todayDate: string;
}): void {
  const category = input.category.trim();
  if (category.length < 2 || category.length > 80) {
    throwBusinessRule('Kategori biaya harus terdiri dari 2 hingga 80 karakter.', 'category');
  }

  const description = input.description.trim();
  if (description.length < 3 || description.length > 500) {
    throwBusinessRule('Deskripsi biaya minimal 3 karakter.', 'description');
  }

  const amountNum = Number(input.amount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throwBusinessRule('Nominal biaya harus lebih besar dari 0.', 'amount');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.incurredDate)) {
    throwBusinessRule('Format tanggal biaya tidak valid (gunakan YYYY-MM-DD).', 'incurred_date');
  }
  const parsedDate = new Date(`${input.incurredDate}T00:00:00Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== input.incurredDate
  ) {
    throwBusinessRule('Tanggal biaya tidak valid.', 'incurred_date');
  }

  if (input.incurredDate > input.todayDate) {
    throwBusinessRule('Tanggal biaya tidak boleh melebihi hari ini.', 'incurred_date');
  }
}

export function assertValidVoucherPayload(input: {
  code: string;
  name: string;
  discountType: string;
  discountValue: string;
  maxDiscountAmount: string | null;
  minOrderAmount: string | null;
  usageLimitTotal: number | null;
  usageLimitPerCustomer: number | null;
  startsAt: string | Date;
  endsAt: string | Date;
}): void {
  const trimmedCode = input.code.trim();
  if (!VOUCHER_CODE_REGEX.test(trimmedCode)) {
    throwBusinessRule(
      'Kode voucher harus 3–40 karakter tanpa spasi (huruf, angka, tanda hubung, atau garis bawah).',
      'code',
    );
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 160) {
    throwBusinessRule('Nama voucher harus terdiri dari 2 hingga 160 karakter.', 'name');
  }

  const discountVal = Number(input.discountValue);
  if (!Number.isFinite(discountVal) || discountVal <= 0) {
    throwBusinessRule('Nilai diskon voucher harus lebih besar dari 0.', 'discount_value');
  }
  if (input.discountType === 'PERCENTAGE' && discountVal > 100) {
    throwBusinessRule('Diskon persentase tidak boleh melebihi 100%.', 'discount_value');
  }

  if (input.maxDiscountAmount !== null && input.maxDiscountAmount !== '') {
    const maxDisc = Number(input.maxDiscountAmount);
    if (!Number.isFinite(maxDisc) || maxDisc <= 0) {
      throwBusinessRule('Maksimal potongan harus lebih besar dari 0.', 'max_discount_amount');
    }
  }

  if (input.minOrderAmount !== null && input.minOrderAmount !== '') {
    const minOrder = Number(input.minOrderAmount);
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      throwBusinessRule('Belanja minimum tidak boleh bernilai negatif.', 'min_order_amount');
    }
  }

  if (input.usageLimitTotal !== null) {
    if (!Number.isInteger(input.usageLimitTotal) || input.usageLimitTotal < 1) {
      throwBusinessRule('Kuota total pemakaian harus bilangan bulat minimal 1.', 'usage_limit_total');
    }
  }

  if (input.usageLimitPerCustomer !== null) {
    if (!Number.isInteger(input.usageLimitPerCustomer) || input.usageLimitPerCustomer < 1) {
      throwBusinessRule(
        'Batas pemakaian per pelanggan harus bilangan bulat minimal 1.',
        'usage_limit_per_customer',
      );
    }
  }

  if (
    input.usageLimitTotal !== null &&
    input.usageLimitPerCustomer !== null &&
    input.usageLimitPerCustomer > input.usageLimitTotal
  ) {
    throwBusinessRule(
      'Batas pemakaian per pelanggan tidak boleh melebihi kuota total.',
      'usage_limit_per_customer',
    );
  }

  const startMs = new Date(input.startsAt).getTime();
  const endMs = new Date(input.endsAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throwBusinessRule('Tanggal mulai dan berakhir voucher harus valid.', 'starts_at');
  }
  if (endMs <= startMs) {
    throwBusinessRule(
      'Waktu berakhir voucher harus lebih besar daripada waktu mulai berlaku.',
      'ends_at',
    );
  }
}

export function normalizeAndValidateLoyaltyProgram(input: {
  name: string;
  pointsPerCurrencyUnit: string;
  currencyUnitAmount: string;
  pointRedemptionValue: string;
  tiers: LoyaltyTierConfig[];
}): { name: string; tiers: LoyaltyTierConfig[] } {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 160) {
    throwBusinessRule('Nama program loyalitas harus terdiri dari 2 hingga 160 karakter.', 'name');
  }

  const pts = Number(input.pointsPerCurrencyUnit);
  if (!Number.isFinite(pts) || pts <= 0) {
    throwBusinessRule('Poin per satuan belanja harus lebih besar dari 0.', 'points_per_currency_unit');
  }

  const unitAmt = Number(input.currencyUnitAmount);
  if (!Number.isFinite(unitAmt) || unitAmt <= 0) {
    throwBusinessRule('Nominal satuan belanja harus lebih besar dari 0.', 'currency_unit_amount');
  }

  const redeemVal = Number(input.pointRedemptionValue);
  if (!Number.isFinite(redeemVal) || redeemVal <= 0) {
    throwBusinessRule('Nilai tukar 1 poin harus lebih besar dari 0.', 'point_redemption_value');
  }

  if (!Array.isArray(input.tiers) || input.tiers.length === 0) {
    throwBusinessRule('Program loyalitas wajib memiliki minimal 1 tingkatan level member.', 'tiers_json');
  }

  const seenCodes = new Set<string>();
  const normalizedTiers: LoyaltyTierConfig[] = [];

  for (let i = 0; i < input.tiers.length; i++) {
    const tier = input.tiers[i]!;
    const code = String(tier.code ?? '').trim();
    const tierName = String(tier.name ?? '').trim();
    const minPoints = Number(tier.min_points);
    const discountPercent = Number(tier.discount_percent);

    if (code.length < 2 || code.length > 40) {
      throwBusinessRule(`Kode level #${i + 1} harus 2 hingga 40 karakter.`, 'tiers_json');
    }
    const upperCode = code.toUpperCase();
    if (seenCodes.has(upperCode)) {
      throwBusinessRule(`Kode level "${code}" duplikat. Setiap level harus memiliki kode unik.`, 'tiers_json');
    }
    seenCodes.add(upperCode);

    if (tierName.length < 2 || tierName.length > 80) {
      throwBusinessRule(`Nama level "${code}" harus 2 hingga 80 karakter.`, 'tiers_json');
    }
    if (!Number.isInteger(minPoints) || minPoints < 0) {
      throwBusinessRule(`Minimum poin level "${tierName}" harus bilangan bulat >= 0.`, 'tiers_json');
    }
    if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 50) {
      throwBusinessRule(
        `Diskon level "${tierName}" harus bilangan bulat antara 0% hingga 50%.`,
        'tiers_json',
      );
    }

    if (i > 0 && minPoints <= normalizedTiers[i - 1]!.min_points) {
      throwBusinessRule(
        'Batas minimum poin antar level harus unik dan berurutan naik (mis. 0, 100, 300, 750).',
        'tiers_json',
      );
    }

    normalizedTiers.push({
      code: upperCode,
      name: tierName,
      min_points: minPoints,
      discount_percent: discountPercent,
      ...(tier.perk_label?.trim() ? { perk_label: tier.perk_label.trim() } : {}),
    });
  }

  if (normalizedTiers[0]!.min_points !== 0) {
    throwBusinessRule(
      'Level dasar pertama wajib memiliki minimum poin 0 agar semua pelanggan baru terklasifikasi.',
      'tiers_json',
    );
  }

  return { name, tiers: normalizedTiers };
}
