import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { detectMimeFromMagicBytes } from '../files/files.constants';
import { stripImageMetadata } from '../files/image-sanitizer.util';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import type { TransactionalEmailParams } from '../notifications/auto-notification.types';
import { RealtimeService } from '../realtime/realtime.service';
import type {
  CreatePortalChatThreadDto,
  SendPortalChatMessageDto,
  SendStaffChatMessageDto,
  UpdateChatThreadStatusDto,
  UploadChatPhotoDto,
} from './chat.dto';
import {
  CHAT_FIND_PORTAL_CUSTOMER_IN_ORG_SQL,
  CHAT_GET_PORTAL_THREAD_BY_ID_SQL,
  CHAT_GET_STAFF_THREAD_BY_ID_SQL,
  CHAT_INSERT_MESSAGE_SQL,
  CHAT_INSERT_THREAD_SQL,
  CHAT_LIST_MESSAGES_BY_THREAD_DESC_SQL,
  CHAT_LIST_MESSAGES_BY_THREAD_SQL,
  CHAT_LIST_PORTAL_THREADS_SQL,
  CHAT_LIST_STAFF_THREADS_SQL,
  CHAT_MARK_CUSTOMER_MESSAGES_READ_BY_STAFF_SQL,
  CHAT_MARK_STAFF_MESSAGES_READ_BY_PORTAL_SQL,
  CHAT_RESOLVE_PUBLIC_BRANCH_SQL,
  CHAT_SELECT_BRANCHES_BY_IDS_SQL,
  CHAT_SELECT_USER_CONTACT_SQL,
  CHAT_TOUCH_THREAD_ON_CUSTOMER_MESSAGE_SQL,
  CHAT_TOUCH_THREAD_ON_STAFF_MESSAGE_SQL,
  CHAT_UPDATE_THREAD_STATUS_SQL,
  CHAT_VERIFY_PORTAL_PET_OWNERSHIP_SQL,
} from './chat.queries';
import type {
  ChatMessageView,
  ChatSenderRole,
  ChatThreadDetailView,
  ChatThreadStatus,
  ChatThreadType,
  ChatThreadView,
  CreatePortalThreadQueryRow,
  CreatePortalThreadQueryRow2,
  LoadBranchLookupQueryRow,
  LoadUserContactQueryRow,
  UpdateStaffThreadStatusQueryRow,
} from './chat.types';

