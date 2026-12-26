import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { BULLMQ_QUEUES } from '@petcare/shared';
import type { Queue } from 'bullmq';
import { MailService } from '../../common/mail/mail.service';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import {
  DELETE_CALENDAR_EVENT_LINK_SQL,
  FIND_APPOINTMENT_ASSIGNED_STAFF_SQL,
  FIND_APPOINTMENT_CALENDAR_CONTEXT_SQL,
  FIND_BOARDING_CALENDAR_CONTEXT_SQL,
  FIND_CALENDAR_EVENT_LINK_SQL,
  FIND_GOOGLE_CONNECTED_USERS_SQL,
  FIND_GROOMING_CALENDAR_CONTEXT_SQL,
  FIND_SURGERY_CALENDAR_CONTEXT_SQL,
  FIND_SURGERY_TEAM_STAFF_SQL,
  FIND_VACCINATION_CALENDAR_CONTEXT_SQL,
  UPDATE_GOOGLE_SYNC_RESULT_SQL,
  UPSERT_CALENDAR_EVENT_LINK_SQL,
} from './calendar.queries';
import type {
  AppointmentCalendarContextRow,
  BoardingCalendarContextRow,
  CalendarDispatchPayload,
  CalendarEventLinkRow,
  CalendarRecipientTarget,
  CalendarSyncAction,
  GoogleCalendarSyncJobPayload,
  GroomingCalendarContextRow,
  StaffRecipientRow,
  SurgeryCalendarContextRow,
  VaccinationCalendarContextRow,
} from './calendar.types';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import {
  buildGoogleCalendarTemplateUrl,
  buildIcsInvite,
  formatIcsDateOnly,
} from './ics-builder.util';

const CALENDAR_TIMEZONE = 'Asia/Jakarta';
const GOOGLE_API_TIMEOUT_MS = 8_000;

function formatLocation(branchName: string, address?: string | null, city?: string | null): string {
  return [branchName, address, city].filter((v): v is string => Boolean(v && v.trim())).join(', ');
}

function formatWibDateTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: CALENDAR_TIMEZONE,
  }).format(date);
}

function formatWibDateOnly(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(date);
}

/**
 * Orkestrasi terpusat pengiriman jadwal kalender lintas modul:
 * - Tahap 1 (aktif sekarang): lampiran undangan `.ics` (REQUEST/CANCEL) + tombol 1-klik Google Calendar di email.
 * - Tahap 2 (siap aktif via `GOOGLE_CALENDAR_SYNC_ENABLED=true`): antrean BullMQ push real-time ke Google Calendar API.
 * Seluruh operasi bersifat best-effort agar tidak pernah menggagalkan transaksi operasional klinik.
 */
