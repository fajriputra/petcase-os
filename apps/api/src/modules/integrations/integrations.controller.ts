import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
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
import { IntegrationsService } from './integrations.service';

@Controller()
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get('integrations/credentials')
  @RouteScope('ORG_WIDE')
  @RequirePermission('integration.credential.manage')
  listCredentials(@CurrentAuth() auth: AuthContext) {
    return this.integrations.listCredentials(auth);
  }

  @Post('integrations/credentials')
  @RouteScope('ORG_WIDE')
  @RequirePermission('integration.credential.manage')
  createCredential(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateIntegrationCredentialDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.createCredential(auth, dto, meta.correlationId);
  }

  @Patch('integrations/credentials/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('integration.credential.manage')
  updateCredential(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIntegrationCredentialDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.updateCredential(auth, id, dto, meta.correlationId);
  }

  @Delete('integrations/credentials/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('integration.credential.manage')
  deleteCredential(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.deleteCredential(auth, id, meta.correlationId);
  }

  @Get('integrations/whatsapp')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.whatsapp.manage')
  listWhatsapp(@CurrentAuth() auth: AuthContext) {
    return this.integrations.listWhatsappChannels(auth);
  }

  @Post('integrations/whatsapp')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  createWhatsapp(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateWhatsappChannelDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.createWhatsappChannel(auth, dto, meta.correlationId);
  }

  @Patch('integrations/whatsapp/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  updateWhatsapp(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWhatsappChannelDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.updateWhatsappChannel(auth, id, dto, meta.correlationId);
  }

  @Post('integrations/whatsapp/:id/test')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  testWhatsapp(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestWhatsappSendDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.testWhatsappChannel(auth, id, dto, meta.correlationId);
  }

  @Get('integrations/whatsapp/:id/qr')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  getWhatsappQrPairing(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.getWhatsappQrPairing(auth, id);
  }

  @Post('integrations/whatsapp/:id/qr/confirm')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  @HttpCode(HttpStatus.OK)
  confirmWhatsappQrConnected(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrations.confirmWhatsappQrConnected(auth, id);
  }

  @Get('integrations/whatsapp/:id/anti-block')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.whatsapp.manage')
  getWhatsappAntiBlock(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.getWhatsappAntiBlockConfig(auth, id);
  }

  @Put('integrations/whatsapp/:id/anti-block')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  upsertWhatsappAntiBlock(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertWhatsappAntiBlockDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.upsertWhatsappAntiBlockConfig(auth, id, dto, meta.correlationId);
  }

  @Get('notification-templates')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.read')
  listTemplates(@CurrentAuth() auth: AuthContext) {
    return this.integrations.listNotificationTemplates(auth);
  }

  @Post('notification-templates')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.update')
  createTemplate(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateNotificationTemplateDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.createNotificationTemplate(auth, dto, meta.correlationId);
  }

  @Patch('notification-templates/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.update')
  updateTemplate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNotificationTemplateDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.updateNotificationTemplate(auth, id, dto, meta.correlationId);
  }

  @Get('webhook-endpoints/event-catalog')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.webhooks', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.webhook.manage')
  listWebhookEventCatalog() {
    return this.integrations.listWebhookEventCatalog();
  }

  @Get('webhook-endpoints')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.webhooks', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.webhook.manage')
  listWebhooks(@CurrentAuth() auth: AuthContext) {
    return this.integrations.listWebhookEndpoints(auth);
  }

  @Post('webhook-endpoints')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.webhooks')
  @RequirePermission('integration.webhook.manage')
  createWebhook(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateWebhookEndpointDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.createWebhookEndpoint(auth, dto, meta.correlationId);
  }

  @Patch('webhook-endpoints/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.webhooks')
  @RequirePermission('integration.webhook.manage')
  updateWebhook(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWebhookEndpointDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.updateWebhookEndpoint(auth, id, dto, meta.correlationId);
  }

  @Get('webhook-endpoints/:id/deliveries')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.webhooks', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.webhook.manage')
  listDeliveries(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.integrations.listWebhookDeliveries(auth, id, { page, page_size: pageSize });
  }

  @Get('integrations/reengagement/candidates')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.whatsapp.manage')
  listReengagementCandidates(
    @CurrentAuth() auth: AuthContext,
    @Query('inactive_days') inactiveDays?: string,
    @Query('segment_type') segmentType?: string,
  ) {
    return this.integrations.listReengagementCandidates(auth, inactiveDays, segmentType);
  }

  @Get('integrations/reengagement/campaigns')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.whatsapp.manage')
  listReengagementCampaigns(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.integrations.listReengagementCampaigns(auth, { page, page_size: pageSize });
  }

  @Post('integrations/reengagement/send')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  @HttpCode(HttpStatus.CREATED)
  sendReengagementCampaign(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: SendReengagementCampaignDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.sendReengagementCampaign(auth, dto, meta.correlationId);
  }

  @Get('integrations/reengagement/auto-schedule')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp', { allowReadOnlyOnLapse: true })
  @RequirePermission('integration.whatsapp.manage')
  getReengagementAutoSchedule(@CurrentAuth() auth: AuthContext) {
    return this.integrations.getReengagementAutoSchedule(auth);
  }

  @Put('integrations/reengagement/auto-schedule')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.whatsapp')
  @RequirePermission('integration.whatsapp.manage')
  upsertReengagementAutoSchedule(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpsertReengagementAutoScheduleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.integrations.upsertReengagementAutoSchedule(auth, dto, meta.correlationId);
  }
}
