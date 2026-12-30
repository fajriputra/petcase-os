import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  abbreviateCodeSegment,
  BOARDING_TIER_CODE_PREFIX,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import type { CalendarDispatchPayload, CalendarRecipientTarget } from '../calendar/calendar.types';
import {
  CHECK_BOARDING_ACTIVE_STAY_PET_OVERLAP_SQL,
  CHECK_BOARDING_RESERVATION_PET_OVERLAP_SQL,
  CHECK_BOARDING_ROOM_CODE_EXISTS_SQL,
  CHECK_BOARDING_ROOM_NAME_EXISTS_SQL,
  CHECK_BOARDING_ZONE_CODE_EXISTS_SQL,
  CHECK_BOARDING_ZONE_NAME_EXISTS_SQL,
  COUNT_ACTIVE_ROOMS_IN_ZONE_SQL,
  LOCK_BOARDING_PET_SQL,
  SELECT_BOARDING_CALENDAR_CANCEL_CONTEXT_SQL,
  SELECT_BOARDING_ZONE_FOR_UPDATE_SQL,
} from './boarding.queries';
import type { BoardingCalendarCancelContextRow, BoardingZoneRow } from './boarding.types';
import {
  CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_PETS_SQL,
  VERIFY_GROOMING_PET_OWNERSHIP_SQL,
} from './pet-services.queries';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export async function resolveBoardingZoneCodeInTx(
  client: PoolClient,
  input: {
    orgId: string;
    branchId: string;
    name: string;
    manualCode?: string | null;
    excludeZoneId?: string | null;
  },
): Promise<string> {
  const normalized = normalizeManualCode(input.manualCode);
  if (normalized) {
    const dup = await client.query<{ ok: number }>(CHECK_BOARDING_ZONE_CODE_EXISTS_SQL, [
      input.orgId,
      input.branchId,
      normalized,
      input.excludeZoneId ?? null,
    ]);
    if (dup.rows.length > 0) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: `Kode zona penitipan "${normalized}" sudah digunakan di cabang ini.`,
      });
    }
    return normalized;
  }

  const segment = abbreviateCodeSegment(input.name, 3, 'ZNA');
  return generateUniqueCodeInTx(client, {
    prefix: 'ZN',
    segment,
    padLength: 3,
    alwaysIncludeSequence: true,
    maxCodeLength: 32,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ ok: number }>(CHECK_BOARDING_ZONE_CODE_EXISTS_SQL, [
        input.orgId,
        input.branchId,
        candidate,
        input.excludeZoneId ?? null,
      ]);
      return res.rows.length > 0;
    },
  });
}

export async function assertUniqueBoardingZoneNameInTx(
  client: PoolClient,
  input: {
    orgId: string;
    branchId: string;
    name: string;
    excludeZoneId?: string | null;
  },
): Promise<void> {
  const dup = await client.query<{ ok: number }>(CHECK_BOARDING_ZONE_NAME_EXISTS_SQL, [
    input.orgId,
    input.branchId,
    input.name,
    input.excludeZoneId ?? null,
  ]);
  if (dup.rows.length > 0) {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      message: `Nama zona penitipan "${input.name}" sudah digunakan di cabang ini.`,
    });
  }
}

