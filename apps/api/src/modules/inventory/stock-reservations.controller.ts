import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { CreateStockReservationDto } from './stock-reservations.dto';
import { StockReservationsService } from './stock-reservations.service';

@Controller('inventory/reservations')
@RequireEntitlement('module.inventory', { allowReadOnlyOnLapse: true })
export class StockReservationsController {
  constructor(private readonly reservations: StockReservationsService) {}

  @Get()
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('inventory.stock.read')
  list(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.reservations.list(auth, status, { q, page, page_size: pageSize });
  }

  @Post()
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('inventory.movement.adjust')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateStockReservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.reservations.create(auth, dto, meta.correlationId);
  }

  @Post(':id/release')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('inventory.movement.adjust')
  release(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.reservations.release(auth, id, meta.correlationId);
  }
}