@Injectable()
export class ChatService {
  private static readonly CHAT_MEDIA_TTL_SECONDS = 24 * 60 * 60;
  private static readonly CHAT_MEDIA_URL_REGEX = /^\/api\/v1\/chat\/media\/([A-Za-z0-9._-]+)$/;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
    private readonly autoNotify: AutoNotificationService,
  ) {}

  async listPortalThreads(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<ChatThreadView[] | EnvelopedPayload<ChatThreadView[]>> {
    const user = await this.loadUserContact(auth.userId);
    const { rows, meta } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) =>
        queryPaginatedRows<Record<string, unknown>>(
          client,
          CHAT_LIST_PORTAL_THREADS_SQL,
          [user.id],
          pagination?.page,
          pagination?.page_size,
          { defaultPageSize: 10, maxPageSize: 50, legacyLimit: 100 },
        ),
    );

    const branchMap = await this.loadBranchLookup(rows);
    const items = rows.map((row) => {
      const branch = branchMap.get(String(row.branch_id));
      return this.mapThreadRow({
        ...row,
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
      });
    });
    return wrapOptionalPagination(items, meta);
  }

  async createPortalThread(
    auth: AuthContext,
    dto: CreatePortalChatThreadDto,
  ): Promise<ChatThreadDetailView> {
    const user = await this.loadUserContact(auth.userId);
    const target = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<CreatePortalThreadQueryRow>(CHAT_RESOLVE_PUBLIC_BRANCH_SQL, [
        dto.org_slug.trim(),
        dto.branch_code.trim(),
      ]);
      return res.rows[0] ?? null;
    });

    if (!target) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang tujuan chat tidak ditemukan di direktori publik.',
      });
    }

    const threadType: ChatThreadType = dto.thread_type ?? 'GENERAL';
    const linkedCustomers = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) => {
        const custRes = await client.query<CreatePortalThreadQueryRow2>(
          CHAT_FIND_PORTAL_CUSTOMER_IN_ORG_SQL,
          [target.organization_id],
        );
        return custRes.rows;
      },
    );
    const customer = linkedCustomers[0] ?? null;

    if (dto.pet_id) {
      const customerIds = linkedCustomers.map((c) => c.id);
      if (customerIds.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data hewan tidak ditemukan atau bukan milik akun Anda di cabang ini.',
        });
      }
      const isOwned = await this.prisma.withTenantTransaction(
        target.organization_id,
        async (client) => {
          const petRes = await client.query<{ id: string }>(CHAT_VERIFY_PORTAL_PET_OWNERSHIP_SQL, [
            target.organization_id,
            dto.pet_id,
            customerIds,
          ]);
          return petRes.rows.length > 0;
        },
      );
      if (!isOwned) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data hewan tidak ditemukan atau bukan milik akun Anda di cabang ini.',
        });
      }
    }

    const { threadRow, messageRow } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) => {
        const insertedThread = await client.query<Record<string, unknown>>(CHAT_INSERT_THREAD_SQL, [
          target.organization_id,
          target.branch_id,
          user.id,
          customer?.id ?? null,
          dto.pet_id ?? null,
          threadType,
          dto.subject.trim(),
        ]);
        const tRow = insertedThread.rows[0];
        if (!tRow) {
          throw new Error('Gagal membuat percakapan baru.');
        }

        const insertedMessage = await client.query<Record<string, unknown>>(
          CHAT_INSERT_MESSAGE_SQL,
          [
            target.organization_id,
            String(tRow.id),
            user.id,
            'CUSTOMER',
            user.full_name,
            dto.initial_message.trim(),
            null,
          ],
        );
        const mRow = insertedMessage.rows[0];
        if (!mRow) {
          throw new Error('Gagal menyimpan pesan awal.');
        }

        return {
          threadRow: {
            ...tRow,
            organization_name: target.org_name,
            organization_slug: target.org_slug,
            branch_code: target.branch_code,
            branch_name: target.branch_name,
            portal_user_name: user.full_name,
            customer_name: customer?.full_name ?? null,
            last_message_preview: dto.initial_message.trim(),
            unread_count: 0,
          },
          messageRow: mRow,
        };
      },
    );

    const createdThread = this.mapThreadRow(threadRow);
    await this.notifyBranchIncomingChat(
      target.organization_id,
      target.branch_id,
      createdThread.id,
      user.full_name,
      true,
    );

    this.realtime.publishBranchEvent({
      organizationId: target.organization_id,
      branchId: target.branch_id,
      eventType: 'chat.message.received',
      title: 'Pesan Chat Baru dari Pemilik Hewan',
      message: `${user.full_name}: ${dto.subject.trim()}`,
      invalidateKeys: ['chat-threads', 'chat-messages'],
    });

    return {
      thread: createdThread,
      messages: [this.mapMessageRow(messageRow)],
    };
  }

  async getPortalThreadMessages(
    auth: AuthContext,
    threadId: string,
    pagination?: { page?: string; page_size?: string },
  ): Promise<ChatThreadDetailView | EnvelopedPayload<ChatThreadDetailView>> {
    const user = await this.loadUserContact(auth.userId);
    const pag = parsePaginationQuery(pagination?.page, pagination?.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });
    const { threadRow, messageRows, meta } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) => {
        const threadRes = await client.query<Record<string, unknown>>(
          CHAT_GET_PORTAL_THREAD_BY_ID_SQL,
          [threadId, user.id],
        );
        const tRow = threadRes.rows[0];
        if (!tRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Percakapan tidak ditemukan.',
          });
        }

        await client.query(CHAT_MARK_STAFF_MESSAGES_READ_BY_PORTAL_SQL, [threadId]);
        if (pag.requested) {
          const paged = await queryPaginatedRows<Record<string, unknown>>(
            client,
            CHAT_LIST_MESSAGES_BY_THREAD_DESC_SQL,
            [threadId],
            pagination?.page,
            pagination?.page_size,
            { defaultPageSize: 20, maxPageSize: 100 },
          );
          return {
            threadRow: tRow,
            messageRows: [...paged.rows].reverse(),
            meta: paged.meta,
          };
        }
        const msgRes = await client.query<Record<string, unknown>>(
          CHAT_LIST_MESSAGES_BY_THREAD_SQL,
          [threadId],
        );
        return { threadRow: tRow, messageRows: msgRes.rows, meta: null };
      },
    );

    const branchMap = await this.loadBranchLookup([threadRow]);
    const branch = branchMap.get(String(threadRow.branch_id));
    const lastMsg = messageRows[messageRows.length - 1];

    const detail: ChatThreadDetailView = {
      thread: this.mapThreadRow({
        ...threadRow,
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
        last_message_preview: lastMsg?.body ? String(lastMsg.body) : null,
        unread_count: 0,
      }),
      messages: messageRows.map((m) => this.mapMessageRow(m)),
    };
    return wrapOptionalPagination(detail, meta);
  }

  async sendPortalMessage(
    auth: AuthContext,
    threadId: string,
    dto: SendPortalChatMessageDto,
  ): Promise<ChatMessageView> {
    const user = await this.loadUserContact(auth.userId);
    const { messageView, organizationId, branchId } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) => {
        const threadRes = await client.query<Record<string, unknown>>(
          CHAT_GET_PORTAL_THREAD_BY_ID_SQL,
          [threadId, user.id],
        );
        const thread = threadRes.rows[0];
        if (!thread) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Percakapan tidak ditemukan.',
          });
        }
        if (String(thread.status) === 'ARCHIVED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Percakapan yang sudah diarsipkan tidak dapat menerima pesan baru.',
          });
        }

        const threadOrgId = String(thread.organization_id);
        const validatedAttachmentUrl = this.validateThreadAttachmentUrl(
          dto.attachment_url,
          threadOrgId,
          threadId,
        );

        const msgRes = await client.query<Record<string, unknown>>(CHAT_INSERT_MESSAGE_SQL, [
          threadOrgId,
          threadId,
          user.id,
          'CUSTOMER',
          user.full_name,
          dto.body.trim(),
          validatedAttachmentUrl,
        ]);
        await client.query(CHAT_TOUCH_THREAD_ON_CUSTOMER_MESSAGE_SQL, [threadId]);

        const row = msgRes.rows[0];
        if (!row) {
          throw new Error('Gagal mengirim pesan.');
        }
        return {
          messageView: this.mapMessageRow(row),
          organizationId: String(thread.organization_id),
          branchId: String(thread.branch_id),
        };
      },
    );

    // Notifikasi cabang via In-App, WA & Email (dibatasi 1x/30 menit per thread, tanpa memuat isi klinis/PII mentah)
    await this.notifyBranchIncomingChat(organizationId, branchId, threadId, user.full_name, false);

    this.realtime.publishBranchEvent({
      organizationId,
      branchId,
      eventType: 'chat.message.received',
      title: 'Pesan Chat Baru',
      message: `${user.full_name} mengirim pesan baru.`,
      invalidateKeys: ['chat-threads', 'chat-messages'],
    });
    return messageView;
  }

  private async notifyBranchIncomingChat(
    organizationId: string,
    branchId: string,
    threadId: string,
    senderName: string,
    isNewThread: boolean,
  ): Promise<void> {
    const chatWindowBucket = Math.floor(Date.now() / 1_800_000);
    await this.prisma
      .withTenantTransaction(organizationId, async (client) => {
        const target = await this.autoNotify.findBranchNotifyTargetInTx(
          client,
          organizationId,
          branchId,
        );
        if (!target) return null;
        const label = isNewThread ? 'Percakapan chat baru' : 'Pesan chat baru';
        const msg = `${label} dari ${senderName} di ${target.branch_name}. Buka menu Chat & Konsultasi di Dashboard Bisnis untuk membaca dan membalas.`;
        let insertedInApp = false;
        if (target.admin_user_id) {
          insertedInApp = await this.autoNotify.enqueueInAppInTx(client, {
            organizationId,
            recipientUserId: target.admin_user_id,
            subject: `${label} — ${senderName}`,
            body: msg,
            idempotencyKey: `auto:chat-in-inapp:${threadId}:${chatWindowBucket}`,
          });
        }
        const insertedWa = await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId,
          recipientUserId: target.admin_user_id,
          recipientPhone: target.admin_phone ?? target.branch_phone,
          subject: `${label} — ${senderName}`,
          body: msg,
          idempotencyKey: `auto:chat-in-wa:${threadId}:${chatWindowBucket}`,
        });
        return (insertedInApp || insertedWa) && target.admin_email
          ? {
              to: target.admin_email,
              subject: `${label} dari ${senderName} — ${target.branch_name}`,
              heading: `${label} dari pemilik anabul (${senderName})`,
              body: `Ada pesan baru dari ${senderName} di ${target.branch_name}. Demi menjaga privasi konsultasi, silakan buka Dashboard ${target.organization_name} untuk membaca dan membalas.`,
              brandName: target.organization_name,
              brandSubtitle: target.branch_name,
              badge: {
                text: isNewThread ? 'CHAT BARU MASUK' : 'PESAN PELANGGAN BARU',
                tone: 'info' as const,
              },
              details: [
                { label: 'Pengirim', value: senderName, emphasize: true },
                { label: 'Cabang Tujuan', value: target.branch_name },
                { label: 'Aktivitas', value: label },
                { label: 'Kanal', value: 'Chat & Konsultasi Portal Anabul' },
              ],
              noticeBox: {
                tone: 'info' as const,
                title: 'Privasi Konsultasi Terjaga',
                text: 'Isi pesan tidak ditampilkan dalam email demi melindungi privasi percakapan dan data klinis pelanggan. Buka Dashboard Bisnis untuk membalas.',
              },
              actionLabel: 'Buka Chat & Konsultasi',
              actionUrl: `${this.autoNotify.webBaseUrl}/org/${target.organization_slug}/chat`,
            }
          : null;
      })
      .then((emailJob) => {
        if (emailJob) this.autoNotify.sendBusinessEmailBestEffort(emailJob);
      })
      .catch(() => undefined);
  }

  async listStaffThreads(
    auth: AuthContext,
    filters: { status?: string; thread_type?: string; page?: string; page_size?: string },
  ): Promise<ChatThreadView[] | EnvelopedPayload<ChatThreadView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        CHAT_LIST_STAFF_THREADS_SQL,
        [orgId, branchId, filters.status?.trim() || null, filters.thread_type?.trim() || null],
        filters.page,
        filters.page_size,
        { defaultPageSize: 10, maxPageSize: 50, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapThreadRow(r)),
        meta,
      );
    });
  }

  async getStaffThreadMessages(
    auth: AuthContext,
    threadId: string,
    pagination?: { page?: string; page_size?: string },
  ): Promise<ChatThreadDetailView | EnvelopedPayload<ChatThreadDetailView>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const pag = parsePaginationQuery(pagination?.page, pagination?.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const threadRes = await client.query<Record<string, unknown>>(
        CHAT_GET_STAFF_THREAD_BY_ID_SQL,
        [orgId, branchId, threadId],
      );
      const threadRow = threadRes.rows[0];
      if (!threadRow) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Percakapan tidak ditemukan pada cabang ini.',
        });
      }

      let messageRows: Record<string, unknown>[];
      let meta: Awaited<ReturnType<typeof queryPaginatedRows>>['meta'] = null;
      if (pag.requested) {
        const paged = await queryPaginatedRows<Record<string, unknown>>(
          client,
          CHAT_LIST_MESSAGES_BY_THREAD_DESC_SQL,
          [threadId],
          pagination?.page,
          pagination?.page_size,
          { defaultPageSize: 20, maxPageSize: 100 },
        );
        messageRows = [...paged.rows].reverse();
        meta = paged.meta;
      } else {
        const msgRes = await client.query<Record<string, unknown>>(
          CHAT_LIST_MESSAGES_BY_THREAD_SQL,
          [threadId],
        );
        messageRows = msgRes.rows;
      }
      const lastMsg = messageRows[messageRows.length - 1];
      const unreadCount = messageRows.filter(
        (m) => String(m.sender_role) === 'CUSTOMER' && m.read_at == null,
      ).length;

      const detail: ChatThreadDetailView = {
        thread: this.mapThreadRow({
          ...threadRow,
          last_message_preview: lastMsg?.body ? String(lastMsg.body) : null,
          unread_count: unreadCount,
        }),
        messages: messageRows.map((m) => this.mapMessageRow(m)),
      };
      return wrapOptionalPagination(detail, meta);
    });
  }

  async sendStaffMessage(
    auth: AuthContext,
    threadId: string,
    dto: SendStaffChatMessageDto,
    correlationId?: string,
  ): Promise<ChatMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const canActAsVet =
      auth.effectivePermissions.includes('clinical.encounter.draft') ||
      auth.effectivePermissions.includes('clinical.encounter.finalize');
    const senderRole: ChatSenderRole =
      dto.sender_role === 'STAFF'
        ? 'STAFF'
        : dto.sender_role === 'VETERINARIAN'
          ? canActAsVet
            ? 'VETERINARIAN'
            : 'STAFF'
          : canActAsVet
            ? 'VETERINARIAN'
            : 'STAFF';

    const { messageView, portalUserId, customerReplyEmail } =
      await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const threadRes = await client.query<Record<string, unknown>>(
          CHAT_GET_STAFF_THREAD_BY_ID_SQL,
          [orgId, branchId, threadId],
        );
        const threadRow = threadRes.rows[0];
        if (!threadRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Percakapan tidak ditemukan pada cabang ini.',
          });
        }
        if (String(threadRow.status) === 'ARCHIVED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Percakapan yang sudah diarsipkan tidak dapat menerima pesan baru.',
          });
        }

        const validatedAttachmentUrl = this.validateThreadAttachmentUrl(
          dto.attachment_url,
          orgId,
          threadId,
        );

        const msgRes = await client.query<Record<string, unknown>>(CHAT_INSERT_MESSAGE_SQL, [
          orgId,
          threadId,
          auth.userId,
          senderRole,
          auth.fullName,
          dto.body.trim(),
          validatedAttachmentUrl,
        ]);
        await client.query(CHAT_TOUCH_THREAD_ON_STAFF_MESSAGE_SQL, [orgId, threadId]);
        await client.query(CHAT_MARK_CUSTOMER_MESSAGES_READ_BY_STAFF_SQL, [orgId, threadId]);

        const row = msgRes.rows[0];
        if (!row) {
          throw new Error('Gagal mengirim balasan chat.');
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'CHAT_MESSAGE_SENT',
          resourceType: 'ChatThread',
          resourceId: threadId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { sender_role: senderRole, message_id: String(row.id) },
        });

        const replyBucket = Math.floor(Date.now() / 1_800_000);
        const customerId = threadRow.customer_id ? String(threadRow.customer_id) : null;
        const targetPortalUserId = threadRow.portal_user_id
          ? String(threadRow.portal_user_id)
          : null;
        let customerReplyEmail: TransactionalEmailParams | null = null;

        let recipientName = 'Pemilik Anabul';
        let recipientPhone: string | null = null;
        let recipientEmail: string | null = null;
        const orgLabel = threadRow.organization_name ? String(threadRow.organization_name) : null;
        let branchLabel = threadRow.branch_name
          ? String(threadRow.branch_name)
          : (orgLabel ?? 'cabang kami');

        if (customerId) {
          const contact = await this.autoNotify.findCustomerContactInTx(client, {
            organizationId: orgId,
            customerId,
            branchId,
          });
          if (contact) {
            recipientName = contact.customer_name ?? recipientName;
            recipientPhone = contact.customer_phone;
            recipientEmail = contact.customer_email;
            branchLabel = contact.branch_name ?? branchLabel;
          }
        }
        if ((!recipientPhone || !recipientEmail) && targetPortalUserId) {
          const portalUserRes = await client.query<{
            full_name: string;
            email: string;
            phone: string | null;
          }>(`SELECT full_name, email, phone FROM users WHERE id = $1 LIMIT 1`, [
            targetPortalUserId,
          ]);
          const pu = portalUserRes.rows[0];
          if (pu) {
            recipientName = recipientName === 'Pemilik Anabul' ? pu.full_name : recipientName;
            recipientPhone = recipientPhone ?? pu.phone;
            recipientEmail = recipientEmail ?? pu.email;
          }
        }

        const resolvedBrand = orgLabel ?? branchLabel;
        if (recipientPhone || recipientEmail) {
          // Pesan aman tanpa isi teks mentah (melindungi privasi chat telemedicine & PII)
          const msg = `Halo ${recipientName}, ${auth.fullName} dari ${branchLabel} telah membalas percakapan Anda. Buka Portal Anabul untuk membaca dan melanjutkan percakapan.`;
          const waInserted = recipientPhone
            ? await this.autoNotify.enqueueWhatsappInTx(client, {
                organizationId: orgId,
                recipientCustomerId: customerId,
                recipientUserId: targetPortalUserId,
                recipientPhone,
                subject: `Balasan Chat dari ${branchLabel}`,
                body: msg,
                idempotencyKey: `auto:chat-reply-wa:${threadId}:${replyBucket}`,
              })
            : false;

          // Throttle email secara atomik via In-App delivery marker (1x/30 menit meski tanpa nomor HP)
          let emailAllowed = waInserted;
          if (!waInserted && recipientEmail && targetPortalUserId) {
            emailAllowed = await this.autoNotify.enqueueInAppInTx(client, {
              organizationId: orgId,
              recipientUserId: targetPortalUserId,
              subject: `Balasan Chat dari ${branchLabel}`,
              body: msg,
              idempotencyKey: `auto:chat-reply-email-gate:${threadId}:${replyBucket}`,
            });
          }
          if (recipientEmail && emailAllowed) {
            const subjectSuffix =
              orgLabel && orgLabel !== branchLabel ? ` — ${orgLabel}` : '';
            customerReplyEmail = {
              to: recipientEmail,
              subject: `Balasan Pesan dari ${branchLabel}${subjectSuffix}`,
              heading: `${auth.fullName} membalas pesan Anda`,
              body: msg,
              brandName: resolvedBrand,
              brandSubtitle: branchLabel,
              badge: { text: 'BALASAN CHAT', tone: 'forest' },
              details: [
                { label: 'Dibalas Oleh', value: auth.fullName, emphasize: true },
                { label: 'Cabang', value: branchLabel },
                { label: 'Penerima', value: recipientName },
                { label: 'Kanal', value: 'Chat & Konsultasi Portal Anabul' },
              ],
              noticeBox: {
                tone: 'info',
                title: 'Privasi Percakapan',
                text: 'Demi menjaga kerahasiaan konsultasi kesehatan anabul Anda, isi pesan hanya dapat dibaca setelah masuk ke Portal Anabul.',
              },
              actionLabel: 'Baca & Balas di Portal Anabul',
            };
          }
        }

        return {
          messageView: this.mapMessageRow(row),
          portalUserId: targetPortalUserId,
          customerReplyEmail,
        };
      },
    );

    if (customerReplyEmail) {
      this.autoNotify.sendCustomerEmailBestEffort(customerReplyEmail);
    }
    if (portalUserId) {
      this.realtime.publishPortalEvent({
        userId: portalUserId,
        eventType: 'chat.reply.received',
        title: 'Balasan Baru dari Cabang',
        message: `${auth.fullName}: ${dto.body.trim().slice(0, 80)}`,
        invalidateKeys: ['portal-chat-threads', 'portal-chat-messages', 'portal-dashboard'],
      });
    }
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'chat.message.received',
      invalidateKeys: ['chat-threads', 'chat-messages'],
    });
    return messageView;
  }

  async markStaffThreadRead(
    auth: AuthContext,
    threadId: string,
  ): Promise<{ thread_id: string; marked_read_count: number }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const threadRes = await client.query<Record<string, unknown>>(
        CHAT_GET_STAFF_THREAD_BY_ID_SQL,
        [orgId, branchId, threadId],
      );
      if (!threadRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Percakapan tidak ditemukan pada cabang ini.',
        });
      }

      const upd = await client.query(CHAT_MARK_CUSTOMER_MESSAGES_READ_BY_STAFF_SQL, [
        orgId,
        threadId,
      ]);
      return {
        thread_id: threadId,
        marked_read_count: upd.rowCount ?? 0,
      };
    });
  }

  async updateStaffThreadStatus(
    auth: AuthContext,
    threadId: string,
    dto: UpdateChatThreadStatusDto,
    correlationId?: string,
  ): Promise<ChatThreadView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<UpdateStaffThreadStatusQueryRow>(
        CHAT_UPDATE_THREAD_STATUS_SQL,
        [orgId, branchId, threadId, dto.status],
      );
      if (!upd.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Percakapan tidak ditemukan pada cabang ini.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'CHAT_THREAD_STATUS_UPDATED',
        resourceType: 'ChatThread',
        resourceId: threadId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { status: dto.status },
      });

      const refreshed = await client.query<Record<string, unknown>>(
        CHAT_GET_STAFF_THREAD_BY_ID_SQL,
        [orgId, branchId, threadId],
      );
      return this.mapThreadRow(refreshed.rows[0] as Record<string, unknown>);
    });
  }

  async uploadPortalPhoto(
    auth: AuthContext,
    threadId: string,
    dto: UploadChatPhotoDto,
  ): Promise<{ attachment_url: string; mime_type: string; size_bytes: number }> {
    const user = await this.loadUserContact(auth.userId);
    const orgId = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(user),
      async (client) => {
        const res = await client.query<Record<string, unknown>>(CHAT_GET_PORTAL_THREAD_BY_ID_SQL, [
          threadId,
          user.id,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Percakapan tidak ditemukan.',
          });
        }
        return String(row.organization_id);
      },
    );
    return this.storeSanitizedChatPhoto(orgId, threadId, dto.data_url);
  }

  async uploadStaffPhoto(
    auth: AuthContext,
    threadId: string,
    dto: UploadChatPhotoDto,
  ): Promise<{ attachment_url: string; mime_type: string; size_bytes: number }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(CHAT_GET_STAFF_THREAD_BY_ID_SQL, [
        orgId,
        branchId,
        threadId,
      ]);
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Percakapan tidak ditemukan di cabang ini.',
        });
      }
    });
    return this.storeSanitizedChatPhoto(orgId, threadId, dto.data_url);
  }

  async readSignedChatMedia(token: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const parsed = this.verifyChatMediaToken(token);
    const buffer = await this.storage.readFullObjectBytes(parsed.k);
    if (!buffer) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Lampiran foto tidak ditemukan di penyimpanan.',
      });
    }
    return { buffer, mimeType: parsed.m };
  }

  private signChatMediaToken(
    objectKey: string,
    mimeType: string,
    ttlSeconds = ChatService.CHAT_MEDIA_TTL_SECONDS,
  ): string {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payloadB64 = Buffer.from(
      JSON.stringify({ k: objectKey, m: mimeType, exp }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(payloadB64)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  private verifyChatMediaToken(
    token: string,
    options: { ignoreExpiry?: boolean } = {},
  ): { k: string; m: string; exp?: number } {
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Lampiran foto tidak valid.',
      });
    }
    const [payloadB64, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(payloadB64)
      .digest('base64url');
    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Tanda tangan media tidak valid.',
      });
    }
    let parsed: { k?: unknown; m?: unknown; exp?: unknown };
    try {
      parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        k?: unknown;
        m?: unknown;
        exp?: unknown;
      };
    } catch {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Lampiran foto tidak valid.',
      });
    }
    if (typeof parsed.k !== 'string' || typeof parsed.m !== 'string') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Lampiran foto tidak valid.',
      });
    }
    if (!options.ignoreExpiry) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp) || parsed.exp <= nowSec) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message:
            'Tautan lampiran foto telah kedaluwarsa. Muat ulang percakapan untuk mendapatkan tautan baru.',
        });
      }
    }
    return {
      k: parsed.k,
      m: parsed.m,
      exp: typeof parsed.exp === 'number' ? parsed.exp : undefined,
    };
  }

  private buildExpectedChatMediaPrefix(organizationId: string, threadId: string): string {
    const cleanResource = `chat_${threadId}`.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
    return `org/${organizationId}/${cleanResource}/`;
  }

  private validateThreadAttachmentUrl(
    rawUrl: string | undefined | null,
    organizationId: string,
    threadId: string,
  ): string | null {
    const trimmed = rawUrl?.trim();
    if (!trimmed) return null;
    const match = trimmed.match(ChatService.CHAT_MEDIA_URL_REGEX);
    if (!match || !match[1]) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'URL lampiran chat tidak valid.',
      });
    }
    let parsed: { k: string; m: string; exp?: number };
    try {
      parsed = this.verifyChatMediaToken(match[1]);
    } catch (err) {
      if (err instanceof DomainException && err.getStatus() === HttpStatus.FORBIDDEN) {
        throw err;
      }
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Token lampiran foto chat tidak valid.',
      });
    }
    const expectedPrefix = this.buildExpectedChatMediaPrefix(organizationId, threadId);
    if (parsed.k.includes('..') || !parsed.k.startsWith(expectedPrefix)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Lampiran foto tidak berasal dari percakapan ini.',
      });
    }
    return trimmed;
  }

  private refreshAttachmentUrl(
    rawUrl: string | null,
    organizationId: string,
    threadId: string,
  ): string | null {
    if (!rawUrl) return null;
    const match = rawUrl.trim().match(ChatService.CHAT_MEDIA_URL_REGEX);
    if (!match || !match[1]) return null;
    try {
      const parsed = this.verifyChatMediaToken(match[1], { ignoreExpiry: true });
      const expectedPrefix = this.buildExpectedChatMediaPrefix(organizationId, threadId);
      if (parsed.k.includes('..') || !parsed.k.startsWith(expectedPrefix)) {
        return null;
      }
      return `/api/v1/chat/media/${this.signChatMediaToken(parsed.k, parsed.m)}`;
    } catch {
      return null;
    }
  }

  private async storeSanitizedChatPhoto(
    organizationId: string,
    threadId: string,
    dataUrl: string,
  ): Promise<{ attachment_url: string; mime_type: string; size_bytes: number }> {
    const match = dataUrl
      .trim()
      .match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format foto chat harus berupa gambar JPG, PNG, atau WEBP yang valid.',
      });
    }
    const rawBuffer = Buffer.from(match[2]!, 'base64');
    if (rawBuffer.length === 0 || rawBuffer.length > 5 * 1024 * 1024) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Ukuran foto chat maksimal 5 MB.',
      });
    }
    const detectedMime = detectMimeFromMagicBytes(rawBuffer);
    if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Isi gambar tidak valid atau tidak didukung.',
      });
    }

    const sanitized = stripImageMetadata(rawBuffer, detectedMime);
    const ext =
      detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';
    const fileId = crypto.randomUUID();
    const objectKey = this.storage.buildTenantObjectKey(
      organizationId,
      `chat_${threadId}`,
      fileId,
      ext,
    );

    await this.storage.putObjectBuffer({
      objectKey,
      body: sanitized.buffer,
      contentType: detectedMime,
    });

    const signedToken = this.signChatMediaToken(objectKey, detectedMime);

    return {
      attachment_url: `/api/v1/chat/media/${signedToken}`,
      mime_type: detectedMime,
      size_bytes: sanitized.buffer.length,
    };
  }

  private buildPortalRlsContext(user: LoadUserContactQueryRow) {
    return {
      userId: user.id,
      email: user.email_verified_at ? user.email : null,
      phone: user.phone_verified_at ? user.phone : null,
    };
  }

  private async loadUserContact(userId: string) {
    const res = await this.prisma.queryGlobal<LoadUserContactQueryRow>(
      CHAT_SELECT_USER_CONTACT_SQL,
      [userId],
    );
    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Pengguna tidak ditemukan.',
      });
    }
    return u;
  }

  private async loadBranchLookup(
    rows: Array<Record<string, unknown>>,
  ): Promise<Map<string, { code: string; name: string }>> {
    const byOrg = new Map<string, Set<string>>();
    for (const r of rows) {
      const orgId = String(r.organization_id);
      const branchId = String(r.branch_id);
      let set = byOrg.get(orgId);
      if (!set) {
        set = new Set<string>();
        byOrg.set(orgId, set);
      }
      set.add(branchId);
    }

    const result = new Map<string, { code: string; name: string }>();
    for (const [orgId, branchIds] of byOrg.entries()) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<LoadBranchLookupQueryRow>(CHAT_SELECT_BRANCHES_BY_IDS_SQL, [
          orgId,
          [...branchIds],
        ]);
        for (const b of res.rows) {
          result.set(b.id, { code: b.code, name: b.name });
        }
      });
    }
    return result;
  }

  private mapThreadRow(row: Record<string, unknown>): ChatThreadView {
    return {
      id: String(row.id),
      organization_id: String(row.organization_id),
      organization_name: row.organization_name ? String(row.organization_name) : null,
      organization_slug: row.organization_slug ? String(row.organization_slug) : null,
      branch_id: String(row.branch_id),
      branch_code: row.branch_code ? String(row.branch_code) : null,
      branch_name: row.branch_name ? String(row.branch_name) : null,
      portal_user_id: row.portal_user_id ? String(row.portal_user_id) : null,
      portal_user_name: row.portal_user_name ? String(row.portal_user_name) : null,
      customer_id: row.customer_id ? String(row.customer_id) : null,
      customer_name: row.customer_name ? String(row.customer_name) : null,
      pet_id: row.pet_id ? String(row.pet_id) : null,
      pet_name: row.pet_name ? String(row.pet_name) : null,
      thread_type: String(row.thread_type) as ChatThreadType,
      subject: String(row.subject),
      status: String(row.status) as ChatThreadStatus,
      last_message_preview: row.last_message_preview ? String(row.last_message_preview) : null,
      unread_count: Number(row.unread_count ?? 0),
      last_message_at: new Date(String(row.last_message_at)).toISOString(),
      created_at: new Date(String(row.created_at)).toISOString(),
      updated_at: new Date(String(row.updated_at)).toISOString(),
    };
  }

  private mapMessageRow(row: Record<string, unknown>): ChatMessageView {
    const organizationId = String(row.organization_id);
    const threadId = String(row.thread_id);
    return {
      id: String(row.id),
      organization_id: organizationId,
      thread_id: threadId,
      sender_user_id: row.sender_user_id ? String(row.sender_user_id) : null,
      sender_role: String(row.sender_role) as ChatSenderRole,
      sender_name: String(row.sender_name),
      body: String(row.body),
      attachment_url: this.refreshAttachmentUrl(
        row.attachment_url ? String(row.attachment_url) : null,
        organizationId,
        threadId,
      ),
      read_at: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }
}
