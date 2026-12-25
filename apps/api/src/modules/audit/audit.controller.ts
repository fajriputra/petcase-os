import { Controller, Get, Query } from '@nestjs/common';
import {
  CurrentAuth,
  PrincipalSurface,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { AuditService } from './audit.service';

@Controller('audit-logs')
@PrincipalSurface('PLATFORM_ADMIN')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.audit.read')
  listAuditLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('action') action?: string,
    @Query('outcome') outcome?: string,
    @Query('q') q?: string,
    @Query('limit') limitRaw?: string,
    @Query('cursor') cursor?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.auditService.listAuditLogsEnvelope(auth, {
      action,
      outcome,
      q,
      limitRaw,
      cursor,
      page,
      pageSize,
    });
  }
}
