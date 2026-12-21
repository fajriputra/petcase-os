import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { CreatePlatformAccessGrantDto } from './platform.dto';
import { PlatformService } from './platform.service';

@Controller('platform')
@PrincipalSurface('PLATFORM_ADMIN')
@RouteScope('AUTH_ONLY')
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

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
