import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import {
  FEED_PORTAL_APPOINTMENTS_SQL,
  FEED_PORTAL_BOARDING_SQL,
  FEED_PORTAL_GROOMING_SQL,
  FEED_PORTAL_LINKED_CUSTOMERS_SQL,
  FEED_PORTAL_PUBLIC_BOOKINGS_SQL,
  FEED_PORTAL_SURGERIES_SQL,
  FEED_PORTAL_VACCINATIONS_SQL,
  FEED_STAFF_ACTIVE_MEMBERSHIPS_SQL,
  FEED_STAFF_APPOINTMENTS_SQL,
  FEED_STAFF_GROOMING_SQL,
  FEED_STAFF_SURGERIES_SQL,
  FIND_USER_BY_FEED_TOKEN_SQL,
  ROTATE_CALENDAR_FEED_TOKEN_SQL,
} from './calendar.queries';
import type {
  CalendarConnectionStatusView,
  CalendarFeedAppointmentRow,
  CalendarFeedBoardingRow,
  CalendarFeedGroomingRow,
  CalendarFeedLinkedCustomerRow,
  CalendarFeedMembershipRow,
  CalendarFeedPublicBookingRow,
  CalendarFeedSurgeryRow,
  CalendarFeedVaccinationRow,
  FeedUserRow,
  UserCalendarConnectionRow,
} from './calendar.types';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import {
  buildIcsFeedCalendar,
  normalizeCalendarTimeZone,
  resolveIcsUidDomain,
  type IcsEventInput,
} from './ics-builder.util';

function formatBranchLocation(
  branchName: string,
  address?: string | null,
  city?: string | null,
): string {
  return [branchName, address, city].filter((v): v is string => Boolean(v && v.trim())).join(', ');
}

/**
 * Layanan manajemen koneksi kalender pengguna & generator feed iCalendar (.ics) privat
 * untuk Pemilik Anabul (Portal) maupun Dokter Hewan / Groomer / Staf Klinik.
 */
