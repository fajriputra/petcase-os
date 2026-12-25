import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { parseSafeLimit, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  ListNotificationsQueryDto,
  NotificationPreferenceItemDto,
  SendInAppNotificationDto,
  UpdateNotificationPreferencesDto,
} from './notifications.dto';
import {
  CHECK_ACTIVE_ORG_MEMBERSHIP_SQL,
  CHECK_USER_CHANNEL_PREFERENCE_SQL,
  COUNT_UNREAD_IN_APP_NOTIFICATIONS_SQL,
  FIND_NOTIFICATION_BY_IDEMPOTENCY_KEY_SQL,
  INSERT_IN_APP_NOTIFICATION_SQL,
  INSERT_USER_NOTIFICATION_PREFERENCE_SQL,
  LIST_IN_APP_NOTIFICATIONS_BASE_SQL,
  LIST_IN_APP_NOTIFICATIONS_SQL,
  LIST_USER_NOTIFICATION_PREFERENCES_SQL,
  LOCK_USER_NOTIFICATION_PREFERENCE_SQL,
  MARK_ALL_NOTIFICATIONS_READ_SQL,
  MARK_NOTIFICATION_READ_SQL,
  UPDATE_USER_NOTIFICATION_PREFERENCE_SQL,
} from './notifications.queries';
import type {
  CreateInAppNotificationInTxQueryRow,
  CreateInAppNotificationInput,
  ListInAppNotificationsQueryRow,
  ListNotificationsResponse,
  MarkAllAsReadQueryRow,
  MarkAllReadResponse,
  NotificationDeliveryRow,
  NotificationDeliveryView,
  NotificationPreferenceRow,
  NotificationPreferenceView,
  NotificationPreferencesResponse,
} from './notifications.types';

