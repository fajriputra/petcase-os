import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { detectMimeFromMagicBytes } from '../files/files.constants';
import { stripImageMetadata } from '../files/image-sanitizer.util';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
  ) {}

  async listPortalThreads(auth: AuthContext): Promise<ChatThreadView[]> {
    const user = await this.loadUserContact(auth.userId);
    const rows = await this.prisma.withPortalUserTransaction(
      { userId: user.id, email: user.email, phone: user.phone },
      async (client) => {
        const res = await client.query<Record<string, unknown>>(CHAT_LIST_PORTAL_THREADS_SQL, [
          user.id,
        ]);
        return res.rows;
      },
    );

    const branchMap = await this.loadBranchLookup(rows);
    return rows.map((row) => {
      const branch = branchMap.get(String(row.branch_id));
      return this.mapThreadRow({
        ...row,
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
      });
    });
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
    const { threadRow, messageRow } = await this.prisma.withPortalUserTransaction(
      { userId: user.id, email: user.email, phone: user.phone },
      async (client) => {
        const custRes = await client.query<CreatePortalThreadQueryRow2>(
          CHAT_FIND_PORTAL_CUSTOMER_IN_ORG_SQL,
          [target.organization_id],
        );
        const customer = custRes.rows[0] ?? null;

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

    this.realtime.publishBranchEvent({
      organizationId: target.organization_id,
      branchId: target.branch_id,
      eventType: 'chat.message.received',
      title: 'Pesan Chat Baru dari Pemilik Hewan',
      message: `${user.full_name}: ${dto.subject.trim()}`,
      invalidateKeys: ['chat-threads', 'chat-messages'],
    });

    return {
      thread: this.mapThreadRow(threadRow),
      messages: [this.mapMessageRow(messageRow)],
    };
  }

  async getPortalThreadMessages(
    auth: AuthContext,
    threadId: string,
  ): Promise<ChatThreadDetailView> {
    const user = await this.loadUserContact(auth.userId);
    const { threadRow, messageRows } = await this.prisma.withPortalUserTransaction(
      { userId: user.id, email: user.email, phone: user.phone },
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
        const msgRes = await client.query<Record<string, unknown>>(
          CHAT_LIST_MESSAGES_BY_THREAD_SQL,
          [threadId],
        );
        return { threadRow: tRow, messageRows: msgRes.rows };
      },
    );

    const branchMap = await this.loadBranchLookup([threadRow]);
    const branch = branchMap.get(String(threadRow.branch_id));
    const lastMsg = messageRows[messageRows.length - 1];

    return {
      thread: this.mapThreadRow({
        ...threadRow,
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
        last_message_preview: lastMsg?.body ? String(lastMsg.body) : null,
        unread_count: 0,
      }),
      messages: messageRows.map((m) => this.mapMessageRow(m)),
    };
  }

  async sendPortalMessage(
    auth: AuthContext,
    threadId: string,
    dto: SendPortalChatMessageDto,
  ): Promise<ChatMessageView> {
    const user = await this.loadUserContact(auth.userId);
    return this.prisma.withPortalUserTransaction(
      { userId: user.id, email: user.email, phone: user.phone },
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

        const msgRes = await client.query<Record<string, unknown>>(CHAT_INSERT_MESSAGE_SQL, [
          String(thread.organization_id),
          threadId,
          user.id,
          'CUSTOMER',
          user.full_name,
          dto.body.trim(),
          dto.attachment_url?.trim() ?? null,
        ]);
        await client.query(CHAT_TOUCH_THREAD_ON_CUSTOMER_MESSAGE_SQL, [threadId]);

        const row = msgRes.rows[0];
        if (!row) {
          throw new Error('Gagal mengirim pesan.');
        }
        const messageView = this.mapMessageRow(row);
        this.realtime.publishBranchEvent({
          organizationId: String(thread.organization_id),
          branchId: String(thread.branch_id),
          eventType: 'chat.message.received',
          title: 'Pesan Chat Baru',
          message: `${user.full_name}: ${dto.body.trim().slice(0, 80)}`,
          invalidateKeys: ['chat-threads', 'chat-messages'],
        });
        return messageView;
      },
    );
  }

  async listStaffThreads(
    auth: AuthContext,
    filters: { status?: string; thread_type?: string },
  ): Promise<ChatThreadView[]> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(CHAT_LIST_STAFF_THREADS_SQL, [
        orgId,
        branchId,
        filters.status?.trim() || null,
        filters.thread_type?.trim() || null,
      ]);
      return res.rows.map((r) => this.mapThreadRow(r));
    });
  }

  async getStaffThreadMessages(auth: AuthContext, threadId: string): Promise<ChatThreadDetailView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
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

      const msgRes = await client.query<Record<string, unknown>>(CHAT_LIST_MESSAGES_BY_THREAD_SQL, [
        threadId,
      ]);
      const lastMsg = msgRes.rows[msgRes.rows.length - 1];
      const unreadCount = msgRes.rows.filter(
        (m) => String(m.sender_role) === 'CUSTOMER' && m.read_at == null,
      ).length;

      return {
        thread: this.mapThreadRow({
          ...threadRow,
          last_message_preview: lastMsg?.body ? String(lastMsg.body) : null,
          unread_count: unreadCount,
        }),
        messages: msgRes.rows.map((m) => this.mapMessageRow(m)),
      };
    });
  }

  async sendStaffMessage(
    auth: AuthContext,
    threadId: string,
    dto: SendStaffChatMessageDto,
    correlationId?: string,
  ): Promise<ChatMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const defaultRole: ChatSenderRole = auth.effectivePermissions.includes(
      'clinical.encounter.finalize',
    )
      ? 'VETERINARIAN'
      : 'STAFF';
    const senderRole: ChatSenderRole = dto.sender_role ?? defaultRole;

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

      const msgRes = await client.query<Record<string, unknown>>(CHAT_INSERT_MESSAGE_SQL, [
        orgId,
        threadId,
        auth.userId,
        senderRole,
        auth.fullName,
        dto.body.trim(),
        dto.attachment_url?.trim() ?? null,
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

      const messageView = this.mapMessageRow(row);
      const portalUserId = threadRow.portal_user_id ? String(threadRow.portal_user_id) : null;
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
    });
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
      { userId: user.id, email: user.email, phone: user.phone },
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
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Lampiran foto tidak valid.',
      });
    }
    const [payloadB64, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(payloadB64!)
      .digest('base64url');
    if (
      sig!.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig!), Buffer.from(expectedSig))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Tanda tangan media tidak valid.',
      });
    }
    const parsed = JSON.parse(Buffer.from(payloadB64!, 'base64url').toString('utf8')) as {
      k: string;
      m: string;
    };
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

    const payloadB64 = Buffer.from(
      JSON.stringify({ k: objectKey, m: detectedMime }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(payloadB64)
      .digest('base64url');

    return {
      attachment_url: `/api/v1/chat/media/${payloadB64}.${sig}`,
      mime_type: detectedMime,
      size_bytes: sanitized.buffer.length,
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
    return {
      id: String(row.id),
      organization_id: String(row.organization_id),
      thread_id: String(row.thread_id),
      sender_user_id: row.sender_user_id ? String(row.sender_user_id) : null,
      sender_role: String(row.sender_role) as ChatSenderRole,
      sender_name: String(row.sender_name),
      body: String(row.body),
      attachment_url: row.attachment_url ? String(row.attachment_url) : null,
      read_at: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }
}
