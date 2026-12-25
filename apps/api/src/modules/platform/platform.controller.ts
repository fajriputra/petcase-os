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
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  UpdateBranchFeaturedAdDto,
  UpdateCmsArticleDto,
  UpdatePlatformPlanDto,
  UpdatePlatformSiteSettingDto,
  UpsertCmsArticleDto,
} from './platform-cms.dto';
import { PlatformCmsService } from './platform-cms.service';
import { CreatePlatformAccessGrantDto } from './platform.dto';
import { PlatformService } from './platform.service';

@Controller('platform')
@PrincipalSurface('PLATFORM_ADMIN')
@RouteScope('AUTH_ONLY')
export class PlatformController {
  constructor(
    private readonly platformService: PlatformService,
    private readonly platformCms: PlatformCmsService,
  ) {}

  @Get('overview')
  getGlobalOverview() {
    return this.platformCms.getGlobalOverview();
  }

  @Get('audit-logs')
  listGlobalAuditLogs(
    @Query('organization_id') organizationId?: string,
    @Query('action') action?: string,
    @Query('outcome') outcome?: string,
    @Query('q') q?: string,
    @Query('limit') limitRaw?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listGlobalAuditLogs({
      organization_id: organizationId,
      action,
      outcome,
      q,
      limit: limitRaw ? Number(limitRaw) : undefined,
      page,
      page_size: pageSize,
    });
  }

  @Get('tenants')
  listPlatformTenants(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listPlatformTenants({ q, page, page_size: pageSize });
  }

  @Patch('tenants/:orgId/branches/:branchId/featured')
  updateBranchFeaturedAd(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchFeaturedAdDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.updateBranchFeaturedAd(
      auth,
      orgId,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('cms/articles')
  listCmsArticles(
    @Query('category') category?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listAllArticlesAdmin({ category, q, page, page_size: pageSize });
  }

  @Post('cms/articles')
  createCmsArticle(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpsertCmsArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.createCmsArticle(auth, dto, meta.correlationId || undefined);
  }

  @Patch('cms/articles/:id')
  updateCmsArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCmsArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.updateCmsArticle(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('cms/articles/:id')
  deleteCmsArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.deleteCmsArticle(auth, id, meta.correlationId || undefined);
  }

  @Get('cms/settings')
  getAdminCmsSettings() {
    return this.platformCms.getAdminCmsSettings();
  }

  @Put('cms/settings/:key')
  updateSiteSetting(
    @CurrentAuth() auth: AuthContext,
    @Param('key') key: string,
    @Body() dto: UpdatePlatformSiteSettingDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.updateSiteSetting(auth, key, dto, meta.correlationId || undefined);
  }

  @Patch('plans/:code')
  updatePlatformPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('code') code: string,
    @Body() dto: UpdatePlatformPlanDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformCms.updatePlatformPlan(auth, code, dto, meta.correlationId || undefined);
  }

  @Get('access-grants')
  listAccessGrants(@CurrentAuth() auth: AuthContext) {
    return this.platformService.listAccessGrants(auth);
  }

  @Post('access-grants')
  createAccessGrant(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePlatformAccessGrantDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformService.createAccessGrant(auth, dto, meta.correlationId || undefined);
  }

  @Post('access-grants/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revokeAccessGrant(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformService.revokeAccessGrant(auth, id, meta.correlationId || undefined);
  }

  @Get('organizations/:orgId/diagnostics')
  getOrganizationDiagnostics(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query('include_clinical') includeClinicalRaw: string | undefined,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformService.getOrganizationDiagnosticsFromQuery(
      auth,
      orgId,
      includeClinicalRaw,
      meta.correlationId || undefined,
    );
  }

  @Post('workers/run-cycle')
  @HttpCode(HttpStatus.OK)
  runWorkersMaintenanceCycle(
    @CurrentAuth() auth: AuthContext,
    @Query('bypass_quiet_hours') bypassQuietHoursRaw: string | undefined,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.platformService.runWorkerMaintenanceCycle(
      auth,
      bypassQuietHoursRaw,
      meta.correlationId || undefined,
    );
  }
}
