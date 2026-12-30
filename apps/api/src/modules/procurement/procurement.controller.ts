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
import {
  CreatePurchaseOrderDto,
  CreateSupplierDto,
  CreateSupplierReturnDto,
  PoVersionDto,
  ReceivePurchaseOrderDto,
  UpdatePurchaseOrderDto,
  UpdateSupplierDto,
  UpdateSupplierReturnDto,
} from './procurement.dto';
import { ProcurementService } from './procurement.service';

@Controller()
@RequireEntitlement('module.procurement', { allowReadOnlyOnLapse: true })
export class ProcurementController {
  constructor(private readonly procurement: ProcurementService) {}

  @Get('suppliers')
  @RouteScope('ORG_WIDE')
  @RequirePermission([
    'procurement.supplier.manage',
    'procurement.po.manage',
    'procurement.po.approve',
    'procurement.receive',
  ])
  listSuppliers(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.procurement.listSuppliers(auth, { q, page, page_size: pageSize });
  }

  @Post('suppliers')
  @RouteScope('ORG_WIDE')
  @RequirePermission('procurement.supplier.manage')
  @HttpCode(HttpStatus.CREATED)
  createSupplier(@CurrentAuth() auth: AuthContext, @Body() dto: CreateSupplierDto) {
    return this.procurement.createSupplier(auth, dto);
  }

  @Patch('suppliers/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('procurement.supplier.manage')
  updateSupplier(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.procurement.updateSupplier(auth, id, dto);
  }

  @Delete('suppliers/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('procurement.supplier.manage')
  deleteSupplier(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.procurement.deleteSupplier(auth, id);
  }

  @Get('purchase-orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission(['procurement.po.manage', 'procurement.po.approve', 'procurement.receive'])
  listPurchaseOrders(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.procurement.listPurchaseOrders(auth, { page, page_size: pageSize });
  }

  @Post('purchase-orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.po.manage')
  @HttpCode(HttpStatus.CREATED)
  createPurchaseOrder(@CurrentAuth() auth: AuthContext, @Body() dto: CreatePurchaseOrderDto) {
    return this.procurement.createPurchaseOrder(auth, dto);
  }

  @Patch('purchase-orders/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.po.manage')
  updatePurchaseOrder(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePurchaseOrderDto,
  ) {
    return this.procurement.updatePurchaseOrder(auth, id, dto);
  }

  @Delete('purchase-orders/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.po.manage')
  deletePurchaseOrder(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.procurement.deletePurchaseOrder(auth, id);
  }

  @Post('purchase-orders/:id/approve')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.po.approve')
  @HttpCode(HttpStatus.OK)
  approvePurchaseOrder(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PoVersionDto,
  ) {
    return this.procurement.approvePurchaseOrder(auth, id, dto);
  }

  @Post('purchase-orders/:id/receive')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  @HttpCode(HttpStatus.CREATED)
  receivePurchaseOrder(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceivePurchaseOrderDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.procurement.receivePurchaseOrder(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('supplier-returns')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  listSupplierReturns(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.procurement.listSupplierReturns(auth, { page, page_size: pageSize });
  }

  @Post('supplier-returns')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  @HttpCode(HttpStatus.CREATED)
  createSupplierReturn(@CurrentAuth() auth: AuthContext, @Body() dto: CreateSupplierReturnDto) {
    return this.procurement.createSupplierReturn(auth, dto);
  }

  @Patch('supplier-returns/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  updateSupplierReturn(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierReturnDto,
  ) {
    return this.procurement.updateSupplierReturn(auth, id, dto);
  }

  @Delete('supplier-returns/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  deleteSupplierReturn(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.procurement.deleteSupplierReturn(auth, id);
  }

  @Post('supplier-returns/:id/ship')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('procurement.receive')
  @HttpCode(HttpStatus.OK)
  shipSupplierReturn(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.procurement.shipSupplierReturn(
      auth,
      id,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }
}
