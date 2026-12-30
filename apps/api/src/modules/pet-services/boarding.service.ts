import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  paginateArray,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { formatEmailDateTime, formatEmailIdr } from '../../common/mail/mail-template.builder';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { normalizeManualCode } from '../../common/utils/code-generator.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo as getPgConstraint } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { CLINICAL_OWNER_RESOURCE_TYPES } from '../files/files.constants';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import type { TransactionalEmailParams } from '../notifications/auto-notification.types';
import { RealtimeService } from '../realtime/realtime.service';
import { isValidCalendarDate } from './boarding.dto';
import {
  assertUniqueBoardingRoomNameInTx,
  assertUniqueBoardingZoneNameInTx,
  buildBoardingCancelCalendarPayloadInTx,
  formatScaledDecimal,
  lockAndAssertBoardingZoneCapacityInTx,
  parseDecimalToScaled,
  resolveBoardingDepositPaymentMethod,
  resolveBoardingRoomCodeInTx,
  resolveBoardingZoneCodeInTx,
  validateBoardingReservationInTx,
} from './boarding-validation.helper';
import type {
  CheckInBoardingDto,
  CheckOutBoardingStayDto,
  ConfirmBoardingDepositDto,
  CreateBoardingDailyLogDto,
  CreateBoardingReservationDto,
  CreateBoardingRoomDto,
  CreateBoardingRoomTierDto,
  CreateBoardingZoneDto,
  UpdateBoardingReservationDto,
  UpdateBoardingRoomDto,
  UpdateBoardingZoneDto,
} from './boarding.dto';
import {
  CHECK_PET_HAS_ACTIVE_BOARDING_STAY_SQL,
  CHECK_RESERVATION_HAS_STAYS_SQL,
  COMPLETE_BOARDING_STAY_CHECKOUT_SQL,
  DELETE_BOARDING_DEPOSIT_META_SQL,
  DELETE_BOARDING_RESERVATION_SQL,
  HARD_DELETE_BOARDING_ROOM_SQL,
  HARD_DELETE_BOARDING_ZONE_SQL,
  INSERT_BOARDING_CASH_MOVEMENT_SQL,
  INSERT_BOARDING_CHECKOUT_INVOICE_LINE_SQL,
  INSERT_BOARDING_CHECKOUT_INVOICE_SQL,
  INSERT_BOARDING_DEPOSIT_PAYMENT_ALLOCATION_SQL,
  INSERT_BOARDING_DEPOSIT_PAYMENT_SQL,
  INSERT_BOARDING_ROOM_WITH_ZONE_SQL,
  INSERT_BOARDING_SETTLEMENT_PAYMENT_SQL,
  INSERT_BOARDING_STAY_ON_CHECKIN_SQL,
  INSERT_BOARDING_ZONE_SQL,
  LINK_BOARDING_STAY_INVOICE_SQL,
  LOCK_BOARDING_PET_SQL,
  SELECT_BOARDING_BRANCH_OR_ORG_CURRENCY_SQL,
  SELECT_BOARDING_RESERVATION_BY_ID_SQL,
  SELECT_BOARDING_RESERVATION_FOR_UPDATE_SQL,
  SELECT_BOARDING_ROOM_FOR_CHECKIN_SQL,
  SELECT_BOARDING_ROOM_FOR_UPDATE_SQL,
  SELECT_BOARDING_ROOM_STAY_STATS_SQL,
  SELECT_BOARDING_ROOM_WITH_ZONE_BY_ID_SQL,
  SELECT_BOARDING_STAY_FOR_CHECKOUT_SQL,
  SELECT_BOARDING_ZONE_FOR_CHECKIN_SHARE_SQL,
  SELECT_BOARDING_ZONE_FOR_UPDATE_SQL,
  SELECT_BOARDING_ZONE_USAGE_STATS_SQL,
  SELECT_OPEN_CASH_SESSION_FOR_BOARDING_SQL,
  SOFT_DELETE_BOARDING_ROOM_SQL,
  SOFT_DELETE_BOARDING_ZONE_SQL,
  UPDATE_BOARDING_RESERVATION_FULL_SQL,
  UPDATE_BOARDING_ROOM_WITH_ZONE_SQL,
  UPDATE_BOARDING_ZONE_SQL,
  buildListBoardingRoomsWithZoneSql,
  buildListBoardingStaysEnrichedSql,
  buildListBoardingZonesSql,
} from './boarding.queries';
import type {
  BoardingCheckOutResultView,
  BoardingCheckoutInvoiceStatus,
  BoardingDailyLogView,
  BoardingDepositInfo,
  BoardingDepositMetaRow,
  BoardingPhotoFileCheckRow,
  BoardingReservationForUpdateRow,
  BoardingReservationView,
  BoardingRoomForUpdateRow,
  BoardingRoomStayStatsRow,
  BoardingRoomTierRow,
  BoardingRoomTierView,
  BoardingRoomView,
  BoardingStayPetRefRow,
  BoardingStayView,
  BoardingZoneCheckInLockRow,
  BoardingZoneRow,
  BoardingZoneUsageStatsRow,
  BoardingZoneView,
  CheckInBoardingReservationQueryRow,
  CheckInBoardingReservationQueryRow2,
  CheckInBoardingReservationQueryRow3,
  CheckOutBoardingStayForUpdateRow,
  DeleteBoardingRoomTierRow,
  InsertedBoardingInvoiceRow,
  InsertedBoardingPaymentRow,
  ListBoardingReservationsQueryRow,
  ListBoardingRoomsQueryRow,
  ListBoardingStaysQueryRow,
  ListBoardingStaysQueryRow2,
  ListBoardingZonesQueryRow,
  OpenBoardingCashSessionRow,
} from './boarding.types';
import {
  BOARDING_RESERVATION_STATUSES,
  BOARDING_RESERVATION_STATUS_SET,
  BOARDING_RESERVATION_TRANSITIONS,
} from './pet-services.constants';
import {
  ADD_BOARDING_DAILY_LOG_INSERT_BOARDING_DAILY_LOGS_SQL,
  ADD_BOARDING_DAILY_LOG_SELECT_BOARDING_STAYS_SQL,
  CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
  CHECK_IN_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL,
  CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_RESERVATIONS_SQL,
  CREATE_BOARDING_RESERVATION_INSERT_BOARDING_RESERVATIONS_SQL,
  DELETE_BOARDING_ROOM_TIER_SQL,
  FIND_BOARDING_DEPOSIT_META_SQL,
  INSERT_BOARDING_PET_PHOTO_SQL,
  INSERT_BOARDING_ROOM_TIER_SQL,
  LIST_BOARDING_ROOM_TIERS_SQL,
  LIST_BOARDING_STAYS_SELECT_BOARDING_DAILY_LOGS_SQL,
  MARK_BOARDING_PHOTO_SHARED_SQL,
  SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL,
  UPSERT_BOARDING_DEPOSIT_META_SQL,
  buildListBoardingReservationsSELECTBoardingReservationsSql,
} from './pet-services.queries';

