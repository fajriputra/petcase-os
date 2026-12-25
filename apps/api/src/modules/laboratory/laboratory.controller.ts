import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { AddLabResultDto, AddLabSampleDto, CreateLabOrderDto } from './laboratory.dto';
import { LaboratoryService } from './laboratory.service';

@Controller('laboratory')
@RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
export class LaboratoryController {
  constructor(private readonly lab: LaboratoryService) {}

  @Get('orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('laboratory.read')
  listOrders(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.lab.listOrders(auth, { status, q, page, page_size: pageSize });
  }

  @Post('orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('laboratory.manage')
  createOrder(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateLabOrderDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.lab.createOrder(auth, dto, meta.correlationId);
  }

  @Get('orders/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('laboratory.read')
  getOrder(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.lab.getOrder(auth, id);
  }

  @Post('orders/:id/samples')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('laboratory.manage')
  addSample(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: AddLabSampleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.lab.addSample(auth, id, dto, meta.correlationId);
  }

  @Post('orders/:id/results')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('laboratory.manage')
  addResult(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: AddLabResultDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.lab.addResult(auth, id, dto, meta.correlationId);
  }

  @Post('orders/:id/verify')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('laboratory.verify')
  verifyOrder(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.lab.verifyOrder(auth, id, meta.correlationId);
  }
}