/**
 * Layanan Notifikasi In-App & Preferensi Kanal Pengguna (Phase 1).
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private requireOrg(auth: AuthContext): string {
    if (!auth.organizationId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi wajib diisi.',
      });
    }
    return auth.organizationId;
  }

  private mapDeliveryRow(row: NotificationDeliveryRow): NotificationDeliveryView {
    return {
      id: row.id,
      organization_id: row.organization_id,
      template_id: row.template_id,
      recipient_user_id: row.recipient_user_id,
      recipient_customer_id: row.recipient_customer_id,
      channel: row.channel,
      destination: row.destination,
      subject: row.subject,
      rendered_body: row.rendered_body,
      status: row.status,
      idempotency_key: row.idempotency_key,
      provider_message_id: row.provider_message_id,
      error_detail: row.error_detail,
      sent_at: toIsoOrNull(row.sent_at),
      read_at: toIsoOrNull(row.read_at),
      is_read: row.read_at !== null,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
    };
  }

  private mapPreferenceRow(row: NotificationPreferenceRow): NotificationPreferenceView {
    return {
      id: row.id,
      organization_id: row.organization_id,
      user_id: row.user_id,
      channel: row.channel,
      category: row.category,
      is_enabled: row.is_enabled,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
    };
  }

  async listInAppNotifications(
    auth: AuthContext,
    query: ListNotificationsQueryDto = {},
  ): Promise<ListNotificationsResponse | EnvelopedPayload<ListNotificationsResponse>> {
    const orgId = this.requireOrg(auth);
    const limit = parseSafeLimit(query.limit, 50, 100);
    const unreadOnly = query.unread_only === 'true' || query.unread_only === '1';
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 50,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (pag.requested) {
        const [{ rows, meta }, countRes] = await Promise.all([
          queryPaginatedRows<NotificationDeliveryRow>(
            client,
            LIST_IN_APP_NOTIFICATIONS_BASE_SQL,
            [orgId, auth.userId, unreadOnly],
            query.page,
            query.page_size,
            { defaultPageSize: 10, maxPageSize: 50 },
          ),
          client.query<ListInAppNotificationsQueryRow>(COUNT_UNREAD_IN_APP_NOTIFICATIONS_SQL, [
            orgId,
            auth.userId,
          ]),
        ]);
        return wrapOptionalPagination(
          {
            items: rows.map((r) => this.mapDeliveryRow(r)),
            unread_count: Number(countRes.rows[0]?.count ?? 0),
          },
          meta,
        );
      }

      const [listRes, countRes] = await Promise.all([
        client.query<NotificationDeliveryRow>(LIST_IN_APP_NOTIFICATIONS_SQL, [
          orgId,
          auth.userId,
          unreadOnly,
          limit,
        ]),
        client.query<ListInAppNotificationsQueryRow>(COUNT_UNREAD_IN_APP_NOTIFICATIONS_SQL, [
          orgId,
          auth.userId,
        ]),
      ]);

      return {
        items: listRes.rows.map((r) => this.mapDeliveryRow(r)),
        unread_count: Number(countRes.rows[0]?.count ?? 0),
      };
    });
  }

  async markAsRead(
    auth: AuthContext,
    notificationId: string,
    correlationId?: string,
  ): Promise<NotificationDeliveryView> {
    const orgId = this.requireOrg(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<NotificationDeliveryRow>(MARK_NOTIFICATION_READ_SQL, [
        notificationId,
        orgId,
        auth.userId,
      ]);
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Notifikasi tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'NOTIFICATION_MARKED_READ',
        resourceType: 'NotificationDelivery',
        resourceId: row.id,
        correlationId,
      });

      return this.mapDeliveryRow(row);
    });
  }

  async markAllAsRead(auth: AuthContext, correlationId?: string): Promise<MarkAllReadResponse> {
    const orgId = this.requireOrg(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<MarkAllAsReadQueryRow>(MARK_ALL_NOTIFICATIONS_READ_SQL, [
        orgId,
        auth.userId,
      ]);
      const updatedCount = res.rowCount ?? res.rows.length;

      if (updatedCount > 0) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'NOTIFICATIONS_MARKED_ALL_READ',
          resourceType: 'NotificationDelivery',
          resourceId: auth.userId,
          correlationId,
          metadata: { updated_count: updatedCount },
        });
      }

      return {
        updated_count: updatedCount,
        read_at: new Date().toISOString(),
      };
    });
  }

  async sendInAppNotification(
    auth: AuthContext,
    dto: SendInAppNotificationDto,
    correlationId?: string,
  ): Promise<NotificationDeliveryView> {
    const orgId = this.requireOrg(auth);
    const targetUserId = dto.recipient_user_id ?? auth.userId;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (targetUserId !== auth.userId) {
        const memberCheck = await client.query<MarkAllAsReadQueryRow>(
          CHECK_ACTIVE_ORG_MEMBERSHIP_SQL,
          [orgId, targetUserId],
        );
        if (!memberCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pengguna penerima tidak ditemukan di organisasi aktif.',
          });
        }
      }

      return this.createInAppNotificationInTx(client, {
        organizationId: orgId,
        recipientUserId: targetUserId,
        subject: dto.subject,
        body: dto.body,
        category: dto.category,
        idempotencyKey: dto.idempotency_key,
        actorUserId: auth.userId,
        correlationId,
      });
    });
  }

  /**
   * Helper internal transaksional untuk membuat notifikasi IN_APP dari layanan domain lain.
   */
  async createInAppNotificationInTx(
    client: PoolClient,
    input: CreateInAppNotificationInput,
  ): Promise<NotificationDeliveryView> {
    const trimmedKey = input.idempotencyKey?.trim() || null;
    if (trimmedKey) {
      const existing = await client.query<NotificationDeliveryRow>(
        FIND_NOTIFICATION_BY_IDEMPOTENCY_KEY_SQL,
        [input.organizationId, trimmedKey],
      );
      if (existing.rows[0]) {
        return this.mapDeliveryRow(existing.rows[0]);
      }
    }

    let status: 'DELIVERED' | 'SUPPRESSED' = 'DELIVERED';
    const normalizedCategory = input.category?.trim().toUpperCase();
    if (normalizedCategory) {
      const prefRes = await client.query<CreateInAppNotificationInTxQueryRow>(
        CHECK_USER_CHANNEL_PREFERENCE_SQL,
        [input.organizationId, input.recipientUserId, 'IN_APP', normalizedCategory],
      );
      if (prefRes.rows[0] && prefRes.rows[0].is_enabled === false) {
        status = 'SUPPRESSED';
      }
    }

    const ins = await client.query<NotificationDeliveryRow>(INSERT_IN_APP_NOTIFICATION_SQL, [
      input.organizationId,
      input.templateId ?? null,
      input.recipientUserId,
      `in_app:${input.recipientUserId}`,
      input.subject.trim(),
      input.body.trim(),
      status,
      trimmedKey,
    ]);
    const row = ins.rows[0];
    if (!row) {
      throw new Error('Gagal menyimpan notifikasi in-app.');
    }

    await this.audit.recordInTx(client, {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId ?? input.recipientUserId,
      action: 'NOTIFICATION_IN_APP_CREATED',
      resourceType: 'NotificationDelivery',
      resourceId: row.id,
      correlationId: input.correlationId,
      metadata: {
        recipient_user_id: input.recipientUserId,
        category: normalizedCategory ?? 'GENERAL',
        status,
      },
    });

    return this.mapDeliveryRow(row);
  }

  async listPreferences(auth: AuthContext): Promise<NotificationPreferencesResponse> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<NotificationPreferenceRow>(
        LIST_USER_NOTIFICATION_PREFERENCES_SQL,
        [orgId, auth.userId],
      );
      return {
        items: res.rows.map((r) => this.mapPreferenceRow(r)),
      };
    });
  }

  async updatePreferences(
    auth: AuthContext,
    dto: UpdateNotificationPreferencesDto,
    correlationId?: string,
  ): Promise<NotificationPreferencesResponse> {
    const orgId = this.requireOrg(auth);

    const updates: NotificationPreferenceItemDto[] = [];
    if (dto.preferences && dto.preferences.length > 0) {
      updates.push(...dto.preferences);
    } else if (dto.channel && dto.category && typeof dto.is_enabled === 'boolean') {
      updates.push({
        channel: dto.channel,
        category: dto.category,
        is_enabled: dto.is_enabled,
      });
    }

    if (updates.length === 0) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Minimal satu preferensi notifikasi (channel, category, is_enabled) wajib diisi.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      for (const item of updates) {
        const normalizedCategory = item.category.trim().toUpperCase();
        const existing = await client.query<MarkAllAsReadQueryRow>(
          LOCK_USER_NOTIFICATION_PREFERENCE_SQL,
          [orgId, auth.userId, item.channel, normalizedCategory],
        );

        if (existing.rows[0]) {
          await client.query(UPDATE_USER_NOTIFICATION_PREFERENCE_SQL, [
            existing.rows[0].id,
            item.is_enabled,
            orgId,
          ]);
        } else {
          await client.query(INSERT_USER_NOTIFICATION_PREFERENCE_SQL, [
            orgId,
            auth.userId,
            item.channel,
            normalizedCategory,
            item.is_enabled,
          ]);
        }
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'NOTIFICATION_PREFERENCES_UPDATED',
        resourceType: 'NotificationPreference',
        resourceId: auth.userId,
        correlationId,
        metadata: { updated_count: updates.length },
      });

      const res = await client.query<NotificationPreferenceRow>(
        LIST_USER_NOTIFICATION_PREFERENCES_SQL,
        [orgId, auth.userId],
      );
      return {
        items: res.rows.map((r) => this.mapPreferenceRow(r)),
      };
    });
  }
}
