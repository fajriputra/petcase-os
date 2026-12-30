import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import {
  ComputeDemandForecastDto,
  CreateAiDraftDto,
  IngestSupplierEdiDto,
  ReviewAiDraftDto,
  UpdateSupplierEdiDto,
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
  listAiLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('assist_kind') assistKind?: string,
    @Query('review_status') reviewStatus?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listAiLogs(auth, {
      q,
      assist_kind: assistKind,
      review_status: reviewStatus,
      page,
      page_size: pageSize,
    });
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
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAiDraftDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.reviewAiDraft(auth, id, dto, meta.correlationId);
  }

  @Get('forecasts/warehouses')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listForecastWarehouses(@CurrentAuth() auth: AuthContext) {
    return this.service.listForecastWarehouses(auth);
  }

  @Get('forecasts')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listForecasts(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('warehouse_id', new ParseUUIDPipe({ optional: true })) warehouseId?: string,
    @Query('needs_reorder_only') needsReorderOnly?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listDemandForecasts(auth, {
      q,
      warehouse_id: warehouseId,
      needs_reorder_only: needsReorderOnly,
      page,
      page_size: pageSize,
    });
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

  @Get('edi/eligible-purchase-orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listEligibleEdiPurchaseOrders(@CurrentAuth() auth: AuthContext) {
    return this.service.listEligibleEdiPurchaseOrders(auth);
  }

  @Get('edi/suppliers')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listEdiSuppliers(@CurrentAuth() auth: AuthContext) {
    return this.service.listEdiSuppliers(auth);
  }

  @Get('edi/messages')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.read')
  listEdiMessages(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('direction') direction?: string,
    @Query('message_type') messageType?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listEdiMessages(auth, {
      q,
      direction,
      message_type: messageType,
      status,
      page,
      page_size: pageSize,
    });
  }

  @Post('edi/export-po/:poId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  exportPoEdi(
    @CurrentAuth() auth: AuthContext,
    @Param('poId', ParseUUIDPipe) poId: string,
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

  @Patch('edi/messages/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  updateEdiMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierEdiDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.updateSupplierEdi(auth, id, dto, meta.correlationId);
  }

  @Delete('edi/messages/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('intelligence.manage')
  deleteEdiMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.deleteSupplierEdi(auth, id, meta.correlationId);
  }
}
