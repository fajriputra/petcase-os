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
import { toIso } from '../../common/utils/format.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import type { TransactionalEmailParams } from '../notifications/auto-notification.types';
import { RealtimeService } from '../realtime/realtime.service';
import { parseDecimalToScaled } from './boarding-validation.helper';
import { BoardingService } from './boarding.service';
import {
  DEFAULT_GROOMING_PACKAGES,
  GROOMING_STATUSES,
  GROOMING_STATUS_SET,
  GROOMING_STATUS_TRANSITIONS,
  GROOMING_TERMINAL_STATUSES,
} from './pet-services.constants';
import {
  assertAndShareGroomingPhotoInTx,
  buildGroomingCancelCalendarPayloadInTx,
  mapGroomingChecklistsAndPhotos,
  validateGroomingScheduleInTx,
} from './grooming-validation.helper';
import type {
  CheckInBoardingDto,
  CheckOutBoardingStayDto,
  ConfirmBoardingDepositDto,
  CreateBoardingDailyLogDto,
  CreateBoardingReservationDto,
  CreateBoardingRoomDto,
  CreateBoardingRoomTierDto,
  CreateBoardingZoneDto,
  CreateGroomingBookingDto,
  CreateGroomingChecklistDto,
  TransitionGroomingStatusDto,
  UpdateBoardingReservationDto,
  UpdateBoardingRoomDto,
  UpdateBoardingZoneDto,
  UpdateGroomingBookingDto,
} from './pet-services.dto';
import type {
  AddGroomingChecklistBookingRow,
  BoardingCheckOutResultView,
  BoardingDailyLogView,
  BoardingDepositInfo,
  BoardingReservationView,
  BoardingRoomTierView,
  BoardingRoomView,
  BoardingStayView,
  BoardingZoneView,
  CreateGroomingBookingQueryRow,
  GetGroomingBookingInTxQueryRow,
  GroomingBookingForUpdateRow,
  GroomingBookingView,
  GroomingChecklistView,
  GroomingServicePackageView,
  GroomingStaffOptionView,
  ListGroomingBookingsQueryRow,
  TransitionGroomingStatusQueryRow,
} from './pet-services.types';
import {
  ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL,
  ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL,
  CHECK_GROOMING_BOOKING_DELETE_GUARDS_SQL,
  CREATE_GROOMING_BOOKING_INSERT_GROOMING_BOOKINGS_SQL,
  DELETE_GROOMING_BOOKING_SQL,
  DELETE_GROOMING_CHECKLISTS_BY_BOOKING_SQL,
  GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_BOOKINGS_SQL,
  GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_CHECKLISTS_SQL,
  INSERT_DEFAULT_GROOMING_PACKAGE_SQL,
  LIST_ACTIVE_GROOMING_PACKAGES_SQL,
  LIST_GROOMING_CHECKLISTS_BY_BOOKING_IDS_SQL,
  LIST_GROOMING_STAFF_OPTIONS_SQL,
  SELECT_GROOMING_BOOKING_FOR_UPDATE_SQL,
  SELECT_ORG_CURRENCY_FOR_PACKAGES_SQL,
  TRANSITION_GROOMING_STATUS_SELECT_GROOMING_BOOKINGS_SQL,
  TRANSITION_GROOMING_STATUS_UPDATE_GROOMING_BOOKINGS_SQL,
  UPDATE_GROOMING_BOOKING_SQL,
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
    private readonly boarding: BoardingService,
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

  async ensureDefaultGroomingPackages(
    auth: AuthContext,
    correlationId: string,
  ): Promise<{ inserted_count: number; services: GroomingServicePackageView[] }> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const orgRes = await client.query<{ currency_code: string }>(
        SELECT_ORG_CURRENCY_FOR_PACKAGES_SQL,
        [orgId],
      );
      const currencyCode = orgRes.rows[0]?.currency_code || 'IDR';

      let insertedCount = 0;
      for (const pkg of DEFAULT_GROOMING_PACKAGES) {
        const ins = await client.query<CreateGroomingBookingQueryRow>(
          INSERT_DEFAULT_GROOMING_PACKAGE_SQL,
          [orgId, pkg.code, pkg.name, pkg.duration_minutes, pkg.default_price, currencyCode],
        );
        if (ins.rows.length > 0) {
          insertedCount += 1;
        }
      }

      if (insertedCount > 0) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'grooming.default_packages.seeded',
          resourceType: 'Service',
          resourceId: orgId,
          correlationId,
          metadata: { inserted_count: insertedCount },
        });
      }

      const listRes = await client.query<GroomingServicePackageView>(
        LIST_ACTIVE_GROOMING_PACKAGES_SQL,
        [orgId],
      );
      return {
        inserted_count: insertedCount,
        services: listRes.rows,
      };
    });
  }

  async listGroomingPackages(auth: AuthContext): Promise<GroomingServicePackageView[]> {
    const { orgId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GroomingServicePackageView>(
        LIST_ACTIVE_GROOMING_PACKAGES_SQL,
        [orgId],
      );
      return res.rows;
    });
  }

  async listGroomingStaffOptions(auth: AuthContext): Promise<GroomingStaffOptionView[]> {
    const { orgId, branchId } = this.requireContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<GroomingStaffOptionView>(LIST_GROOMING_STAFF_OPTIONS_SQL, [
        orgId,
        branchId,
      ]);
      return res.rows;
    });
  }

  async listGroomingBookings(
    auth: AuthContext,
    query: { status?: string; pet_id?: string; page?: string; page_size?: string },
  ): Promise<GroomingBookingView[] | EnvelopedPayload<GroomingBookingView[]>> {
    const { orgId, branchId } = this.requireContext(auth);
    const cleanStatus = query.status?.trim();
    if (cleanStatus && !GROOMING_STATUS_SET.has(cleanStatus)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Status grooming '${cleanStatus}' tidak valid. Pilih salah satu: ${GROOMING_STATUSES.join(', ')}.`,
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['gb.organization_id = $1', 'gb.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (cleanStatus) {
        params.push(cleanStatus);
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

      const bookingIds = rows.map((r) => r.id);
      const checklistsByBooking = new Map<string, GetGroomingBookingInTxQueryRow[]>();
      if (bookingIds.length > 0) {
        const clRes = await client.query<GetGroomingBookingInTxQueryRow>(
          LIST_GROOMING_CHECKLISTS_BY_BOOKING_IDS_SQL,
          [orgId, bookingIds],
        );
        for (const cl of clRes.rows) {
          const list = checklistsByBooking.get(cl.grooming_booking_id) ?? [];
          list.push(cl);
          checklistsByBooking.set(cl.grooming_booking_id, list);
        }
      }

      const items: GroomingBookingView[] = rows.map((r) => {
        const { checklists, statusPhotos } = mapGroomingChecklistsAndPhotos(
          checklistsByBooking.get(r.id) ?? [],
        );
        return {
          id: r.id,
          organization_id: r.organization_id,
          branch_id: r.branch_id,
          customer_id: r.customer_id,
          customer_name: r.customer_name,
          pet_id: r.pet_id,
          pet_name: r.pet_name,
          service_id: r.service_id,
          service_name: r.service_name,
          service_duration_minutes: r.service_duration_minutes,
          service_default_price: r.service_default_price,
          station_resource_id: r.station_resource_id,
          station_name: r.station_name,
          groomer_user_id: r.groomer_user_id,
          groomer_name: r.groomer_name,
          status: r.status,
          scheduled_starts_at: toIso(r.scheduled_starts_at),
          scheduled_ends_at: toIso(r.scheduled_ends_at),
          intake_condition_note: r.intake_condition_note,
          completion_notes: r.completion_notes,
          deposit_paid_amount: r.deposit_paid_amount,
          invoice_id: r.invoice_id,
          invoice_number: r.invoice_number,
          invoice_status: r.invoice_status,
          version: r.version,
          created_at: toIso(r.created_at),
          updated_at: toIso(r.updated_at),
          checklists,
          status_photos: statusPhotos,
        };
      });
      return wrapOptionalPagination(items, meta);
    });
  }

  async createGroomingBooking(
    auth: AuthContext,
    dto: CreateGroomingBookingDto,
    correlationId: string,
  ): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      await validateGroomingScheduleInTx(client, {
        orgId,
        branchId,
        customerId: dto.customer_id,
        petId: dto.pet_id,
        serviceId: dto.service_id,
        stationResourceId: dto.station_resource_id ?? null,
        groomerUserId: dto.groomer_user_id ?? null,
        scheduledStartsAt: dto.scheduled_starts_at,
        scheduledEndsAt: dto.scheduled_ends_at,
      });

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
          dto.intake_condition_note?.trim() || null,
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

  async updateGroomingBooking(
    auth: AuthContext,
    bookingId: string,
    dto: UpdateGroomingBookingDto,
    correlationId: string,
  ): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);

    const { updated, previousGroomerCancelPayload } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const existingRes = await client.query<GroomingBookingForUpdateRow>(
          SELECT_GROOMING_BOOKING_FOR_UPDATE_SQL,
          [bookingId, orgId, branchId],
        );
        const row = existingRes.rows[0];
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
        if (GROOMING_TERMINAL_STATUSES.has(row.status)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Jadwal grooming yang sudah selesai, dibatalkan, atau tidak hadir tidak dapat diubah.',
          });
        }

        const nextServiceId = dto.service_id ?? row.service_id;
        const nextStationId =
          dto.station_resource_id !== undefined ? dto.station_resource_id : row.station_resource_id;
        const nextGroomerId =
          dto.groomer_user_id !== undefined ? dto.groomer_user_id : row.groomer_user_id;
        const nextStartsAt = dto.scheduled_starts_at ?? row.scheduled_starts_at.toISOString();
        const nextEndsAt = dto.scheduled_ends_at ?? row.scheduled_ends_at.toISOString();
        const nextIntakeNote =
          dto.intake_condition_note !== undefined
            ? dto.intake_condition_note?.trim() || null
            : row.intake_condition_note;
        const nextCompletionNotes =
          dto.completion_notes !== undefined
            ? dto.completion_notes?.trim() || null
            : row.completion_notes;

        await validateGroomingScheduleInTx(client, {
          orgId,
          branchId,
          customerId: row.customer_id,
          petId: row.pet_id,
          serviceId: nextServiceId,
          stationResourceId: nextStationId,
          groomerUserId: nextGroomerId,
          scheduledStartsAt: nextStartsAt,
          scheduledEndsAt: nextEndsAt,
          excludeBookingId: bookingId,
        });

        const preparedPrevGroomerCancel =
          row.groomer_user_id && nextGroomerId !== row.groomer_user_id
            ? await buildGroomingCancelCalendarPayloadInTx(client, orgId, bookingId, {
                staffOnly: true,
              })
            : null;

        await client.query(UPDATE_GROOMING_BOOKING_SQL, [
          nextServiceId,
          nextStationId,
          nextGroomerId,
          nextStartsAt,
          nextEndsAt,
          nextIntakeNote,
          nextCompletionNotes,
          bookingId,
          orgId,
          branchId,
        ]);

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'grooming.booking.updated',
          resourceType: 'GroomingBooking',
          resourceId: bookingId,
          correlationId,
          metadata: {
            service_id: nextServiceId,
            station_resource_id: nextStationId,
            groomer_user_id: nextGroomerId,
          },
        });

        return {
          updated: await this.getGroomingBookingInTx(client, orgId, branchId, bookingId),
          previousGroomerCancelPayload: preparedPrevGroomerCancel,
        };
      },
    );

    if (previousGroomerCancelPayload) {
      this.calendarSync.dispatchPrebuiltEventBestEffort(previousGroomerCancelPayload);
    }
    this.calendarSync.dispatchGroomingBestEffort(orgId, updated.id, 'UPSERT');
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'grooming.updated',
      title: 'Jadwal Grooming Diperbarui',
      message: `Jadwal grooming untuk ${updated.pet_name} telah diperbarui.`,
      invalidateKeys: ['grooming-bookings', 'dashboard'],
    });
    return updated;
  }

  async deleteGroomingBooking(
    auth: AuthContext,
    bookingId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireContext(auth);

    const { petName, cancelPayload } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const existingRes = await client.query<GroomingBookingForUpdateRow>(
          SELECT_GROOMING_BOOKING_FOR_UPDATE_SQL,
          [bookingId, orgId, branchId],
        );
        const row = existingRes.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Booking grooming tidak ditemukan pada cabang ini.',
          });
        }
        if (row.status === 'COMPLETED') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Sesi grooming yang sudah selesai tidak dapat dihapus demi keutuhan riwayat layanan.',
          });
        }
        if (parseDecimalToScaled(row.deposit_paid_amount) > 0n) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVOICE_HAS_ACTIVE_PAYMENTS',
            details: [{ field: 'deposit_paid_amount', code: 'DEPOSIT_ALREADY_PAID' }],
            message:
              'Booking grooming yang sudah memiliki pembayaran DP tidak dapat dihapus. Batalkan jadwal atau selesaikan pengembalian DP terlebih dahulu.',
          });
        }
        const guardRes = await client.query<{
          has_public_booking_link: boolean;
          has_active_invoice_line: boolean;
        }>(CHECK_GROOMING_BOOKING_DELETE_GUARDS_SQL, [orgId, bookingId]);
        const guard = guardRes.rows[0];
        if (guard?.has_public_booking_link) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            details: [{ field: 'booking_id', code: 'LINKED_PUBLIC_BOOKING' }],
            message:
              'Booking grooming ini terhubung dengan permintaan booking online publik sehingga tidak dapat dihapus. Gunakan pembatalan status.',
          });
        }
        if (guard?.has_active_invoice_line) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVOICE_HAS_ACTIVE_PAYMENTS',
            details: [{ field: 'booking_id', code: 'LINKED_INVOICE_LINE' }],
            message:
              'Booking grooming ini terhubung dengan faktur aktif. Batalkan/void faktur terlebih dahulu sebelum menghapus.',
          });
        }

        const preparedCancel = await buildGroomingCancelCalendarPayloadInTx(
          client,
          orgId,
          bookingId,
        );

        try {
          await client.query(DELETE_GROOMING_CHECKLISTS_BY_BOOKING_SQL, [bookingId, orgId]);
          await client.query(DELETE_GROOMING_BOOKING_SQL, [bookingId, orgId, branchId]);
        } catch (err) {
          if (getPgErrorInfo(err).code === '23503') {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              message:
                'Booking grooming tidak dapat dihapus karena masih direferensikan oleh data transaksi atau layanan lain.',
            });
          }
          throw err;
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'grooming.booking.deleted',
          resourceType: 'GroomingBooking',
          resourceId: bookingId,
          correlationId,
          metadata: {
            pet_id: row.pet_id,
            customer_id: row.customer_id,
            previous_status: row.status,
          },
        });

        return { petName: row.pet_name, cancelPayload: preparedCancel };
      },
    );

    if (cancelPayload) {
      this.calendarSync.dispatchPrebuiltEventBestEffort(cancelPayload);
    }
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'grooming.updated',
      title: 'Booking Grooming Dihapus',
      message: `Jadwal grooming untuk ${petName} telah dihapus.`,
      invalidateKeys: ['grooming-bookings', 'dashboard'],
    });
    return { deleted: true, id: bookingId };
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
    const { checklists, statusPhotos } = mapGroomingChecklistsAndPhotos(clRes.rows);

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
      service_duration_minutes: row.service_duration_minutes,
      service_default_price: row.service_default_price,
      station_resource_id: row.station_resource_id,
      station_name: row.station_name,
      groomer_user_id: row.groomer_user_id,
      groomer_name: row.groomer_name,
      status: row.status,
      scheduled_starts_at: toIso(row.scheduled_starts_at),
      scheduled_ends_at: toIso(row.scheduled_ends_at),
      intake_condition_note: row.intake_condition_note,
      completion_notes: row.completion_notes,
      deposit_paid_amount: row.deposit_paid_amount,
      invoice_id: row.invoice_id,
      invoice_number: row.invoice_number,
      invoice_status: row.invoice_status,
      version: row.version,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      checklists,
      status_photos: statusPhotos,
    };
  }

  async transitionGroomingStatus(
    auth: AuthContext,
    bookingId: string,
    dto: TransitionGroomingStatusDto,
    correlationId: string,
  ): Promise<GroomingBookingView> {
    const { orgId, branchId } = this.requireContext(auth);
    let groomingEmail: TransactionalEmailParams | null = null;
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

      if (dto.photo_file_asset_id) {
        await assertAndShareGroomingPhotoInTx(client, {
          orgId,
          bookingId,
          petId: row.pet_id,
          fileAssetId: dto.photo_file_asset_id,
        });
      }

      await client.query(TRANSITION_GROOMING_STATUS_UPDATE_GROOMING_BOOKINGS_SQL, [
        dto.status,
        dto.intake_condition_note?.trim() || null,
        dto.completion_notes?.trim() || null,
        bookingId,
        orgId,
      ]);

      if (dto.photo_file_asset_id) {
        const progressNote =
          dto.completion_notes?.trim() || dto.intake_condition_note?.trim() || null;
        await client.query(ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL, [
          orgId,
          bookingId,
          dto.status,
          JSON.stringify({ status_transition: dto.status }),
          progressNote,
          dto.photo_file_asset_id,
          dto.photo_caption?.trim() || null,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'grooming.booking.status_changed',
        resourceType: 'GroomingBooking',
        resourceId: bookingId,
        correlationId,
        metadata: {
          from: row.status,
          to: dto.status,
          photo_file_asset_id: dto.photo_file_asset_id ?? null,
        },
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
          const branchTitle = contact.branch_name?.trim() || 'Klinik Hewan';
          const petTitle = nextView.pet_name ?? 'Anabul Anda';
          groomingEmail = {
            to: contact.customer_email,
            subject: `Grooming ${petTitle} Selesai — ${branchTitle}`,
            heading: `${petTitle} sudah selesai grooming`,
            body: msg,
            brandName: branchTitle,
            brandSubtitle: 'Layanan Grooming & Perawatan Anabul',
            badge: { text: 'GROOMING SELESAI', tone: 'forest' },
            details: [
              { label: 'Pemilik Anabul', value: contact.customer_name ?? 'Pemilik Anabul' },
              { label: 'Nama Anabul', value: petTitle, emphasize: true },
              ...(nextView.service_name
                ? [{ label: 'Paket Grooming', value: nextView.service_name }]
                : []),
              { label: 'Cabang', value: branchTitle },
              ...(nextView.groomer_name
                ? [{ label: 'Groomer', value: nextView.groomer_name }]
                : []),
              { label: 'Status', value: 'Selesai — Siap Dijemput', emphasize: true },
              ...(dto.completion_notes?.trim()
                ? [{ label: 'Catatan Groomer', value: dto.completion_notes.trim() }]
                : []),
            ],
            noticeBox: {
              tone: 'forest',
              title: 'Siap Dijemput di Cabang',
              text: 'Anabul kesayangan Anda sudah bersih, wangi, dan siap dijemput. Anda juga dapat melihat foto hasil grooming di Portal Anabul.',
            },
          };
        }
      }

      return nextView;
    });

    if (groomingEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(groomingEmail);
    }
    if (dto.status === 'CANCELLED' || dto.status === 'NO_SHOW') {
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
    const createdView = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<AddGroomingChecklistBookingRow>(
        ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL,
        [bookingId, orgId, branchId],
      );
      const booking = check.rows[0];
      if (!booking) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Booking grooming tidak ditemukan.',
        });
      }
      if (GROOMING_TERMINAL_STATUSES.has(booking.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Tidak dapat menambahkan checklist atau foto pada sesi grooming yang sudah selesai atau dibatalkan.',
        });
      }

      if (dto.photo_file_asset_id) {
        await assertAndShareGroomingPhotoInTx(client, {
          orgId,
          bookingId,
          petId: booking.pet_id,
          fileAssetId: dto.photo_file_asset_id,
        });
      }

      const ins = await client.query<GetGroomingBookingInTxQueryRow>(
        ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL,
        [
          orgId,
          bookingId,
          dto.phase,
          JSON.stringify(dto.items_json),
          dto.notes?.trim() || null,
          dto.photo_file_asset_id ?? null,
          dto.photo_caption?.trim() || null,
        ],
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
        metadata: {
          grooming_booking_id: bookingId,
          phase: dto.phase,
          photo_file_asset_id: dto.photo_file_asset_id ?? null,
        },
      });

      return {
        id: created.id,
        grooming_booking_id: created.grooming_booking_id,
        phase: created.phase,
        items_json: created.items_json,
        notes: created.notes,
        photo_file_asset_id: created.photo_file_asset_id,
        photo_caption: created.photo_caption,
        created_at: toIso(created.created_at),
      };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'grooming.updated',
      title: 'Progres Grooming Diperbarui',
      message: 'Catatan atau foto progres grooming telah ditambahkan.',
      invalidateKeys: ['grooming-bookings'],
    });
    return createdView;
  }

  // ===========================================================================
  // BOARDING (Delegated ke BoardingService; terisolasi dari klinis/rawat inap)
  // ===========================================================================

  listBoardingZones(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingZoneView[] | EnvelopedPayload<BoardingZoneView[]>> {
    return this.boarding.listBoardingZones(auth, query);
  }

  createBoardingZone(
    auth: AuthContext,
    dto: CreateBoardingZoneDto,
    correlationId: string,
  ): Promise<BoardingZoneView> {
    return this.boarding.createBoardingZone(auth, dto, correlationId);
  }

  updateBoardingZone(
    auth: AuthContext,
    zoneId: string,
    dto: UpdateBoardingZoneDto,
    correlationId: string,
  ): Promise<BoardingZoneView> {
    return this.boarding.updateBoardingZone(auth, zoneId, dto, correlationId);
  }

  deleteBoardingZone(
    auth: AuthContext,
    zoneId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string; mode: 'soft' | 'hard' }> {
    return this.boarding.deleteBoardingZone(auth, zoneId, correlationId);
  }

  listBoardingRooms(
    auth: AuthContext,
    query: { q?: string; zone_id?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingRoomView[] | EnvelopedPayload<BoardingRoomView[]>> {
    return this.boarding.listBoardingRooms(auth, query);
  }

  createBoardingRoom(
    auth: AuthContext,
    dto: CreateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    return this.boarding.createBoardingRoom(auth, dto, correlationId);
  }

  updateBoardingRoom(
    auth: AuthContext,
    roomId: string,
    dto: UpdateBoardingRoomDto,
    correlationId: string,
  ): Promise<BoardingRoomView> {
    return this.boarding.updateBoardingRoom(auth, roomId, dto, correlationId);
  }

  deleteBoardingRoom(
    auth: AuthContext,
    roomId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string; mode: 'soft' | 'hard' }> {
    return this.boarding.deleteBoardingRoom(auth, roomId, correlationId);
  }

  listBoardingRoomTiers(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<BoardingRoomTierView[] | EnvelopedPayload<BoardingRoomTierView[]>> {
    return this.boarding.listBoardingRoomTiers(auth, query);
  }

  createBoardingRoomTier(
    auth: AuthContext,
    dto: CreateBoardingRoomTierDto,
    correlationId: string,
  ): Promise<BoardingRoomTierView> {
    return this.boarding.createBoardingRoomTier(auth, dto, correlationId);
  }

  deleteBoardingRoomTier(auth: AuthContext, tierId: string, correlationId: string) {
    return this.boarding.deleteBoardingRoomTier(auth, tierId, correlationId);
  }

  listBoardingReservations(
    auth: AuthContext,
    query: { status?: string; page?: string; page_size?: string },
  ): Promise<BoardingReservationView[] | EnvelopedPayload<BoardingReservationView[]>> {
    return this.boarding.listBoardingReservations(auth, query);
  }

  createBoardingReservation(
    auth: AuthContext,
    dto: CreateBoardingReservationDto,
    correlationId: string,
  ): Promise<BoardingReservationView> {
    return this.boarding.createBoardingReservation(auth, dto, correlationId);
  }

  updateBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    dto: UpdateBoardingReservationDto,
    correlationId: string,
  ): Promise<BoardingReservationView> {
    return this.boarding.updateBoardingReservation(auth, reservationId, dto, correlationId);
  }

  deleteBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.boarding.deleteBoardingReservation(auth, reservationId, correlationId);
  }

  checkInBoardingReservation(
    auth: AuthContext,
    reservationId: string,
    dto: CheckInBoardingDto,
    correlationId: string,
  ): Promise<BoardingStayView> {
    return this.boarding.checkInBoardingReservation(auth, reservationId, dto, correlationId);
  }

  listBoardingStays(
    auth: AuthContext,
    query: { active_only?: string; status?: string; page?: string; page_size?: string },
  ): Promise<BoardingStayView[] | EnvelopedPayload<BoardingStayView[]>> {
    return this.boarding.listBoardingStays(auth, query);
  }

  addBoardingDailyLog(
    auth: AuthContext,
    stayId: string,
    dto: CreateBoardingDailyLogDto,
    correlationId: string,
  ): Promise<BoardingDailyLogView> {
    return this.boarding.addBoardingDailyLog(auth, stayId, dto, correlationId);
  }

  checkOutBoardingStay(
    auth: AuthContext,
    stayId: string,
    dto: CheckOutBoardingStayDto,
    correlationId: string,
  ): Promise<BoardingCheckOutResultView> {
    return this.boarding.checkOutBoardingStay(auth, stayId, dto, correlationId);
  }

  confirmBoardingDeposit(
    auth: AuthContext,
    reservationId: string,
    dto: ConfirmBoardingDepositDto,
    correlationId: string,
  ): Promise<BoardingDepositInfo> {
    return this.boarding.confirmBoardingDeposit(auth, reservationId, dto, correlationId);
  }
}