const TERMINAL_RESERVATION_STATUSES = new Set<string>(['CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);
const ALLOWED_BOARDING_PHOTO_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const INVOICE_DOC_TYPE = 'INVOICE';
const PAYMENT_DOC_TYPE = 'PAYMENT';
const DAY_MS = 86_400_000;

@Injectable()
export class BoardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeService,
    private readonly autoNotify: AutoNotificationService,
    private readonly calendarSync: CalendarSyncService,
    private readonly sequences: DocumentSequenceService,
  ) {}

  private requireContext(auth: AuthContext): { orgId: string; branchId: string } {
    if (!auth.organizationId || !auth.activeBranchId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi dan cabang wajib diisi.',
      });
    }
    return { orgId: auth.organizationId, branchId: auth.activeBranchId };
  }

  private mapRoomRow(r: ListBoardingRoomsQueryRow): BoardingRoomView {
    return {
      id: r.id,
      organization_id: r.organization_id,
      branch_id: r.branch_id,
      zone_id: r.zone_id,
      zone_code: r.zone_code,
      zone_name: r.zone_name,
      zone_max_rooms: r.zone_max_rooms,
      code: r.code,
      name: r.name,
      room_tier: r.room_tier,
      daily_rate: r.daily_rate,
      currency_code: r.currency_code,
      is_active: r.is_active,
      is_occupied: r.active_stay_id !== null,
      active_stay_id: r.active_stay_id,
      active_pet_name: r.active_pet_name,
      occupied_by_pet_name: r.active_pet_name,
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    };
  }

  private mapReservationRow(
    r: ListBoardingReservationsQueryRow,
    deposit: BoardingDepositInfo,
  ): BoardingReservationView {
    return {
      id: r.id,
      organization_id: r.organization_id,
      branch_id: r.branch_id,
      customer_id: r.customer_id,
      customer_name: r.customer_name,
      pet_id: r.pet_id,
      pet_name: r.pet_name,
      status: r.status,
      planned_check_in: toIso(r.planned_check_in),
      planned_check_out: toIso(r.planned_check_out),
      feeding_instructions: r.feeding_instructions,
      medication_instructions: r.medication_instructions,
      special_notes: r.special_notes,
      deposit_status: deposit.deposit_status,
      deposit_amount: deposit.deposit_amount,
      deposit_paid_amount: deposit.deposit_paid_amount,
      deposit,
      version: r.version,
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    };
  }

  private async getBoardingRoomViewInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    roomId: string,
  ): Promise<BoardingRoomView> {
    const res = await client.query<ListBoardingRoomsQueryRow>(
      SELECT_BOARDING_ROOM_WITH_ZONE_BY_ID_SQL,
      [roomId, orgId, branchId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kamar penitipan tidak ditemukan.',
      });
    }
    return this.mapRoomRow(row);
  }

  // ===========================================================================
  // BOARDING ZONES (Jenjang 1: Zona / Ruang Penitipan)
  // ===========================================================================

  async listBoardingZones(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingZoneView[] | EnvelopedPayload<BoardingZoneView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['z.organization_id = $1', 'z.branch_id = $2', 'z.deleted_at IS NULL'];
      const params: unknown[] = [orgId, branchId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(z.code ILIKE $${idx} OR z.name ILIKE $${idx} OR COALESCE(z.description, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListBoardingZonesQueryRow>(
        client,
        buildListBoardingZonesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );

      const items: BoardingZoneView[] = rows.map((z) => ({
        id: z.id,
        organization_id: z.organization_id,
        branch_id: z.branch_id,
        code: z.code,
        name: z.name,
        description: z.description,
        max_rooms: z.max_rooms,
        is_active: z.is_active,
        room_count: Number(z.room_count ?? 0),
        active_room_count: Number(z.active_room_count ?? 0),
        occupied_room_count: Number(z.occupied_room_count ?? 0),
        available_room_count: Number(z.available_room_count ?? 0),
        created_at: toIso(z.created_at),
        updated_at: toIso(z.updated_at),
      }));

      return wrapOptionalPagination(items, meta);
    });
  }

  async createBoardingZone(
    auth: AuthContext,
    dto: CreateBoardingZoneDto,
    correlationId: string,
  ): Promise<BoardingZoneView> {
    const { orgId, branchId } = this.requireContext(auth);
    const trimmedName = dto.name.trim();
    if (!trimmedName) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Nama zona penitipan wajib diisi.',
      });
    }

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      await assertUniqueBoardingZoneNameInTx(client, {
        orgId,
        branchId,
        name: trimmedName,
      });

      const resolvedCode = await resolveBoardingZoneCodeInTx(client, {
        orgId,
        branchId,
        name: trimmedName,
        manualCode: dto.code,
      });

      try {
        const ins = await client.query<BoardingZoneRow>(INSERT_BOARDING_ZONE_SQL, [
          orgId,
          branchId,
          resolvedCode,
          trimmedName,
          dto.description?.trim() || null,
          dto.max_rooms ?? null,
        ]);
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.zone.created',
          resourceType: 'BoardingZone',
          resourceId: row.id,
          correlationId,
          metadata: { code: row.code, name: row.name, max_rooms: row.max_rooms },
        });
        return {
          ...row,
          room_count: 0,
          active_room_count: 0,
          occupied_room_count: 0,
          available_room_count: 0,
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        const pg = getPgConstraint(err);
        if (pg.code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              pg.constraint === 'uq_boarding_zones_active_name'
                ? `Nama zona penitipan "${trimmedName}" sudah digunakan di cabang ini.`
                : `Kode zona penitipan "${resolvedCode}" sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Zona Penitipan Ditambahkan',
      message: `Zona "${created.name}" telah dibuat.`,
      invalidateKeys: ['boarding-zones', 'boarding-rooms'],
    });
    return created;
  }

  async updateBoardingZone(
    auth: AuthContext,
    zoneId: string,
    dto: UpdateBoardingZoneDto,
    correlationId: string,
  ): Promise<BoardingZoneView> {
    const { orgId, branchId } = this.requireContext(auth);
    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<BoardingZoneRow>(SELECT_BOARDING_ZONE_FOR_UPDATE_SQL, [
        zoneId,
        orgId,
        branchId,
      ]);
      const cur = existingRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Zona penitipan tidak ditemukan pada cabang ini.',
        });
      }

      const statsRes = await client.query<BoardingZoneUsageStatsRow>(
        SELECT_BOARDING_ZONE_USAGE_STATS_SQL,
        [orgId, branchId, zoneId],
      );
      const stats = statsRes.rows[0] ?? {
        room_count: 0,
        active_room_count: 0,
        occupied_room_count: 0,
        available_room_count: 0,
        deleted_room_count: 0,
      };

      const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
      if (!nextName) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Nama zona penitipan tidak boleh kosong.',
        });
      }

      const nextMaxRooms = dto.max_rooms !== undefined ? dto.max_rooms : cur.max_rooms;
      if (nextMaxRooms !== null && nextMaxRooms < Number(stats.room_count)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Kapasitas maksimal zona (${nextMaxRooms}) tidak boleh lebih kecil dari jumlah unit kamar yang ada saat ini (${stats.room_count}).`,
        });
      }

      const nextIsActive = dto.is_active !== undefined ? dto.is_active : cur.is_active;
      if (nextIsActive === false && Number(stats.occupied_room_count) > 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'BOARDING_ROOM_OCCUPIED',
          message:
            'Zona tidak dapat dinonaktifkan karena masih terdapat hewan yang sedang menginap di kamar dalam zona ini.',
        });
      }

      if (nextName.toLowerCase() !== cur.name.trim().toLowerCase()) {
        await assertUniqueBoardingZoneNameInTx(client, {
          orgId,
          branchId,
          name: nextName,
          excludeZoneId: zoneId,
        });
      }

      let nextCode = cur.code;
      if (dto.code !== undefined) {
        const normalized = normalizeManualCode(dto.code);
        if (normalized && normalized !== cur.code) {
          nextCode = await resolveBoardingZoneCodeInTx(client, {
            orgId,
            branchId,
            name: nextName,
            manualCode: normalized,
            excludeZoneId: zoneId,
          });
        }
      }

      const nextDescription =
        dto.description !== undefined ? dto.description?.trim() || null : cur.description;

      try {
        const upd = await client.query<BoardingZoneRow>(UPDATE_BOARDING_ZONE_SQL, [
          nextCode,
          nextName,
          nextDescription,
          nextMaxRooms,
          nextIsActive,
          zoneId,
          orgId,
          branchId,
        ]);
        const row = upd.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.zone.updated',
          resourceType: 'BoardingZone',
          resourceId: row.id,
          correlationId,
          metadata: {
            code: row.code,
            name: row.name,
            max_rooms: row.max_rooms,
            is_active: row.is_active,
          },
        });
        return {
          ...row,
          room_count: Number(stats.room_count ?? 0),
          active_room_count: Number(stats.active_room_count ?? 0),
          occupied_room_count: Number(stats.occupied_room_count ?? 0),
          available_room_count: Number(stats.available_room_count ?? 0),
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        const pg = getPgConstraint(err);
        if (pg.code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              pg.constraint === 'uq_boarding_zones_active_name'
                ? `Nama zona penitipan "${nextName}" sudah digunakan di cabang ini.`
                : `Kode zona penitipan "${nextCode}" sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Zona Penitipan Diperbarui',
      message: `Zona "${updated.name}" telah diperbarui.`,
      invalidateKeys: ['boarding-zones', 'boarding-rooms'],
    });
    return updated;
  }

  async deleteBoardingZone(
    auth: AuthContext,
    zoneId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string; mode: 'soft' | 'hard' }> {
    const { orgId, branchId } = this.requireContext(auth);
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<BoardingZoneRow>(SELECT_BOARDING_ZONE_FOR_UPDATE_SQL, [
        zoneId,
        orgId,
        branchId,
      ]);
      const cur = existingRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Zona penitipan tidak ditemukan pada cabang ini.',
        });
      }

      const statsRes = await client.query<BoardingZoneUsageStatsRow>(
        SELECT_BOARDING_ZONE_USAGE_STATS_SQL,
        [orgId, branchId, zoneId],
      );
      const stats = statsRes.rows[0] ?? {
        room_count: 0,
        active_room_count: 0,
        occupied_room_count: 0,
        available_room_count: 0,
        deleted_room_count: 0,
      };

      if (Number(stats.occupied_room_count) > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BOARDING_ROOM_OCCUPIED',
          message:
            'Zona penitipan tidak dapat dihapus karena masih terdapat hewan yang sedang menginap.',
        });
      }

      if (Number(stats.room_count) > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Zona "${cur.name}" masih memiliki ${stats.room_count} unit kamar. Pindahkan atau hapus seluruh unit kamar di dalamnya terlebih dahulu.`,
        });
      }

      const mode: 'soft' | 'hard' = Number(stats.deleted_room_count) > 0 ? 'soft' : 'hard';
      if (mode === 'soft') {
        await client.query(SOFT_DELETE_BOARDING_ZONE_SQL, [zoneId, orgId, branchId]);
      } else {
        await client.query(HARD_DELETE_BOARDING_ZONE_SQL, [zoneId, orgId, branchId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.zone.deleted',
        resourceType: 'BoardingZone',
        resourceId: zoneId,
        correlationId,
        metadata: { code: cur.code, name: cur.name, mode },
      });

      return { deleted: true as const, id: zoneId, mode, zoneName: cur.name };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Zona Penitipan Dihapus',
      message: `Zona "${result.zoneName}" telah dihapus.`,
      invalidateKeys: ['boarding-zones', 'boarding-rooms'],
    });
    return { deleted: result.deleted, id: result.id, mode: result.mode };
  }

  // ===========================================================================
  // BOARDING ROOMS (Jenjang 2: Unit Kamar / Kandang)
  // ===========================================================================

  async listBoardingRooms(
    auth: AuthContext,
    query: { q?: string; zone_id?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingRoomView[] | EnvelopedPayload<BoardingRoomView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['r.organization_id = $1', 'r.branch_id = $2', 'r.deleted_at IS NULL'];
      const params: unknown[] = [orgId, branchId];

      if (query.zone_id) {
        params.push(query.zone_id);
        clauses.push(`r.zone_id = $${params.length}`);
      }

      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(r.code ILIKE $${idx} OR r.name ILIKE $${idx} OR r.room_tier ILIKE $${idx} OR COALESCE(z.name, '') ILIKE $${idx} OR COALESCE(z.code, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListBoardingRoomsQueryRow>(
        client,
        buildListBoardingRoomsWithZoneSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );

      const items = rows.map((r) => this.mapRoomRow(r));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createBoardingRoom(
    auth: AuthContext,
    dto: CreateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    const { orgId, branchId } = this.requireContext(auth);
    const trimmedName = dto.name.trim();
    if (!trimmedName) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Nama kamar penitipan wajib diisi.',
      });
    }

    const roomTier = dto.room_tier?.trim().toUpperCase() || 'STANDARD';
    const zoneId = dto.zone_id ?? null;

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      if (zoneId) {
        await lockAndAssertBoardingZoneCapacityInTx(client, {
          orgId,
          branchId,
          zoneId,
        });
      }

      await assertUniqueBoardingRoomNameInTx(client, {
        orgId,
        branchId,
        zoneId,
        name: trimmedName,
      });

      const resolvedCode = await resolveBoardingRoomCodeInTx(client, {
        orgId,
        branchId,
        roomTier,
        name: trimmedName,
        manualCode: dto.code,
      });

      const resolvedCurrencyCode =
        dto.currency_code?.trim().toUpperCase() ||
        (await this.resolveDefaultCurrencyCodeInTx(client, orgId, branchId));

      try {
        const ins = await client.query<{ id: string }>(INSERT_BOARDING_ROOM_WITH_ZONE_SQL, [
          orgId,
          branchId,
          zoneId,
          resolvedCode,
          trimmedName,
          roomTier,
          dto.daily_rate,
          resolvedCurrencyCode,
        ]);
        const roomId = ins.rows[0]!.id;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.room.created',
          resourceType: 'BoardingFacilityRoom',
          resourceId: roomId,
          correlationId,
          metadata: { code: resolvedCode, tier: roomTier, zone_id: zoneId },
        });

        return this.getBoardingRoomViewInTx(client, orgId, branchId, roomId);
      } catch (err) {
        if (getPgConstraint(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kamar boarding "${resolvedCode}" sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Kamar Penitipan Ditambahkan',
      message: `Kamar "${created.name}" (${created.code}) telah ditambahkan.`,
      invalidateKeys: ['boarding-rooms', 'boarding-zones'],
    });
    return created;
  }

  async updateBoardingRoom(
    auth: AuthContext,
    roomId: string,
    dto: UpdateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    const { orgId, branchId } = this.requireContext(auth);

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<BoardingRoomForUpdateRow>(
        SELECT_BOARDING_ROOM_FOR_UPDATE_SQL,
        [roomId, orgId, branchId],
      );
      const cur = existingRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kamar penitipan tidak ditemukan.',
        });
      }

      const stayStatsRes = await client.query<BoardingRoomStayStatsRow>(
        SELECT_BOARDING_ROOM_STAY_STATS_SQL,
        [orgId, roomId],
      );
      const hasActiveStay = Boolean(stayStatsRes.rows[0]?.has_active_stay);

      const nextIsActive = dto.is_active !== undefined ? dto.is_active : cur.is_active;
      if (nextIsActive === false && hasActiveStay) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'BOARDING_ROOM_OCCUPIED',
          message: 'Kamar tidak dapat dinonaktifkan karena sedang ditempati oleh hewan.',
        });
      }

      const nextZoneId = dto.zone_id !== undefined ? dto.zone_id : cur.zone_id;
      if (nextZoneId && nextZoneId !== cur.zone_id) {
        await lockAndAssertBoardingZoneCapacityInTx(client, {
          orgId,
          branchId,
          zoneId: nextZoneId,
          excludeRoomId: roomId,
        });
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : cur.name;
      if (!nextName) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Nama kamar penitipan tidak boleh kosong.',
        });
      }

      const nextRoomTier =
        dto.room_tier !== undefined ? dto.room_tier.trim().toUpperCase() : cur.room_tier;
      const nextDailyRate = dto.daily_rate !== undefined ? dto.daily_rate : cur.daily_rate;

      if (
        nextName.toLowerCase() !== cur.name.trim().toLowerCase() ||
        nextZoneId !== cur.zone_id
      ) {
        await assertUniqueBoardingRoomNameInTx(client, {
          orgId,
          branchId,
          zoneId: nextZoneId,
          name: nextName,
          excludeRoomId: roomId,
        });
      }

      let nextCode = cur.code;
      if (dto.code !== undefined) {
        const normalized = normalizeManualCode(dto.code);
        if (normalized && normalized !== cur.code) {
          nextCode = await resolveBoardingRoomCodeInTx(client, {
            orgId,
            branchId,
            roomTier: nextRoomTier,
            name: nextName,
            manualCode: normalized,
            excludeRoomId: roomId,
          });
        }
      }

      try {
        await client.query(UPDATE_BOARDING_ROOM_WITH_ZONE_SQL, [
          nextCode,
          nextName,
          nextZoneId,
          nextRoomTier,
          nextDailyRate,
          nextIsActive,
          roomId,
          orgId,
          branchId,
        ]);

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.room.updated',
          resourceType: 'BoardingFacilityRoom',
          resourceId: roomId,
          correlationId,
          metadata: {
            code: nextCode,
            name: nextName,
            zone_id: nextZoneId,
            room_tier: nextRoomTier,
            is_active: nextIsActive,
          },
        });

        return this.getBoardingRoomViewInTx(client, orgId, branchId, roomId);
      } catch (err) {
        if (getPgConstraint(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kamar boarding "${nextCode}" sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Kamar Penitipan Diperbarui',
      message: `Data kamar "${updated.name}" telah diperbarui.`,
      invalidateKeys: ['boarding-rooms', 'boarding-zones'],
    });
    return updated;
  }

  async deleteBoardingRoom(
    auth: AuthContext,
    roomId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string; mode: 'soft' | 'hard' }> {
    const { orgId, branchId } = this.requireContext(auth);
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<BoardingRoomForUpdateRow>(
        SELECT_BOARDING_ROOM_FOR_UPDATE_SQL,
        [roomId, orgId, branchId],
      );
      const cur = existingRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kamar penitipan tidak ditemukan.',
        });
      }

      const stayStatsRes = await client.query<BoardingRoomStayStatsRow>(
        SELECT_BOARDING_ROOM_STAY_STATS_SQL,
        [orgId, roomId],
      );
      const stats = stayStatsRes.rows[0] ?? { has_active_stay: false, has_any_stay: false };

      if (stats.has_active_stay) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BOARDING_ROOM_OCCUPIED',
          message:
            'Kamar penitipan sedang ditempati hewan yang menginap dan tidak dapat dihapus.',
        });
      }

      const mode: 'soft' | 'hard' = stats.has_any_stay ? 'soft' : 'hard';
      if (mode === 'soft') {
        await client.query(SOFT_DELETE_BOARDING_ROOM_SQL, [roomId, orgId, branchId]);
      } else {
        await client.query(HARD_DELETE_BOARDING_ROOM_SQL, [roomId, orgId, branchId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.room.deleted',
        resourceType: 'BoardingFacilityRoom',
        resourceId: roomId,
        correlationId,
        metadata: { code: cur.code, name: cur.name, zone_id: cur.zone_id, mode },
      });

      return { deleted: true as const, id: roomId, mode, roomName: cur.name };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Kamar Penitipan Dihapus',
      message: `Kamar "${result.roomName}" telah dihapus.`,
      invalidateKeys: ['boarding-rooms', 'boarding-zones'],
    });
    return { deleted: result.deleted, id: result.id, mode: result.mode };
  }

  // ===========================================================================
  // BOARDING ROOM TIERS
  // ===========================================================================

  async listBoardingRoomTiers(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingRoomTierView[] | EnvelopedPayload<BoardingRoomTierView[]>> {
    const { orgId } = this.requireContext(auth);
    const builtins: BoardingRoomTierView[] = [
      {
        id: null,
        code: 'STANDARD',
        name: 'Standar',
        description: 'Kamar penitipan standar nyaman',
        default_daily_rate: null,
        is_custom: false,
      },
      {
        id: null,
        code: 'VIP',
        name: 'VIP Suite',
        description: 'Suite luas dengan ventilasi & fasilitas premium',
        default_daily_rate: null,
        is_custom: false,
      },
      {
        id: null,
        code: 'CAT_CONDO',
        name: 'Cat Condo',
        description: 'Kamar bertingkat khusus kucing dengan area bermain',
        default_daily_rate: null,
        is_custom: false,
      },
      {
        id: null,
        code: 'LARGE_DOG',
        name: 'Anjing Besar',
        description: 'Kennel ekstra luas untuk anjing ras besar',
        default_daily_rate: null,
        is_custom: false,
      },
    ];

    const customRows = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<BoardingRoomTierRow>(LIST_BOARDING_ROOM_TIERS_SQL, [orgId]);
      return res.rows;
    });

    const byCode = new Map<string, BoardingRoomTierView>(builtins.map((b) => [b.code, b]));
    for (const row of customRows) {
      byCode.set(row.code.toUpperCase(), {
        id: row.id,
        code: row.code.toUpperCase(),
        name: row.name,
        description: row.description,
        default_daily_rate: row.default_daily_rate,
        is_custom: true,
      });
    }

    const all = Array.from(byCode.values());
    const qLower = query.q?.trim().toLowerCase() ?? '';
    const filtered = qLower
      ? all.filter(
          (t) =>
            t.code.toLowerCase().includes(qLower) ||
            t.name.toLowerCase().includes(qLower) ||
            (t.description?.toLowerCase().includes(qLower) ?? false),
        )
      : all;

    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });
    if (pag.requested) {
      const { slice, pagination } = paginateArray(filtered, pag.page, pag.pageSize);
      return wrapOptionalPagination(slice, pagination);
    }

    return wrapOptionalPagination(filtered, null);
  }

  async createBoardingRoomTier(
    auth: AuthContext,
    dto: CreateBoardingRoomTierDto,
    correlationId: string,
  ): Promise<BoardingRoomTierView> {
    const { orgId, branchId } = this.requireContext(auth);
    const derivedCode = (
      dto.code?.trim() ||
      dto.name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
    ).slice(0, 40);

    if (derivedCode.length < 2) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Nama/kode tipe kamar minimal 2 karakter.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query<BoardingRoomTierRow>(INSERT_BOARDING_ROOM_TIER_SQL, [
          orgId,
          branchId,
          derivedCode,
          dto.name.trim(),
          dto.description?.trim() ?? null,
          dto.default_daily_rate ?? null,
        ]);
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.room_tier.created',
          resourceType: 'BoardingRoomTier',
          resourceId: row.id,
          correlationId,
          metadata: { code: row.code, name: row.name },
        });
        return {
          id: row.id,
          code: row.code,
          name: row.name,
          description: row.description,
          default_daily_rate: row.default_daily_rate,
          is_custom: true,
        };
      } catch (err) {
        if (getPgConstraint(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Tipe kamar '${derivedCode}' sudah ada pada bisnis ini.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteBoardingRoomTier(auth: AuthContext, tierId: string, correlationId: string) {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<DeleteBoardingRoomTierRow>(DELETE_BOARDING_ROOM_TIER_SQL, [
        tierId,
        orgId,
        branchId,
      ]);
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tipe kamar kustom tidak ditemukan pada cabang ini.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.room_tier.deleted',
        resourceType: 'BoardingRoomTier',
        resourceId: tierId,
        correlationId,
      });
      return { deleted: true, id: tierId };
    });
  }

  // ===========================================================================
  // BOARDING RESERVATIONS
  // ===========================================================================

  async listBoardingReservations(
    auth: AuthContext,
    query: { status?: string; page?: string; page_size?: string },
  ): Promise<BoardingReservationView[] | EnvelopedPayload<BoardingReservationView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    const cleanStatus = query.status?.trim();
    if (cleanStatus && !BOARDING_RESERVATION_STATUS_SET.has(cleanStatus)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Status reservasi penitipan '${cleanStatus}' tidak valid. Pilih salah satu: ${BOARDING_RESERVATION_STATUSES.join(', ')}.`,
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['br.organization_id = $1', 'br.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (cleanStatus) {
        params.push(cleanStatus);
        clauses.push(`br.status = $${params.length}::"BoardingReservationStatus"`);
      }

      const { rows, meta } = await queryPaginatedRows<ListBoardingReservationsQueryRow>(
        client,
        buildListBoardingReservationsSELECTBoardingReservationsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const resIds = rows.map((r) => r.id);
      const depositByRes = new Map<string, BoardingDepositInfo>();
      if (resIds.length > 0) {
        const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          resIds,
        ]);
        for (const d of depRes.rows) {
          depositByRes.set(d.reservation_id, this.parseBoardingDepositMeta(d.metadata));
        }
      }

      const items = rows.map((r) => {
        const deposit = depositByRes.get(r.id) ?? this.parseBoardingDepositMeta(null);
        return this.mapReservationRow(r, deposit);
      });
      return wrapOptionalPagination(items, meta);
    });
  }

  async createBoardingReservation(
    auth: AuthContext,
    dto: CreateBoardingReservationDto,
    correlationId: string,
  ): Promise<BoardingReservationView> {
    const { orgId, branchId } = this.requireContext(auth);
    if (dto.require_deposit === true) {
      const parsedDeposit = Number(dto.deposit_amount ?? 0);
      if (!Number.isFinite(parsedDeposit) || parsedDeposit <= 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Nominal uang muka wajib lebih besar dari nol jika uang muka diwajibkan.',
        });
      }
    }

    const createdReservation = await this.prisma.withTenantTransaction(orgId, async (client) => {
      await validateBoardingReservationInTx(client, {
        orgId,
        customerId: dto.customer_id,
        petId: dto.pet_id,
        plannedCheckIn: dto.planned_check_in,
        plannedCheckOut: dto.planned_check_out,
        isCreate: true,
      });

      const ins = await client.query<{ id: string }>(
        CREATE_BOARDING_RESERVATION_INSERT_BOARDING_RESERVATIONS_SQL,
        [
          orgId,
          branchId,
          dto.customer_id,
          dto.pet_id,
          dto.planned_check_in,
          dto.planned_check_out,
          dto.feeding_instructions?.trim() || null,
          dto.medication_instructions?.trim() || null,
          dto.special_notes?.trim() || null,
        ],
      );

      const reservationId = ins.rows[0]!.id;
      const requireDeposit = Boolean(dto.require_deposit);
      const depositAmountScaled = requireDeposit
        ? parseDecimalToScaled(dto.deposit_amount ?? '0')
        : 0n;
      const safeDepositScaled = depositAmountScaled > 0n ? depositAmountScaled : 0n;
      const depositAmount = formatScaledDecimal(safeDepositScaled);
      const depositMeta: BoardingDepositInfo = {
        require_deposit: requireDeposit,
        deposit_amount: depositAmount,
        deposit_paid_amount: '0.0000',
        deposit_status: requireDeposit && safeDepositScaled > 0n ? 'PENDING' : 'NOT_REQUIRED',
        payment_method: null,
        paid_at: null,
        reference_note: null,
      };
      if (requireDeposit) {
        await client.query(UPSERT_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          reservationId,
          JSON.stringify(depositMeta),
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.reservation.created',
        resourceType: 'BoardingReservation',
        resourceId: reservationId,
        correlationId,
        metadata: {
          pet_id: dto.pet_id,
          require_deposit: requireDeposit,
          deposit_amount: depositAmount,
        },
      });

      const viewRes = await client.query<ListBoardingReservationsQueryRow>(
        SELECT_BOARDING_RESERVATION_BY_ID_SQL,
        [reservationId, orgId, branchId],
      );
      return this.mapReservationRow(viewRes.rows[0]!, depositMeta);
    });

    this.calendarSync.dispatchBoardingBestEffort(orgId, createdReservation.id, 'UPSERT');
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Reservasi Penitipan Baru',
      message: `Reservasi penitipan untuk ${createdReservation.pet_name ?? 'anabul'} telah dibuat.`,
      invalidateKeys: ['boarding-reservations'],
    });
    return createdReservation;
  }

  async updateBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    dto: UpdateBoardingReservationDto,
    correlationId: string,
  ): Promise<BoardingReservationView> {
    const { orgId, branchId } = this.requireContext(auth);
    const updatedReservation = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<BoardingReservationForUpdateRow>(
        SELECT_BOARDING_RESERVATION_FOR_UPDATE_SQL,
        [reservationId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reservasi boarding tidak ditemukan.',
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Reservasi boarding telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (TERMINAL_RESERVATION_STATUSES.has(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Reservasi penitipan yang sudah check-out, dibatalkan, atau tidak hadir tidak dapat diubah.',
        });
      }

      if (cur.status === 'CHECKED_IN') {
        const triesToMutateCore =
          dto.status !== undefined ||
          (dto.customer_id !== undefined && dto.customer_id !== cur.customer_id) ||
          (dto.pet_id !== undefined && dto.pet_id !== cur.pet_id) ||
          (dto.planned_check_in !== undefined &&
            new Date(dto.planned_check_in).getTime() !== cur.planned_check_in.getTime()) ||
          (dto.planned_check_out !== undefined &&
            new Date(dto.planned_check_out).getTime() !== cur.planned_check_out.getTime());

        if (triesToMutateCore) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Reservasi yang sudah check-in tidak dapat diubah pelanggan, hewan, tanggal, maupun statusnya.',
          });
        }
      } else if (dto.status) {
        const allowed = BOARDING_RESERVATION_TRANSITIONS[cur.status] ?? [];
        if (!allowed.includes(dto.status)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message: `Transisi reservasi dari ${cur.status} ke ${dto.status} tidak diizinkan.`,
          });
        }
      }

      const nextStatus = dto.status ?? cur.status;
      const nextCustomerId = dto.customer_id ?? cur.customer_id;
      const nextPetId = dto.pet_id ?? cur.pet_id;
      const nextCheckIn = dto.planned_check_in ?? cur.planned_check_in.toISOString();
      const nextCheckOut = dto.planned_check_out ?? cur.planned_check_out.toISOString();
      const nextFeeding =
        dto.feeding_instructions !== undefined
          ? dto.feeding_instructions?.trim() || null
          : cur.feeding_instructions;
      const nextMedication =
        dto.medication_instructions !== undefined
          ? dto.medication_instructions?.trim() || null
          : cur.medication_instructions;
      const nextNotes =
        dto.special_notes !== undefined ? dto.special_notes?.trim() || null : cur.special_notes;

      const isBecomingTerminal = nextStatus === 'CANCELLED' || nextStatus === 'NO_SHOW';
      if (cur.status !== 'CHECKED_IN' && !isBecomingTerminal) {
        await validateBoardingReservationInTx(client, {
          orgId,
          customerId: nextCustomerId,
          petId: nextPetId,
          plannedCheckIn: nextCheckIn,
          plannedCheckOut: nextCheckOut,
          isCreate: false,
          excludeReservationId: reservationId,
        });
      }

      await client.query(UPDATE_BOARDING_RESERVATION_FULL_SQL, [
        nextCustomerId,
        nextPetId,
        nextStatus,
        nextCheckIn,
        nextCheckOut,
        nextFeeding,
        nextMedication,
        nextNotes,
        reservationId,
        orgId,
        branchId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.reservation.updated',
        resourceType: 'BoardingReservation',
        resourceId: reservationId,
        correlationId,
        metadata: { from_status: cur.status, to_status: nextStatus },
      });

      const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
        orgId,
        [reservationId],
      ]);
      const deposit = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);

      const viewRes = await client.query<ListBoardingReservationsQueryRow>(
        SELECT_BOARDING_RESERVATION_BY_ID_SQL,
        [reservationId, orgId, branchId],
      );
      return this.mapReservationRow(viewRes.rows[0]!, deposit);
    });

    if (dto.status === 'CANCELLED' || dto.status === 'NO_SHOW') {
      this.calendarSync.dispatchBoardingBestEffort(orgId, reservationId, 'CANCEL');
    } else if (dto.planned_check_in || dto.planned_check_out || dto.pet_id) {
      this.calendarSync.dispatchBoardingBestEffort(orgId, reservationId, 'UPSERT');
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Reservasi Penitipan Diperbarui',
      message: `Reservasi untuk ${updatedReservation.pet_name ?? 'anabul'} telah diperbarui.`,
      invalidateKeys: ['boarding-reservations'],
    });
    return updatedReservation;
  }

  async deleteBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireContext(auth);
    const { cancelPayload } = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<BoardingReservationForUpdateRow>(
        SELECT_BOARDING_RESERVATION_FOR_UPDATE_SQL,
        [reservationId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reservasi penitipan tidak ditemukan.',
        });
      }

      const stayCheck = await client.query<{ has_stay: boolean }>(CHECK_RESERVATION_HAS_STAYS_SQL, [
        orgId,
        reservationId,
      ]);
      if (
        cur.status === 'CHECKED_IN' ||
        cur.status === 'CHECKED_OUT' ||
        Boolean(stayCheck.rows[0]?.has_stay)
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Reservasi yang sudah check-in, check-out, atau memiliki riwayat menginap tidak dapat dihapus.',
        });
      }

      const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
        orgId,
        [reservationId],
      ]);
      const depositInfo = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);
      if (parseDecimalToScaled(depositInfo.deposit_paid_amount) > 0n) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Reservasi yang sudah memiliki pembayaran DP tidak dapat dihapus. Gunakan pembatalan reservasi agar bukti DP tetap tercatat.',
          details: [
            {
              field: 'deposit_paid_amount',
              code: 'DEPOSIT_ALREADY_PAID',
              message:
                'Reservasi yang sudah memiliki pembayaran DP tidak dapat dihapus. Gunakan pembatalan reservasi agar bukti DP tetap tercatat.',
            },
          ],
        });
      }

      const preparedCancel = await buildBoardingCancelCalendarPayloadInTx(
        client,
        orgId,
        reservationId,
      );

      await client.query(DELETE_BOARDING_DEPOSIT_META_SQL, [orgId, reservationId]);
      await client.query(DELETE_BOARDING_RESERVATION_SQL, [reservationId, orgId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.reservation.deleted',
        resourceType: 'BoardingReservation',
        resourceId: reservationId,
        correlationId,
        metadata: {
          pet_id: cur.pet_id,
          customer_id: cur.customer_id,
          previous_status: cur.status,
        },
      });

      return { cancelPayload: preparedCancel };
    });

    if (cancelPayload) {
      this.calendarSync.dispatchPrebuiltEventBestEffort(cancelPayload);
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Reservasi Penitipan Dihapus',
      message: 'Data reservasi penitipan telah dihapus.',
      invalidateKeys: ['boarding-reservations'],
    });
    return { deleted: true, id: reservationId };
  }

  // ===========================================================================
  // BOARDING CHECK-IN, STAYS, DAILY LOGS, CHECK-OUT & DEPOSIT
  // ===========================================================================

  async checkInBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    dto: CheckInBoardingDto,
    correlationId: string,
  ): Promise<BoardingStayView> {
    const { orgId, branchId } = this.requireContext(auth);
    let checkInEmail: TransactionalEmailParams | null = null;
    const stayView = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<CheckInBoardingReservationQueryRow>(
        CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
        [reservationId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reservasi boarding tidak ditemukan.',
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Reservasi boarding telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (!['BOOKED', 'CONFIRMED'].includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Check-in tidak dapat dilakukan dari status ${cur.status}.`,
        });
      }

      const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
        orgId,
        [reservationId],
      ]);
      const depositInfo = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);
      if (depositInfo.require_deposit && depositInfo.deposit_status !== 'PAID') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'BOARDING_DEPOSIT_REQUIRED',
          message: `Reservasi ini mewajibkan pembayaran DP sebesar Rp ${Number(depositInfo.deposit_amount).toLocaleString('id-ID')} sebelum check-in.`,
        });
      }

      // Serialisasi check-in per hewan agar satu hewan tidak bisa check-in ganda bersamaan
      await client.query(LOCK_BOARDING_PET_SQL, [orgId, cur.pet_id]);
      const activePetStay = await client.query<{ id: string }>(
        CHECK_PET_HAS_ACTIVE_BOARDING_STAY_SQL,
        [orgId, cur.pet_id],
      );
      if (activePetStay.rows.length > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BOOKING_CONFLICT',
          message: 'Hewan ini masih berstatus sedang menginap pada sesi penitipan lain.',
          details: [
            {
              field: 'pet_id',
              code: 'PET_ALREADY_CHECKED_IN',
              message: 'Hewan ini masih berstatus sedang menginap pada sesi penitipan lain.',
            },
          ],
        });
      }

      const roomRes = await client.query<CheckInBoardingReservationQueryRow2>(
        SELECT_BOARDING_ROOM_FOR_CHECKIN_SQL,
        [dto.boarding_facility_room_id, orgId, branchId],
      );
      const room = roomRes.rows[0];
      if (!room) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INACTIVE_FACILITY_RESOURCE',
          message: 'Kamar atau zona penitipan tidak aktif atau bukan milik cabang ini.',
        });
      }

      if (room.zone_id) {
        const zoneRes = await client.query<BoardingZoneCheckInLockRow>(
          SELECT_BOARDING_ZONE_FOR_CHECKIN_SHARE_SQL,
          [orgId, room.zone_id],
        );
        const zone = zoneRes.rows[0];
        if (!zone || !zone.is_active || zone.deleted_at !== null) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INACTIVE_FACILITY_RESOURCE',
            message: 'Zona penitipan tidak aktif atau sudah dihapus.',
          });
        }
      }

      try {
        const stayIns = await client.query<CheckInBoardingReservationQueryRow3>(
          INSERT_BOARDING_STAY_ON_CHECKIN_SQL,
          [
            orgId,
            branchId,
            reservationId,
            cur.pet_id,
            dto.boarding_facility_room_id,
            dto.check_in_assessment?.trim() || null,
          ],
        );

        await client.query(CHECK_IN_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL, [
          reservationId,
          orgId,
        ]);

        const stay = stayIns.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.stay.checked_in',
          resourceType: 'BoardingStay',
          resourceId: stay.id,
          correlationId,
          metadata: { reservation_id: reservationId, room_id: room.id, zone_id: room.zone_id },
        });

        const ownerContact = await this.autoNotify.findPetPrimaryOwnerContactInTx(client, {
          organizationId: orgId,
          petId: cur.pet_id,
          branchId,
        });
        if (ownerContact) {
          const petLabel = ownerContact.pet_name ?? 'anabul Anda';
          const branchLabel = ownerContact.branch_name ?? 'cabang kami';
          const msg = `Halo ${ownerContact.customer_name ?? 'Pemilik Anabul'}, ${petLabel} telah resmi check-in Pet Hotel / Penitipan di ${branchLabel} (Kamar ${room.name}). Anda dapat memantau laporan perawatan harian melalui Portal Anabul.`;
          if (ownerContact.customer_phone) {
            await this.autoNotify.enqueueWhatsappInTx(client, {
              organizationId: orgId,
              recipientCustomerId: ownerContact.customer_id,
              recipientPhone: ownerContact.customer_phone,
              subject: `Check-In Pet Hotel ${petLabel}`,
              body: msg,
              idempotencyKey: `auto:hotel-checkin:${stay.id}`,
            });
          }
          if (ownerContact.customer_email) {
            checkInEmail = {
              to: ownerContact.customer_email,
              subject: `Check-In Pet Hotel ${petLabel} — ${branchLabel}`,
              heading: `${petLabel} sudah check-in di ${branchLabel}`,
              body: msg,
              brandName: branchLabel,
              brandSubtitle: 'Pet Hotel & Penitipan Anabul',
              badge: { text: 'CHECK-IN PET HOTEL', tone: 'forest' },
              details: [
                { label: 'Pemilik Anabul', value: ownerContact.customer_name ?? 'Pemilik Anabul' },
                { label: 'Nama Anabul', value: petLabel, emphasize: true },
                { label: 'Cabang', value: branchLabel },
                { label: 'Kamar', value: `${room.name} (${room.code})`, emphasize: true },
                ...(room.zone_name ? [{ label: 'Zona Penitipan', value: room.zone_name }] : []),
                ...(room.room_tier ? [{ label: 'Kelas Kamar', value: room.room_tier }] : []),
                {
                  label: 'Waktu Check-In',
                  value: formatEmailDateTime(stay.checked_in_at, ownerContact.timezone),
                },
                ...(stay.check_in_assessment?.trim()
                  ? [{ label: 'Asesmen Masuk', value: stay.check_in_assessment.trim() }]
                  : []),
              ],
              noticeBox: {
                tone: 'info',
                title: 'Pantau Laporan Harian Anabul',
                text: 'Laporan makan, aktivitas, kesehatan, dan foto harian anabul selama menginap dapat Anda pantau kapan saja melalui Portal Anabul.',
              },
            };
          }
        }

        return {
          ...stay,
          room_code: room.code,
          room_name: room.name,
          room_tier: room.room_tier,
          daily_rate: room.daily_rate,
          currency_code: room.currency_code,
          zone_id: room.zone_id,
          zone_name: room.zone_name,
          daily_logs_count: 0,
          deposit_paid_amount: depositInfo.deposit_paid_amount,
          deposit_status: depositInfo.deposit_status,
          checked_in_at: toIso(stay.checked_in_at),
          checked_out_at: toIsoOrNull(stay.checked_out_at),
          created_at: toIso(stay.created_at),
          updated_at: toIso(stay.updated_at),
          daily_logs: [],
        };
      } catch (err) {
        const pg = getPgConstraint(err);
        if (pg.code === '23505' && pg.constraint === 'uq_boarding_stays_active_room') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'BOARDING_ROOM_OCCUPIED',
            message: 'Kamar boarding tersebut sedang terisi oleh hewan lain.',
          });
        }
        throw err;
      }
    });

    if (checkInEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(checkInEmail);
    }
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Check-In Pet Hotel Berhasil',
      message: `Tamu berhasil check-in ke kamar ${stayView.room_name ?? ''}.`,
      invalidateKeys: ['boarding-stays', 'boarding-rooms', 'boarding-reservations', 'boarding-zones'],
    });
    return stayView;
  }

  async listBoardingStays(
    auth: AuthContext,
    query: { active_only?: string; status?: string; page?: string; page_size?: string },
  ): Promise<BoardingStayView[] | EnvelopedPayload<BoardingStayView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['bs.organization_id = $1', 'bs.branch_id = $2'];
      const normalizedStatus = query.status?.trim().toUpperCase();
      if (normalizedStatus === 'ACTIVE' || query.active_only === 'true') {
        clauses.push('bs.checked_out_at IS NULL');
      } else if (normalizedStatus === 'CHECKED_OUT') {
        clauses.push('bs.checked_out_at IS NOT NULL');
      }

      const { rows, meta } = await queryPaginatedRows<ListBoardingStaysQueryRow>(
        client,
        buildListBoardingStaysEnrichedSql(clauses.join(' AND ')),
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const stayIds = rows.map((r) => r.id);
      const reservationIds = Array.from(new Set(rows.map((r) => r.reservation_id)));

      const logsByStay = new Map<string, BoardingDailyLogView[]>();
      if (stayIds.length > 0) {
        const logRes = await client.query<ListBoardingStaysQueryRow2>(
          LIST_BOARDING_STAYS_SELECT_BOARDING_DAILY_LOGS_SQL,
          [orgId, stayIds],
        );
        for (const l of logRes.rows) {
          const list = logsByStay.get(l.boarding_stay_id) ?? [];
          list.push({
            id: l.id,
            boarding_stay_id: l.boarding_stay_id,
            log_date: formatDateOnly(l.log_date),
            appetite_notes: l.appetite_notes,
            activity_notes: l.activity_notes,
            medication_given_notes: l.medication_given_notes,
            is_shared_with_customer: l.is_shared_with_customer,
            recorded_by_user_id: l.recorded_by_user_id,
            created_at: toIso(l.created_at),
          });
          logsByStay.set(l.boarding_stay_id, list);
        }
      }

      const depositByRes = new Map<string, BoardingDepositInfo>();
      if (reservationIds.length > 0) {
        const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          reservationIds,
        ]);
        for (const d of depRes.rows) {
          depositByRes.set(d.reservation_id, this.parseBoardingDepositMeta(d.metadata));
        }
      }

      const items: BoardingStayView[] = rows.map((s) => {
        const deposit = depositByRes.get(s.reservation_id) ?? this.parseBoardingDepositMeta(null);
        const dailyLogs = logsByStay.get(s.id) ?? [];
        return {
          id: s.id,
          organization_id: s.organization_id,
          branch_id: s.branch_id,
          reservation_id: s.reservation_id,
          customer_id: s.customer_id,
          customer_name: s.customer_name,
          pet_id: s.pet_id,
          pet_name: s.pet_name,
          boarding_facility_room_id: s.boarding_facility_room_id,
          room_code: s.room_code,
          room_name: s.room_name,
          room_tier: s.room_tier,
          daily_rate: s.daily_rate,
          currency_code: s.currency_code,
          zone_id: s.zone_id,
          zone_name: s.zone_name,
          checked_in_at: toIso(s.checked_in_at),
          checked_out_at: toIsoOrNull(s.checked_out_at),
          check_in_assessment: s.check_in_assessment,
          check_out_notes: s.check_out_notes,
          invoice_id: s.invoice_id,
          invoice_number: s.invoice_number,
          daily_logs_count: Number(s.daily_logs_count ?? dailyLogs.length),
          deposit_paid_amount: deposit.deposit_paid_amount,
          deposit_status: deposit.deposit_status,
          created_at: toIso(s.created_at),
          updated_at: toIso(s.updated_at),
          daily_logs: dailyLogs,
        };
      });
      return wrapOptionalPagination(items, meta);
    });
  }

  async addBoardingDailyLog(
    auth: AuthContext,
    stayId: string,
    dto: CreateBoardingDailyLogDto,
    correlationId: string,
  ): Promise<BoardingDailyLogView> {
    const { orgId, branchId } = this.requireContext(auth);
    if (dto.log_date !== undefined && !isValidCalendarDate(dto.log_date)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'log_date harus berupa tanggal kalender yang valid (YYYY-MM-DD).',
      });
    }
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<BoardingStayPetRefRow>(
        ADD_BOARDING_DAILY_LOG_SELECT_BOARDING_STAYS_SQL,
        [stayId, orgId, branchId],
      );
      const stay = check.rows[0];
      if (!stay) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sesi boarding tidak ditemukan.',
        });
      }
      if (stay.checked_out_at !== null) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Tidak dapat menambahkan log harian pada sesi penitipan yang sudah check-out.',
        });
      }
      const stayPetId = stay.pet_id;

      if (dto.photo_file_asset_id) {
        const fileRes = await client.query<BoardingPhotoFileCheckRow>(
          SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL,
          [dto.photo_file_asset_id, orgId],
        );
        const file = fileRes.rows[0];
        if (!file) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Berkas foto harian tidak ditemukan pada organisasi ini.',
          });
        }
        if (file.upload_status !== 'READY') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Berkas foto belum siap (belum selesai diunggah atau sedang dikarantina).',
          });
        }
        if (file.is_locked_by_finalized_record) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Berkas yang terkunci oleh rekam medis final tidak dapat dibagikan.',
          });
        }
        const effectiveMime = (
          file.verified_mime_type?.trim() ||
          file.declared_mime_type?.trim() ||
          ''
        ).toLowerCase();
        if (!ALLOWED_BOARDING_PHOTO_MIME_TYPES.has(effectiveMime)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Berkas foto harian penitipan wajib berformat gambar (JPG, PNG, atau WebP).',
          });
        }
        const ownerType = file.owner_resource_type?.trim().toUpperCase() ?? '';
        const ownerId = file.owner_resource_id?.trim() ?? '';
        const allowedBoardingOwner =
          Boolean(ownerType) &&
          Boolean(ownerId) &&
          !CLINICAL_OWNER_RESOURCE_TYPES.has(ownerType) &&
          (((ownerType === 'BOARDING_STAY' ||
            ownerType === 'BOARDING' ||
            ownerType === 'BOARDING_DAILY_LOG') &&
            ownerId === stayId) ||
            ((ownerType === 'PET' || ownerType === 'PET_PHOTO') && ownerId === stayPetId));
        if (!allowedBoardingOwner) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Berkas foto tidak dimiliki oleh sesi penitipan atau hewan ini.',
          });
        }
      }

      const ins = await client.query<ListBoardingStaysQueryRow2>(
        ADD_BOARDING_DAILY_LOG_INSERT_BOARDING_DAILY_LOGS_SQL,
        [
          orgId,
          stayId,
          dto.log_date ?? null,
          dto.appetite_notes ?? null,
          dto.activity_notes ?? null,
          dto.medication_given_notes ?? null,
          dto.is_shared_with_customer ?? true,
          auth.userId,
        ],
      );

      const row = ins.rows[0]!;
      if (dto.photo_file_asset_id) {
        await client.query(MARK_BOARDING_PHOTO_SHARED_SQL, [
          dto.photo_file_asset_id,
          stayId,
          orgId,
        ]);
        await client.query(INSERT_BOARDING_PET_PHOTO_SQL, [
          orgId,
          stayPetId,
          dto.photo_file_asset_id,
          dto.photo_caption?.trim() || 'Foto harian Pet Hotel',
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.daily_log.recorded',
        resourceType: 'BoardingDailyLog',
        resourceId: row.id,
        correlationId,
        metadata: {
          boarding_stay_id: stayId,
          photo_file_asset_id: dto.photo_file_asset_id ?? null,
          photo_caption: dto.photo_caption ?? null,
        },
      });

      return {
        ...row,
        log_date: formatDateOnly(row.log_date),
        created_at: toIso(row.created_at),
      };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Log Harian Pet Hotel Diperbarui',
      message: 'Catatan & foto harian penitipan hewan baru saja ditambahkan.',
      invalidateKeys: ['boarding-stays', 'boarding-rooms'],
    });
    return result;
  }

  async checkOutBoardingStay(
    auth: AuthContext,
    stayId: string,
    dto: CheckOutBoardingStayDto,
    correlationId: string,
  ): Promise<BoardingCheckOutResultView> {
    const { orgId, branchId } = this.requireContext(auth);
    if (
      dto?.create_invoice === true &&
      !auth.effectivePermissions.includes('finance.invoice.manage')
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message:
          'Akun Anda tidak memiliki izin menerbitkan faktur (finance.invoice.manage). Matikan opsi terbitkan faktur otomatis atau hubungi admin.',
        details: [
          {
            field: 'create_invoice',
            code: 'INSUFFICIENT_PERMISSION',
            message:
              'Izin finance.invoice.manage diperlukan untuk menerbitkan faktur otomatis saat check-out.',
          },
        ],
      });
    }

    const checkedOut = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<CheckOutBoardingStayForUpdateRow>(
        SELECT_BOARDING_STAY_FOR_CHECKOUT_SQL,
        [stayId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sesi boarding tidak ditemukan.',
        });
      }
      if (cur.checked_out_at) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Sesi boarding ini sudah check-out.',
        });
      }

      const checkOutNotes = dto?.check_out_notes?.trim() || null;
      const upd = await client.query<CheckInBoardingReservationQueryRow3>(
        COMPLETE_BOARDING_STAY_CHECKOUT_SQL,
        [stayId, orgId, checkOutNotes],
      );
      const stay = upd.rows[0]!;

      const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
        orgId,
        [cur.reservation_id],
      ]);
      const depositInfo = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);

      const checkedOutAt = stay.checked_out_at ?? new Date();
      const durationMs = Math.max(0, checkedOutAt.getTime() - stay.checked_in_at.getTime());
      const nights = Math.max(1, Math.ceil(durationMs / DAY_MS));

      const rawDailyRateScaled = parseDecimalToScaled(cur.daily_rate);
      const dailyRateScaled = rawDailyRateScaled > 0n ? rawDailyRateScaled : 0n;
      const subtotalScaled = dailyRateScaled * BigInt(nights);
      const rawDepositPaidScaled = parseDecimalToScaled(depositInfo.deposit_paid_amount);
      const depositPaidScaled = rawDepositPaidScaled > 0n ? rawDepositPaidScaled : 0n;
      const depositAppliedScaled =
        depositPaidScaled < subtotalScaled ? depositPaidScaled : subtotalScaled;

      const subtotalStr = formatScaledDecimal(subtotalScaled);
      const depositAppliedStr = formatScaledDecimal(depositAppliedScaled);
      const remainingScaled =
        subtotalScaled > depositAppliedScaled ? subtotalScaled - depositAppliedScaled : 0n;

      let invoiceId: string | null = cur.invoice_id;
      let invoiceNumber: string | null = null;
      let invoiceStatus: BoardingCheckoutInvoiceStatus | null = null;
      let depositPaymentId: string | null = null;
      let depositPaymentNumber: string | null = null;
      let settlementPaymentId: string | null = null;
      let settlementPaymentNumber: string | null = null;
      let paidNowScaled = 0n;

      if (dto?.create_invoice === true && subtotalScaled > 0n && !invoiceId) {
        const shouldSettleNow = dto?.pay_remaining_now === true && remainingScaled > 0n;
        let settlementCashSessionId: string | null = null;
        let settlementMethod: NonNullable<CheckOutBoardingStayDto['payment_method']> | null = null;

        if (shouldSettleNow) {
          if (!auth.effectivePermissions.includes('finance.payment.record')) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              message:
                'Akun Anda tidak memiliki izin mencatat pembayaran (finance.payment.record).',
              details: [
                {
                  field: 'pay_remaining_now',
                  code: 'INSUFFICIENT_PERMISSION',
                  message:
                    'Akun Anda tidak memiliki izin mencatat pembayaran (finance.payment.record).',
                },
              ],
            });
          }

          if (!dto.payment_method) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'VALIDATION_ERROR',
              message:
                'Pilih metode pembayaran terlebih dahulu untuk melunasi sisa tagihan saat check-out.',
              details: [
                {
                  field: 'payment_method',
                  code: 'PAYMENT_METHOD_REQUIRED',
                  message: 'Metode pembayaran wajib dipilih saat menerima pelunasan langsung.',
                },
              ],
            });
          }

          settlementMethod = dto.payment_method;
          if (settlementMethod === 'CASH') {
            const openSessionRes = await client.query<OpenBoardingCashSessionRow>(
              SELECT_OPEN_CASH_SESSION_FOR_BOARDING_SQL,
              [orgId, branchId],
            );
            settlementCashSessionId = openSessionRes.rows[0]?.id ?? null;
            if (!settlementCashSessionId) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'CASH_SESSION_REQUIRED',
                message:
                  'Buka sesi kas terlebih dahulu di menu Kasir (POS) untuk menerima pembayaran tunai, atau pilih metode non-tunai / lunasi nanti di menu Faktur.',
              });
            }
          }

          paidNowScaled = remainingScaled;
        }

        const periodKey = this.sequences.currentYearMonthPeriod();
        const seq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId,
          documentType: INVOICE_DOC_TYPE,
          periodKey,
          prefix: 'INV',
        });

        const totalPaidScaled = depositAppliedScaled + paidNowScaled;
        const totalPaidStr = formatScaledDecimal(totalPaidScaled);
        invoiceStatus =
          totalPaidScaled >= subtotalScaled
            ? 'PAID'
            : totalPaidScaled > 0n
              ? 'PARTIALLY_PAID'
              : 'ISSUED';

        const invoiceCurrencyCode =
          cur.currency_code?.trim().toUpperCase() ||
          (await this.resolveDefaultCurrencyCodeInTx(client, orgId, branchId));

        const invIns = await client.query<InsertedBoardingInvoiceRow>(
          INSERT_BOARDING_CHECKOUT_INVOICE_SQL,
          [
            orgId,
            branchId,
            cur.customer_id,
            seq.formattedCode,
            invoiceCurrencyCode,
            subtotalStr,
            totalPaidStr,
            invoiceStatus,
            auth.userId,
          ],
        );
        const insertedInvoice = invIns.rows[0]!;
        invoiceId = insertedInvoice.id;
        invoiceNumber = insertedInvoice.invoice_number;

        const lineDescription = `Penitipan Hewan — ${cur.pet_name} (${cur.room_name}, ${nights} malam)`;
        try {
          await client.query(INSERT_BOARDING_CHECKOUT_INVOICE_LINE_SQL, [
            orgId,
            invoiceId,
            lineDescription,
            nights,
            cur.daily_rate,
            subtotalStr,
            stay.id,
          ]);
        } catch (err) {
          if (getPgConstraint(err).code === '23505') {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              subCode: 'DOUBLE_BILLING_CONFLICT',
              message: 'Sesi penitipan ini sudah ditagihkan pada faktur aktif lain.',
            });
          }
          throw err;
        }

        if (depositAppliedScaled > 0n) {
          const paySeq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: PAYMENT_DOC_TYPE,
            periodKey,
            prefix: 'PAY',
          });
          depositPaymentNumber = paySeq.formattedCode;

          const { paymentMethod, qrisMode } = resolveBoardingDepositPaymentMethod(
            depositInfo.payment_method,
          );
          const refNote = depositInfo.reference_note?.trim().slice(0, 80) || 'DP-BOARDING';
          // Sertakan stay.id agar (provider, provider_ref) selalu unik lintas tenant (uq_payments_provider_ref)
          const providerRef = `${paySeq.formattedCode}:${stay.id}:${refNote}`;
          const paidAtIso =
            depositInfo.paid_at && !Number.isNaN(new Date(depositInfo.paid_at).getTime())
              ? new Date(depositInfo.paid_at).toISOString()
              : null;

          const payIns = await client.query<InsertedBoardingPaymentRow>(
            INSERT_BOARDING_DEPOSIT_PAYMENT_SQL,
            [
              orgId,
              branchId,
              paymentMethod,
              qrisMode,
              providerRef,
              invoiceCurrencyCode,
              depositAppliedStr,
              auth.userId,
              paidAtIso,
            ],
          );
          depositPaymentId = payIns.rows[0]!.id;

          await client.query(INSERT_BOARDING_DEPOSIT_PAYMENT_ALLOCATION_SQL, [
            orgId,
            depositPaymentId,
            invoiceId,
            depositAppliedStr,
          ]);
        }

        if (shouldSettleNow && settlementMethod && paidNowScaled > 0n) {
          const paidNowStr = formatScaledDecimal(paidNowScaled);
          const settlePaySeq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: PAYMENT_DOC_TYPE,
            periodKey,
            prefix: 'PAY',
          });
          settlementPaymentNumber = settlePaySeq.formattedCode;

          const settleRefNote = dto.payment_reference?.trim().slice(0, 80) || 'CHECKOUT';
          const settleProviderRef = `${settlePaySeq.formattedCode}:${stay.id}:SETTLE:${settleRefNote}`;
          const settleQrisMode = settlementMethod === 'QRIS' ? 'STATIC' : null;

          const settlePayIns = await client.query<InsertedBoardingPaymentRow>(
            INSERT_BOARDING_SETTLEMENT_PAYMENT_SQL,
            [
              orgId,
              branchId,
              settlementCashSessionId,
              settlementMethod,
              settleQrisMode,
              settleProviderRef,
              invoiceCurrencyCode,
              paidNowStr,
              auth.userId,
            ],
          );
          settlementPaymentId = settlePayIns.rows[0]!.id;

          await client.query(INSERT_BOARDING_DEPOSIT_PAYMENT_ALLOCATION_SQL, [
            orgId,
            settlementPaymentId,
            invoiceId,
            paidNowStr,
          ]);

          if (settlementCashSessionId) {
            await client.query(INSERT_BOARDING_CASH_MOVEMENT_SQL, [
              orgId,
              settlementCashSessionId,
              paidNowStr,
              settlementPaymentId,
              `Pelunasan penitipan hewan — ${invoiceNumber}`,
              auth.userId,
            ]);
          }
        }

        await client.query(LINK_BOARDING_STAY_INVOICE_SQL, [stay.id, orgId, invoiceId]);

        await this.outbox.publishInTx(client, {
          organizationId: orgId,
          branchId,
          aggregateType: 'Invoice',
          aggregateId: invoiceId,
          eventType: 'invoice.issued',
          correlationId,
          payload: {
            invoice_id: invoiceId,
            invoice_number: invoiceNumber,
            source_type: 'BOARDING',
            boarding_stay_id: stay.id,
          },
        });
      }

      const paidNowAmountStr = formatScaledDecimal(paidNowScaled);

      await client.query(CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_RESERVATIONS_SQL, [
        cur.reservation_id,
        orgId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.stay.checked_out',
        resourceType: 'BoardingStay',
        resourceId: stayId,
        correlationId,
        metadata: {
          reservation_id: cur.reservation_id,
          nights_stayed: nights,
          estimated_total: subtotalStr,
          deposit_applied: depositAppliedStr,
          paid_now_amount: paidNowAmountStr,
          invoice_id: invoiceId,
          invoice_number: invoiceNumber,
          invoice_status: invoiceStatus,
          deposit_payment_id: depositPaymentId,
          deposit_payment_number: depositPaymentNumber,
          settlement_payment_id: settlementPaymentId,
          settlement_payment_number: settlementPaymentNumber,
          has_check_out_notes: Boolean(checkOutNotes),
        },
      });

      const ownerContact = await this.autoNotify.findPetPrimaryOwnerContactInTx(client, {
        organizationId: orgId,
        petId: stay.pet_id,
        branchId,
      });
      let checkOutEmail: TransactionalEmailParams | null = null;
      if (ownerContact) {
        const petLabel = ownerContact.pet_name ?? 'anabul Anda';
        const branchLabel = ownerContact.branch_name ?? 'cabang kami';
        const msg = `Halo ${ownerContact.customer_name ?? 'Pemilik Anabul'}, sesi Pet Hotel / Penitipan untuk ${petLabel} di ${branchLabel} telah selesai (check-out). Terima kasih telah mempercayakan perawatan anabul Anda bersama kami!`;
        if (ownerContact.customer_phone) {
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientCustomerId: ownerContact.customer_id,
            recipientPhone: ownerContact.customer_phone,
            subject: `Check-Out Pet Hotel ${petLabel}`,
            body: msg,
            idempotencyKey: `auto:hotel-checkout:${stayId}`,
          });
        }
        if (ownerContact.customer_email) {
          const checkOutInvoiceLabel =
            invoiceStatus === 'PAID'
              ? 'Lunas'
              : invoiceStatus === 'PARTIALLY_PAID'
                ? 'Sebagian Dibayar'
                : invoiceStatus
                  ? 'Menunggu Pelunasan'
                  : null;
          checkOutEmail = {
            to: ownerContact.customer_email,
            subject: `Check-Out Pet Hotel ${petLabel} — ${branchLabel}`,
            heading: `Sesi Pet Hotel ${petLabel} telah selesai`,
            body: msg,
            brandName: branchLabel,
            brandSubtitle: 'Pet Hotel & Penitipan Anabul',
            badge: { text: 'CHECK-OUT SELESAI', tone: 'forest' },
            highlightBox: invoiceNumber
              ? {
                  label: 'Nomor Faktur Penitipan',
                  value: invoiceNumber,
                  hint: checkOutInvoiceLabel
                    ? `Status tagihan: ${checkOutInvoiceLabel}`
                    : 'Ringkasan penitipan anabul',
                }
              : undefined,
            details: [
              { label: 'Pemilik Anabul', value: ownerContact.customer_name ?? 'Pemilik Anabul' },
              { label: 'Nama Anabul', value: petLabel, emphasize: true },
              { label: 'Cabang', value: branchLabel },
              ...(cur.room_name ? [{ label: 'Kamar', value: cur.room_name }] : []),
              { label: 'Durasi Menginap', value: `${nights} Malam` },
              ...(Number(subtotalStr) > 0
                ? [
                    {
                      label: 'Total Biaya Penitipan',
                      value: formatEmailIdr(subtotalStr),
                      emphasize: true,
                    },
                  ]
                : []),
              ...(checkOutInvoiceLabel
                ? [{ label: 'Status Pembayaran', value: checkOutInvoiceLabel }]
                : []),
              ...(checkOutNotes ? [{ label: 'Catatan Check-Out', value: checkOutNotes }] : []),
            ],
            noticeBox: {
              tone: 'forest',
              title: 'Terima Kasih',
              text: 'Terima kasih telah mempercayakan perawatan anabul Anda kepada kami. Seluruh catatan harian selama menginap tetap tersimpan di Portal Anabul.',
            },
          };
        }
      }

      const view: BoardingCheckOutResultView = {
        id: stay.id,
        organization_id: stay.organization_id,
        branch_id: stay.branch_id,
        reservation_id: stay.reservation_id,
        customer_id: cur.customer_id,
        pet_id: stay.pet_id,
        pet_name: cur.pet_name,
        boarding_facility_room_id: stay.boarding_facility_room_id,
        room_code: cur.room_code,
        room_name: cur.room_name,
        room_tier: cur.room_tier,
        daily_rate: cur.daily_rate,
        currency_code: cur.currency_code,
        zone_id: cur.zone_id,
        zone_name: cur.zone_name,
        checked_in_at: toIso(stay.checked_in_at),
        checked_out_at: toIsoOrNull(stay.checked_out_at),
        check_in_assessment: stay.check_in_assessment,
        check_out_notes: stay.check_out_notes,
        invoice_id: invoiceId,
        invoice_number: invoiceNumber,
        deposit_paid_amount: depositInfo.deposit_paid_amount,
        deposit_status: depositInfo.deposit_status,
        nights_stayed: nights,
        estimated_total: subtotalStr,
        deposit_applied: depositAppliedStr,
        paid_now_amount: paidNowAmountStr,
        invoice_status: invoiceStatus,
        created_at: toIso(stay.created_at),
        updated_at: toIso(stay.updated_at),
      };

      return { view, checkOutEmail, hasSettlementPayment: Boolean(settlementPaymentId) };
    });

    if (checkedOut.checkOutEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(checkedOut.checkOutEmail);
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'Check-Out Pet Hotel Selesai',
      message: checkedOut.view.invoice_number
        ? checkedOut.view.invoice_status === 'PAID'
          ? `Check-out ${checkedOut.view.pet_name ?? 'anabul'} selesai & faktur ${checkedOut.view.invoice_number} lunas.`
          : `Check-out ${checkedOut.view.pet_name ?? 'anabul'} selesai & faktur ${checkedOut.view.invoice_number} diterbitkan.`
        : `Check-out ${checkedOut.view.pet_name ?? 'anabul'} telah selesai.`,
      invalidateKeys: [
        'boarding-stays',
        'boarding-rooms',
        'boarding-reservations',
        'boarding-zones',
        ...(checkedOut.view.invoice_id ? ['invoices'] : []),
        ...(checkedOut.hasSettlementPayment ? ['payments', 'cash-sessions'] : []),
      ],
    });

    return checkedOut.view;
  }

  async confirmBoardingDeposit(
    auth: AuthContext,
    reservationId: string,
    dto: ConfirmBoardingDepositDto,
    correlationId: string,
  ): Promise<BoardingDepositInfo> {
    const { orgId, branchId } = this.requireContext(auth);
    const { updated, paidDisplay } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const existing = await client.query<CheckInBoardingReservationQueryRow>(
          CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
          [reservationId, orgId, branchId],
        );
        const cur = existing.rows[0];
        if (!cur) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Reservasi boarding tidak ditemukan.',
          });
        }
        if (
          cur.status === 'CHECKED_IN' ||
          cur.status === 'CANCELLED' ||
          cur.status === 'CHECKED_OUT' ||
          cur.status === 'NO_SHOW'
        ) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Tidak dapat mengonfirmasi pembayaran uang muka untuk reservasi yang sudah check-in, check-out, dibatalkan, atau tidak hadir.',
          });
        }

        const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          [reservationId],
        ]);
        const currentDep = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);
        if (currentDep.deposit_status === 'PAID') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            details: [{ field: 'deposit_status', code: 'DEPOSIT_ALREADY_PAID' }],
            message: 'Uang muka (DP) untuk reservasi ini sudah berstatus LUNAS.',
          });
        }

        const paidScaled = parseDecimalToScaled(dto.amount_paid);
        if (paidScaled <= 0n) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Nominal pembayaran uang muka harus lebih besar dari nol.',
          });
        }

        const prevPaidScaled = parseDecimalToScaled(currentDep.deposit_paid_amount);
        const requiredScaled = parseDecimalToScaled(currentDep.deposit_amount);
        const nextPaidScaled = prevPaidScaled + paidScaled;

        if (requiredScaled > 0n && nextPaidScaled > requiredScaled) {
          const remainingScaled = requiredScaled > prevPaidScaled ? requiredScaled - prevPaidScaled : 0n;
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'PAYMENT_OVER_ALLOCATION',
            details: [{ field: 'amount_paid', code: 'DEPOSIT_EXCEEDS_REQUIRED' }],
            message: `Nominal DP melebihi sisa uang muka yang diperlukan (${formatScaledDecimal(remainingScaled)}). Catat nominal sesuai tagihan DP agar tidak terjadi kelebihan bayar.`,
          });
        }

        const resolvedDepositAmountScaled = requiredScaled > 0n ? requiredScaled : nextPaidScaled;
        const isFullyPaid =
          !currentDep.require_deposit ||
          requiredScaled === 0n ||
          nextPaidScaled >= resolvedDepositAmountScaled;

        const nextDeposit: BoardingDepositInfo = {
          require_deposit: currentDep.require_deposit || resolvedDepositAmountScaled > 0n,
          deposit_amount: formatScaledDecimal(resolvedDepositAmountScaled),
          deposit_paid_amount: formatScaledDecimal(nextPaidScaled),
          deposit_status: isFullyPaid ? 'PAID' : 'PENDING',
          payment_method: dto.payment_method?.trim() || 'QRIS / Transfer',
          paid_at: new Date().toISOString(),
          reference_note: dto.reference_note?.trim() ?? null,
        };

        await client.query(UPSERT_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          reservationId,
          JSON.stringify(nextDeposit),
        ]);

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.deposit.confirmed',
          resourceType: 'BoardingReservation',
          resourceId: reservationId,
          correlationId,
          metadata: {
            amount_paid: formatScaledDecimal(paidScaled),
            deposit_paid_total: nextDeposit.deposit_paid_amount,
            deposit_status: nextDeposit.deposit_status,
          },
        });

        return { updated: nextDeposit, paidDisplay: Number(paidScaled / 10_000n) };
      },
    );

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'DP Pet Hotel Dikonfirmasi',
      message: `Pembayaran DP Rp ${paidDisplay.toLocaleString('id-ID')} telah dicatat.`,
      invalidateKeys: ['boarding-reservations'],
    });

    return updated;
  }

  private async resolveDefaultCurrencyCodeInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<string> {
    const res = await client.query<{ currency_code: string }>(
      SELECT_BOARDING_BRANCH_OR_ORG_CURRENCY_SQL,
      [orgId, branchId],
    );
    return res.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';
  }

  private parseBoardingDepositMeta(raw: Record<string, unknown> | null): BoardingDepositInfo {
    if (!raw || typeof raw !== 'object') {
      return {
        require_deposit: false,
        deposit_amount: '0.0000',
        deposit_paid_amount: '0.0000',
        deposit_status: 'NOT_REQUIRED',
        payment_method: null,
        paid_at: null,
        reference_note: null,
      };
    }
    const requireDeposit = Boolean(raw.require_deposit);
    const depositAmount = String(raw.deposit_amount ?? '0.0000');
    const depositPaid = String(raw.deposit_paid_amount ?? '0.0000');
    const statusRaw = String(raw.deposit_status ?? (requireDeposit ? 'PENDING' : 'NOT_REQUIRED'));
    const depositStatus: BoardingDepositInfo['deposit_status'] =
      statusRaw === 'PAID' || statusRaw === 'PENDING' ? statusRaw : 'NOT_REQUIRED';
    return {
      require_deposit: requireDeposit,
      deposit_amount: depositAmount,
      deposit_paid_amount: depositPaid,
      deposit_status: depositStatus,
      payment_method: raw.payment_method ? String(raw.payment_method) : null,
      paid_at: raw.paid_at ? String(raw.paid_at) : null,
      reference_note: raw.reference_note ? String(raw.reference_note) : null,
    };
  }
}
