import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgExclusionViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import { RealtimeService } from '../realtime/realtime.service';
import { QUEUE_PREFIX_MAP } from './scheduling.constants';
import type {
  CancelAppointmentDto,
  CheckInAppointmentDto,
  CreateAppointmentDto,
  CreateQueueTicketDto,
  ListAppointmentsQueryDto,
  ListQueuesQueryDto,
  NoShowAppointmentDto,
  RescheduleAppointmentDto,
  UpdateQueueTicketDto,
  VersionedActionDto,
} from './scheduling.dto';
import type {
  AppointmentResourceView,
  AppointmentServiceView,
  AppointmentView,
  BookingChangeView,
  CreateAppointmentQueryRow,
  CreateAppointmentQueryRow2,
  InsertQueueTicketInTxQueryRow,
  InsertQueueTicketInTxQueryRow2,
  ListAppointmentsQueryRow,
  ListQueuesQueryRow,
  LoadAppointmentInTxQueryRow,
  LoadAppointmentInTxQueryRow2,
  LoadAppointmentInTxQueryRow3,
  LoadAppointmentInTxQueryRow4,
  LockAppointmentForBranchInTxQueryRow,
  QueueTicketView,
  RescheduleAppointmentQueryRow,
  RescheduleAppointmentQueryRow2,
  TransitionQueueTicketQueryRow,
} from './scheduling.types';
import {
  CANCEL_APPOINTMENT_UPDATE_APPOINTMENTS_SQL,
  CHECK_IN_APPOINTMENT_UPDATE_APPOINTMENTS_SQL,
  CREATE_APPOINTMENT_INSERT_APPOINTMENTS_SQL,
  CREATE_APPOINTMENT_INSERT_APPOINTMENT_RESOURCES_SQL,
  CREATE_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL,
  CREATE_APPOINTMENT_SELECT_PETS_SQL,
  CREATE_APPOINTMENT_SELECT_RESOURCES_SQL,
  CREATE_APPOINTMENT_SELECT_SERVICES_SQL,
  INSERT_QUEUE_TICKET_IN_TX_INSERT_QUEUE_TICKETS_SQL,
  INSERT_QUEUE_TICKET_IN_TX_SELECT_PETS_SQL,
  LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENTS_SQL,
  LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_RESOURCES_SQL,
  LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_SERVICES_SQL,
  LOAD_APPOINTMENT_IN_TX_SELECT_BOOKING_CHANGES_SQL,
  LOAD_APPOINTMENT_IN_TX_SELECT_QUEUE_TICKETS_SQL,
  LOCK_APPOINTMENT_FOR_BRANCH_IN_TX_SELECT_APPOINTMENTS_SQL,
  MARK_NO_SHOW_UPDATE_APPOINTMENTS_SQL,
  RECORD_BOOKING_CHANGE_IN_TX_INSERT_BOOKING_CHANGES_SQL,
  RECALL_QUEUE_TICKET_UPDATE_SQL,
  RESCHEDULE_APPOINTMENT_SELECT_APPOINTMENT_RESOURCES_SQL,
  RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENTS_SQL,
  RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENT_RESOURCES_SQL,
  SELECT_BRANCH_TIMEZONE_SQL,
  TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_2_SQL,
  TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_SQL,
  TRANSITION_SIMPLE_UPDATE_APPOINTMENTS_SQL,
  buildCountAppointmentsSql,
  buildListAppointmentsSELECTAppointmentsSql,
  buildListQueuesSELECTQueueTicketsSql,
  buildTransitionQueueTicketUPDATEQueueTicketsSql,
  buildUpdateQueueTicketSql,
} from './scheduling.queries';

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly autoNotify: AutoNotificationService,
    private readonly calendarSync: CalendarSyncService,
  ) {}

  async listAppointments(
    auth: AuthContext,
    query: ListAppointmentsQueryDto,
  ): Promise<{ items: AppointmentView[] } | EnvelopedPayload<{ items: AppointmentView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['a.organization_id = $1', 'a.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      let idx = 3;

      if (query.from) {
        conditions.push(`a.ends_at > $${idx++}::timestamptz`);
        params.push(query.from);
      }
      if (query.to) {
        conditions.push(`a.starts_at < $${idx++}::timestamptz`);
        params.push(query.to);
      }
      if (query.status) {
        conditions.push(`a.status = $${idx++}::"AppointmentStatus"`);
        params.push(query.status);
      }
      if (query.pet_id) {
        conditions.push(`a.pet_id = $${idx++}`);
        params.push(query.pet_id);
      }
      if (query.deposit_status) {
        conditions.push(`a.deposit_status = $${idx++}::"DepositStatus"`);
        params.push(query.deposit_status);
      }
      if (query.resource_id) {
        conditions.push(
          `EXISTS (
             SELECT 1 FROM appointment_resources ar_f
             WHERE ar_f.organization_id = a.organization_id
               AND ar_f.appointment_id = a.id
               AND ar_f.resource_id = $${idx++}
               AND ar_f.is_active = true
           )`,
        );
        params.push(query.resource_id);
      }
      if (query.q?.trim()) {
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR COALESCE(a.reason, '') ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      const whereClause = conditions.join(' AND ');
      if (pag.requested) {
        const countRes = await client.query<{ total: number }>(
          buildCountAppointmentsSql(whereClause),
          params,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
        const safePage = Math.min(pag.page, totalPages);
        const safeOffset = (safePage - 1) * pag.pageSize;

        const res = await client.query<ListAppointmentsQueryRow>(
          buildListAppointmentsSELECTAppointmentsSql(
            whereClause,
            `LIMIT $${idx} OFFSET $${idx + 1}`,
          ),
          [...params, pag.pageSize, safeOffset],
        );

        const items: AppointmentView[] = [];
        for (const row of res.rows) {
          const view = await this.loadAppointmentInTx(client, orgId, row.id, false);
          if (view) items.push(view);
        }
        return envelopedPaginated({ items }, safePage, pag.pageSize, total);
      }

      const res = await client.query<ListAppointmentsQueryRow>(
        buildListAppointmentsSELECTAppointmentsSql(whereClause),
        params,
      );

      const items: AppointmentView[] = [];
      for (const row of res.rows) {
        const view = await this.loadAppointmentInTx(client, orgId, row.id, false);
        if (view) items.push(view);
      }
      return { items };
    });
  }

  async createAppointment(
    auth: AuthContext,
    dto: CreateAppointmentDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const starts = new Date(dto.starts_at);
    const ends = new Date(dto.ends_at);
    if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Waktu selesai (ends_at) harus lebih besar dari waktu mulai (starts_at).',
      });
    }

    const uniqueServices = [...new Set(dto.service_ids)];
    const uniqueResources = [...new Set(dto.resource_ids)];

    const createdId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<ListAppointmentsQueryRow>(
        CREATE_APPOINTMENT_SELECT_PETS_SQL,
        [dto.pet_id, orgId],
      );
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      const svcRes = await client.query<CreateAppointmentQueryRow>(
        CREATE_APPOINTMENT_SELECT_SERVICES_SQL,
        [orgId, uniqueServices],
      );
      if (svcRes.rows.length !== uniqueServices.length) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Sebagian layanan tidak ditemukan atau tidak aktif.',
        });
      }

      const resRows = await client.query<CreateAppointmentQueryRow2>(
        CREATE_APPOINTMENT_SELECT_RESOURCES_SQL,
        [orgId, uniqueResources],
      );
      if (resRows.rows.length !== uniqueResources.length) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sumber daya (dokter/ruang/stasiun) tidak ditemukan.',
        });
      }
      for (const r of resRows.rows) {
        if (r.branch_id !== branchId) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'BRANCH_SCOPE_MISMATCH',
            message: 'Sumber daya yang dipilih bukan milik cabang aktif.',
          });
        }
        if (!r.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INACTIVE_FACILITY_RESOURCE',
            message: 'Sumber daya yang dipilih sedang tidak aktif.',
          });
        }
      }

      const appRes = await client.query<ListAppointmentsQueryRow>(
        CREATE_APPOINTMENT_INSERT_APPOINTMENTS_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          starts.toISOString(),
          ends.toISOString(),
          dto.reason?.trim() ?? null,
          dto.notes?.trim() ?? null,
          dto.deposit_status ?? 'NOT_REQUIRED',
        ],
      );
      const appointmentId = appRes.rows[0]!.id;

      for (const svc of svcRes.rows) {
        await client.query(CREATE_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL, [
          orgId,
          appointmentId,
          svc.id,
          svc.duration_minutes,
          svc.default_price,
        ]);
      }

      try {
        for (const resourceId of uniqueResources) {
          await client.query(CREATE_APPOINTMENT_INSERT_APPOINTMENT_RESOURCES_SQL, [
            orgId,
            appointmentId,
            resourceId,
            starts.toISOString(),
            ends.toISOString(),
          ]);
        }
      } catch (err) {
        if (isPgExclusionViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'BOOKING_CONFLICT',
            message:
              'Slot waktu bertabrakan dengan jadwal aktif lain pada salah satu sumber daya yang dipilih.',
          });
        }
        throw err;
      }

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Appointment',
        aggregateId: appointmentId,
        eventType: 'appointment.created',
        correlationId,
        payload: {
          appointment_id: appointmentId,
          branch_id: branchId,
          pet_id: dto.pet_id,
          starts_at: starts.toISOString(),
          ends_at: ends.toISOString(),
          resource_ids: uniqueResources,
        },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'appointment.created',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        correlationId,
      });

      return appointmentId;
    });

    const created = await this.getAppointmentById(auth, createdId, correlationId);
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'appointment.created',
      title: 'Jadwal Janji Temu Baru',
      message: `Janji temu baru untuk ${created.pet_name} telah masuk.`,
      invalidateKeys: ['appointments', 'dashboard', 'queues'],
    });
    this.calendarSync.dispatchAppointmentBestEffort(orgId, created.id, 'UPSERT');
    return created;
  }

  async getAppointmentById(
    auth: AuthContext,
    appointmentId: string,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const view = await this.loadAppointmentInTx(client, orgId, appointmentId, true);
      if (!view) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'appointment.read',
          resourceType: 'APPOINTMENT',
          resourceId: appointmentId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return { kind: 'NOT_FOUND' as const };
      }
      if (view.branch_id !== branchId) {
        return { kind: 'BRANCH_MISMATCH' as const };
      }
      return { kind: 'OK' as const, view };
    });

    if (result.kind === 'NOT_FOUND') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Janji temu tidak ditemukan.',
      });
    }
    if (result.kind === 'BRANCH_MISMATCH') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Janji temu ini milik cabang lain.',
      });
    }
    return result.view;
  }

  async confirmAppointment(
    auth: AuthContext,
    appointmentId: string,
    dto: VersionedActionDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    return this.transitionSimple(auth, appointmentId, dto.version, {
      allowedFrom: ['PENDING'],
      toStatus: 'CONFIRMED',
      auditAction: 'appointment.confirmed',
      correlationId,
    });
  }

  async checkInAppointment(
    auth: AuthContext,
    appointmentId: string,
    dto: CheckInAppointmentDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const app = await this.lockAppointmentForBranchInTx(
        client,
        orgId,
        branchId,
        appointmentId,
        dto.version,
        auth,
        'appointment.check_in',
        correlationId,
      );

      if (app.status !== 'PENDING' && app.status !== 'CONFIRMED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Janji temu berstatus ${app.status} tidak dapat melakukan check-in.`,
        });
      }

      if (app.deposit_status === 'PENDING' || app.deposit_status === 'REQUIRED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Pembayaran uang muka (deposit) janji temu wajib diselesaikan terlebih dahulu sebelum check-in.',
        });
      }

      await client.query(CHECK_IN_APPOINTMENT_UPDATE_APPOINTMENTS_SQL, [appointmentId, orgId]);

      await this.recordBookingChangeInTx(client, {
        orgId,
        appointmentId,
        changeType: 'STATUS_CHANGED',
        reason: 'Check-in pasien di cabang',
        userId: auth.userId,
      });

      if (dto.create_queue_ticket) {
        const serviceType = dto.service_type ?? 'CLINICAL';
        await this.insertQueueTicketInTx(client, {
          orgId,
          branchId,
          petId: app.pet_id,
          appointmentId,
          serviceType,
          priority: dto.priority ?? 0,
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'appointment.checked_in',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { create_queue_ticket: Boolean(dto.create_queue_ticket) },
      });
    });

    return this.getAppointmentById(auth, appointmentId, correlationId);
  }

  async rescheduleAppointment(
    auth: AuthContext,
    appointmentId: string,
    dto: RescheduleAppointmentDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const starts = new Date(dto.starts_at);
    const ends = new Date(dto.ends_at);
    if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Waktu selesai (ends_at) harus lebih besar dari waktu mulai (starts_at).',
      });
    }

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const app = await this.lockAppointmentForBranchInTx(
        client,
        orgId,
        branchId,
        appointmentId,
        dto.version,
        auth,
        'appointment.reschedule',
        correlationId,
      );

      if (app.status === 'COMPLETED' || app.status === 'CANCELLED' || app.status === 'NO_SHOW') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Janji temu berstatus ${app.status} tidak dapat dijadwalkan ulang.`,
        });
      }

      let resourceIds: string[];
      if (dto.resource_ids && dto.resource_ids.length > 0) {
        resourceIds = [...new Set(dto.resource_ids)];
        const resCheck = await client.query<RescheduleAppointmentQueryRow>(
          CREATE_APPOINTMENT_SELECT_RESOURCES_SQL,
          [orgId, resourceIds],
        );
        if (resCheck.rows.length !== resourceIds.length) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Sumber daya tujuan tidak ditemukan.',
          });
        }
        for (const r of resCheck.rows) {
          if (r.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Sumber daya tujuan bukan milik cabang aktif.',
            });
          }
          if (!r.is_active) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INACTIVE_FACILITY_RESOURCE',
              message: 'Sumber daya tujuan tidak aktif.',
            });
          }
        }
      } else {
        const curRes = await client.query<RescheduleAppointmentQueryRow2>(
          RESCHEDULE_APPOINTMENT_SELECT_APPOINTMENT_RESOURCES_SQL,
          [orgId, appointmentId],
        );
        resourceIds = [...new Set(curRes.rows.map((r) => r.resource_id))];
        if (resourceIds.length > 0) {
          // Kunci baris resources dalam urutan deterministik (ORDER BY id ASC FOR UPDATE)
          // sebelum menyentuh GiST exclusion constraint agar jadwal ulang paralel bebas deadlock 40P01.
          await client.query(CREATE_APPOINTMENT_SELECT_RESOURCES_SQL, [orgId, resourceIds]);
        }
      }

      // Nonaktifkan alokasi lama lalu masukkan alokasi baru dalam transaksi atomik
      await client.query(RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENT_RESOURCES_SQL, [
        orgId,
        appointmentId,
      ]);

      try {
        for (const resourceId of resourceIds) {
          await client.query(CREATE_APPOINTMENT_INSERT_APPOINTMENT_RESOURCES_SQL, [
            orgId,
            appointmentId,
            resourceId,
            starts.toISOString(),
            ends.toISOString(),
          ]);
        }
      } catch (err) {
        if (isPgExclusionViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'BOOKING_CONFLICT',
            message:
              'Slot waktu baru bertabrakan dengan jadwal aktif lain pada sumber daya yang dipilih.',
          });
        }
        throw err;
      }

      await client.query(RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENTS_SQL, [
        appointmentId,
        orgId,
        starts.toISOString(),
        ends.toISOString(),
      ]);

      await this.recordBookingChangeInTx(client, {
        orgId,
        appointmentId,
        changeType: 'RESCHEDULED',
        previousStartsAt: app.starts_at.toISOString(),
        previousEndsAt: app.ends_at.toISOString(),
        newStartsAt: starts.toISOString(),
        newEndsAt: ends.toISOString(),
        reason: dto.reason?.trim() ?? null,
        userId: auth.userId,
      });

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Appointment',
        aggregateId: appointmentId,
        eventType: 'appointment.rescheduled',
        correlationId,
        payload: {
          appointment_id: appointmentId,
          previous_starts_at: app.starts_at.toISOString(),
          new_starts_at: starts.toISOString(),
          new_ends_at: ends.toISOString(),
        },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'appointment.rescheduled',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        reason: dto.reason?.trim() ?? null,
        correlationId,
      });
    });

    this.calendarSync.dispatchAppointmentBestEffort(orgId, appointmentId, 'UPSERT');
    return this.getAppointmentById(auth, appointmentId, correlationId);
  }

  async cancelAppointment(
    auth: AuthContext,
    appointmentId: string,
    dto: CancelAppointmentDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const app = await this.lockAppointmentForBranchInTx(
        client,
        orgId,
        branchId,
        appointmentId,
        dto.version,
        auth,
        'appointment.cancel',
        correlationId,
      );

      if (app.status === 'COMPLETED' || app.status === 'CANCELLED' || app.status === 'NO_SHOW') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Janji temu berstatus ${app.status} tidak dapat dibatalkan.`,
        });
      }

      await client.query(CANCEL_APPOINTMENT_UPDATE_APPOINTMENTS_SQL, [
        appointmentId,
        orgId,
        auth.userId,
        dto.cancel_reason.trim(),
      ]);

      await client.query(RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENT_RESOURCES_SQL, [
        orgId,
        appointmentId,
      ]);

      await this.recordBookingChangeInTx(client, {
        orgId,
        appointmentId,
        changeType: 'CANCELLED',
        previousStartsAt: app.starts_at.toISOString(),
        previousEndsAt: app.ends_at.toISOString(),
        reason: dto.cancel_reason.trim(),
        userId: auth.userId,
      });

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Appointment',
        aggregateId: appointmentId,
        eventType: 'appointment.cancelled',
        correlationId,
        payload: {
          appointment_id: appointmentId,
          cancel_reason: dto.cancel_reason.trim(),
        },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'appointment.cancelled',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        reason: dto.cancel_reason.trim(),
        correlationId,
      });
    });

    this.calendarSync.dispatchAppointmentBestEffort(orgId, appointmentId, 'CANCEL');
    return this.getAppointmentById(auth, appointmentId, correlationId);
  }

  async markNoShow(
    auth: AuthContext,
    appointmentId: string,
    dto: NoShowAppointmentDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const app = await this.lockAppointmentForBranchInTx(
        client,
        orgId,
        branchId,
        appointmentId,
        dto.version,
        auth,
        'appointment.no_show',
        correlationId,
      );

      if (app.status !== 'PENDING' && app.status !== 'CONFIRMED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Janji temu berstatus ${app.status} tidak dapat ditandai tidak hadir (NO_SHOW).`,
        });
      }

      await client.query(MARK_NO_SHOW_UPDATE_APPOINTMENTS_SQL, [appointmentId, orgId]);

      await client.query(RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENT_RESOURCES_SQL, [
        orgId,
        appointmentId,
      ]);

      await this.recordBookingChangeInTx(client, {
        orgId,
        appointmentId,
        changeType: 'NO_SHOW',
        reason: dto.reason?.trim() ?? 'Pasien tidak hadir',
        userId: auth.userId,
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'appointment.no_show',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        reason: dto.reason?.trim() ?? null,
        correlationId,
      });
    });

    return this.getAppointmentById(auth, appointmentId, correlationId);
  }

  async completeAppointment(
    auth: AuthContext,
    appointmentId: string,
    dto: VersionedActionDto,
    correlationId?: string,
  ): Promise<AppointmentView> {
    return this.transitionSimple(auth, appointmentId, dto.version, {
      allowedFrom: ['CHECKED_IN', 'IN_PROGRESS'],
      toStatus: 'COMPLETED',
      auditAction: 'appointment.completed',
      correlationId,
    });
  }

  async listQueues(
    auth: AuthContext,
    query: ListQueuesQueryDto,
  ): Promise<{ items: QueueTicketView[] } | EnvelopedPayload<{ items: QueueTicketView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const queueDate = query.queue_date
        ? query.queue_date.slice(0, 10)
        : await this.resolveBranchTodayInTx(client, orgId, branchId);
      const conditions: string[] = [
        'q.organization_id = $1',
        'q.branch_id = $2',
        'q.queue_date = $3::date',
      ];
      const params: unknown[] = [orgId, branchId, queueDate];
      let idx = 4;

      if (query.service_type) {
        conditions.push(`q.service_type = $${idx++}`);
        params.push(query.service_type);
      }
      if (query.status) {
        conditions.push(`q.status = $${idx++}::"QueueStatus"`);
        params.push(query.status);
      }
      if (query.q?.trim()) {
        conditions.push(
          `(q.ticket_number ILIKE $${idx} OR p.name ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx})`,
        );
        params.push(`%${query.q.trim()}%`);
        idx++;
      }

      const { rows, meta } = await queryPaginatedRows<ListQueuesQueryRow>(
        client,
        buildListQueuesSELECTQueueTicketsSql(conditions.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 200 },
      );

      return {
        items: rows.map((r) => ({
          id: r.id,
          organization_id: r.organization_id,
          branch_id: r.branch_id,
          pet_id: r.pet_id,
          pet_name: r.pet_name,
          customer_id: r.customer_id ?? null,
          owner_name: r.owner_name,
          owner_phone: r.owner_phone ?? null,
          appointment_id: r.appointment_id,
          queue_date: formatDateOnly(r.queue_date),
          ticket_number: r.ticket_number,
          service_type: r.service_type,
          priority: r.priority,
          status: r.status,
          called_at: r.called_at ? r.called_at.toISOString() : null,
          completed_at: r.completed_at ? r.completed_at.toISOString() : null,
          created_at: r.created_at.toISOString(),
        })),
        meta,
      };
    });

    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async createQueueTicket(
    auth: AuthContext,
    dto: CreateQueueTicketDto,
    correlationId?: string,
  ): Promise<QueueTicketView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const ticket = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<ListAppointmentsQueryRow>(
        CREATE_APPOINTMENT_SELECT_PETS_SQL,
        [dto.pet_id, orgId],
      );
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      const queueDate = dto.queue_date
        ? dto.queue_date.slice(0, 10)
        : await this.resolveBranchTodayInTx(client, orgId, branchId);

      const created = await this.insertQueueTicketInTx(client, {
        orgId,
        branchId,
        petId: dto.pet_id,
        appointmentId: dto.appointment_id ?? null,
        serviceType: dto.service_type,
        priority: dto.priority ?? 0,
        queueDate,
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'queue.ticket.created',
        resourceType: 'QUEUE_TICKET',
        resourceId: created.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { ticket_number: created.ticket_number, service_type: created.service_type },
      });

      return created;
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'queue.updated',
      title: `Antrean Baru ${ticket.ticket_number}`,
      message: `${ticket.pet_name} masuk ke antrean cabang.`,
      invalidateKeys: ['queues', 'dashboard'],
    });

    return ticket;
  }

  async recallQueueTicket(
    auth: AuthContext,
    ticketId: string,
    correlationId?: string,
  ): Promise<QueueTicketView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<TransitionQueueTicketQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_SQL,
        [ticketId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tiket antrean tidak ditemukan.',
        });
      }
      if (cur.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Tiket antrean milik cabang lain.',
        });
      }
      if (cur.status !== 'CALLED' && cur.status !== 'SKIPPED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Panggil ulang hanya dapat dilakukan untuk tiket yang sedang dipanggil atau dilewati.',
        });
      }

      await client.query(RECALL_QUEUE_TICKET_UPDATE_SQL, [ticketId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'queue.ticket.recalled',
        resourceType: 'QUEUE_TICKET',
        resourceId: ticketId,
        outcome: 'SUCCESS',
        correlationId,
      });

      const viewRes = await client.query<ListQueuesQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_2_SQL,
        [ticketId, orgId],
      );
      const r = viewRes.rows[0]!;

      if (r.owner_phone) {
        await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId: orgId,
          recipientCustomerId: r.customer_id ?? null,
          recipientPhone: r.owner_phone,
          subject: `Panggilan Ulang Antrean ${r.ticket_number}`,
          body: `Halo ${r.owner_name ?? 'Pemilik Anabul'}, panggilan ulang untuk antrean ${r.ticket_number} (${r.pet_name ?? 'anabul Anda'}). Silakan segera menuju ruang layanan.`,
          idempotencyKey: `auto:queue-recalled:${ticketId}:${Math.floor(Date.now() / 60000)}`,
        });
      }

      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        customer_id: r.customer_id ?? null,
        owner_name: r.owner_name,
        owner_phone: r.owner_phone ?? null,
        appointment_id: r.appointment_id,
        queue_date: formatDateOnly(r.queue_date),
        ticket_number: r.ticket_number,
        service_type: r.service_type,
        priority: r.priority,
        status: r.status,
        called_at: r.called_at ? r.called_at.toISOString() : null,
        completed_at: r.completed_at ? r.completed_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'queue.updated',
      title: `Panggilan Ulang ${result.ticket_number}`,
      message: `Antrean ${result.ticket_number} (${result.pet_name}) dipanggil ulang.`,
      invalidateKeys: ['queues', 'dashboard'],
    });
    return result;
  }

  async updateQueueTicket(
    auth: AuthContext,
    ticketId: string,
    dto: UpdateQueueTicketDto,
    correlationId?: string,
  ): Promise<QueueTicketView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<TransitionQueueTicketQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_SQL,
        [ticketId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tiket antrean tidak ditemukan.',
        });
      }
      if (cur.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Tiket antrean milik cabang lain.',
        });
      }
      if (cur.status === 'COMPLETED' || cur.status === 'CANCELLED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Tiket yang sudah selesai atau dibatalkan tidak dapat diubah.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [ticketId, orgId];
      let idx = 3;
      if (dto.priority !== undefined) {
        sets.push(`priority = $${idx++}`);
        vals.push(dto.priority);
      }
      if (dto.service_type !== undefined) {
        sets.push(`service_type = $${idx++}`);
        vals.push(dto.service_type);
      }
      if (sets.length > 0) {
        await client.query(buildUpdateQueueTicketSql(sets.join(', ')), vals);
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'queue.ticket.updated',
          resourceType: 'QUEUE_TICKET',
          resourceId: ticketId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { priority: dto.priority, service_type: dto.service_type },
        });
      }

      const viewRes = await client.query<ListQueuesQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_2_SQL,
        [ticketId, orgId],
      );
      const r = viewRes.rows[0]!;
      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        customer_id: r.customer_id ?? null,
        owner_name: r.owner_name,
        owner_phone: r.owner_phone ?? null,
        appointment_id: r.appointment_id,
        queue_date: formatDateOnly(r.queue_date),
        ticket_number: r.ticket_number,
        service_type: r.service_type,
        priority: r.priority,
        status: r.status,
        called_at: r.called_at ? r.called_at.toISOString() : null,
        completed_at: r.completed_at ? r.completed_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'queue.updated',
      title: `Prioritas Antrean ${result.ticket_number}`,
      message: `Data antrean ${result.ticket_number} telah diperbarui.`,
      invalidateKeys: ['queues', 'dashboard'],
    });
    return result;
  }

  async transitionQueueTicket(
    auth: AuthContext,
    ticketId: string,
    target: 'CALLED' | 'IN_SERVICE' | 'COMPLETED' | 'SKIPPED' | 'CANCELLED',
    correlationId?: string,
  ): Promise<QueueTicketView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const allowedByTarget: Record<typeof target, string[]> = {
      CALLED: ['WAITING', 'SKIPPED'],
      IN_SERVICE: ['WAITING', 'CALLED'],
      COMPLETED: ['CALLED', 'IN_SERVICE'],
      SKIPPED: ['WAITING', 'CALLED'],
      CANCELLED: ['WAITING', 'CALLED', 'SKIPPED'],
    };

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<TransitionQueueTicketQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_SQL,
        [ticketId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tiket antrean tidak ditemukan.',
        });
      }
      if (cur.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Tiket antrean milik cabang lain.',
        });
      }
      if (!allowedByTarget[target].includes(cur.status)) {
        const queueLabel: Record<string, string> = {
          WAITING: 'Menunggu',
          CALLED: 'Dipanggil',
          IN_SERVICE: 'Sedang Dilayani',
          COMPLETED: 'Selesai',
          SKIPPED: 'Dilewati',
          CANCELLED: 'Dibatalkan',
        };
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Tiket berstatus "${queueLabel[cur.status] ?? cur.status}" tidak dapat dipindahkan ke "${queueLabel[target] ?? target}".`,
        });
      }

      const extraSet =
        target === 'CALLED'
          ? ', called_at = NOW()'
          : target === 'COMPLETED'
            ? ', completed_at = NOW()'
            : '';

      await client.query(buildTransitionQueueTicketUPDATEQueueTicketsSql(extraSet), [
        ticketId,
        orgId,
        target,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: `queue.ticket.${target.toLowerCase()}`,
        resourceType: 'QUEUE_TICKET',
        resourceId: ticketId,
        outcome: 'SUCCESS',
        correlationId,
      });

      const viewRes = await client.query<ListQueuesQueryRow>(
        TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_2_SQL,
        [ticketId, orgId],
      );
      const r = viewRes.rows[0]!;

      if (target === 'CALLED' && r.owner_phone) {
        await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId: orgId,
          recipientCustomerId: r.customer_id ?? null,
          recipientPhone: r.owner_phone,
          subject: `Antrean ${r.ticket_number} Dipanggil`,
          body: `Halo ${r.owner_name ?? 'Pemilik Anabul'}, nomor antrean ${r.ticket_number} untuk ${r.pet_name ?? 'anabul Anda'} sedang dipanggil. Silakan menuju ruang layanan.`,
          idempotencyKey: `auto:queue-called:${ticketId}`,
        });
      }

      return {
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        owner_name: r.owner_name,
        appointment_id: r.appointment_id,
        queue_date: formatDateOnly(r.queue_date),
        ticket_number: r.ticket_number,
        service_type: r.service_type,
        priority: r.priority,
        status: r.status,
        called_at: r.called_at ? r.called_at.toISOString() : null,
        completed_at: r.completed_at ? r.completed_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      };
    });

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'queue.updated',
      title: `Antrean ${result.ticket_number}`,
      message: `Status antrean ${result.ticket_number} telah diperbarui.`,
      invalidateKeys: ['queues', 'dashboard'],
    });
    return result;
  }

  private async transitionSimple(
    auth: AuthContext,
    appointmentId: string,
    version: number,
    opts: {
      allowedFrom: string[];
      toStatus: string;
      auditAction: string;
      correlationId?: string;
    },
  ): Promise<AppointmentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const app = await this.lockAppointmentForBranchInTx(
        client,
        orgId,
        branchId,
        appointmentId,
        version,
        auth,
        opts.auditAction,
        opts.correlationId,
      );

      if (!opts.allowedFrom.includes(app.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Janji temu berstatus ${app.status} tidak dapat diubah ke ${opts.toStatus}.`,
        });
      }

      await client.query(TRANSITION_SIMPLE_UPDATE_APPOINTMENTS_SQL, [
        appointmentId,
        orgId,
        opts.toStatus,
      ]);

      await this.recordBookingChangeInTx(client, {
        orgId,
        appointmentId,
        changeType: 'STATUS_CHANGED',
        reason: `${app.status} -> ${opts.toStatus}`,
        userId: auth.userId,
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: opts.auditAction,
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'SUCCESS',
        correlationId: opts.correlationId,
      });
    });

    return this.getAppointmentById(auth, appointmentId, opts.correlationId);
  }

  private async lockAppointmentForBranchInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    appointmentId: string,
    expectedVersion: number,
    auth: AuthContext,
    action: string,
    correlationId?: string,
  ): Promise<{
    id: string;
    branch_id: string;
    pet_id: string;
    status: string;
    deposit_status: string;
    starts_at: Date;
    ends_at: Date;
    version: number;
  }> {
    const res = await client.query<LockAppointmentForBranchInTxQueryRow>(
      LOCK_APPOINTMENT_FOR_BRANCH_IN_TX_SELECT_APPOINTMENTS_SQL,
      [appointmentId, orgId],
    );
    const row = res.rows[0];
    if (!row) {
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action,
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'DENIED',
        reason: 'RESOURCE_NOT_FOUND',
        correlationId,
      });
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Janji temu tidak ditemukan.',
      });
    }
    if (row.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Janji temu ini milik cabang lain.',
      });
    }
    if (row.version !== expectedVersion) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'OPTIMISTIC_LOCK_CONFLICT',
        subCode: 'STALE_VERSION',
        message:
          'Data janji temu telah diperbarui oleh pengguna lain. Muat ulang sebelum melanjutkan.',
        details: [
          {
            field: 'version',
            message: `Versi server terbaru: ${row.version} (status: ${row.status}).`,
          },
        ],
      });
    }
    return row;
  }

  private async recordBookingChangeInTx(
    client: PoolClient,
    input: {
      orgId: string;
      appointmentId: string;
      changeType: string;
      previousStartsAt?: string | null;
      previousEndsAt?: string | null;
      newStartsAt?: string | null;
      newEndsAt?: string | null;
      reason?: string | null;
      userId: string;
    },
  ): Promise<void> {
    await client.query(RECORD_BOOKING_CHANGE_IN_TX_INSERT_BOOKING_CHANGES_SQL, [
      input.orgId,
      input.appointmentId,
      input.changeType,
      input.previousStartsAt ?? null,
      input.previousEndsAt ?? null,
      input.newStartsAt ?? null,
      input.newEndsAt ?? null,
      input.reason ?? null,
      input.userId,
    ]);
  }

  private async resolveBranchTodayInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<string> {
    const res = await client.query<{ timezone: string | null }>(SELECT_BRANCH_TIMEZONE_SQL, [
      orgId,
      branchId,
    ]);
    const tz = res.rows[0]?.timezone?.trim() || 'Asia/Jakarta';
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    } catch {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    }
  }

  private async insertQueueTicketInTx(
    client: PoolClient,
    input: {
      orgId: string;
      branchId: string;
      petId: string;
      appointmentId: string | null;
      serviceType: string;
      priority: number;
      queueDate?: string;
    },
  ): Promise<QueueTicketView> {
    const queueDate =
      input.queueDate ?? (await this.resolveBranchTodayInTx(client, input.orgId, input.branchId));
    const prefix = QUEUE_PREFIX_MAP[input.serviceType] ?? 'WLK';
    const seq = await this.sequences.nextInTx(client, {
      organizationId: input.orgId,
      branchId: input.branchId,
      documentType: `QUEUE_${input.serviceType}`,
      periodKey: queueDate.replaceAll('-', ''),
      prefix,
      padLength: 3,
    });
    const ticketNumber = `${prefix}-${String(seq.sequenceNumber).padStart(3, '0')}`;

    const ins = await client.query<InsertQueueTicketInTxQueryRow>(
      INSERT_QUEUE_TICKET_IN_TX_INSERT_QUEUE_TICKETS_SQL,
      [
        input.orgId,
        input.branchId,
        input.petId,
        input.appointmentId,
        queueDate,
        ticketNumber,
        input.serviceType,
        input.priority,
      ],
    );
    const row = ins.rows[0]!;

    const petInfo = await client.query<InsertQueueTicketInTxQueryRow2>(
      INSERT_QUEUE_TICKET_IN_TX_SELECT_PETS_SQL,
      [input.petId, input.orgId],
    );

    return {
      id: row.id,
      organization_id: input.orgId,
      branch_id: input.branchId,
      pet_id: input.petId,
      pet_name: petInfo.rows[0]?.pet_name ?? '',
      owner_name: petInfo.rows[0]?.owner_name ?? null,
      appointment_id: input.appointmentId,
      queue_date: formatDateOnly(row.queue_date),
      ticket_number: row.ticket_number,
      service_type: row.service_type,
      priority: row.priority,
      status: row.status,
      called_at: row.called_at ? row.called_at.toISOString() : null,
      completed_at: row.completed_at ? row.completed_at.toISOString() : null,
      created_at: row.created_at.toISOString(),
    };
  }

  private async loadAppointmentInTx(
    client: PoolClient,
    orgId: string,
    appointmentId: string,
    includeChanges: boolean,
  ): Promise<AppointmentView | null> {
    const appRes = await client.query<LoadAppointmentInTxQueryRow>(
      LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENTS_SQL,
      [appointmentId, orgId],
    );
    const app = appRes.rows[0];
    if (!app) return null;

    const svcRes = await client.query<LoadAppointmentInTxQueryRow2>(
      LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_SERVICES_SQL,
      [orgId, appointmentId],
    );

    const resRes = await client.query<LoadAppointmentInTxQueryRow3>(
      LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_RESOURCES_SQL,
      [orgId, appointmentId],
    );

    let changes: BookingChangeView[] | undefined;
    if (includeChanges) {
      const chRes = await client.query<LoadAppointmentInTxQueryRow4>(
        LOAD_APPOINTMENT_IN_TX_SELECT_BOOKING_CHANGES_SQL,
        [orgId, appointmentId],
      );
      changes = chRes.rows.map((c) => ({
        id: c.id,
        change_type: c.change_type,
        previous_starts_at: c.previous_starts_at ? c.previous_starts_at.toISOString() : null,
        previous_ends_at: c.previous_ends_at ? c.previous_ends_at.toISOString() : null,
        new_starts_at: c.new_starts_at ? c.new_starts_at.toISOString() : null,
        new_ends_at: c.new_ends_at ? c.new_ends_at.toISOString() : null,
        reason: c.reason,
        changed_by_user_id: c.changed_by_user_id,
        changed_by_name: c.changed_by_name,
        changed_at: c.changed_at.toISOString(),
      }));
    }

    const qtRes = await client.query<InsertQueueTicketInTxQueryRow>(
      LOAD_APPOINTMENT_IN_TX_SELECT_QUEUE_TICKETS_SQL,
      [orgId, appointmentId],
    );
    const qt = qtRes.rows[0];

    return {
      id: app.id,
      organization_id: app.organization_id,
      branch_id: app.branch_id,
      pet_id: app.pet_id,
      pet_name: app.pet_name,
      species_name: app.species_name,
      owner_name: app.owner_name,
      owner_phone: app.owner_phone,
      status: app.status,
      starts_at: app.starts_at.toISOString(),
      ends_at: app.ends_at.toISOString(),
      reason: app.reason,
      notes: app.notes,
      deposit_status: app.deposit_status,
      deposit_invoice_id: app.deposit_invoice_id,
      checked_in_at: app.checked_in_at ? app.checked_in_at.toISOString() : null,
      cancelled_at: app.cancelled_at ? app.cancelled_at.toISOString() : null,
      cancel_reason: app.cancel_reason,
      version: app.version,
      services: svcRes.rows as AppointmentServiceView[],
      resources: resRes.rows.map<AppointmentResourceView>((r) => ({
        id: r.id,
        resource_id: r.resource_id,
        resource_code: r.resource_code,
        resource_name: r.resource_name,
        resource_type: r.resource_type,
        starts_at: r.starts_at.toISOString(),
        ends_at: r.ends_at.toISOString(),
        is_active: r.is_active,
      })),
      ...(changes !== undefined ? { changes } : {}),
      queue_ticket: qt
        ? {
            id: qt.id,
            organization_id: app.organization_id,
            branch_id: app.branch_id,
            pet_id: app.pet_id,
            pet_name: app.pet_name,
            owner_name: app.owner_name,
            appointment_id: app.id,
            queue_date: formatDateOnly(qt.queue_date),
            ticket_number: qt.ticket_number,
            service_type: qt.service_type,
            priority: qt.priority,
            status: qt.status,
            called_at: qt.called_at ? qt.called_at.toISOString() : null,
            completed_at: qt.completed_at ? qt.completed_at.toISOString() : null,
            created_at: qt.created_at.toISOString(),
          }
        : null,
      created_at: app.created_at.toISOString(),
      updated_at: app.updated_at.toISOString(),
    };
  }
}
