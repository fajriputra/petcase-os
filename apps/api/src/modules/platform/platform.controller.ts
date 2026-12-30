import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { AuditService } from '../audit/audit.service';
import {
  ModerateArticleDto,
  ResolveArticleReportDto,
  ToggleOrgAutoPublishArticlesDto,
} from './articles-editorial.dto';
import { ArticlesEditorialService } from './articles-editorial.service';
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
    private readonly articlesEditorial: ArticlesEditorialService,
    private readonly audit: AuditService,
  ) {}

  @Get('overview')
  getGlobalOverview() {
    return this.platformCms.getGlobalOverview();
  }

  @Get('organizations/options')
  listOrganizationOptions(@Query('q') q?: string) {
    return this.platformCms.listOrganizationOptions(q);
  }

  @Get('audit-logs')
  listGlobalAuditLogs(
    @Query('organization_id') organizationId?: string,
    @Query('action') action?: string,
    @Query('outcome') outcome?: string,
    @Query('q') q?: string,
    @Query('date_from') dateFrom?: string,
    @Query('date_to') dateTo?: string,
    @Query('limit') limitRaw?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listGlobalAuditLogs({
      organization_id: organizationId,
      action,
      outcome,
      q,
      date_from: dateFrom,
      date_to: dateTo,
      limit: limitRaw ? Number(limitRaw) : undefined,
      page,
      page_size: pageSize,
    });
  }

  @Get('audit-logs/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportGlobalAuditLogsCsv(
    @CurrentAuth() auth: AuthContext,
    @RequestMeta() meta: RequestMetaContext,
    @Query('organization_id') organizationId: string | undefined,
    @Query('action') action: string | undefined,
    @Query('outcome') outcome: string | undefined,
    @Query('q') q: string | undefined,
    @Query('date_from') dateFrom: string | undefined,
    @Query('date_to') dateTo: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.platformCms.exportGlobalAuditLogsCsv({
      organization_id: organizationId,
      action,
      outcome,
      q,
      date_from: dateFrom,
      date_to: dateTo,
    });
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_AUDIT_LOGS_EXPORTED',
      resourceType: 'AuditLog',
      resourceId: organizationId?.trim() || 'GLOBAL',
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        filename: file.filename,
        organization_id: organizationId?.trim() || null,
        action_filter: action?.trim() || null,
        outcome_filter: outcome?.trim() || null,
        date_from: dateFrom?.trim() || null,
        date_to: dateTo?.trim() || null,
        has_search_query: Boolean(q?.trim()),
      },
    });
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.content);
  }

  @Get('tenants')
  listPlatformTenants(
    @Query('q') q?: string,
    @Query('business_type') businessType?: string,
    @Query('subscription_status') subscriptionStatus?: string,
    @Query('featured_only') featuredOnly?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listPlatformTenants({
      q,
      business_type: businessType,
      subscription_status: subscriptionStatus,
      featured_only: featuredOnly,
      page,
      page_size: pageSize,
    });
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

  @Patch('tenants/:orgId/auto-publish-articles')
  toggleOrgAutoPublishArticles(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: ToggleOrgAutoPublishArticlesDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articlesEditorial.toggleOrgAutoPublishArticles(
      auth,
      orgId,
      dto.enabled,
      meta.correlationId || undefined,
    );
  }

  @Get('cms/articles')
  listCmsArticles(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('moderation_status') moderationStatus?: string,
    @Query('author_type') authorType?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listAllArticlesAdmin({
      category,
      status,
      moderation_status: moderationStatus,
      author_type: authorType,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('cms/articles/:id/moderate')
  @HttpCode(HttpStatus.OK)
  moderateCmsArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articlesEditorial.moderateArticle(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('cms/article-reports')
  listCmsArticleReports(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.articlesEditorial.listArticleReports({
      status,
      page,
      page_size: pageSize,
    });
  }

  @Patch('cms/article-reports/:id')
  resolveCmsArticleReport(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveArticleReportDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articlesEditorial.resolveArticleReport(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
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
  listAccessGrants(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformService.listAccessGrants(auth, { q, page, page_size: pageSize });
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
