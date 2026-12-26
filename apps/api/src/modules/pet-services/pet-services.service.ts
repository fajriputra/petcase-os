import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { OutboxService } from '../../common/outbox/outbox.service';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo as getPgConstraint } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  BOARDING_RESERVATION_TRANSITIONS,
  GROOMING_STATUS_TRANSITIONS,
} from './pet-services.constants';
import type {
  CheckInBoardingDto,
  ConfirmBoardingDepositDto,
  CreateBoardingDailyLogDto,
  CreateBoardingReservationDto,
  CreateBoardingRoomDto,
  CreateBoardingRoomTierDto,
  CreateGroomingBookingDto,
  CreateGroomingChecklistDto,
  TransitionGroomingStatusDto,
  UpdateBoardingReservationDto,
  UpdateBoardingRoomDto,
} from './pet-services.dto';
import type {
  BoardingDailyLogView,
  BoardingDepositInfo,
  BoardingDepositMetaRow,
  BoardingPhotoFileCheckRow,
  BoardingReservationView,
  BoardingRoomTierRow,
  BoardingRoomTierView,
  BoardingRoomView,
  BoardingStayPetRefRow,
  BoardingStayView,
  CheckInBoardingReservationQueryRow,
  CheckInBoardingReservationQueryRow2,
  CheckInBoardingReservationQueryRow3,
  CheckOutBoardingStayQueryRow,
  CreateBoardingReservationQueryRow,
  CreateBoardingRoomQueryRow,
  CreateGroomingBookingQueryRow,
  DeleteBoardingRoomTierRow,
  GetGroomingBookingInTxQueryRow,
  GroomingBookingView,
  GroomingChecklistView,
  GroomingOverlapCheckRow,
  ListBoardingReservationsQueryRow,
  ListBoardingRoomsQueryRow,
  ListBoardingStaysQueryRow,
  ListBoardingStaysQueryRow2,
  ListGroomingBookingsQueryRow,
  TransitionGroomingStatusQueryRow,
} from './pet-services.types';
import {
  ADD_BOARDING_DAILY_LOG_INSERT_BOARDING_DAILY_LOGS_SQL,
  ADD_BOARDING_DAILY_LOG_SELECT_BOARDING_STAYS_SQL,
  ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL,
  ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL,
  CHECK_GROOMING_BOOKING_OVERLAP_SQL,
  CHECK_IN_BOARDING_RESERVATION_INSERT_BOARDING_STAYS_SQL,
  CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_FACILITY_ROOMS_SQL,
  CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
  CHECK_IN_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL,
  CHECK_OUT_BOARDING_STAY_SELECT_BOARDING_STAYS_SQL,
  CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_RESERVATIONS_SQL,
  CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_STAYS_SQL,
  CREATE_BOARDING_RESERVATION_INSERT_BOARDING_RESERVATIONS_SQL,
  CREATE_BOARDING_ROOM_INSERT_BOARDING_FACILITY_ROOMS_SQL,
  CREATE_GROOMING_BOOKING_INSERT_GROOMING_BOOKINGS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_PETS_SQL,
  CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL,
  CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL,
  DELETE_BOARDING_ROOM_TIER_SQL,
  FIND_BOARDING_DEPOSIT_META_SQL,
  GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_BOOKINGS_SQL,
  GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_CHECKLISTS_SQL,
  INSERT_BOARDING_PET_PHOTO_SQL,
  INSERT_BOARDING_ROOM_TIER_SQL,
  LIST_BOARDING_ROOM_TIERS_SQL,
  LIST_BOARDING_ROOMS_SELECT_BOARDING_FACILITY_ROOMS_SQL,
  LIST_BOARDING_STAYS_SELECT_BOARDING_DAILY_LOGS_SQL,
  LOCK_GROOMING_BOOKING_BRANCH_SQL,
  MARK_BOARDING_PHOTO_SHARED_SQL,
  SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL,
  TRANSITION_GROOMING_STATUS_SELECT_GROOMING_BOOKINGS_SQL,
  TRANSITION_GROOMING_STATUS_UPDATE_GROOMING_BOOKINGS_SQL,
  UPDATE_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
  UPDATE_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL,
  UPDATE_BOARDING_ROOM_UPDATE_BOARDING_FACILITY_ROOMS_SQL,
  UPSERT_BOARDING_DEPOSIT_META_SQL,
  buildListBoardingReservationsSELECTBoardingReservationsSql,
  buildListBoardingStaysSELECTBoardingStaysSql,
  buildListGroomingBookingsSELECTGroomingBookingsSql,
} from './pet-services.queries';

