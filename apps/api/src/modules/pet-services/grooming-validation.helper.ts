import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DomainException } from '../../common/exceptions/domain.exception';
import { toIso } from '../../common/utils/format.util';
import type { CalendarDispatchPayload, CalendarRecipientTarget } from '../calendar/calendar.types';
import {
  CHECK_GROOMING_BOOKING_OVERLAP_SQL,
  CHECK_GROOMING_PET_OVERLAP_SQL,
  COUNT_BRANCH_DAILY_GROOMING_BOOKINGS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_PETS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL,
  CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL,
  LOCK_GROOMING_BOOKING_BRANCH_SQL,
  MARK_GROOMING_PHOTO_SHARED_SQL,
  SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL,
  SELECT_BRANCH_GROOMING_POLICY_SQL,
  SELECT_BRANCH_HOLIDAY_FOR_DATE_SQL,
  SELECT_BRANCH_OPERATING_HOUR_FOR_DAY_SQL,
  SELECT_GROOMING_CALENDAR_CANCEL_CONTEXT_SQL,
  VERIFY_GROOMING_PET_OWNERSHIP_SQL,
  VERIFY_GROOMING_STAFF_MEMBER_SQL,
} from './pet-services.queries';
import type {
  BoardingPhotoFileCheckRow,
  CreateGroomingBookingQueryRow,
  GetGroomingBookingInTxQueryRow,
  GroomingBranchHolidayRow,
  GroomingBranchOperatingHourRow,
  GroomingBranchPolicyRow,
  GroomingCalendarCancelContextRow,
  GroomingChecklistView,
  GroomingDailyQuotaCountRow,
  GroomingOverlapCheckRow,
  GroomingServiceCheckRow,
  GroomingStatusPhotoView,
} from './pet-services.types';

const DEFAULT_BRANCH_TIMEZONE = 'Asia/Jakarta';

const ALLOWED_GROOMING_PHOTO_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const WEEKDAY_TO_INDEX: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface LocalDateTimeParts {
  localDate: string;
  dayOfWeek: number;
  timeHHmm: string;
  timeHHmmss: string;
}

export function resolveSafeTimeZone(rawTimeZone?: string | null): string {
  const candidate = rawTimeZone?.trim();
  if (!candidate) return DEFAULT_BRANCH_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_BRANCH_TIMEZONE;
  }
}

export function extractLocalDateTimeParts(date: Date, timeZone: string): LocalDateTimeParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const byType: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      byType[part.type] = part.value;
    }
  }

  const year = byType['year'] ?? '1970';
  const month = byType['month'] ?? '01';
  const day = byType['day'] ?? '01';
  const hour = (byType['hour'] ?? '00').padStart(2, '0');
  const minute = (byType['minute'] ?? '00').padStart(2, '0');
  const second = (byType['second'] ?? '00').padStart(2, '0');
  const dayOfWeek = WEEKDAY_TO_INDEX[byType['weekday'] ?? 'Sun'] ?? 0;

  return {
    localDate: `${year}-${month}-${day}`,
    dayOfWeek,
    timeHHmm: `${hour}:${minute}`,
    timeHHmmss: `${hour}:${minute}:${second}`,
  };
}

function normalizeHHmm(raw: string): string {
  return raw.trim().slice(0, 5);
}

function isWithinOperatingWindow(
  startParts: LocalDateTimeParts,
  endParts: LocalDateTimeParts,
  openTime: string,
  closeTime: string,
): boolean {
  const open = normalizeHHmm(openTime);
  const close = normalizeHHmm(closeTime);
  if (startParts.localDate !== endParts.localDate) {
    return false;
  }
  return startParts.timeHHmmss >= `${open}:00` && endParts.timeHHmmss <= `${close}:00`;
}

export interface ValidateGroomingScheduleInput {
  orgId: string;
  branchId: string;
  customerId: string;
  petId: string;
  serviceId: string;
  stationResourceId: string | null;
  groomerUserId: string | null;
  scheduledStartsAt: string;
  scheduledEndsAt: string;
  excludeBookingId?: string | null;
}