@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly googleOAuth: GoogleCalendarOAuthService,
  ) {}

  private buildPublicApiOrigin(): string {
    const publicBase =
      this.config.get('APP_PUBLIC_URL')?.trim() ||
      this.config.get('WEB_BASE_URL').trim();
    const clean = publicBase.replace(/\/$/, '');
    try {
      const parsed = new URL(clean);
      if (
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
        parsed.port === '3000'
      ) {
        return `${parsed.protocol}//${parsed.hostname}:${this.config.get('API_PORT')}/api/v1`;
      }
    } catch {
      // gunakan nilai bersih langsung
    }
    return `${clean}/api/v1`;
  }

  private get uidDomain(): string {
    return resolveIcsUidDomain(this.config.get('WEB_BASE_URL'));
  }

  private toStatusView(row: UserCalendarConnectionRow): CalendarConnectionStatusView {
    const feedUrl = `${this.buildPublicApiOrigin()}/public/calendar/feed/${row.feed_token}.ics`;
    const webcalUrl = feedUrl.replace(/^https?:\/\//i, 'webcal://');
    const googleSubscribeUrl = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`;

    return {
      feed_url: feedUrl,
      webcal_url: webcalUrl,
      google_subscribe_url: googleSubscribeUrl,
      google_sync_feature_enabled: this.googleOAuth.isFeatureEnabled(),
      google_oauth_configured: this.googleOAuth.isOAuthConfigured(),
      google_redirect_uri: this.googleOAuth.getRedirectUri(),
      google_connected: row.google_connected,
      google_email: row.google_email,
      google_calendar_id: row.google_calendar_id,
      sync_enabled: row.sync_enabled,
      last_synced_at: row.last_synced_at ? row.last_synced_at.toISOString() : null,
      last_sync_error: row.last_sync_error,
    };
  }

  async getMyConnectionStatus(auth: AuthContext): Promise<CalendarConnectionStatusView> {
    const row = await this.googleOAuth.ensureConnectionRow(auth.userId);
    return this.toStatusView(row);
  }

  async rotateMyFeedToken(auth: AuthContext): Promise<CalendarConnectionStatusView> {
    await this.googleOAuth.ensureConnectionRow(auth.userId);
    const nextToken = crypto.randomBytes(32).toString('base64url');
    const res = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      ROTATE_CALENDAR_FEED_TOKEN_SQL,
      [auth.userId, nextToken],
    );
    return this.toStatusView(res.rows[0]!);
  }

  async updateGoogleSettings(
    auth: AuthContext,
    syncEnabled: boolean,
    googleCalendarId?: string,
  ): Promise<CalendarConnectionStatusView> {
    const row = await this.googleOAuth.updateSyncSettings(auth, syncEnabled, googleCalendarId);
    return this.toStatusView(row);
  }

  /**
   * Menghasilkan berkas iCalendar (.ics) lengkap untuk feed langganan `webcal://` milik pengguna.
   * Token rahasia 256-bit membatasi akses hanya ke jadwal milik user pemilik token.
   */
  async renderPublicIcsFeed(rawToken: string): Promise<string> {
    const cleanToken = rawToken.replace(/\.ics$/i, '').trim();
    if (!cleanToken || cleanToken.length < 16 || cleanToken.length > 128) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tautan feed kalender tidak valid.',
      });
    }

    const userRes = await this.prisma.queryGlobal<FeedUserRow>(FIND_USER_BY_FEED_TOKEN_SQL, [
      cleanToken,
    ]);
    const user = userRes.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tautan feed kalender tidak ditemukan atau telah direset.',
      });
    }

    const { events, timezone } =
      user.principal_type === 'PORTAL_CUSTOMER'
        ? await this.collectPortalFeedEvents(user)
        : await this.collectStaffFeedEvents(user);

    const calendarName =
      user.principal_type === 'PORTAL_CUSTOMER'
        ? `Pawsnora — Jadwal Anabul (${user.full_name})`
        : `Pawsnora — Jadwal Praktik (${user.full_name})`;
    const calendarDescription =
      user.principal_type === 'PORTAL_CUSTOMER'
        ? 'Jadwal janji temu klinik, grooming, pet hotel, booster vaksin, dan operasi anabul Anda.'
        : 'Jadwal pasien klinik, sesi grooming, dan tindakan operasi yang ditugaskan kepada Anda.';

    return buildIcsFeedCalendar({
      calendarName,
      calendarDescription,
      timezone,
      events,
    });
  }

  private async collectPortalFeedEvents(
    user: FeedUserRow,
  ): Promise<{ events: IcsEventInput[]; timezone: string }> {
    const events: IcsEventInput[] = [];
    const portalUrl = `${this.config.get('WEB_BASE_URL').replace(/\/$/, '')}/portal`;
    const domain = this.uidDomain;

    const { linkedCustomers, publicBookings } = await this.prisma.withPortalUserTransaction(
      {
        userId: user.user_id,
        email: user.email_verified_at ? user.email : null,
        phone: user.phone_verified_at ? user.phone : null,
      },
      async (client) => {
        const custRes = await client.query<CalendarFeedLinkedCustomerRow>(
          FEED_PORTAL_LINKED_CUSTOMERS_SQL,
        );
        const bookRes = await client.query<CalendarFeedPublicBookingRow>(
          FEED_PORTAL_PUBLIC_BOOKINGS_SQL,
        );
        return { linkedCustomers: custRes.rows, publicBookings: bookRes.rows };
      },
    );

    const timezone = normalizeCalendarTimeZone(linkedCustomers[0]?.timezone);

    for (const b of publicBookings) {
      const startsAt = new Date(b.requested_start_at);
      const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
      events.push({
        uid: `public_booking-${b.id}@${domain}`,
        summary: `Booking ${b.service_name_snapshot}: ${b.pet_name} (${b.organization_name})`,
        description: `Kode Booking: ${b.booking_code} · Status: ${b.status === 'CONFIRMED' ? 'Dikonfirmasi' : 'Menunggu Konfirmasi'}`,
        location: b.organization_name,
        startsAt,
        endsAt,
        status: b.status === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE',
        url: portalUrl,
      });
    }

    const byOrg = new Map<string, string[]>();
    for (const row of linkedCustomers) {
      const list = byOrg.get(row.organization_id) ?? [];
      list.push(row.customer_id);
      byOrg.set(row.organization_id, list);
    }

    for (const [orgId, customerIds] of byOrg.entries()) {
      const orgEvents = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const appts = await client.query<CalendarFeedAppointmentRow>(FEED_PORTAL_APPOINTMENTS_SQL, [
          orgId,
          customerIds,
        ]);
        const groomings = await client.query<CalendarFeedGroomingRow>(FEED_PORTAL_GROOMING_SQL, [
          orgId,
          customerIds,
        ]);
        const boardings = await client.query<CalendarFeedBoardingRow>(FEED_PORTAL_BOARDING_SQL, [
          orgId,
          customerIds,
        ]);
        const vaccines = await client.query<CalendarFeedVaccinationRow>(
          FEED_PORTAL_VACCINATIONS_SQL,
          [orgId, customerIds],
        );
        const surgeries = await client.query<CalendarFeedSurgeryRow>(FEED_PORTAL_SURGERIES_SQL, [
          orgId,
          customerIds,
        ]);

        const out: IcsEventInput[] = [];

        for (const a of appts.rows) {
          const svc = a.service_names || a.reason || 'Janji Temu Klinik';
          out.push({
            uid: `appointment-${a.id}@${domain}`,
            summary: `${svc}: ${a.pet_name} (${a.branch_name})`,
            description: `Kunjungan ${svc} untuk anabul ${a.pet_name} di ${a.organization_name} — ${a.branch_name}.`,
            location: formatBranchLocation(a.branch_name, a.branch_address, a.branch_city),
            startsAt: new Date(a.starts_at),
            endsAt: new Date(a.ends_at),
            sequence: Math.max(0, (a.version ?? 1) - 1),
            status: a.status === 'PENDING' ? 'TENTATIVE' : 'CONFIRMED',
            url: portalUrl,
          });
        }

        for (const g of groomings.rows) {
          out.push({
            uid: `grooming-${g.id}@${domain}`,
            summary: `Grooming (${g.service_name}): ${g.pet_name} — ${g.branch_name}`,
            description: `Jadwal grooming ${g.service_name} untuk anabul ${g.pet_name} di ${g.organization_name}.`,
            location: formatBranchLocation(g.branch_name, g.branch_address, g.branch_city),
            startsAt: new Date(g.scheduled_starts_at),
            endsAt: new Date(g.scheduled_ends_at),
            sequence: Math.max(0, (g.version ?? 1) - 1),
            status: 'CONFIRMED',
            url: portalUrl,
          });
        }

        for (const br of boardings.rows) {
          out.push({
            uid: `boarding-${br.id}@${domain}`,
            summary: `Pet Hotel / Boarding: ${br.pet_name} — ${br.branch_name}`,
            description: `Penitipan anabul ${br.pet_name} di ${br.organization_name} (${br.branch_name}).`,
            location: formatBranchLocation(br.branch_name, br.branch_address, br.branch_city),
            startsAt: new Date(br.planned_check_in),
            endsAt: new Date(br.planned_check_out),
            sequence: Math.max(0, (br.version ?? 1) - 1),
            status: 'CONFIRMED',
            url: portalUrl,
          });
        }

        for (const v of vaccines.rows) {
          const due = new Date(`${v.next_due_date}T00:00:00.000Z`);
          out.push({
            uid: `vaccination-${v.id}@${domain}`,
            summary: `Booster Vaksin ${v.vaccine_name}: ${v.pet_name}`,
            description: `Jadwal vaksinasi ulang (${v.vaccine_name}) untuk anabul ${v.pet_name} di ${v.organization_name}.`,
            location: formatBranchLocation(v.branch_name, v.branch_address, v.branch_city),
            startsAt: due,
            endsAt: new Date(due.getTime() + 24 * 60 * 60 * 1000),
            allDay: true,
            status: 'CONFIRMED',
            url: portalUrl,
          });
        }

        for (const s of surgeries.rows) {
          const start = new Date(s.scheduled_at);
          out.push({
            uid: `surgery-${s.id}@${domain}`,
            summary: `Operasi (${s.procedure_name}): ${s.pet_name} — ${s.branch_name}`,
            description: `Jadwal tindakan bedah ${s.procedure_name} untuk anabul ${s.pet_name} di ${s.organization_name}.`,
            location: formatBranchLocation(s.branch_name, s.branch_address, s.branch_city),
            startsAt: start,
            endsAt: new Date(start.getTime() + 90 * 60 * 1000),
            sequence: Math.max(0, (s.version ?? 1) - 1),
            status: s.status === 'REQUESTED' ? 'TENTATIVE' : 'CONFIRMED',
            url: portalUrl,
          });
        }

        return out;
      });
      events.push(...orgEvents);
    }

    return { events, timezone };
  }

  private async collectStaffFeedEvents(
    user: FeedUserRow,
  ): Promise<{ events: IcsEventInput[]; timezone: string }> {
    const events: IcsEventInput[] = [];
    const workspaceUrl = `${this.config.get('WEB_BASE_URL').replace(/\/$/, '')}/select-org`;
    const domain = this.uidDomain;

    const memberships = await this.prisma.withSystemAuthTransaction(user.user_id, async (client) => {
      const res = await client.query<CalendarFeedMembershipRow>(
        FEED_STAFF_ACTIVE_MEMBERSHIPS_SQL,
        [user.user_id],
      );
      return res.rows;
    });

    const timezone = normalizeCalendarTimeZone(memberships[0]?.timezone);

    for (const mem of memberships) {
      const orgEvents = await this.prisma.withTenantTransaction(
        mem.organization_id,
        async (client) => {
          const appts = await client.query<CalendarFeedAppointmentRow>(
            FEED_STAFF_APPOINTMENTS_SQL,
            [mem.organization_id, user.user_id],
          );
          const groomings = await client.query<CalendarFeedGroomingRow>(FEED_STAFF_GROOMING_SQL, [
            mem.organization_id,
            user.user_id,
          ]);
          const surgeries = await client.query<CalendarFeedSurgeryRow>(FEED_STAFF_SURGERIES_SQL, [
            mem.organization_id,
            user.user_id,
          ]);

          const out: IcsEventInput[] = [];
          for (const a of appts.rows) {
            const svc = a.service_names || a.reason || 'Janji Temu Klinik';
            out.push({
              uid: `appointment-${a.id}@${domain}`,
              summary: `[Pasien] ${svc}: ${a.pet_name} (${a.branch_name})`,
              description: `Jadwal tugas: ${svc} untuk pasien ${a.pet_name} di ${a.organization_name} — ${a.branch_name}.`,
              location: formatBranchLocation(a.branch_name, a.branch_address, a.branch_city),
              startsAt: new Date(a.starts_at),
              endsAt: new Date(a.ends_at),
              sequence: Math.max(0, (a.version ?? 1) - 1),
              status: a.status === 'PENDING' ? 'TENTATIVE' : 'CONFIRMED',
              url: workspaceUrl,
            });
          }

          for (const g of groomings.rows) {
            out.push({
              uid: `grooming-${g.id}@${domain}`,
              summary: `[Grooming] ${g.service_name}: ${g.pet_name} (${g.branch_name})`,
              description: `Penugasan grooming ${g.service_name} untuk anabul ${g.pet_name} di ${g.branch_name}.`,
              location: formatBranchLocation(g.branch_name, g.branch_address, g.branch_city),
              startsAt: new Date(g.scheduled_starts_at),
              endsAt: new Date(g.scheduled_ends_at),
              sequence: Math.max(0, (g.version ?? 1) - 1),
              status: 'CONFIRMED',
              url: workspaceUrl,
            });
          }

          for (const s of surgeries.rows) {
            const start = new Date(s.scheduled_at);
            out.push({
              uid: `surgery-${s.id}@${domain}`,
              summary: `[Operasi] ${s.procedure_name}: ${s.pet_name} (${s.branch_name})`,
              description: `Jadwal tim bedah: ${s.procedure_name} untuk pasien ${s.pet_name} di ${s.branch_name}.`,
              location: formatBranchLocation(s.branch_name, s.branch_address, s.branch_city),
              startsAt: start,
              endsAt: new Date(start.getTime() + 90 * 60 * 1000),
              sequence: Math.max(0, (s.version ?? 1) - 1),
              status: s.status === 'REQUESTED' ? 'TENTATIVE' : 'CONFIRMED',
              url: workspaceUrl,
            });
          }

          return out;
        },
      );
      events.push(...orgEvents);
    }

    return { events, timezone };
  }
}
