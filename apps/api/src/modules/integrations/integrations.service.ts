import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateOpaqueToken,
} from '../../common/security/crypto.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { assertPrivacySafeTemplate } from './integrations.helpers';
import type {
  CreateIntegrationCredentialDto,
  CreateNotificationTemplateDto,
  CreateWebhookEndpointDto,
  CreateWhatsappChannelDto,
  SendReengagementCampaignDto,
  TestWhatsappSendDto,
  UpdateIntegrationCredentialDto,
  UpdateNotificationTemplateDto,
  UpdateWebhookEndpointDto,
  UpdateWhatsappChannelDto,
  UpsertReengagementAutoScheduleDto,
  UpsertWhatsappAntiBlockDto,
} from './integrations.dto';
import type {
  DeleteCredentialQueryRow,
  ExternalRefMetadataRow,
  IntegrationCredentialView,
  ListCredentialsQueryRow,
  ListNotificationTemplatesQueryRow,
  ListReengagementCampaignsQueryRow,
  ListWebhookDeliveriesQueryRow,
  ListWebhookEndpointsQueryRow,
  ListWhatsappChannelsQueryRow,
  NotificationTemplateView,
  QueryReengagementCandidatesInTxQueryRow,
  ReengagementAutoScheduleView,
  ReengagementCampaignView,
  ReengagementCandidateView,
  ReengagementSendResultView,
  TenantWhatsappChannelView,
  TestWhatsappChannelQueryRow,
  UpdateNotificationTemplateQueryRow,
  WebhookDeliveryView,
  WebhookEndpointView,
  WhatsappAntiBlockConfigView,
  WhatsappChannelLookupRow,
  WhatsappQrPairingView,
} from './integrations.types';
import { assertSafeWebhookUrlWithDns } from './ssrf-guard.util';
import {
  CREATE_CREDENTIAL_INSERT_INTEGRATION_CREDENTIALS_SQL,
  CREATE_NOTIFICATION_TEMPLATE_INSERT_NOTIFICATION_TEMPLATES_SQL,
  CREATE_WEBHOOK_ENDPOINT_INSERT_WEBHOOK_ENDPOINTS_SQL,
  CREATE_WHATSAPP_CHANNEL_INSERT_TENANT_WHATSAPP_CHANNELS_SQL,
  DELETE_CREDENTIAL_DELETE_INTEGRATION_CREDENTIALS_SQL,
  FIND_INTEGRATION_EXT_REF_SQL,
  FIND_WHATSAPP_CHANNEL_BY_ID_SQL,
  INSERT_REENGAGEMENT_CAMPAIGN_SQL,
  INSERT_REENGAGEMENT_WA_DELIVERY_SQL,
  LIST_CREDENTIALS_SELECT_INTEGRATION_CREDENTIALS_SQL,
  LIST_NOTIFICATION_TEMPLATES_SELECT_NOTIFICATION_TEMPLATES_SQL,
  LIST_REENGAGEMENT_CAMPAIGNS_SQL,
  LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_DELIVERIES_SQL,
  LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL,
  LIST_WEBHOOK_ENDPOINTS_SELECT_WEBHOOK_ENDPOINTS_SQL,
  LIST_WHATSAPP_CHANNELS_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
  MARK_WHATSAPP_CHANNEL_CONNECTED_SQL,
  SELECT_REENGAGEMENT_CANDIDATES_SQL,
  SEND_REENGAGEMENT_CAMPAIGN_SELECT_BRANCHES_SQL,
  TEST_WHATSAPP_CHANNEL_INSERT_NOTIFICATION_DELIVERIES_SQL,
  TEST_WHATSAPP_CHANNEL_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
  UPDATE_CREDENTIAL_UPDATE_INTEGRATION_CREDENTIALS_SQL,
  UPDATE_NOTIFICATION_TEMPLATE_SELECT_NOTIFICATION_TEMPLATES_SQL,
  UPDATE_NOTIFICATION_TEMPLATE_UPDATE_NOTIFICATION_TEMPLATES_SQL,
  UPDATE_WEBHOOK_ENDPOINT_UPDATE_WEBHOOK_ENDPOINTS_SQL,
  UPDATE_WHATSAPP_CHANNEL_UPDATE_TENANT_WHATSAPP_CHANNELS_SQL,
  UPSERT_INTEGRATION_EXT_REF_SQL,
  VERIFY_INTEGRATION_BRANCH_SQL,
} from './integrations.queries';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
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

  // ===========================================================================
  // ENCRYPTED INTEGRATION CREDENTIALS (AES-256-GCM — NEVER RETURNS PLAINTEXT)
  // ===========================================================================

  async listCredentials(auth: AuthContext): Promise<IntegrationCredentialView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListCredentialsQueryRow>(
        LIST_CREDENTIALS_SELECT_INTEGRATION_CREDENTIALS_SQL,
        [orgId],
      );
      return res.rows.map((r) => ({
        ...r,
        has_encrypted_secret: true,
        rotated_at: toIsoOrNull(r.rotated_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
    });
  }

  async createCredential(
    auth: AuthContext,
    dto: CreateIntegrationCredentialDto,
    correlationId: string,
  ): Promise<IntegrationCredentialView> {
    const orgId = this.requireOrg(auth);
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const encrypted = encryptAesGcm(JSON.stringify(dto.config), masterKey);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const ins = await client.query<ListCredentialsQueryRow>(
          CREATE_CREDENTIAL_INSERT_INTEGRATION_CREDENTIALS_SQL,
          [orgId, dto.provider, dto.label.trim(), encrypted],
        );
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'integration.credential.created',
          resourceType: 'IntegrationCredential',
          resourceId: row.id,
          correlationId,
          metadata: { provider: row.provider, label: row.label },
        });
        return {
          ...row,
          has_encrypted_secret: true,
          rotated_at: toIsoOrNull(row.rotated_at),
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && err.code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kredensial ${dto.provider} dengan label "${dto.label}" sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async updateCredential(
    auth: AuthContext,
    credentialId: string,
    dto: UpdateIntegrationCredentialDto,
    correlationId: string,
  ): Promise<IntegrationCredentialView> {
    const orgId = this.requireOrg(auth);
    const encrypted = dto.config
      ? encryptAesGcm(
          JSON.stringify(dto.config),
          this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
        )
      : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<ListCredentialsQueryRow>(
        UPDATE_CREDENTIAL_UPDATE_INTEGRATION_CREDENTIALS_SQL,
        [dto.label?.trim() ?? null, encrypted, dto.is_active ?? null, credentialId, orgId],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kredensial integrasi tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: encrypted ? 'integration.credential.rotated' : 'integration.credential.updated',
        resourceType: 'IntegrationCredential',
        resourceId: row.id,
        correlationId,
      });
      return {
        ...row,
        has_encrypted_secret: true,
        rotated_at: toIsoOrNull(row.rotated_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async deleteCredential(
    auth: AuthContext,
    credentialId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const del = await client.query<DeleteCredentialQueryRow>(
        DELETE_CREDENTIAL_DELETE_INTEGRATION_CREDENTIALS_SQL,
        [credentialId, orgId],
      );
      if (del.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kredensial integrasi tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.credential.deleted',
        resourceType: 'IntegrationCredential',
        resourceId: credentialId,
        correlationId,
      });
      return { deleted: true, id: credentialId };
    });
  }

  // ===========================================================================
  // PER-TENANT WHATSAPP GATEWAY (module.whatsapp)
  // ===========================================================================

  async listWhatsappChannels(auth: AuthContext): Promise<TenantWhatsappChannelView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListWhatsappChannelsQueryRow>(
        LIST_WHATSAPP_CHANNELS_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
        [orgId],
      );
      return res.rows.map((r) => ({
        ...r,
        last_connected_at: toIsoOrNull(r.last_connected_at),
        opt_in_policy_accepted_at: toIsoOrNull(r.opt_in_policy_accepted_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
    });
  }

  async createWhatsappChannel(
    auth: AuthContext,
    dto: CreateWhatsappChannelDto,
    correlationId: string,
  ): Promise<TenantWhatsappChannelView> {
    const orgId = this.requireOrg(auth);
    if (
      dto.branch_id &&
      auth.branchScopeMode === 'EXPLICIT' &&
      !auth.allowedBranchIds.includes(dto.branch_id)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki akses terhadap cabang yang dipilih.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (dto.branch_id) {
        const brCheck = await client.query<DeleteCredentialQueryRow>(
          VERIFY_INTEGRATION_BRANCH_SQL,
          [orgId, dto.branch_id],
        );
        if (!brCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan kanal WhatsApp tidak ditemukan atau tidak aktif.',
          });
        }
      }
      const status = dto.connection_status ?? 'DISCONNECTED';
      const ins = await client.query<ListWhatsappChannelsQueryRow>(
        CREATE_WHATSAPP_CHANNEL_INSERT_TENANT_WHATSAPP_CHANNELS_SQL,
        [
          orgId,
          dto.branch_id ?? null,
          dto.adapter_type ?? 'WHATSAPP_CLOUD_OFFICIAL',
          dto.phone_number_display.trim(),
          dto.sender_identifier.trim(),
          dto.credential_id ?? null,
          status,
          dto.accept_opt_in_policy ?? false,
        ],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: dto.branch_id ?? null,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.channel_created',
        resourceType: 'TenantWhatsappChannel',
        resourceId: row.id,
        correlationId,
      });
      return {
        ...row,
        last_connected_at: toIsoOrNull(row.last_connected_at),
        opt_in_policy_accepted_at: toIsoOrNull(row.opt_in_policy_accepted_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async updateWhatsappChannel(
    auth: AuthContext,
    channelId: string,
    dto: UpdateWhatsappChannelDto,
    correlationId: string,
  ): Promise<TenantWhatsappChannelView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<ListWhatsappChannelsQueryRow>(
        UPDATE_WHATSAPP_CHANNEL_UPDATE_TENANT_WHATSAPP_CHANNELS_SQL,
        [
          dto.phone_number_display?.trim() ?? null,
          dto.connection_status ?? null,
          dto.is_active ?? null,
          dto.accept_opt_in_policy ?? null,
          channelId,
          orgId,
        ],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.channel_updated',
        resourceType: 'TenantWhatsappChannel',
        resourceId: row.id,
        correlationId,
        metadata: { connection_status: row.connection_status },
      });
      return {
        ...row,
        last_connected_at: toIsoOrNull(row.last_connected_at),
        opt_in_policy_accepted_at: toIsoOrNull(row.opt_in_policy_accepted_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async testWhatsappChannel(
    auth: AuthContext,
    channelId: string,
    dto: TestWhatsappSendDto,
    correlationId: string,
  ): Promise<{ delivery_id: string; status: string; provider_message_id: string }> {
    const orgId = this.requireOrg(auth);
    const isTestEnv = this.config.get('NODE_ENV') === 'test';
    const isProd = this.config.get('NODE_ENV') === 'production';
    const gatewayUrl = this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '') || null;
    const gatewayApiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY') || null;
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const envMetaToken = process.env['WHATSAPP_CLOUD_ACCESS_TOKEN']?.trim() || null;
    let providerMsgId = `wa_test_${generateOpaqueToken(8)}`;
    let modeLabel: 'LIVE_META_CLOUD' | 'LIVE_EVOLUTION' | 'SANDBOX' = 'SANDBOX';

    const channel = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<TestWhatsappChannelQueryRow>(
        TEST_WHATSAPP_CHANNEL_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
        [channelId, orgId],
      );
      return chRes.rows[0] ?? null;
    });

    if (!channel) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kanal WhatsApp tidak ditemukan.',
      });
    }
    if (!channel.is_active || channel.connection_status !== 'CONNECTED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WHATSAPP_CHANNEL_DISCONNECTED',
        message: `Kanal WhatsApp berstatus ${channel.connection_status}. Hubungkan kanal terlebih dahulu sebelum mengirim pesan uji.`,
      });
    }

    const rawDigits = dto.recipient_phone.replace(/[^\d]/g, '');
    const normalizedNumber = rawDigits.startsWith('0') ? `62${rawDigits.slice(1)}` : rawDigits;

    if (!isTestEnv) {
      let metaToken = envMetaToken;
      if (channel.encrypted_config) {
        try {
          const parsedCfg = JSON.parse(
            decryptAesGcm(channel.encrypted_config, masterKey),
          ) as Record<string, unknown>;
          const credToken =
            (typeof parsedCfg.access_token === 'string' && parsedCfg.access_token.trim()) ||
            (typeof parsedCfg.token === 'string' && parsedCfg.token.trim()) ||
            null;
          if (credToken) metaToken = credToken;
        } catch {
          // ignore invalid encrypted config
        }
      }

      if (channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL' && metaToken) {
        const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(channel.sender_identifier)}/messages`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${metaToken}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: normalizedNumber,
            type: 'text',
            text: { preview_url: false, body: dto.message.trim() },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const rawText = await resp.text().catch(() => '');
        if (!resp.ok) {
          throw new DomainException({
            status: HttpStatus.BAD_GATEWAY,
            code: 'INTERNAL_ERROR',
            message: `Meta WhatsApp Cloud API gagal mengirim pesan uji (HTTP ${resp.status}). Detail: ${rawText.slice(0, 200)}`,
          });
        }
        modeLabel = 'LIVE_META_CLOUD';
        providerMsgId = `wamid_test_${generateOpaqueToken(6)}`;
        try {
          const parsed = JSON.parse(rawText) as { messages?: Array<{ id?: string }> };
          if (parsed.messages?.[0]?.id) providerMsgId = parsed.messages[0].id;
        } catch {
          // fallback
        }
      } else if (gatewayUrl) {
        const sessionName = `pawsnora_${orgId.slice(0, 8)}_${channelId.slice(0, 8)}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (gatewayApiKey) headers['apikey'] = gatewayApiKey;

        const resp = await fetch(
          `${gatewayUrl}/message/sendText/${encodeURIComponent(sessionName)}`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              number: normalizedNumber,
              text: dto.message.trim(),
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        const rawText = await resp.text().catch(() => '');
        if (!resp.ok) {
          throw new DomainException({
            status: HttpStatus.BAD_GATEWAY,
            code: 'INTERNAL_ERROR',
            message: `Evolution API gagal mengirim pesan uji (HTTP ${resp.status}). Pastikan QR WhatsApp pada kanal ini sudah dipindai & tersambung. Detail: ${rawText.slice(0, 200)}`,
          });
        }
        modeLabel = 'LIVE_EVOLUTION';
        providerMsgId = `evo_live_${generateOpaqueToken(6)}`;
        try {
          const parsed = JSON.parse(rawText) as { key?: { id?: string } };
          if (parsed.key?.id) providerMsgId = parsed.key.id;
        } catch {
          // fallback ke generated id
        }
      } else if (isProd) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Gateway WhatsApp (Evolution API atau token Meta Cloud API) belum dikonfigurasi pada server produksi.',
        });
      }
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<DeleteCredentialQueryRow>(
        TEST_WHATSAPP_CHANNEL_INSERT_NOTIFICATION_DELIVERIES_SQL,
        [orgId, dto.recipient_phone.trim(), dto.message.trim(), providerMsgId],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.test_sent',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
        metadata: { delivery_id: ins.rows[0]!.id, mode: modeLabel },
      });

      return {
        delivery_id: ins.rows[0]!.id,
        status: 'SENT',
        provider_message_id: providerMsgId,
      };
    });
  }

  // ===========================================================================
  // NOTIFICATION TEMPLATES (Privacy-Safe)
  // ===========================================================================

  async listNotificationTemplates(auth: AuthContext): Promise<NotificationTemplateView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListNotificationTemplatesQueryRow>(
        LIST_NOTIFICATION_TEMPLATES_SELECT_NOTIFICATION_TEMPLATES_SQL,
        [orgId],
      );
      return res.rows.map((r) => ({
        ...r,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
    });
  }

  async createNotificationTemplate(
    auth: AuthContext,
    dto: CreateNotificationTemplateDto,
    correlationId: string,
  ): Promise<NotificationTemplateView> {
    const orgId = this.requireOrg(auth);
    assertPrivacySafeTemplate(dto.channel, dto.body_template);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<ListNotificationTemplatesQueryRow>(
        CREATE_NOTIFICATION_TEMPLATE_INSERT_NOTIFICATION_TEMPLATES_SQL,
        [
          orgId,
          dto.code.trim().toUpperCase(),
          dto.channel,
          dto.locale ?? 'id-ID',
          dto.subject ?? null,
          dto.body_template,
        ],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'notification.template.created',
        resourceType: 'NotificationTemplate',
        resourceId: row.id,
        correlationId,
      });
      return { ...row, created_at: toIso(row.created_at), updated_at: toIso(row.updated_at) };
    });
  }

  async updateNotificationTemplate(
    auth: AuthContext,
    templateId: string,
    dto: UpdateNotificationTemplateDto,
    correlationId: string,
  ): Promise<NotificationTemplateView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<UpdateNotificationTemplateQueryRow>(
        UPDATE_NOTIFICATION_TEMPLATE_SELECT_NOTIFICATION_TEMPLATES_SQL,
        [templateId, orgId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Templat notifikasi organisasi tidak ditemukan.',
        });
      }
      if (dto.body_template) {
        assertPrivacySafeTemplate(cur.channel, dto.body_template);
      }

      const upd = await client.query<ListNotificationTemplatesQueryRow>(
        UPDATE_NOTIFICATION_TEMPLATE_UPDATE_NOTIFICATION_TEMPLATES_SQL,
        [dto.subject ?? null, dto.body_template ?? null, dto.is_active ?? null, templateId, orgId],
      );
      const row = upd.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'notification.template.updated',
        resourceType: 'NotificationTemplate',
        resourceId: row.id,
        correlationId,
      });
      return { ...row, created_at: toIso(row.created_at), updated_at: toIso(row.updated_at) };
    });
  }

  // ===========================================================================
  // OUTBOUND WEBHOOKS + STRICT SSRF GUARD (module.webhooks — ADR-0013)
  // ===========================================================================

  async listWebhookEndpoints(auth: AuthContext): Promise<WebhookEndpointView[]> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListWebhookEndpointsQueryRow>(
        LIST_WEBHOOK_ENDPOINTS_SELECT_WEBHOOK_ENDPOINTS_SQL,
        [orgId],
      );
      return res.rows.map((r) => ({
        ...r,
        disabled_at: toIsoOrNull(r.disabled_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
    });
  }

  async createWebhookEndpoint(
    auth: AuthContext,
    dto: CreateWebhookEndpointDto,
    correlationId: string,
  ): Promise<WebhookEndpointView> {
    const orgId = this.requireOrg(auth);
    const safeUrl = await assertSafeWebhookUrlWithDns(dto.url);
    const rawSigningSecret = `whsec_${generateOpaqueToken(24)}`;
    const encryptedKey = encryptAesGcm(
      rawSigningSecret,
      this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
    );

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<ListWebhookEndpointsQueryRow>(
        CREATE_WEBHOOK_ENDPOINT_INSERT_WEBHOOK_ENDPOINTS_SQL,
        [orgId, safeUrl, dto.subscribed_events, encryptedKey],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.created',
        resourceType: 'WebhookEndpoint',
        resourceId: row.id,
        correlationId,
        metadata: { url: safeUrl, event_count: dto.subscribed_events.length },
      });

      return {
        ...row,
        signing_secret_once: rawSigningSecret,
        disabled_at: toIsoOrNull(row.disabled_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async updateWebhookEndpoint(
    auth: AuthContext,
    endpointId: string,
    dto: UpdateWebhookEndpointDto,
    correlationId: string,
  ): Promise<WebhookEndpointView> {
    const orgId = this.requireOrg(auth);
    const safeUrl = dto.url ? await assertSafeWebhookUrlWithDns(dto.url) : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<ListWebhookEndpointsQueryRow>(
        UPDATE_WEBHOOK_ENDPOINT_UPDATE_WEBHOOK_ENDPOINTS_SQL,
        [safeUrl, dto.subscribed_events ?? null, dto.is_active ?? null, endpointId, orgId],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.updated',
        resourceType: 'WebhookEndpoint',
        resourceId: row.id,
        correlationId,
      });
      return {
        ...row,
        disabled_at: toIsoOrNull(row.disabled_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async listWebhookDeliveries(
    auth: AuthContext,
    endpointId: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<WebhookDeliveryView[] | EnvelopedPayload<WebhookDeliveryView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<DeleteCredentialQueryRow>(
        LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL,
        [endpointId, orgId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }

      const { rows, meta } = await queryPaginatedRows<ListWebhookDeliveriesQueryRow>(
        client,
        LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_DELIVERIES_SQL,
        [orgId, endpointId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => ({ ...r, attempted_at: toIso(r.attempted_at) })),
        meta,
      );
    });
  }

  // ===========================================================================
  // AUTOMATED WA RE-ENGAGEMENT CAMPAIGNS
  // ===========================================================================

  async listReengagementCandidates(
    auth: AuthContext,
    inactiveDaysRaw?: string,
    segmentType?: string,
  ): Promise<{ inactive_days: number; items: ReengagementCandidateView[] }> {
    const orgId = this.requireOrg(auth);
    const parsedDays = inactiveDaysRaw !== undefined ? Number(inactiveDaysRaw) : 30;
    const inactiveDays =
      Number.isFinite(parsedDays) && parsedDays >= 0 ? Math.min(Math.trunc(parsedDays), 3650) : 30;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const candidates = await this.queryReengagementCandidatesInTx(
        client,
        orgId,
        inactiveDays,
        segmentType,
      );
      return { inactive_days: inactiveDays, items: candidates };
    });
  }

  async listReengagementCampaigns(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    { items: ReengagementCampaignView[] } | EnvelopedPayload<{ items: ReengagementCampaignView[] }>
  > {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListReengagementCampaignsQueryRow>(
        client,
        LIST_REENGAGEMENT_CAMPAIGNS_SQL,
        [orgId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      const items = rows.map((r) => ({
        ...r,
        executed_at: toIso(r.executed_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async sendReengagementCampaign(
    auth: AuthContext,
    dto: SendReengagementCampaignDto,
    correlationId: string,
  ): Promise<ReengagementSendResultView> {
    const orgId = this.requireOrg(auth);
    assertPrivacySafeTemplate('WHATSAPP', dto.message_template);
    const inactiveDays = dto.inactive_days_threshold ?? 30;
    const segment = dto.segment_type.trim().toUpperCase();

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (
        dto.branch_id &&
        auth.branchScopeMode === 'EXPLICIT' &&
        !auth.allowedBranchIds.includes(dto.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Anda tidak memiliki akses terhadap cabang yang dipilih untuk kampanye.',
        });
      }
      let branchId = dto.branch_id ?? auth.activeBranchId ?? null;
      if (branchId) {
        const brCheck = await client.query<DeleteCredentialQueryRow>(
          VERIFY_INTEGRATION_BRANCH_SQL,
          [orgId, branchId],
        );
        if (!brCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan kampanye tidak ditemukan atau tidak aktif.',
          });
        }
      }
      if (!branchId) {
        const bRes = await client.query<DeleteCredentialQueryRow>(
          SEND_REENGAGEMENT_CAMPAIGN_SELECT_BRANCHES_SQL,
          [orgId],
        );
        branchId = bRes.rows[0]?.id ?? null;
      }
      if (!branchId) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Organisasi belum memiliki cabang aktif untuk menjalankan kampanye.',
        });
      }

      const candidates = await this.queryReengagementCandidatesInTx(
        client,
        orgId,
        inactiveDays,
        segment,
      );
      const reachable = candidates.filter((c) => Boolean(c.phone && c.phone.trim().length > 0));

      const campRes = await client.query<ListReengagementCampaignsQueryRow>(
        INSERT_REENGAGEMENT_CAMPAIGN_SQL,
        [
          orgId,
          branchId,
          segment,
          inactiveDays,
          dto.message_template.trim(),
          candidates.length,
          reachable.length,
          auth.userId,
        ],
      );
      const camp = campRes.rows[0]!;

      const queuedIds: string[] = [];
      for (const candidate of reachable) {
        const rendered = dto.message_template
          .trim()
          .replace(/\{\{\s*customer_name\s*\}\}/gi, candidate.full_name)
          .replace(
            /\{\{\s*pet_name\s*\}\}/gi,
            candidate.upcoming_vaccine_pet_name ?? 'hewan kesayangan Anda',
          )
          .replace(
            /\{\{\s*vaccine_name\s*\}\}/gi,
            candidate.upcoming_vaccine_name ?? 'vaksinasi rutin',
          );

        const delivRes = await client.query<DeleteCredentialQueryRow>(
          INSERT_REENGAGEMENT_WA_DELIVERY_SQL,
          [
            orgId,
            candidate.customer_id,
            candidate.phone!.trim(),
            rendered,
            `reengage:${camp.id}:${candidate.customer_id}`,
          ],
        );
        if (delivRes.rows[0]) {
          queuedIds.push(delivRes.rows[0].id);
        }
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'integration.reengagement.campaign_sent',
        resourceType: 'REENGAGEMENT_CAMPAIGN',
        resourceId: camp.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          segment_type: segment,
          inactive_days_threshold: inactiveDays,
          target_count: candidates.length,
          sent_count: queuedIds.length,
        },
      });

      return {
        campaign: {
          ...camp,
          executed_at: toIso(camp.executed_at),
        },
        queued_delivery_ids: queuedIds,
      };
    });
  }

  private async queryReengagementCandidatesInTx(
    client: import('pg').PoolClient,
    orgId: string,
    inactiveDays: number,
    segmentType?: string,
  ): Promise<ReengagementCandidateView[]> {
    const res = await client.query<QueryReengagementCandidatesInTxQueryRow>(
      SELECT_REENGAGEMENT_CANDIDATES_SQL,
      [orgId, inactiveDays],
    );

    const seg = segmentType?.trim().toUpperCase();
    return res.rows
      .filter((r) => {
        if (seg === 'INACTIVE') return r.is_inactive;
        if (seg === 'VACCINE_DUE' || seg === 'VACCINATION_DUE') return r.has_vaccine_due;
        return true;
      })
      .map((r) => {
        const reasons: string[] = [];
        if (r.is_inactive) reasons.push('INACTIVE');
        if (r.has_vaccine_due) reasons.push('VACCINE_DUE');
        return {
          customer_id: r.customer_id,
          customer_code: r.customer_code,
          full_name: r.full_name,
          phone: r.phone,
          email: r.email,
          last_appointment_at: toIsoOrNull(r.last_appointment_at),
          last_sale_at: toIsoOrNull(r.last_sale_at),
          last_activity_at: toIsoOrNull(r.last_activity_at),
          is_inactive: r.is_inactive,
          has_vaccine_due: r.has_vaccine_due,
          upcoming_vaccine_pet_name: r.upcoming_vaccine_pet_name,
          upcoming_vaccine_name: r.upcoming_vaccine_name,
          upcoming_vaccine_due_date: formatDateOnly(r.upcoming_vaccine_due_date),
          reasons,
        };
      });
  }

  // ===========================================================================
  // AUTO-CRON RE-ENGAGEMENT WA HARIAN & WA SCAN QR + PROTEKSI ANTI-BLOKIR
  // ===========================================================================

  async getReengagementAutoSchedule(auth: AuthContext): Promise<ReengagementAutoScheduleView> {
    const orgId = this.requireOrg(auth);
    const scopeKey = auth.activeBranchId ?? orgId;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ExternalRefMetadataRow>(FIND_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'REENGAGEMENT_AUTO_SCHEDULE',
        scopeKey,
      ]);
      const meta = res.rows[0]?.metadata ?? {};
      return {
        enabled: Boolean(meta.enabled ?? false),
        inactive_days_threshold: Number(meta.inactive_days_threshold ?? 30),
        run_hour_wib: Number(meta.run_hour_wib ?? 10),
        message_template: String(
          meta.message_template ??
            'Halo Kak {{customer_name}}, sudah lebih dari 30 hari anabul belum berkunjung. Yuk jadwalkan grooming atau cek kesehatan!',
        ),
        last_run_at: meta.last_run_at ? String(meta.last_run_at) : null,
      };
    });
  }

  async upsertReengagementAutoSchedule(
    auth: AuthContext,
    dto: UpsertReengagementAutoScheduleDto,
    correlationId?: string,
  ): Promise<ReengagementAutoScheduleView> {
    const orgId = this.requireOrg(auth);
    const scopeKey = auth.activeBranchId ?? orgId;
    assertPrivacySafeTemplate('WHATSAPP', dto.message_template);

    const payload: ReengagementAutoScheduleView = {
      enabled: dto.enabled,
      inactive_days_threshold: dto.inactive_days_threshold ?? 30,
      run_hour_wib: dto.run_hour_wib ?? 10,
      message_template: dto.message_template.trim(),
      last_run_at: null,
    };

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(UPSERT_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'REENGAGEMENT_AUTO_SCHEDULE',
        scopeKey,
        scopeKey,
        JSON.stringify(payload),
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'integrations.reengagement.auto_schedule_updated',
        resourceType: 'ReengagementAutoSchedule',
        resourceId: scopeKey,
        correlationId,
        metadata: { enabled: payload.enabled, inactive_days: payload.inactive_days_threshold },
      });
      return payload;
    });
  }

  async getWhatsappAntiBlockConfig(
    auth: AuthContext,
    channelId: string,
  ): Promise<WhatsappAntiBlockConfigView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      if (!chRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      const res = await client.query<ExternalRefMetadataRow>(FIND_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'WHATSAPP_ANTI_BLOCK_CONFIG',
        channelId,
      ]);
      const meta = res.rows[0]?.metadata ?? {};
      return {
        channel_id: channelId,
        max_messages_per_minute: Number(meta.max_messages_per_minute ?? 15),
        random_delay_min_ms: Number(meta.random_delay_min_ms ?? 2500),
        random_delay_max_ms: Number(meta.random_delay_max_ms ?? 6500),
        daily_cap_per_number: Number(meta.daily_cap_per_number ?? 250),
        quiet_hours_enabled: meta.quiet_hours_enabled !== false,
        quiet_hours_start: Number(meta.quiet_hours_start ?? 21),
        quiet_hours_end: Number(meta.quiet_hours_end ?? 8),
      };
    });
  }

  async upsertWhatsappAntiBlockConfig(
    auth: AuthContext,
    channelId: string,
    dto: UpsertWhatsappAntiBlockDto,
    correlationId?: string,
  ): Promise<WhatsappAntiBlockConfigView> {
    const orgId = this.requireOrg(auth);
    if (dto.random_delay_max_ms < dto.random_delay_min_ms) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Jeda maksimum harus lebih besar atau sama dengan jeda minimum.',
      });
    }
    const payload: WhatsappAntiBlockConfigView = {
      channel_id: channelId,
      max_messages_per_minute: dto.max_messages_per_minute,
      random_delay_min_ms: dto.random_delay_min_ms,
      random_delay_max_ms: dto.random_delay_max_ms,
      daily_cap_per_number: dto.daily_cap_per_number,
      quiet_hours_enabled: dto.quiet_hours_enabled,
      quiet_hours_start: dto.quiet_hours_start,
      quiet_hours_end: dto.quiet_hours_end,
    };
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      if (!chRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      await client.query(UPSERT_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'WHATSAPP_ANTI_BLOCK_CONFIG',
        channelId,
        channelId,
        JSON.stringify(payload),
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integrations.whatsapp.anti_block_updated',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
        metadata: { max_per_min: dto.max_messages_per_minute, daily_cap: dto.daily_cap_per_number },
      });
      return payload;
    });
  }

  /**
   * Pairing Scan QR WhatsApp kompatibel WAHA / Evolution API (otomatis LIVE bila WHATSAPP_QR_GATEWAY_URL terisi).
   */
  async getWhatsappQrPairing(auth: AuthContext, channelId: string): Promise<WhatsappQrPairingView> {
    const orgId = this.requireOrg(auth);
    const channel = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      return res.rows[0] ?? null;
    });
    if (!channel) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kanal WhatsApp tidak ditemukan.',
      });
    }

    const sessionName = `pawsnora_${orgId.slice(0, 8)}_${channel.id.slice(0, 8)}`;
    const gatewayUrl = this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '');
    const apiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY');
    const expiresAt = new Date(Date.now() + 90 * 1000).toISOString();
    const liveInstructions = [
      'Buka WhatsApp di HP nomor toko Anda → Perangkat Tertaut (Linked Devices).',
      'Ketuk "Tautkan Perangkat" lalu pindai kode QR di layar ini.',
      'Setelah tersambung, proteksi jeda acak & jam tenang aktif otomatis.',
    ];

    if (gatewayUrl) {
      // 1. Evolution API v2 native (POST /instance/create -> GET /instance/connect/{instance})
      try {
        const evoHeaders: Record<string, string> = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        };
        if (apiKey) evoHeaders['apikey'] = apiKey;

        const createRes = await fetch(`${gatewayUrl}/instance/create`, {
          method: 'POST',
          headers: evoHeaders,
          body: JSON.stringify({
            instanceName: sessionName,
            integration: 'WHATSAPP-BAILEYS',
            qrcode: true,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        let qrCodeText: string | null = null;
        let qrBase64: string | null = null;

        if (createRes.ok) {
          const created = (await createRes.json()) as {
            qrcode?: { code?: string; base64?: string };
            code?: string;
            base64?: string;
          };
          qrCodeText = created.qrcode?.code ?? created.code ?? null;
          qrBase64 = created.qrcode?.base64 ?? created.base64 ?? null;
        }

        if (!qrCodeText && !qrBase64) {
          const connectRes = await fetch(
            `${gatewayUrl}/instance/connect/${encodeURIComponent(sessionName)}`,
            {
              method: 'GET',
              headers: evoHeaders,
              signal: AbortSignal.timeout(10_000),
            },
          );
          if (connectRes.ok) {
            const connected = (await connectRes.json()) as {
              code?: string;
              base64?: string;
              qrcode?: { code?: string; base64?: string };
            };
            qrCodeText = connected.code ?? connected.qrcode?.code ?? null;
            qrBase64 = connected.base64 ?? connected.qrcode?.base64 ?? null;
          }
        }

        if (qrCodeText || qrBase64) {
          const normalizedQrDataUrl = qrBase64
            ? qrBase64.startsWith('data:image/')
              ? qrBase64
              : `data:image/png;base64,${qrBase64}`
            : null;
          return {
            channel_id: channel.id,
            session_name: sessionName,
            mode: 'LIVE',
            connection_status: channel.connection_status,
            qr_code_text: qrCodeText,
            qr_image_data_url: normalizedQrDataUrl,
            expires_at: expiresAt,
            instructions: liveInstructions,
          };
        }
      } catch {
        // Lanjut ke fallback WAHA / Sandbox bila Evolution API tidak merespons
      }

      // 2. Fallback WAHA compatible (/api/{session}/auth/qr)
      try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (apiKey) headers['X-Api-Key'] = apiKey;
        const qrRes = await fetch(
          `${gatewayUrl}/api/${encodeURIComponent(sessionName)}/auth/qr?format=raw`,
          { method: 'GET', headers, signal: AbortSignal.timeout(8_000) },
        );
        if (qrRes.ok) {
          const data = (await qrRes.json()) as { value?: string; qr?: string; base64?: string };
          return {
            channel_id: channel.id,
            session_name: sessionName,
            mode: 'LIVE',
            connection_status: channel.connection_status,
            qr_code_text: data.value ?? data.qr ?? null,
            qr_image_data_url: data.base64 ?? null,
            expires_at: expiresAt,
            instructions: liveInstructions,
          };
        }
      } catch {
        // Fallback aman ke mode SANDBOX bila gateway WAHA/Evolution belum aktif
      }
    }

    const sandboxToken = generateOpaqueToken(18);
    return {
      channel_id: channel.id,
      session_name: sessionName,
      mode: 'SANDBOX',
      connection_status: channel.connection_status,
      qr_code_text: `2@${sandboxToken},pawsnora-wa,${channel.phone_number_display}`,
      qr_image_data_url: null,
      expires_at: expiresAt,
      instructions: [
        'Mode Sandbox aktif (WHATSAPP_QR_GATEWAY_URL belum diisi di .env).',
        'Isi URL server WAHA / Evolution API di .env untuk pairing Scan QR live ke nomor WhatsApp toko Anda.',
        'Anda tetap dapat mensimulasikan koneksi & mengatur batas proteksi anti-blokir di bawah.',
      ],
    };
  }

  async confirmWhatsappQrConnected(auth: AuthContext, channelId: string) {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(MARK_WHATSAPP_CHANNEL_CONNECTED_SQL, [orgId, channelId]);
      return { channel_id: channelId, connection_status: 'CONNECTED' };
    });
  }

  listWebhookEventCatalog() {
    return [
      {
        code: 'invoice.issued',
        label: 'Faktur Diterbitkan',
        category: 'Keuangan',
        description: 'Terkirim saat faktur tagihan pelanggan resmi diterbitkan.',
      },
      {
        code: 'payment.settled',
        label: 'Pembayaran Lunas',
        category: 'Keuangan',
        description: 'Terkirim saat pembayaran faktur atau POS berhasil diverifikasi.',
      },
      {
        code: 'sale.completed',
        label: 'Transaksi POS Selesai',
        category: 'Kasir POS',
        description: 'Terkirim setiap transaksi kasir POS berhasil dibukukan.',
      },
      {
        code: 'appointment.created',
        label: 'Janji Temu Dibuat',
        category: 'Jadwal',
        description: 'Terkirim saat jadwal konsultasi atau grooming baru dibuat.',
      },
      {
        code: 'appointment.completed',
        label: 'Janji Temu Selesai',
        category: 'Jadwal',
        description: 'Terkirim saat kunjungan pasien telah diselesaikan.',
      },
      {
        code: 'storefront.order.created',
        label: 'Pesanan Toko Online Baru',
        category: 'Toko Online',
        description: 'Terkirim saat pelanggan membuat pesanan di etalase cabang.',
      },
      {
        code: 'storefront.order.paid',
        label: 'Pesanan Toko Online Dibayar',
        category: 'Toko Online',
        description: 'Terkirim saat pesanan toko online berstatus lunas.',
      },
      {
        code: 'storefront.order.shipped',
        label: 'Pesanan Dikirim Kurir',
        category: 'Toko Online',
        description: 'Terkirim saat resi pengiriman diterbitkan dan paket diserahkan ke kurir.',
      },
      {
        code: 'inventory.stock.low',
        label: 'Peringatan Stok Menipis',
        category: 'Inventaris',
        description: 'Terkirim saat stok produk turun di bawah ambang batas minimum.',
      },
      {
        code: 'encounter.finalized',
        label: 'Rekam Medis SOAP Difinalisasi',
        category: 'Klinis',
        description: 'Terkirim saat kunjungan dokter hewan dikunci final.',
      },
      {
        code: 'subscription.payment.settled',
        label: 'Pembayaran Langganan Lunas',
        category: 'Langganan',
        description: 'Terkirim saat pembayaran langganan organisasi berhasil dilunasi.',
      },
      {
        code: 'boarding.checked_in',
        label: 'Check-In Pet Hotel',
        category: 'Pet Hotel',
        description: 'Terkirim saat anabul resmi check-in ke kamar penitipan.',
      },
      {
        code: 'boarding.checked_out',
        label: 'Check-Out Pet Hotel',
        category: 'Pet Hotel',
        description: 'Terkirim saat anabul selesai menginap dan dijemput pemilik.',
      },
      {
        code: 'subscription.updated',
        label: 'Status Langganan Diperbarui',
        category: 'Langganan',
        description: 'Terkirim saat paket atau status langganan organisasi berubah.',
      },
    ];
  }
}
