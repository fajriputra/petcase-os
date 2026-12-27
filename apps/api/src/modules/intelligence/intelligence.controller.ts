import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import {
  ComputeDemandForecastDto,
  CreateAiDraftDto,
  IngestSupplierEdiDto,
  ReviewAiDraftDto,
} from './intelligence.dto';
import { IntelligenceService } from './intelligence.service';

@Controller('intelligence')
@RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
export class IntelligenceController {
  constructor(private readonly service: IntelligenceService) {}

  @Get('ai/status')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  getAiStatus() {
    return this.service.getAiStatus();
  }

  @Get('ai/logs')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listAiLogs(@CurrentAuth() auth: AuthContext) {
    return this.service.listAiLogs(auth);
  }

  @Post('ai/draft')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  @PublicRateLimit({ keyPrefix: 'intelligence-ai-draft', limit: 20, windowSeconds: 300 })
  createAiDraft(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateAiDraftDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.createAiDraft(auth, dto, meta.correlationId);
  }

  @Post('ai/logs/:id/review')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  reviewAiDraft(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: ReviewAiDraftDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.reviewAiDraft(auth, id, dto, meta.correlationId);
  }

  @Get('forecasts')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listForecasts(@CurrentAuth() auth: AuthContext) {
    return this.service.listDemandForecasts(auth);
  }

  @Post('forecasts/compute')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  computeForecasts(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ComputeDemandForecastDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.computeDemandForecasts(auth, dto, meta.correlationId);
  }

  @Get('edi/messages')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listEdiMessages(@CurrentAuth() auth: AuthContext) {
    return this.service.listEdiMessages(auth);
  }

  @Post('edi/export-po/:poId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  exportPoEdi(
    @CurrentAuth() auth: AuthContext,
    @Param('poId') poId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.exportPurchaseOrderEdi(auth, poId, meta.correlationId);
  }

  @Post('edi/ingest-asn')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  ingestAsn(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: IngestSupplierEdiDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.ingestSupplierEdi(auth, dto, meta.correlationId);
  }
}