@Injectable()
export class PetServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeService,
    private readonly autoNotify: AutoNotificationService,
    private readonly calendarSync: CalendarSyncService,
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

  // ===========================================================================
  // GROOMING
  // ===========================================================================

  async listGroomingBookings(
    auth: AuthContext,
    query: { status?: string; pet_id?: string; page?: string; page_size?: string },
  ): Promise<GroomingBookingView[] | EnvelopedPayload<GroomingBookingView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['gb.organization_id = $1', 'gb.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (query.status) {
        params.push(query.status);
        clauses.push(`gb.status = $${params.length}::"GroomingStatus"`);
      }
      if (query.pet_id) {
        params.push(query.pet_id);
        clauses.push(`gb.pet_id = $${params.length}`);
      }

      const { rows, meta } = await queryPaginatedRows<ListGroomingBookingsQueryRow>(
        client,
        buildListGroomingBookingsSELECTGroomingBookingsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        customer_id: r.customer_id,
        customer_name: r.customer_name,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        service_id: r.service_id,
        service_name: r.service_name,
        station_resource_id: r.station_resource_id,
        groomer_user_id: r.groomer_user_id,
        status: r.status,
        scheduled_starts_at: toIso(r.scheduled_starts_at),
        scheduled_ends_at: toIso(r.scheduled_ends_at),
        intake_condition_note: r.intake_condition_note,
        completion_notes: r.completion_notes,
        version: r.version,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createGroomingBooking(
    auth: AuthContext,
    dto: CreateGroomingBookingDto,
    correlationId: string,
  ): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);
    if (new Date(dto.scheduled_ends_at) <= new Date(dto.scheduled_starts_at)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Waktu selesai grooming harus setelah waktu mulai.',
      });
    }

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const custRes = await client.query<CreateGroomingBookingQueryRow>(
        CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL,
        [dto.customer_id, orgId],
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
        [dto.pet_id, orgId],
      );
      if (petRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      const svcRes = await client.query<CreateGroomingBookingQueryRow>(
        CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL,
        [dto.service_id, orgId],
      );
      if (svcRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Layanan grooming tidak ditemukan atau tidak aktif.',
        });
      }

      if (dto.station_resource_id) {
        const resCheck = await client.query<CreateGroomingBookingQueryRow>(
          CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL,
          [dto.station_resource_id, orgId, branchId],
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

      // Cek tabrakan waktu jadwal grooming untuk stasiun atau groomer yang sama
      if (dto.station_resource_id || dto.groomer_user_id) {
        await client.query(LOCK_GROOMING_BOOKING_BRANCH_SQL, [orgId, branchId]);
        const overlapRes = await client.query<GroomingOverlapCheckRow>(
          CHECK_GROOMING_BOOKING_OVERLAP_SQL,
          [
            orgId,
            branchId,
            dto.station_resource_id ?? null,
            dto.groomer_user_id ?? null,
            dto.scheduled_starts_at,
            dto.scheduled_ends_at,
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

      const ins = await client.query<CreateGroomingBookingQueryRow>(
        CREATE_GROOMING_BOOKING_INSERT_GROOMING_BOOKINGS_SQL,
        [
          orgId,
          branchId,
          dto.customer_id,
          dto.pet_id,
          dto.service_id,
          dto.station_resource_id ?? null,
          dto.groomer_user_id ?? null,
          dto.scheduled_starts_at,
          dto.scheduled_ends_at,
          dto.intake_condition_note ?? null,
        ],
      );

      const bookingId = ins.rows[0]!.id;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'grooming.booking.created',
        resourceType: 'GroomingBooking',
        resourceId: bookingId,
        correlationId,
        metadata: { pet_id: dto.pet_id, service_id: dto.service_id },
      });

      return this.getGroomingBookingInTx(client, orgId, branchId, bookingId);
    });

    this.calendarSync.dispatchGroomingBestEffort(orgId, created.id, 'UPSERT');
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'grooming.updated',
      title: `Booking Grooming Baru`,
      message: `Antrean grooming untuk ${created.pet_name} telah dibuat.`,
      invalidateKeys: ['grooming-bookings', 'dashboard'],
    });
    return created;
  }

  async getGroomingBooking(auth: AuthContext, bookingId: string): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, (client) =>
      this.getGroomingBookingInTx(client, orgId, branchId, bookingId),
    );
  }

  private async getGroomingBookingInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    bookingId: string,
  ): Promise<GroomingBookingView> {
    const res = await client.query<ListGroomingBookingsQueryRow>(
      GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_BOOKINGS_SQL,
      [bookingId, orgId, branchId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Booking grooming tidak ditemukan.',
      });
    }

    const clRes = await client.query<GetGroomingBookingInTxQueryRow>(
      GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_CHECKLISTS_SQL,
      [bookingId, orgId],
    );

    return {
      id: row.id,
      organization_id: row.organization_id,
      branch_id: row.branch_id,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      pet_id: row.pet_id,
      pet_name: row.pet_name,
      service_id: row.service_id,
      service_name: row.service_name,
      station_resource_id: row.station_resource_id,
      groomer_user_id: row.groomer_user_id,
      status: row.status,
      scheduled_starts_at: toIso(row.scheduled_starts_at),
      scheduled_ends_at: toIso(row.scheduled_ends_at),
      intake_condition_note: row.intake_condition_note,
      completion_notes: row.completion_notes,
      version: row.version,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      checklists: clRes.rows.map((c) => ({
        id: c.id,
        grooming_booking_id: c.grooming_booking_id,
        phase: c.phase,
        items_json: c.items_json,
        notes: c.notes,
        created_at: toIso(c.created_at),
      })),
    };
  }

  async transitionGroomingStatus(
    auth: AuthContext,
    bookingId: string,
    dto: TransitionGroomingStatusDto,
    correlationId: string,
  ): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);
    let groomingEmail: { to: string; subject: string; heading: string; body: string } | null = null;
    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<TransitionGroomingStatusQueryRow>(
        TRANSITION_GROOMING_STATUS_SELECT_GROOMING_BOOKINGS_SQL,
        [bookingId, orgId, branchId],
      );
      const row = existing.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Booking grooming tidak ditemukan pada cabang ini.',
        });
      }
      if (row.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data booking grooming telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      const allowed = GROOMING_STATUS_TRANSITIONS[row.status] ?? [];
      if (!allowed.includes(dto.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Transisi status grooming dari ${row.status} ke ${dto.status} tidak diizinkan.`,
        });
      }

      await client.query(TRANSITION_GROOMING_STATUS_UPDATE_GROOMING_BOOKINGS_SQL, [
        dto.status,
        dto.intake_condition_note ?? null,
        dto.completion_notes ?? null,
        bookingId,
        orgId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'grooming.booking.status_changed',
        resourceType: 'GroomingBooking',
        resourceId: bookingId,
        correlationId,
        metadata: { from: row.status, to: dto.status },
      });

      if (dto.status === 'COMPLETED') {
        await this.outbox.publishInTx(client, {
          organizationId: orgId,
          branchId,
          aggregateType: 'GroomingBooking',
          aggregateId: bookingId,
          eventType: 'grooming.completed',
          correlationId,
          payload: { grooming_booking_id: bookingId, branch_id: branchId },
        });
      }

      const nextView = await this.getGroomingBookingInTx(client, orgId, branchId, bookingId);

      if (dto.status === 'COMPLETED' && nextView.customer_id) {
        const contact = await this.autoNotify.findCustomerContactInTx(client, {
          organizationId: orgId,
          customerId: nextView.customer_id,
          petId: nextView.pet_id,
          branchId,
        });
        const msg = `Halo ${contact?.customer_name ?? 'Pemilik Anabul'}, perawatan grooming untuk ${nextView.pet_name} di ${contact?.branch_name ?? 'cabang kami'} sudah selesai dan siap dijemput!`;
        if (contact?.customer_phone) {
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientCustomerId: nextView.customer_id,
            recipientPhone: contact.customer_phone,
            subject: `Grooming ${nextView.pet_name} Selesai`,
            body: msg,
            idempotencyKey: `auto:grooming-completed:${bookingId}`,
          });
        }
        if (contact?.customer_email) {
          groomingEmail = {
            to: contact.customer_email,
            subject: `Grooming ${nextView.pet_name} Selesai — ${contact.branch_name ?? 'Pawsnora'}`,
            heading: `${nextView.pet_name} sudah selesai grooming`,
            body: msg,
          };
        }
      }

      return nextView;
    });

    if (groomingEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(groomingEmail);
    }
    if (dto.status === 'CANCELLED') {
      this.calendarSync.dispatchGroomingBestEffort(orgId, bookingId, 'CANCEL');
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'grooming.updated',
      title: `Grooming ${updated.pet_name}`,
      message: `Status grooming diperbarui.`,
      invalidateKeys: ['grooming-bookings', 'dashboard'],
    });
    return updated;
  }

  async addGroomingChecklist(
    auth: AuthContext,
    bookingId: string,
    dto: CreateGroomingChecklistDto,
    correlationId: string,
  ): Promise<GroomingChecklistView> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<CreateGroomingBookingQueryRow>(
        ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL,
        [bookingId, orgId, branchId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Booking grooming tidak ditemukan.',
        });
      }

      const ins = await client.query<GetGroomingBookingInTxQueryRow>(
        ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL,
        [orgId, bookingId, dto.phase, JSON.stringify(dto.items_json), dto.notes ?? null],
      );

      const created = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'grooming.checklist.recorded',
        resourceType: 'GroomingChecklist',
        resourceId: created.id,
        correlationId,
        metadata: { grooming_booking_id: bookingId, phase: dto.phase },
      });

      return {
        id: created.id,
        grooming_booking_id: created.grooming_booking_id,
        phase: created.phase,
        items_json: created.items_json,
        notes: created.notes,
        created_at: toIso(created.created_at),
      };
    });
  }

  // ===========================================================================
  // BOARDING (Terisolasi ketat dari Ward/Room/Bed Rumah Sakit Klinis)
  // ===========================================================================

  async listBoardingRooms(auth: AuthContext): Promise<BoardingRoomView[]> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListBoardingRoomsQueryRow>(
        LIST_BOARDING_ROOMS_SELECT_BOARDING_FACILITY_ROOMS_SQL,
        [orgId, branchId],
      );

      return res.rows.map((r) => ({
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        code: r.code,
        name: r.name,
        room_tier: r.room_tier,
        daily_rate: r.daily_rate,
        currency_code: r.currency_code,
        is_active: r.is_active,
        is_occupied: r.active_stay_id !== null,
        active_stay_id: r.active_stay_id,
        active_pet_name: r.active_pet_name,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
    });
  }

  async createBoardingRoom(
    auth: AuthContext,
    dto: CreateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const ins = await client.query<CreateBoardingRoomQueryRow>(
          CREATE_BOARDING_ROOM_INSERT_BOARDING_FACILITY_ROOMS_SQL,
          [
            orgId,
            branchId,
            dto.code.trim().toUpperCase(),
            dto.name.trim(),
            dto.room_tier ?? 'STANDARD',
            dto.daily_rate,
            dto.currency_code ?? 'IDR',
          ],
        );

        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'boarding.room.created',
          resourceType: 'BoardingFacilityRoom',
          resourceId: row.id,
          correlationId,
          metadata: { code: row.code, tier: row.room_tier },
        });

        return {
          ...row,
          is_occupied: false,
          active_stay_id: null,
          active_pet_name: null,
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (getPgConstraint(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kamar boarding ${dto.code} sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async listBoardingRoomTiers(auth: AuthContext): Promise<BoardingRoomTierView[]> {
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
    return Array.from(byCode.values());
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

  async updateBoardingRoom(
    auth: AuthContext,
    roomId: string,
    dto: UpdateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<CreateBoardingRoomQueryRow>(
        UPDATE_BOARDING_ROOM_UPDATE_BOARDING_FACILITY_ROOMS_SQL,
        [
          dto.name ?? null,
          dto.room_tier ?? null,
          dto.daily_rate ?? null,
          dto.is_active ?? null,
          roomId,
          orgId,
          branchId,
        ],
      );

      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kamar boarding tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.room.updated',
        resourceType: 'BoardingFacilityRoom',
        resourceId: row.id,
        correlationId,
      });

      return {
        ...row,
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async listBoardingReservations(
    auth: AuthContext,
    query: { status?: string; page?: string; page_size?: string },
  ): Promise<BoardingReservationView[] | EnvelopedPayload<BoardingReservationView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['br.organization_id = $1', 'br.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (query.status) {
        params.push(query.status);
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

      const items = rows.map((r) => ({
        ...r,
        deposit: depositByRes.get(r.id) ?? this.parseBoardingDepositMeta(null),
        planned_check_in: toIso(r.planned_check_in),
        planned_check_out: toIso(r.planned_check_out),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createBoardingReservation(
    auth: AuthContext,
    dto: CreateBoardingReservationDto,
    correlationId: string,
  ): Promise<BoardingReservationView> {
    const { orgId, branchId } = this.requireContext(auth);
    if (new Date(dto.planned_check_out) <= new Date(dto.planned_check_in)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Tanggal check-out rencana harus setelah tanggal check-in.',
      });
    }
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
      const checkPet = await client.query<CreateGroomingBookingQueryRow>(
        CREATE_GROOMING_BOOKING_SELECT_PETS_SQL,
        [dto.pet_id, orgId],
      );
      if (checkPet.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      const ins = await client.query<CreateBoardingReservationQueryRow>(
        CREATE_BOARDING_RESERVATION_INSERT_BOARDING_RESERVATIONS_SQL,
        [
          orgId,
          branchId,
          dto.customer_id,
          dto.pet_id,
          dto.planned_check_in,
          dto.planned_check_out,
          dto.feeding_instructions ?? null,
          dto.medication_instructions ?? null,
          dto.special_notes ?? null,
        ],
      );

      const row = ins.rows[0]!;
      const requireDeposit = Boolean(dto.require_deposit);
      const depositAmount = requireDeposit
        ? Math.max(0, Number(dto.deposit_amount ?? 0)).toFixed(4)
        : '0.0000';
      const depositMeta: BoardingDepositInfo = {
        require_deposit: requireDeposit,
        deposit_amount: depositAmount,
        deposit_paid_amount: '0.0000',
        deposit_status: requireDeposit && Number(depositAmount) > 0 ? 'PENDING' : 'NOT_REQUIRED',
        payment_method: null,
        paid_at: null,
        reference_note: null,
      };
      if (requireDeposit) {
        await client.query(UPSERT_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          row.id,
          JSON.stringify(depositMeta),
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.reservation.created',
        resourceType: 'BoardingReservation',
        resourceId: row.id,
        correlationId,
        metadata: {
          pet_id: dto.pet_id,
          require_deposit: requireDeposit,
          deposit_amount: depositAmount,
        },
      });

      return {
        ...row,
        deposit: depositMeta,
        planned_check_in: toIso(row.planned_check_in),
        planned_check_out: toIso(row.planned_check_out),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });

    this.calendarSync.dispatchBoardingBestEffort(orgId, createdReservation.id, 'UPSERT');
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
      const existing = await client.query<TransitionGroomingStatusQueryRow>(
        UPDATE_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL,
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
      if (dto.status) {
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

      const upd = await client.query<CreateBoardingReservationQueryRow>(
        UPDATE_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL,
        [
          dto.status ?? null,
          dto.planned_check_in ?? null,
          dto.planned_check_out ?? null,
          dto.feeding_instructions ?? null,
          dto.medication_instructions ?? null,
          dto.special_notes ?? null,
          reservationId,
          orgId,
        ],
      );

      const row = upd.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'boarding.reservation.updated',
        resourceType: 'BoardingReservation',
        resourceId: row.id,
        correlationId,
      });

      return {
        ...row,
        planned_check_in: toIso(row.planned_check_in),
        planned_check_out: toIso(row.planned_check_out),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });

    if (dto.status === 'CANCELLED') {
      this.calendarSync.dispatchBoardingBestEffort(orgId, reservationId, 'CANCEL');
    } else if (dto.planned_check_in || dto.planned_check_out) {
      this.calendarSync.dispatchBoardingBestEffort(orgId, reservationId, 'UPSERT');
    }
    return updatedReservation;
  }

  async checkInBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    dto: CheckInBoardingDto,
    correlationId: string,
  ): Promise<BoardingStayView> {
    const { orgId, branchId } = this.requireContext(auth);
    let checkInEmail: { to: string; subject: string; heading: string; body: string } | null = null;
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

      const roomRes = await client.query<CheckInBoardingReservationQueryRow2>(
        CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_FACILITY_ROOMS_SQL,
        [dto.boarding_facility_room_id, orgId, branchId],
      );
      const room = roomRes.rows[0];
      if (!room) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INACTIVE_FACILITY_RESOURCE',
          message: 'Kamar boarding tidak aktif atau bukan milik cabang ini.',
        });
      }

      try {
        const stayIns = await client.query<CheckInBoardingReservationQueryRow3>(
          CHECK_IN_BOARDING_RESERVATION_INSERT_BOARDING_STAYS_SQL,
          [
            orgId,
            branchId,
            reservationId,
            cur.pet_id,
            dto.boarding_facility_room_id,
            dto.check_in_assessment ?? null,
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
          metadata: { reservation_id: reservationId, room_id: room.id },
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
            };
          }
        }

        return {
          ...stay,
          room_code: room.code,
          room_name: room.name,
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
    return stayView;
  }

  async listBoardingStays(
    auth: AuthContext,
    query: { active_only?: string; page?: string; page_size?: string },
  ): Promise<BoardingStayView[] | EnvelopedPayload<BoardingStayView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['bs.organization_id = $1', 'bs.branch_id = $2'];
      if (query.active_only === 'true') {
        clauses.push('bs.checked_out_at IS NULL');
      }

      const { rows, meta } = await queryPaginatedRows<ListBoardingStaysQueryRow>(
        client,
        buildListBoardingStaysSELECTBoardingStaysSql(clauses.join(' AND ')),
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const stayIds = rows.map((r) => r.id);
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

      const items = rows.map((s) => ({
        ...s,
        checked_in_at: toIso(s.checked_in_at),
        checked_out_at: toIsoOrNull(s.checked_out_at),
        created_at: toIso(s.created_at),
        updated_at: toIso(s.updated_at),
        daily_logs: logsByStay.get(s.id) ?? [],
      }));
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
        const ownerType = file.owner_resource_type?.trim().toUpperCase() ?? '';
        const allowedBoardingOwner =
          ownerType === '' ||
          ((ownerType === 'BOARDING_DAILY_LOG' ||
            ownerType === 'BOARDING_STAY' ||
            ownerType === 'BOARDING') &&
            (!file.owner_resource_id || file.owner_resource_id === stayId)) ||
          ((ownerType === 'PET_PHOTO' || ownerType === 'PET') &&
            (!file.owner_resource_id || file.owner_resource_id === stayPetId));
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
    correlationId: string,
  ): Promise<BoardingStayView> {
    const { orgId, branchId } = this.requireContext(auth);
    const checkedOut = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<CheckOutBoardingStayQueryRow>(
        CHECK_OUT_BOARDING_STAY_SELECT_BOARDING_STAYS_SQL,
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

      const upd = await client.query<CheckInBoardingReservationQueryRow3>(
        CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_STAYS_SQL,
        [stayId, orgId],
      );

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
        metadata: { reservation_id: cur.reservation_id },
      });

      const stay = upd.rows[0]!;
      const ownerContact = await this.autoNotify.findPetPrimaryOwnerContactInTx(client, {
        organizationId: orgId,
        petId: stay.pet_id,
        branchId,
      });
      let checkOutEmail: { to: string; subject: string; heading: string; body: string } | null =
        null;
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
          checkOutEmail = {
            to: ownerContact.customer_email,
            subject: `Check-Out Pet Hotel ${petLabel} — ${branchLabel}`,
            heading: `Sesi Pet Hotel ${petLabel} telah selesai`,
            body: msg,
          };
        }
      }
      return {
        view: {
          ...stay,
          checked_in_at: toIso(stay.checked_in_at),
          checked_out_at: toIsoOrNull(stay.checked_out_at),
          created_at: toIso(stay.created_at),
          updated_at: toIso(stay.updated_at),
        },
        checkOutEmail,
      };
    });

    if (checkedOut.checkOutEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(checkedOut.checkOutEmail);
    }
    return checkedOut.view;
  }

  async confirmBoardingDeposit(
    auth: AuthContext,
    reservationId: string,
    dto: ConfirmBoardingDepositDto,
    correlationId: string,
  ): Promise<BoardingDepositInfo> {
    const { orgId, branchId } = this.requireContext(auth);
    const { updated, paidNumeric } = await this.prisma.withTenantTransaction(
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
        if (cur.status === 'CANCELLED' || cur.status === 'CHECKED_OUT' || cur.status === 'NO_SHOW') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Tidak dapat mengonfirmasi pembayaran uang muka untuk reservasi yang sudah dibatalkan atau selesai.',
          });
        }

        const depRes = await client.query<BoardingDepositMetaRow>(FIND_BOARDING_DEPOSIT_META_SQL, [
          orgId,
          [reservationId],
        ]);
        const currentDep = this.parseBoardingDepositMeta(depRes.rows[0]?.metadata ?? null);
        const paid = Number(dto.amount_paid);
        const requiredNumeric = Number(currentDep.deposit_amount);
        const nextPaid = Number(currentDep.deposit_paid_amount) + paid;
        const isFullyPaid = !currentDep.require_deposit || nextPaid >= requiredNumeric;

        const nextDeposit: BoardingDepositInfo = {
          require_deposit: currentDep.require_deposit || requiredNumeric > 0,
          deposit_amount: requiredNumeric > 0 ? currentDep.deposit_amount : paid.toFixed(4),
          deposit_paid_amount: nextPaid.toFixed(4),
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
          metadata: { amount_paid: dto.amount_paid, deposit_status: nextDeposit.deposit_status },
        });

        return { updated: nextDeposit, paidNumeric: paid };
      },
    );

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'boarding.updated',
      title: 'DP Pet Hotel Dikonfirmasi',
      message: `Pembayaran DP Rp ${paidNumeric.toLocaleString('id-ID')} telah dicatat.`,
      invalidateKeys: ['boarding-reservations'],
    });

    return updated;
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
