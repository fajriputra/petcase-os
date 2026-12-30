import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  AllowInactiveBranch,
  CurrentAuth,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  CreateBranchDto,
  CreateBranchHolidayDto,
  CreateDepartmentDto,
  CreateOrganizationDto,
  ReplaceOperatingHoursDto,
  UpdateBranchDto,
  UpdateBranchStaticQrisDto,
  UpdateDepartmentDto,
  UpdateOrganizationDto,
  UpdateOrganizationLogoDto,
} from './organizations.dto';
import { OrganizationsService } from './organizations.service';

@Controller()
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post('organizations')
  @RouteScope('AUTH_ONLY')
  createOrganization(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateOrganizationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.createOrganization(auth, dto, meta.correlationId || undefined);
  }

  @Get('organizations/current')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.read')
  getCurrentOrganization(@CurrentAuth() auth: AuthContext) {
    return this.organizationsService.getCurrentOrganization(auth.organizationId as string);
  }

  @Get('organizations/current/overview')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  getOrganizationOverview(@CurrentAuth() auth: AuthContext) {
    return this.organizationsService.getOrganizationOverview(auth);
  }

  @Patch('organizations/current')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.update')
  updateCurrentOrganization(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateOrganizationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.updateCurrentOrganization(
      auth,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Put('organizations/current/logo')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.settings.update')
  updateOrganizationLogo(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateOrganizationLogoDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.updateOrganizationLogo(
      auth,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('branches')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listBranches(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('is_active') isActive?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.organizationsService.listBranches(auth, {
      q,
      is_active: isActive,
      page,
      page_size: pageSize,
    });
  }

  @Post('branches')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.manage')
  createBranch(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBranchDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.createBranch(auth, dto, meta.correlationId || undefined);
  }

  @Patch('branches/:branchId')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.manage')
  updateBranch(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.updateBranch(
      auth,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('branches/:branchId/operating-hours')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.read')
  getOperatingHours(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.organizationsService.getOperatingHours(auth.organizationId as string, branchId);
  }

  @Put('branches/:branchId/operating-hours')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.manage')
  replaceOperatingHours(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: ReplaceOperatingHoursDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.replaceOperatingHours(
      auth,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('branches/:branchId/holidays')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.read')
  listHolidays(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.organizationsService.listHolidays(auth.organizationId as string, branchId, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('branches/:branchId/holidays')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.manage')
  createHoliday(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: CreateBranchHolidayDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.createHoliday(
      auth,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Delete('branches/:branchId/holidays/:holidayId')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.manage')
  deleteHoliday(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('holidayId', ParseUUIDPipe) holidayId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.deleteHoliday(
      auth,
      branchId,
      holidayId,
      meta.correlationId || undefined,
    );
  }

  @Put('branches/:branchId/static-qris')
  @RouteScope('BRANCH_SCOPED')
  @AllowInactiveBranch()
  @RequirePermission('org.branch.manage')
  updateBranchStaticQris(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchStaticQrisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.updateBranchStaticQris(
      auth,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('branches/:branchId/departments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('org.department.read')
  listDepartments(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.organizationsService.listDepartments(auth.organizationId as string, branchId, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('branches/:branchId/departments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('org.department.manage')
  createDepartment(
    @CurrentAuth() auth: AuthContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: CreateDepartmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.createDepartment(
      auth,
      branchId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Patch('departments/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('org.department.manage')
  updateDepartment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.organizationsService.updateDepartment(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }
}
