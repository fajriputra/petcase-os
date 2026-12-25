import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  CreateRoleDto,
  InviteMemberDto,
  UpdateMembershipBranchesDto,
  UpdateMembershipDto,
  UpdateMembershipRolesDto,
  UpdateRoleDto,
} from './rbac.dto';
import { RbacService } from './rbac.service';

@Controller()
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('permissions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.role.read')
  listPermissions() {
    return this.rbacService.listPermissions();
  }

  @Get('roles')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.role.read')
  listRoles(@CurrentAuth() auth: AuthContext) {
    return this.rbacService.listRoles(auth.organizationId as string);
  }

  @Post('roles')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.role.manage')
  createRole(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateRoleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.createRole(auth, dto, meta.correlationId || undefined);
  }

  @Patch('roles/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.role.manage')
  updateRole(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.updateRole(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('memberships')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.membership.read')
  listMemberships(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.rbacService.listMemberships(auth.organizationId as string, {
      status,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('memberships/invite')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.membership.manage')
  inviteMember(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: InviteMemberDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.inviteMember(auth, dto, meta.correlationId || undefined);
  }

  @Patch('memberships/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.membership.manage')
  updateMembership(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.updateMembership(auth, id, dto, meta.correlationId || undefined);
  }

  @Put('memberships/:id/branches')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.membership.manage')
  updateMembershipBranches(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipBranchesDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.updateMembershipBranches(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Put('memberships/:id/roles')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.membership.manage')
  updateMembershipRoles(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipRolesDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.rbacService.updateMembershipRoles(auth, id, dto, meta.correlationId || undefined);
  }
}
