import {
  type ArgumentMetadata,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  type PipeTransform,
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
  CorrectStockMovementDto,
  CreateProductDto,
  CreateProductVariantInputDto,
  CreateStockCountDto,
  CreateStockTransferDto,
  CreateWarehouseDto,
  CreateWarehouseLocationDto,
  ListProductsQueryDto,
  ListStockMovementsQueryDto,
  ReverseStockMovementDto,
  StockAdjustmentDto,
  StockVersionDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateStockCountLinesDto,
  UpdateStockTransferDto,
  UpdateWarehouseDto,
  UpdateWarehouseLocationDto,
  UploadProductImageDto,
} from './inventory.dto';
import { InventoryService } from './inventory.service';

/**
 * Memvalidasi parameter query `branch_id` pada GET /warehouses:
 * mengizinkan sentinel kanonis `ACTIVE` / `CENTRAL` (digunakan UI penyesuaian stok)
 * dan menegakkan ParseUUIDPipe ketat untuk nilai lainnya (menolak input tidak valid dengan 400).
 */
class ParseWarehouseBranchFilterPipe implements PipeTransform<
  string | undefined,
  Promise<string | undefined>
> {
  private readonly uuidPipe = new ParseUUIDPipe({ optional: true });

  async transform(
    value: string | undefined,
    metadata: ArgumentMetadata,
  ): Promise<string | undefined> {
    if (value === undefined || value.trim() === '') {
      return undefined;
    }
    const upper = value.trim().toUpperCase();
    if (upper === 'ACTIVE' || upper === 'CENTRAL') {
      return upper;
    }
    return this.uuidPipe.transform(value.trim(), metadata);
  }
}

@Controller()
@RequireEntitlement('module.inventory', { allowReadOnlyOnLapse: true })
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('products')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['inventory.catalog.read', 'inventory.stock.read', 'finance.invoice.manage'])
  listProducts(@CurrentAuth() auth: AuthContext, @Query() query: ListProductsQueryDto = {}) {
    return this.inventory.listProducts(
      auth,
      query.q ?? query.search,
      query.kind,
      query.page,
      query.page_size,
      query.warehouse_id,
    );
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

  @Delete('products/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  deleteProduct(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.deleteProduct(auth, id);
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

  @Delete('product-variants/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  deleteVariant(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.deleteProductVariant(auth, id);
  }

  @Get('warehouses')
  @RouteScope('ORG_WIDE')
  @RequirePermission([
    'inventory.stock.read',
    'inventory.warehouse.manage',
    'inventory.count.execute',
    'inventory.transfer.manage',
  ])
  listWarehouses(
    @CurrentAuth() auth: AuthContext,
    @Query('branch_id', new ParseWarehouseBranchFilterPipe()) branchId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listWarehouses(auth, {
      branch_id: branchId,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('warehouses')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  @HttpCode(HttpStatus.CREATED)
  createWarehouse(@CurrentAuth() auth: AuthContext, @Body() dto: CreateWarehouseDto) {
    return this.inventory.createWarehouse(auth, dto);
  }

  @Patch('warehouses/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  updateWarehouse(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWarehouseDto,
  ) {
    return this.inventory.updateWarehouse(auth, id, dto);
  }

  @Delete('warehouses/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  deleteWarehouse(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.deleteWarehouse(auth, id);
  }

  @Get('warehouses/:id/locations')
  @RouteScope('ORG_WIDE')
  @RequirePermission([
    'inventory.stock.read',
    'inventory.warehouse.manage',
    'inventory.count.execute',
    'inventory.transfer.manage',
  ])
  listWarehouseLocations(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.listWarehouseLocations(auth, id, {
      q,
      page,
      page_size: pageSize,
    });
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

  @Patch('warehouses/:warehouseId/locations/:locationId')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  updateWarehouseLocation(
    @CurrentAuth() auth: AuthContext,
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
    @Body() dto: UpdateWarehouseLocationDto,
  ) {
    return this.inventory.updateWarehouseLocation(auth, warehouseId, locationId, dto);
  }

  @Delete('warehouses/:warehouseId/locations/:locationId')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.warehouse.manage')
  deleteWarehouseLocation(
    @CurrentAuth() auth: AuthContext,
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ) {
    return this.inventory.deleteWarehouseLocation(auth, warehouseId, locationId);
  }

  @Get('inventory/balances')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  listBalances(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id', new ParseUUIDPipe({ optional: true })) warehouseId?: string,
    @Query('product_variant_id', new ParseUUIDPipe({ optional: true })) productVariantId?: string,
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
    @Query() query: ListStockMovementsQueryDto = {},
  ) {
    return this.inventory.listMovements(auth, query.warehouse_id, query.product_variant_id, {
      q: query.q,
      movement_type: query.movement_type,
      date_from: query.date_from,
      date_to: query.date_to,
      page: query.page,
      page_size: query.page_size,
    });
  }

  @Post('inventory/movements/:id/reverse')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.movement.adjust')
  @HttpCode(HttpStatus.OK)
  reverseStockMovement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseStockMovementDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.reverseStockMovement(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Post('inventory/movements/:id/correct')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.movement.adjust')
  @HttpCode(HttpStatus.OK)
  correctStockMovement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorrectStockMovementDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.inventory.correctStockMovement(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('inventory/valuation-fifo-wac')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.stock.read')
  getValuationFifoWac(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id', new ParseUUIDPipe({ optional: true })) warehouseId?: string,
    @Query('product_variant_id', new ParseUUIDPipe({ optional: true })) productVariantId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.inventory.getValuationFifoWac(auth, warehouseId, productVariantId, {
      q,
      page,
      page_size: pageSize,
    });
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
  @RequirePermission([
    'inventory.stock.read',
    'inventory.count.execute',
    'inventory.count.approve',
  ])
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
  @RequirePermission([
    'inventory.stock.read',
    'inventory.count.execute',
    'inventory.count.approve',
  ])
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
  @RequirePermission(['inventory.stock.read', 'inventory.transfer.manage'])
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

  @Patch('stock-transfers/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.transfer.manage')
  updateStockTransfer(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStockTransferDto,
  ) {
    return this.inventory.updateStockTransfer(auth, id, dto);
  }

  @Delete('stock-transfers/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.transfer.manage')
  deleteStockTransfer(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inventory.deleteStockTransfer(auth, id);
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