/**
 * Validasi terpadu untuk pembuatan maupun pembaruan jadwal grooming:
 * 1. Rentang waktu valid
 * 2. Pelanggan, hewan, kepemilikan hewan oleh pelanggan, layanan GROOMING aktif, stasiun & groomer valid
 * 3. Advisory lock cabang + anti-bentrok hewan (selalu aktif) + anti-bentrok stasiun & groomer
 * 4. Jam operasional & hari libur cabang (zona waktu cabang, fallback Asia/Jakarta)
 * 5. Kuota maksimal booking grooming harian cabang
 */
export async function validateGroomingScheduleInTx(
  client: PoolClient,
  input: ValidateGroomingScheduleInput,
): Promise<void> {
  const startsAtDate = new Date(input.scheduledStartsAt);
  const endsAtDate = new Date(input.scheduledEndsAt);
  if (
    Number.isNaN(startsAtDate.getTime()) ||
    Number.isNaN(endsAtDate.getTime()) ||
    endsAtDate <= startsAtDate
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'INVALID_TIME_RANGE',
      message: 'Waktu selesai grooming harus setelah waktu mulai.',
    });
  }

  const custRes = await client.query<CreateGroomingBookingQueryRow>(
    CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL,
    [input.customerId, input.orgId],
  );
  if (custRes.rows.length === 0) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Pelanggan tidak ditemukan.',
    });
  }

  const petRes = await client.query<CreateGroomingBookingQueryRow>(
    CREATE_GROOMING_BOOKING_SELECT_PETS_SQL,
    [input.petId, input.orgId],
  );
  if (petRes.rows.length === 0) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Pasien hewan tidak ditemukan.',
    });
  }

  // 1. Pastikan hewan benar-benar dimiliki oleh pelanggan yang dipilih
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

  // Verifikasi layanan aktif & benar-benar kategori GROOMING
  const svcRes = await client.query<GroomingServiceCheckRow>(
    CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL,
    [input.serviceId, input.orgId],
  );
  const svc = svcRes.rows[0];
  if (!svc || !svc.is_active) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Layanan grooming tidak ditemukan atau tidak aktif.',
    });
  }
  if (svc.category.trim().toUpperCase() !== 'GROOMING') {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Layanan yang dipilih bukan termasuk kategori Grooming.',
    });
  }

  if (input.stationResourceId) {
    const resCheck = await client.query<CreateGroomingBookingQueryRow>(
      CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL,
      [input.stationResourceId, input.orgId, input.branchId],
    );
    if (resCheck.rows.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Stasiun grooming tidak aktif atau bukan milik cabang ini.',
      });
    }
  }

  if (input.groomerUserId) {
    const staffCheck = await client.query<CreateGroomingBookingQueryRow>(
      VERIFY_GROOMING_STAFF_MEMBER_SQL,
      [input.orgId, input.groomerUserId, input.branchId],
    );
    if (staffCheck.rows.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Groomer yang dipilih tidak aktif atau tidak memiliki akses ke cabang ini.',
      });
    }
  }

  // 2. Kunci transaksi per cabang untuk serialisasi bentrok & kuota harian
  await client.query(LOCK_GROOMING_BOOKING_BRANCH_SQL, [input.orgId, input.branchId]);

  const excludeId = input.excludeBookingId ?? null;

  // 3. Cek bentrok waktu untuk hewan yang sama (SELALU ditegakkan)
  const petOverlapRes = await client.query<CreateGroomingBookingQueryRow>(
    CHECK_GROOMING_PET_OVERLAP_SQL,
    [input.orgId, input.petId, excludeId, input.scheduledStartsAt, input.scheduledEndsAt],
  );
  if (petOverlapRes.rows.length > 0) {
    throw new DomainException({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      subCode: 'BOOKING_CONFLICT',
      message: 'Hewan ini sudah memiliki jadwal grooming yang bentrok pada rentang waktu tersebut.',
    });
  }

  // 4. Cek bentrok waktu untuk stasiun atau groomer (bila dipilih)
  if (input.stationResourceId || input.groomerUserId) {
    const overlapRes = await client.query<GroomingOverlapCheckRow>(
      CHECK_GROOMING_BOOKING_OVERLAP_SQL,
      [
        input.orgId,
        input.branchId,
        input.stationResourceId,
        input.groomerUserId,
        input.scheduledStartsAt,
        input.scheduledEndsAt,
        excludeId,
      ],
    );
    const conflict = overlapRes.rows[0];
    if (conflict) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        subCode: 'BOOKING_CONFLICT',
        message: conflict.station_conflict
          ? 'Stasiun grooming sudah terpesan pada rentang waktu yang dipilih.'
          : 'Groomer yang dipilih sudah memiliki jadwal aktif pada rentang waktu tersebut.',
      });
    }
  }

  // 5. Validasi jam operasional & hari libur cabang
  const policyRes = await client.query<GroomingBranchPolicyRow>(SELECT_BRANCH_GROOMING_POLICY_SQL, [
    input.branchId,
    input.orgId,
  ]);
  const policy = policyRes.rows[0];
  const branchTimeZone = resolveSafeTimeZone(policy?.timezone);
  const startParts = extractLocalDateTimeParts(startsAtDate, branchTimeZone);
  const endParts = extractLocalDateTimeParts(endsAtDate, branchTimeZone);

  const holidayRes = await client.query<GroomingBranchHolidayRow>(
    SELECT_BRANCH_HOLIDAY_FOR_DATE_SQL,
    [input.orgId, input.branchId, startParts.localDate],
  );
  const holiday = holidayRes.rows[0];
  if (holiday) {
    if (holiday.is_closed) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Cabang sedang libur pada tanggal tersebut.',
      });
    }
    if (
      holiday.open_time &&
      holiday.close_time &&
      !isWithinOperatingWindow(startParts, endParts, holiday.open_time, holiday.close_time)
    ) {
      const open = normalizeHHmm(holiday.open_time);
      const close = normalizeHHmm(holiday.close_time);
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: `Jadwal grooming harus berada di dalam jam operasional cabang (${open}–${close}).`,
      });
    }
  } else if (policy && !policy.is_24_hours) {
    const opRes = await client.query<GroomingBranchOperatingHourRow>(
      SELECT_BRANCH_OPERATING_HOUR_FOR_DAY_SQL,
      [input.orgId, input.branchId, startParts.dayOfWeek],
    );
    const opHour = opRes.rows[0];
    if (opHour) {
      if (opHour.is_closed) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Cabang tutup pada hari tersebut.',
        });
      }
      if (
        opHour.open_time &&
        opHour.close_time &&
        !isWithinOperatingWindow(startParts, endParts, opHour.open_time, opHour.close_time)
      ) {
        const open = normalizeHHmm(opHour.open_time);
        const close = normalizeHHmm(opHour.close_time);
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_TIME_RANGE',
          message: `Jadwal grooming harus berada di dalam jam operasional cabang (${open}–${close}).`,
        });
      }
    }
  }

  // 6. Validasi kuota maksimal grooming harian cabang (bila dikonfigurasi)
  if (policy && policy.max_daily_grooming_bookings !== null) {
    const countRes = await client.query<GroomingDailyQuotaCountRow>(
      COUNT_BRANCH_DAILY_GROOMING_BOOKINGS_SQL,
      [input.orgId, input.branchId, excludeId, branchTimeZone, startParts.localDate],
    );
    const currentCount = Number(countRes.rows[0]?.total ?? 0);
    if (currentCount >= policy.max_daily_grooming_bookings) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        subCode: 'BOOKING_CONFLICT',
        message: `Kuota harian grooming cabang ini (${policy.max_daily_grooming_bookings} sesi/hari) untuk tanggal tersebut sudah penuh.`,
      });
    }
  }
}