export async function resolveBoardingRoomCodeInTx(
  client: PoolClient,
  input: {
    orgId: string;
    branchId: string;
    roomTier: string;
    name: string;
    manualCode?: string | null;
    excludeRoomId?: string | null;
  },
): Promise<string> {
  const normalized = normalizeManualCode(input.manualCode);
  if (normalized) {
    const dup = await client.query<{ ok: number }>(CHECK_BOARDING_ROOM_CODE_EXISTS_SQL, [
      input.orgId,
      input.branchId,
      normalized,
      input.excludeRoomId ?? null,
    ]);
    if (dup.rows.length > 0) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: `Kode kamar penitipan "${normalized}" sudah digunakan di cabang ini.`,
      });
    }
    return normalized;
  }

  const tierKey = input.roomTier.trim().toUpperCase();
  const tierPrefix =
    BOARDING_TIER_CODE_PREFIX[tierKey] ??
    abbreviateCodeSegment(tierKey.replaceAll('_', ' '), 3, 'STD', false);
  const nameAbbr = abbreviateCodeSegment(input.name, 3, 'KMR');

  return generateUniqueCodeInTx(client, {
    prefix: tierPrefix,
    segment: nameAbbr,
    padLength: 3,
    alwaysIncludeSequence: true,
    maxCodeLength: 32,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ ok: number }>(CHECK_BOARDING_ROOM_CODE_EXISTS_SQL, [
        input.orgId,
        input.branchId,
        candidate,
        input.excludeRoomId ?? null,
      ]);
      return res.rows.length > 0;
    },
  });
}

export async function assertUniqueBoardingRoomNameInTx(
  client: PoolClient,
  input: {
    orgId: string;
    branchId: string;
    zoneId: string | null;
    name: string;
    excludeRoomId?: string | null;
  },
): Promise<void> {
  const dup = await client.query<{ ok: number }>(CHECK_BOARDING_ROOM_NAME_EXISTS_SQL, [
    input.orgId,
    input.branchId,
    input.zoneId,
    input.name,
    input.excludeRoomId ?? null,
  ]);
  if (dup.rows.length > 0) {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      message: `Nama kamar "${input.name}" sudah digunakan pada zona/cabang ini.`,
    });
  }
}

export async function lockAndAssertBoardingZoneCapacityInTx(
  client: PoolClient,
  input: {
    orgId: string;
    branchId: string;
    zoneId: string;
    excludeRoomId?: string | null;
  },
): Promise<BoardingZoneRow> {
  const zoneRes = await client.query<BoardingZoneRow>(SELECT_BOARDING_ZONE_FOR_UPDATE_SQL, [
    input.zoneId,
    input.orgId,
    input.branchId,
  ]);
  const zone = zoneRes.rows[0];
  if (!zone) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Zona penitipan tidak ditemukan pada cabang ini.',
    });
  }
  if (!zone.is_active) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'INACTIVE_FACILITY_RESOURCE',
      message: `Zona "${zone.name}" sedang nonaktif sehingga tidak dapat menerima unit kamar baru.`,
    });
  }

  if (zone.max_rooms !== null) {
    const countRes = await client.query<{ total: number }>(COUNT_ACTIVE_ROOMS_IN_ZONE_SQL, [
      input.orgId,
      input.branchId,
      zone.id,
      input.excludeRoomId ?? null,
    ]);
    const currentRoomCount = Number(countRes.rows[0]?.total ?? 0);
    if (currentRoomCount >= zone.max_rooms) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: `Kapasitas zona "${zone.name}" sudah penuh (${currentRoomCount}/${zone.max_rooms} kamar). Tingkatkan batas kamar zona atau pilih zona lain.`,
        details: [
          {
            field: 'zone_id',
            code: 'ZONE_CAPACITY_FULL',
            message: `Zona "${zone.name}" mencapai batas maksimal ${zone.max_rooms} kamar.`,
          },
        ],
      });
    }
  }

  return zone;
}

export interface ValidateBoardingReservationInput {
  orgId: string;
  customerId: string;
  petId: string;
  plannedCheckIn: string;
  plannedCheckOut: string;
  isCreate: boolean;
  excludeReservationId?: string | null;
}

