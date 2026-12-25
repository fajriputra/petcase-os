import {
  Body,
  Controller,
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
  CreateProductDto,
  CreateProductVariantInputDto,
  CreateStockCountDto,
  CreateStockTransferDto,
  CreateWarehouseDto,
  CreateWarehouseLocationDto,
  StockAdjustmentDto,
  StockVersionDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateStockCountLinesDto,
  UploadProductImageDto,
} from './inventory.dto';
import { InventoryService } from './inventory.service';

@Controller()
@RequireEntitlement('module.inventory', { allowReadOnlyOnLapse: true })
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('products')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.read')
  listProducts(
    @CurrentAuth() auth: AuthContext,
    @Query('search') search?: string,
    @Query('q') q?: string,
    @Query('kind') kind?: string,
    @Query('warehouse_id') warehouseId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listProducts(auth, q ?? search, kind, page, pageSize, warehouseId);
  }

  @Post('products/upload-image')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  uploadProductImage(@CurrentAuth() auth: AuthContext, @Body() dto: UploadProductImageDto) {
    return this.inventory.uploadProductImage(auth, dto);
  }

  @Post('products')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  createProduct(@CurrentAuth() auth: AuthContext, @Body() dto: CreateProductDto) {
    return this.inventory.createProduct(auth, dto);
  }

  @Patch('products/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  updateProduct(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.inventory.updateProduct(auth, id, dto);
  }

  @Post('products/:id/variants')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  addVariant(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateProductVariantInputDto,
  ) {
    return this.inventory.addProductVariant(auth, id, dto);
  }

  @Patch('product-variants/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  updateVariant(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductVariantDto,
  ) {
    return this.inventory.updateProductVariant(auth, id, dto);
  }

  @Get('warehouses')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listWarehouses(@CurrentAuth() auth: AuthContext) {
    return this.inventory.listWarehouses(auth);
  }

  @Post('warehouses')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  @HttpCode(HttpStatus.CREATED)
  createWarehouse(@CurrentAuth() auth: AuthContext, @Body() dto: CreateWarehouseDto) {
    return this.inventory.createWarehouse(auth, dto);
  }

  @Get('warehouses/:id/locations')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listWarehouseLocations(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.listWarehouseLocations(auth, id);
  }

  @Post('warehouses/:id/locations')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  @HttpCode(HttpStatus.CREATED)
  createWarehouseLocation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateWarehouseLocationDto,
  ) {
    return this.inventory.createWarehouseLocation(auth, id, dto);
  }

  @Get('inventory/balances')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listBalances(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id') warehouseId?: string,
    @Query('product_variant_id') productVariantId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listBalances(auth, warehouseId, productVariantId, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Get('inventory/movements')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listMovements(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id') warehouseId?: string,
    @Query('product_variant_id') productVariantId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listMovements(auth, warehouseId, productVariantId, {
      page,
      page_size: pageSize,
    });
  }

  @Get('inventory/valuation-fifo-wac')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  getValuationFifoWac(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id') warehouseId?: string,
    @Query('product_variant_id') productVariantId?: string,
  ) {
    return this.inventory.getValuationFifoWac(auth, warehouseId, productVariantId);
  }

  @Post('inventory/adjustments')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.movement.adjust')
  @HttpCode(HttpStatus.CREATED)
  postAdjustment(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: StockAdjustmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.postAdjustment(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('stock-counts')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listStockCounts(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listStockCounts(auth, { page, page_size: pageSize });
  }

  @Post('stock-counts')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.count.execute')
  @HttpCode(HttpStatus.CREATED)
  createStockCount(@CurrentAuth() auth: AuthContext, @Body() dto: CreateStockCountDto) {
    return this.inventory.createStockCount(auth, dto);
  }

  @Get('stock-counts/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  getStockCount(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.getStockCountById(auth, id);
  }

  @Put('stock-counts/:id/lines')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.count.execute')
  updateStockCountLines(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStockCountLinesDto,
  ) {
    return this.inventory.updateStockCountLines(auth, id, dto);
  }

  @Post('stock-counts/:id/submit')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.count.execute')
  @HttpCode(HttpStatus.OK)
  submitStockCount(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StockVersionDto,
  ) {
    return this.inventory.submitStockCount(auth, id, dto);
  }

  @Post('stock-counts/:id/approve')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.count.approve')
  @HttpCode(HttpStatus.OK)
  approveStockCount(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StockVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.approveStockCount(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('stock-transfers')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listStockTransfers(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listStockTransfers(auth, { page, page_size: pageSize });
  }

  @Post('stock-transfers')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.transfer.manage')
  @HttpCode(HttpStatus.CREATED)
  createStockTransfer(@CurrentAuth() auth: AuthContext, @Body() dto: CreateStockTransferDto) {
    return this.inventory.createStockTransfer(auth, dto);
  }

  @Post('stock-transfers/:id/ship')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.transfer.manage')
  @HttpCode(HttpStatus.OK)
  shipStockTransfer(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StockVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.shipStockTransfer(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('stock-transfers/:id/receive')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.transfer.manage')
  @HttpCode(HttpStatus.OK)
  receiveStockTransfer(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StockVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.receiveStockTransfer(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }
}