export async function assertAndShareGroomingPhotoInTx(
  client: PoolClient,
  input: { orgId: string; bookingId: string; petId: string; fileAssetId: string },
): Promise<void> {
  const fileRes = await client.query<BoardingPhotoFileCheckRow>(
    SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL,
    [input.fileAssetId, input.orgId],
  );
  const file = fileRes.rows[0];
  if (!file) {
    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Berkas foto progres grooming tidak ditemukan pada organisasi ini.',
    });
  }
  if (file.upload_status !== 'READY') {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Berkas foto belum siap (belum selesai dikonfirmasi atau sedang dikarantina).',
    });
  }
  if (file.is_locked_by_finalized_record) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Berkas yang terkunci oleh rekam medis final tidak dapat dilampirkan.',
    });
  }

  const effectiveMime = (
    file.verified_mime_type?.trim() ||
    file.declared_mime_type?.trim() ||
    ''
  ).toLowerCase();
  if (!ALLOWED_GROOMING_PHOTO_MIME_TYPES.has(effectiveMime)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Berkas foto progres grooming wajib berformat gambar (JPG, PNG, atau WebP).',
    });
  }

  const ownerType = file.owner_resource_type?.trim().toUpperCase() ?? '';
  const allowedOwner =
    (ownerType === 'GROOMING' && file.owner_resource_id === input.bookingId) ||
    ((ownerType === 'PET' || ownerType === 'PET_PHOTO') &&
      file.owner_resource_id === input.petId);

  if (!allowedOwner) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Berkas foto tidak dimiliki oleh sesi grooming atau hewan ini.',
    });
  }

  await client.query(MARK_GROOMING_PHOTO_SHARED_SQL, [
    input.fileAssetId,
    input.bookingId,
    input.orgId,
  ]);
}