export async function validateBoardingReservationInTx(
  client: PoolClient,
  input: ValidateBoardingReservationInput,
): Promise<void> {
  const checkInDate = new Date(input.plannedCheckIn);
  const checkOutDate = new Date(input.plannedCheckOut);

  if (
    Number.isNaN(checkInDate.getTime()) ||
    Number.isNaN(checkOutDate.getTime()) ||
    checkOutDate <= checkInDate
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'INVALID_TIME_RANGE',
      message: 'Tanggal check-out rencana harus setelah tanggal check-in.',
    });
  }

  if (input.isCreate && checkInDate.getTime() < Date.now() - TWO_HOURS_MS) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'INVALID_TIME_RANGE',
      message: 'Waktu check-in rencana tidak boleh lebih dari 2 jam di masa lalu.',
    });
  }

  const custRes = await client.query<{ id: string }>(CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL, [
    input.customerId,
    input.orgId,
  ]);
  if (custRes.rows.length === 0) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Pelanggan tidak ditemukan.',
    });
  }

  const petRes = await client.query<{ id: string }>(CREATE_GROOMING_BOOKING_SELECT_PETS_SQL, [
    input.petId,
    input.orgId,
  ]);
  if (petRes.rows.length === 0) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Pasien hewan tidak ditemukan.',
    });
  }

  const ownerRes = await client.query<{ ok: number }>(VERIFY_GROOMING_PET_OWNERSHIP_SQL, [
    input.orgId,
    input.customerId,
    input.petId,
  ]);
  if (ownerRes.rows.length === 0) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Pasien hewan yang dipilih bukan milik pelanggan tersebut.',
    });
  }

  // Serialisasi pengecekan anti-bentrok untuk pasien hewan yang sama
  await client.query(LOCK_BOARDING_PET_SQL, [input.orgId, input.petId]);

  const excludeId = input.excludeReservationId ?? null;
  const resOverlap = await client.query<{ id: string }>(
    CHECK_BOARDING_RESERVATION_PET_OVERLAP_SQL,
    [input.orgId, input.petId, excludeId, input.plannedCheckIn, input.plannedCheckOut],
  );
  if (resOverlap.rows.length > 0) {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      subCode: 'BOOKING_CONFLICT',
      message:
        'Hewan ini sudah memiliki reservasi penitipan aktif yang bentrok pada rentang tanggal tersebut.',
      details: [
        {
          field: 'pet_id',
          code: 'PET_BOARDING_OVERLAP',
          message: 'Jadwal penitipan hewan bentrok dengan reservasi lain.',
        },
      ],
    });
  }

  const stayOverlap = await client.query<{ id: string }>(
    CHECK_BOARDING_ACTIVE_STAY_PET_OVERLAP_SQL,
    [input.orgId, input.petId, excludeId, input.plannedCheckIn, input.plannedCheckOut],
  );
  if (stayOverlap.rows.length > 0) {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      subCode: 'BOOKING_CONFLICT',
      message:
        'Hewan ini sedang dalam sesi menginap aktif yang tumpang tindih dengan rencana reservasi tersebut.',
      details: [
        {
          field: 'pet_id',
          code: 'PET_BOARDING_OVERLAP',
          message: 'Hewan masih tercatat sedang menginap aktif.',
        },
      ],
    });
  }
}

const MONEY_SCALE = 10_000n;

/**
 * Mengonversi representasi desimal string PostgreSQL NUMERIC(20,4) menjadi integer BigInt
 * berskala 10^4 agar perhitungan moneter bebas galat floating-point IEEE-754.
 */
export function parseDecimalToScaled(raw: string | null | undefined): bigint {
  if (!raw) return 0n;
  const trimmed = raw.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return 0n;
  const sign = match[1] === '-' ? -1n : 1n;
  const whole = BigInt(match[2]!);
  const fracRaw = (match[3] ?? '').slice(0, 4).padEnd(4, '0');
  const frac = BigInt(fracRaw);
  return sign * (whole * MONEY_SCALE + frac);
}