@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
    private readonly googleOAuth: GoogleCalendarOAuthService,
    @InjectQueue(BULLMQ_QUEUES.DEFAULT) private readonly defaultQueue: Queue,
  ) {}

  dispatchAppointmentBestEffort(
    organizationId: string,
    appointmentId: string,
    action: CalendarSyncAction,
  ): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    void this.syncAppointment(organizationId, appointmentId, action).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), appointmentId, action },
        'Gagal mengirim sinkronisasi kalender janji temu (best-effort)',
      );
    });
  }

  dispatchGroomingBestEffort(
    organizationId: string,
    groomingBookingId: string,
    action: CalendarSyncAction,
  ): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    void this.syncGrooming(organizationId, groomingBookingId, action).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), groomingBookingId, action },
        'Gagal mengirim sinkronisasi kalender grooming (best-effort)',
      );
    });
  }

  dispatchBoardingBestEffort(
    organizationId: string,
    reservationId: string,
    action: CalendarSyncAction,
  ): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    void this.syncBoarding(organizationId, reservationId, action).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), reservationId, action },
        'Gagal mengirim sinkronisasi kalender pet hotel (best-effort)',
      );
    });
  }

  dispatchVaccinationBestEffort(organizationId: string, vaccinationId: string): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    void this.syncVaccination(organizationId, vaccinationId).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), vaccinationId },
        'Gagal mengirim pengingat kalender booster vaksin (best-effort)',
      );
    });
  }

  dispatchSurgeryBestEffort(
    organizationId: string,
    surgeryId: string,
    action: CalendarSyncAction,
  ): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    void this.syncSurgery(organizationId, surgeryId, action).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), surgeryId, action },
        'Gagal mengirim sinkronisasi kalender operasi (best-effort)',
      );
    });
  }

  private async syncAppointment(
    organizationId: string,
    appointmentId: string,
    action: CalendarSyncAction,
  ): Promise<void> {
    const ctx = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const appRes = await client.query<AppointmentCalendarContextRow>(
        FIND_APPOINTMENT_CALENDAR_CONTEXT_SQL,
        [organizationId, appointmentId],
      );
      const app = appRes.rows[0];
      if (!app) return null;
      const staffRes = await client.query<StaffRecipientRow>(FIND_APPOINTMENT_ASSIGNED_STAFF_SQL, [
        organizationId,
        appointmentId,
      ]);
      return { app, staff: staffRes.rows };
    });
    if (!ctx) return;

    const { app, staff } = ctx;
    const serviceLabel = app.service_names || app.reason || 'Janji Temu Klinik';
    const recipients: CalendarRecipientTarget[] = [];
    const removedStaffRecipients: CalendarRecipientTarget[] = [];
    if (app.customer_email || app.customer_portal_user_id) {
      recipients.push({
        userId: app.customer_portal_user_id,
        email: app.customer_email,
        name: app.customer_name,
        audience: 'CUSTOMER',
      });
    }
    for (const s of staff) {
      const target: CalendarRecipientTarget = {
        userId: s.user_id,
        email: s.email,
        name: s.full_name,
        audience: 'STAFF',
      };
      if (action === 'UPSERT' && s.is_currently_assigned === false) {
        removedStaffRecipients.push(target);
      } else {
        recipients.push(target);
      }
    }

    const basePayload = {
      organizationId,
      entityType: 'APPOINTMENT' as const,
      entityId: app.id,
      title: `${serviceLabel}: ${app.pet_name} (${app.branch_name})`,
      description: `Jadwal ${serviceLabel} untuk anabul ${app.pet_name} di ${app.organization_name} — ${app.branch_name}.`,
      location: formatLocation(app.branch_name, app.branch_address, app.branch_city),
      startsAt: new Date(app.starts_at),
      endsAt: new Date(app.ends_at),
      sequence: Math.max(0, (app.version ?? 1) - 1),
      actionUrl: `${this.mail.webBaseUrl}/org/${app.organization_slug}/appointments?branch=${encodeURIComponent(app.branch_code)}`,
      actionLabel: 'Lihat Jadwal di Pawsnora',
    };

    await this.dispatchScheduleEvent({
      ...basePayload,
      action,
      recipients,
    });

    // Jika reschedule memindahkan dokter/staf dari A ke B, kirim CANCEL ke dokter lama agar kalendernya bersih
    if (action === 'UPSERT' && removedStaffRecipients.length > 0) {
      await this.dispatchScheduleEvent({
        ...basePayload,
        action: 'CANCEL',
        recipients: removedStaffRecipients,
      });
    }
  }

  private async syncGrooming(
    organizationId: string,
    groomingBookingId: string,
    action: CalendarSyncAction,
  ): Promise<void> {
    const gb = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<GroomingCalendarContextRow>(
        FIND_GROOMING_CALENDAR_CONTEXT_SQL,
        [organizationId, groomingBookingId],
      );
      return res.rows[0] ?? null;
    });
    if (!gb) return;

    const recipients: CalendarRecipientTarget[] = [];
    if (gb.customer_email || gb.customer_portal_user_id) {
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

    await this.dispatchScheduleEvent({
      organizationId,
      entityType: 'GROOMING',
      entityId: gb.id,
      action,
      title: `Grooming (${gb.service_name}): ${gb.pet_name} — ${gb.branch_name}`,
      description: `Jadwal grooming ${gb.service_name} untuk anabul ${gb.pet_name} di ${gb.organization_name} (${gb.branch_name}).`,
      location: formatLocation(gb.branch_name, gb.branch_address, gb.branch_city),
      startsAt: new Date(gb.scheduled_starts_at),
      endsAt: new Date(gb.scheduled_ends_at),
      sequence: Math.max(0, (gb.version ?? 1) - 1),
      actionUrl: `${this.mail.webBaseUrl}/org/${gb.organization_slug}/pet-services?branch=${encodeURIComponent(gb.branch_code)}`,
      actionLabel: 'Lihat Jadwal Grooming',
      recipients,
    });
  }

  private async syncBoarding(
    organizationId: string,
    reservationId: string,
    action: CalendarSyncAction,
  ): Promise<void> {
    const br = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<BoardingCalendarContextRow>(
        FIND_BOARDING_CALENDAR_CONTEXT_SQL,
        [organizationId, reservationId],
      );
      return res.rows[0] ?? null;
    });
    if (!br) return;

    const recipients: CalendarRecipientTarget[] = [];
    if (br.customer_email || br.customer_portal_user_id) {
      recipients.push({
        userId: br.customer_portal_user_id,
        email: br.customer_email,
        name: br.customer_name,
        audience: 'CUSTOMER',
      });
    }

    await this.dispatchScheduleEvent({
      organizationId,
      entityType: 'BOARDING',
      entityId: br.id,
      action,
      title: `Pet Hotel / Boarding: ${br.pet_name} — ${br.branch_name}`,
      description: `Reservasi penitipan anabul ${br.pet_name} di ${br.organization_name} (${br.branch_name}).`,
      location: formatLocation(br.branch_name, br.branch_address, br.branch_city),
      startsAt: new Date(br.planned_check_in),
      endsAt: new Date(br.planned_check_out),
      sequence: Math.max(0, (br.version ?? 1) - 1),
      actionUrl: `${this.mail.webBaseUrl}/portal`,
      actionLabel: 'Pantau di Portal Anabul',
      recipients,
    });
  }

  private async syncVaccination(organizationId: string, vaccinationId: string): Promise<void> {
    const vr = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<VaccinationCalendarContextRow>(
        FIND_VACCINATION_CALENDAR_CONTEXT_SQL,
        [organizationId, vaccinationId],
      );
      return res.rows[0] ?? null;
    });
    if (!vr || !vr.next_due_date || !vr.is_shared_with_customer) return;

    const recipients: CalendarRecipientTarget[] = [];
    if (vr.customer_email || vr.customer_portal_user_id) {
      recipients.push({
        userId: vr.customer_portal_user_id,
        email: vr.customer_email,
        name: vr.customer_name,
        audience: 'CUSTOMER',
      });
    }

    const dueDate = new Date(`${vr.next_due_date}T00:00:00.000Z`);
    const nextDay = new Date(dueDate.getTime() + 24 * 60 * 60 * 1000);

    await this.dispatchScheduleEvent({
      organizationId,
      entityType: 'VACCINATION',
      entityId: vr.id,
      action: 'UPSERT',
      title: `Jadwal Booster Vaksin ${vr.vaccine_name}: ${vr.pet_name}`,
      description: `Pengingat jadwal vaksinasi ulang (${vr.vaccine_name}) untuk anabul ${vr.pet_name} di ${vr.organization_name} (${vr.branch_name}).`,
      location: formatLocation(vr.branch_name, vr.branch_address, vr.branch_city),
      startsAt: dueDate,
      endsAt: nextDay,
      allDay: true,
      sequence: 0,
      actionUrl: `${this.mail.webBaseUrl}/portal`,
      actionLabel: 'Buka Buku Vaksin Digital',
      recipients,
    });
  }

  private async syncSurgery(
    organizationId: string,
    surgeryId: string,
    action: CalendarSyncAction,
  ): Promise<void> {
    const ctx = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const suRes = await client.query<SurgeryCalendarContextRow>(
        FIND_SURGERY_CALENDAR_CONTEXT_SQL,
        [organizationId, surgeryId],
      );
      const su = suRes.rows[0];
      if (!su || !su.scheduled_at) return null;
      const teamRes = await client.query<StaffRecipientRow>(FIND_SURGERY_TEAM_STAFF_SQL, [
        organizationId,
        surgeryId,
      ]);
      return { su, team: teamRes.rows };
    });
    if (!ctx) return;

    const { su, team } = ctx;
    const startsAt = new Date(su.scheduled_at!);
    const endsAt = new Date(startsAt.getTime() + 90 * 60 * 1000);
    const recipients: CalendarRecipientTarget[] = [];
    if (su.customer_email || su.customer_portal_user_id) {
      recipients.push({
        userId: su.customer_portal_user_id,
        email: su.customer_email,
        name: su.customer_name,
        audience: 'CUSTOMER',
      });
    }
    for (const member of team) {
      recipients.push({
        userId: member.user_id,
        email: member.email,
        name: member.full_name,
        audience: 'STAFF',
      });
    }

    await this.dispatchScheduleEvent({
      organizationId,
      entityType: 'SURGERY',
      entityId: su.id,
      action,
      title: `Jadwal Operasi (${su.procedure_name}): ${su.pet_name} — ${su.branch_name}`,
      description: `Jadwal tindakan bedah ${su.procedure_name} untuk anabul ${su.pet_name} di ${su.organization_name} (${su.branch_name}). Pastikan mengikuti instruksi persiapan dokter.`,
      location: formatLocation(su.branch_name, su.branch_address, su.branch_city),
      startsAt,
      endsAt,
      sequence: Math.max(0, (su.version ?? 1) - 1),
      actionUrl: `${this.mail.webBaseUrl}/org/${su.organization_slug}/surgery?branch=${encodeURIComponent(su.branch_code)}`,
      actionLabel: 'Lihat Jadwal Operasi',
      recipients,
    });
  }

  /**
   * Mengirim undangan email `.ics` (Tahap 1) + menjadwalkan push real-time Google Calendar API (Tahap 2 bila aktif).
   */
  async dispatchScheduleEvent(payload: CalendarDispatchPayload): Promise<void> {
    if (payload.recipients.length === 0) return;

    const uid = `${payload.entityType.toLowerCase()}-${payload.entityId}@pawsnora.com`;
    const isCancel = payload.action === 'CANCEL';
    const method = isCancel ? 'CANCEL' : 'REQUEST';
    const googleTemplateUrl = isCancel
      ? undefined
      : buildGoogleCalendarTemplateUrl({
          title: payload.title,
          startsAt: payload.startsAt,
          endsAt: payload.endsAt,
          allDay: payload.allDay,
          details: payload.description,
          location: payload.location,
        });

    const whenLabel = payload.allDay
      ? formatWibDateOnly(payload.startsAt)
      : `${formatWibDateTime(payload.startsAt)} WIB`;

    const emailedSet = new Set<string>();
    const targetUserIds = new Set<string>();

    for (const recipient of payload.recipients) {
      if (recipient.userId) {
        targetUserIds.add(recipient.userId);
      }

      const email = recipient.email?.trim().toLowerCase();
      if (!email || !email.includes('@') || emailedSet.has(email)) continue;
      emailedSet.add(email);

      const icsContent = buildIcsInvite({
        method,
        event: {
          uid,
          summary: payload.title,
          description: payload.description,
          location: payload.location,
          startsAt: payload.startsAt,
          endsAt: payload.endsAt,
          allDay: payload.allDay,
          sequence: payload.sequence ?? 0,
          attendeeEmail: email,
          attendeeName: recipient.name ?? undefined,
          url:
            recipient.audience === 'CUSTOMER'
              ? `${this.mail.webBaseUrl}/portal`
              : (payload.actionUrl ?? `${this.mail.webBaseUrl}/select-org`),
        },
      });

      const subject = isCancel
        ? `Jadwal Dibatalkan: ${payload.title}`
        : `Undangan Kalender: ${payload.title}`;
      const heading = isCancel ? 'Jadwal Layanan Dibatalkan' : 'Jadwal Layanan Tersimpan di Kalender';
      const body = isCancel
        ? `Halo ${recipient.name || 'Pengguna'}, jadwal "${payload.title}" pada ${whenLabel} telah dibatalkan. Lampiran kalender (.ics) terlampir agar event otomatis dicoret dari kalender Anda.`
        : `Halo ${recipient.name || 'Pengguna'}, jadwal "${payload.title}" tercatat pada ${whenLabel}${payload.location ? ` di ${payload.location}` : ''}. Lampiran kalender (.ics) sudah disertakan dengan pengingat otomatis — atau klik tombol di bawah untuk langsung menambahkan ke Google Calendar.`;

      void this.mail
        .sendActionEmail({
          to: email,
          subject,
          heading,
          body,
          actionLabel:
            recipient.audience === 'CUSTOMER'
              ? 'Buka Portal Anabul'
              : (payload.actionLabel ?? 'Buka Ruang Kerja Pawsnora'),
          actionUrl:
            recipient.audience === 'CUSTOMER'
              ? `${this.mail.webBaseUrl}/portal`
              : (payload.actionUrl ?? `${this.mail.webBaseUrl}/select-org`),
          secondaryActionLabel: googleTemplateUrl ? 'Tambahkan ke Google Calendar' : undefined,
          secondaryActionUrl: googleTemplateUrl,
          footnote:
            'Lampiran pawsnora-jadwal.ics kompatibel dengan Google Calendar, Apple Calendar (iPhone), dan Outlook.',
          icalEvent: {
            method,
            content: icsContent,
            filename: 'pawsnora-jadwal.ics',
          },
        })
        .catch(() => undefined);
    }

    // Tahap 2: Bila Google Calendar API Real-Time aktif, antrekan job push untuk setiap user terhubung
    if (!this.googleOAuth.isFeatureEnabled() || targetUserIds.size === 0) {
      return;
    }

    const connectedRes = await this.prisma
      .queryGlobal<{ user_id: string }>(FIND_GOOGLE_CONNECTED_USERS_SQL, [
        Array.from(targetUserIds),
      ])
      .catch(() => ({ rows: [] as Array<{ user_id: string }> }));

    for (const row of connectedRes.rows) {
      const jobData: GoogleCalendarSyncJobPayload = {
        userId: row.user_id,
        organizationId: payload.organizationId,
        entityType: payload.entityType,
        entityId: payload.entityId,
        action: payload.action,
        title: payload.title,
        description: payload.description ?? null,
        location: payload.location ?? null,
        startsAtIso: payload.startsAt.toISOString(),
        endsAtIso: payload.endsAt.toISOString(),
        allDay: Boolean(payload.allDay),
        sequence: payload.sequence ?? 0,
      };
      try {
        await this.defaultQueue.add('calendar.google.sync', jobData, {
          jobId: `gcal-${row.user_id}-${payload.entityType}-${payload.entityId}-${Date.now()}`,
        });
      } catch (err) {
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err), userId: row.user_id },
          'Gagal mengantrekan job sinkronisasi Google Calendar',
        );
      }
    }
  }

  /**
   * Eksekutor BullMQ untuk Tahap 2: Push real-time 1-arah (POST/PATCH/DELETE) ke Google Calendar REST API.
   */
  async processGoogleCalendarSyncJob(job: GoogleCalendarSyncJobPayload): Promise<{ status: string }> {
    const authToken = await this.googleOAuth.getValidAccessToken(job.userId);
    if (!authToken) {
      return { status: 'skipped_not_connected' };
    }

    const existingRes = await this.prisma.queryGlobal<CalendarEventLinkRow>(
      FIND_CALENDAR_EVENT_LINK_SQL,
      [job.userId, job.entityType, job.entityId],
    );
    const existingLink = existingRes.rows[0];
    const calendarId = encodeURIComponent(existingLink?.google_calendar_id || authToken.calendarId);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);

    try {
      if (job.action === 'CANCEL') {
        if (!existingLink) {
          return { status: 'skipped_no_link' };
        }
        const delRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingLink.google_event_id)}`,
          {
            method: 'DELETE',
            headers: { authorization: `Bearer ${authToken.accessToken}` },
            signal: controller.signal,
          },
        );
        if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
          await this.prisma.queryGlobal(DELETE_CALENDAR_EVENT_LINK_SQL, [
            job.userId,
            job.entityType,
            job.entityId,
          ]);
          await this.prisma.queryGlobal(UPDATE_GOOGLE_SYNC_RESULT_SQL, [job.userId, null]);
          return { status: 'deleted' };
        }
        throw new Error(`Google Calendar DELETE HTTP ${delRes.status}`);
      }

      const startsAt = new Date(job.startsAtIso);
      const endsAt = new Date(job.endsAtIso);
      const bodyPayload = {
        summary: job.title,
        description: job.description ?? undefined,
        location: job.location ?? undefined,
        start: job.allDay
          ? { date: formatIcsDateOnly(startsAt).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') }
          : { dateTime: startsAt.toISOString(), timeZone: CALENDAR_TIMEZONE },
        end: job.allDay
          ? { date: formatIcsDateOnly(endsAt).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') }
          : { dateTime: endsAt.toISOString(), timeZone: CALENDAR_TIMEZONE },
        reminders: {
          useDefault: false,
          overrides: job.allDay
            ? [
                { method: 'popup', minutes: 7 * 24 * 60 },
                { method: 'popup', minutes: 24 * 60 },
              ]
            : [
                { method: 'popup', minutes: 24 * 60 },
                { method: 'popup', minutes: 60 },
              ],
        },
        extendedProperties: {
          private: {
            pawsnora_entity_type: job.entityType,
            pawsnora_entity_id: job.entityId,
          },
        },
      };

      const url = existingLink
        ? `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingLink.google_event_id)}`
        : `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;
      const method = existingLink ? 'PATCH' : 'POST';

      let apiRes = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${authToken.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      // Jika event di Google Calendar sudah dihapus manual oleh user (404/410), buat ulang dengan POST
      if (existingLink && (apiRes.status === 404 || apiRes.status === 410)) {
        apiRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${authToken.accessToken}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify(bodyPayload),
            signal: controller.signal,
          },
        );
      }

      if (!apiRes.ok) {
        throw new Error(`Google Calendar ${method} HTTP ${apiRes.status}`);
      }
      const created = (await apiRes.json()) as { id?: string };
      if (created.id) {
        await this.prisma.queryGlobal(UPSERT_CALENDAR_EVENT_LINK_SQL, [
          job.userId,
          job.organizationId,
          job.entityType,
          job.entityId,
          existingLink?.google_calendar_id || authToken.calendarId,
          created.id,
          job.sequence,
        ]);
      }
      await this.prisma.queryGlobal(UPDATE_GOOGLE_SYNC_RESULT_SQL, [job.userId, null]);
      return { status: existingLink ? 'updated' : 'created' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.prisma
        .queryGlobal(UPDATE_GOOGLE_SYNC_RESULT_SQL, [job.userId, msg.slice(0, 300)])
        .catch(() => undefined);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