export function mapGroomingChecklistsAndPhotos(rows: GetGroomingBookingInTxQueryRow[]): {
  checklists: GroomingChecklistView[];
  statusPhotos: GroomingStatusPhotoView[];
} {
  const checklists: GroomingChecklistView[] = [];
  const statusPhotos: GroomingStatusPhotoView[] = [];

  for (const row of rows) {
    const createdAt = toIso(row.created_at);
    checklists.push({
      id: row.id,
      grooming_booking_id: row.grooming_booking_id,
      phase: row.phase,
      items_json: row.items_json,
      notes: row.notes,
      photo_file_asset_id: row.photo_file_asset_id,
      photo_caption: row.photo_caption,
      created_at: createdAt,
    });
    if (row.photo_file_asset_id) {
      statusPhotos.push({
        checklist_id: row.id,
        phase: row.phase,
        file_asset_id: row.photo_file_asset_id,
        caption: row.photo_caption,
        notes: row.notes,
        created_at: createdAt,
      });
    }
  }

  return { checklists, statusPhotos };
}

export async function buildGroomingCancelCalendarPayloadInTx(
  client: PoolClient,
  orgId: string,
  bookingId: string,
  options?: { staffOnly?: boolean },
): Promise<CalendarDispatchPayload | null> {
  const res = await client.query<GroomingCalendarCancelContextRow>(
    SELECT_GROOMING_CALENDAR_CANCEL_CONTEXT_SQL,
    [orgId, bookingId],
  );
  const gb = res.rows[0];
  if (!gb) return null;

  const recipients: CalendarRecipientTarget[] = [];
  if (!options?.staffOnly && (gb.customer_email || gb.customer_portal_user_id)) {
    recipients.push({
      userId: gb.customer_portal_user_id,
      email: gb.customer_email,
      name: gb.customer_name,
      audience: 'CUSTOMER',
    });
  }
  if (gb.groomer_user_id || gb.groomer_email) {
    recipients.push({
      userId: gb.groomer_user_id,
      email: gb.groomer_email,
      name: gb.groomer_name,
      audience: 'STAFF',
    });
  }
  if (recipients.length === 0) return null;

  const location = [gb.branch_name, gb.branch_address, gb.branch_city]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');

  return {
    organizationId: orgId,
    entityType: 'GROOMING',
    entityId: gb.id,
    action: 'CANCEL',
    title: `Grooming (${gb.service_name}): ${gb.pet_name} — ${gb.branch_name}`,
    description: `Jadwal grooming ${gb.service_name} untuk anabul ${gb.pet_name} di ${gb.organization_name} (${gb.branch_name}).`,
    location,
    startsAt: new Date(gb.scheduled_starts_at),
    endsAt: new Date(gb.scheduled_ends_at),
    sequence: Math.max(1, gb.version ?? 1),
    recipients,
  };
}