/** Memformat BigInt berskala 10^4 kembali menjadi string NUMERIC(20,4) kanonis. */
export function formatScaledDecimal(scaled: bigint): string {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  const whole = abs / MONEY_SCALE;
  const frac = abs % MONEY_SCALE;
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(4, '0')}`;
}

export type BoardingDepositPaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'QRIS'
  | 'EWALLET'
  | 'VIRTUAL_ACCOUNT';

export function resolveBoardingDepositPaymentMethod(raw: string | null | undefined): {
  paymentMethod: BoardingDepositPaymentMethod;
  qrisMode: 'STATIC' | 'DYNAMIC' | null;
} {
  const normalized = (raw ?? '').trim().toUpperCase();
  if (!normalized) {
    return { paymentMethod: 'BANK_TRANSFER', qrisMode: null };
  }
  if (normalized === 'CASH' || normalized.includes('TUNAI')) {
    return { paymentMethod: 'CASH', qrisMode: null };
  }
  if (
    normalized === 'QRIS_DYNAMIC' ||
    (normalized.includes('QRIS') && normalized.includes('DYNAMIC'))
  ) {
    return { paymentMethod: 'QRIS', qrisMode: 'DYNAMIC' };
  }
  if (normalized === 'QRIS_STATIC' || normalized === 'QRIS' || normalized.includes('QRIS')) {
    return { paymentMethod: 'QRIS', qrisMode: 'STATIC' };
  }
  if (
    normalized === 'CARD' ||
    normalized.includes('KARTU') ||
    normalized.includes('DEBIT') ||
    normalized.includes('CREDIT') ||
    normalized.includes('KREDIT') ||
    normalized.includes('EDC')
  ) {
    return { paymentMethod: 'CARD', qrisMode: null };
  }
  if (
    normalized === 'EWALLET' ||
    normalized === 'E-WALLET' ||
    normalized.includes('WALLET') ||
    normalized.includes('GOPAY') ||
    normalized.includes('OVO') ||
    normalized.includes('DANA') ||
    normalized.includes('SHOPEEPAY')
  ) {
    return { paymentMethod: 'EWALLET', qrisMode: null };
  }
  if (
    normalized === 'VIRTUAL_ACCOUNT' ||
    normalized === 'VA' ||
    normalized.includes('VIRTUAL')
  ) {
    return { paymentMethod: 'VIRTUAL_ACCOUNT', qrisMode: null };
  }
  if (
    normalized === 'BANK_TRANSFER' ||
    normalized.includes('TRANSFER') ||
    normalized.includes('BANK')
  ) {
    return { paymentMethod: 'BANK_TRANSFER', qrisMode: null };
  }
  return { paymentMethod: 'BANK_TRANSFER', qrisMode: null };
}

export async function buildBoardingCancelCalendarPayloadInTx(
  client: PoolClient,
  orgId: string,
  reservationId: string,
): Promise<CalendarDispatchPayload | null> {
  const res = await client.query<BoardingCalendarCancelContextRow>(
    SELECT_BOARDING_CALENDAR_CANCEL_CONTEXT_SQL,
    [orgId, reservationId],
  );
  const br = res.rows[0];
  if (!br) return null;

  const recipients: CalendarRecipientTarget[] = [];
  if (br.customer_email || br.customer_portal_user_id) {
    recipients.push({
      userId: br.customer_portal_user_id,
      email: br.customer_email,
      name: br.customer_name,
      audience: 'CUSTOMER',
    });
  }
  if (recipients.length === 0) return null;

  const location = [br.branch_name, br.branch_address, br.branch_city]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');

  return {
    organizationId: orgId,
    entityType: 'BOARDING',
    entityId: br.id,
    action: 'CANCEL',
    title: `Pet Hotel / Boarding: ${br.pet_name} — ${br.branch_name}`,
    description: `Reservasi penitipan anabul ${br.pet_name} di ${br.organization_name} (${br.branch_name}).`,
    location,
    startsAt: new Date(br.planned_check_in),
    endsAt: new Date(br.planned_check_out),
    sequence: Math.max(1, br.version ?? 1),
    recipients,
  };
}
