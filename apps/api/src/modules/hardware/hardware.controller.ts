import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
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
  PublicEndpoint,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import {
  BridgeEventLogDto,
  BridgeHeartbeatDto,
  CreateBranchDeviceDto,
  CreateBridgeTokenDto,
  UpdateBranchDeviceDto,
} from './hardware.dto';
import { HardwareService } from './hardware.service';

@Controller('hardware/devices')
@RouteScope('BRANCH_SCOPED')
export class HardwareDevicesController {
  constructor(private readonly hardware: HardwareService) {}

  @Get()
  @RequirePermission('org.branch.read')
  listDevices(
    @CurrentAuth() auth: AuthContext,
    @Query('category') category?: string,
    @Query('active_only') activeOnly?: string,
  ) {
    return this.hardware.listBranchDevices(auth, { category, active_only: activeOnly });
  }

  @Post()
  @RequirePermission('org.branch.manage')
  createDevice(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBranchDeviceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hardware.createDevice(auth, dto, meta.correlationId || undefined);
  }

  @Patch(':id')
  @RequirePermission('org.branch.manage')
  updateDevice(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDeviceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hardware.updateDevice(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete(':id')
  @RequirePermission('org.branch.manage')
  deleteDevice(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hardware.deleteDevice(auth, id, meta.correlationId || undefined);
  }

  @Post(':id/test')
  @RequirePermission('org.branch.manage')
  @HttpCode(HttpStatus.OK)
  runTest(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hardware.runDeviceTest(auth, id);
  }

  @Get(':id/events')
  @RequirePermission('org.branch.read')
  listEvents(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.hardware.listDeviceEvents(auth, id, { page, page_size: pageSize });
  }

  @Post('bridge-tokens')
  @RequirePermission('org.branch.manage')
  createBridgeToken(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBridgeTokenDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hardware.createBridgeToken(auth, dto, meta.correlationId || undefined);
  }

  @Delete('bridge-tokens/:tokenId')
  @RequirePermission('org.branch.manage')
  revokeBridgeToken(
    @CurrentAuth() auth: AuthContext,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hardware.revokeBridgeToken(auth, tokenId, meta.correlationId || undefined);
  }
}

@Controller('hardware/bridge')
export class HardwareBridgeController {
  constructor(private readonly hardware: HardwareService) {}

  @Post('heartbeat')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'hw-bridge-hb', limit: 60, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  heartbeat(
    @Headers('x-organization-id') orgId = '',
    @Headers('x-bridge-token') bridgeToken = '',
    @Body() dto: BridgeHeartbeatDto,
  ) {
    return this.hardware.processBridgeHeartbeat(orgId, bridgeToken, dto);
  }

  @Post('events')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'hw-bridge-ev', limit: 120, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  recordEvent(
    @Headers('x-organization-id') orgId = '',
    @Headers('x-bridge-token') bridgeToken = '',
    @Body() dto: BridgeEventLogDto,
  ) {
    return this.hardware.recordBridgeEvent(orgId, bridgeToken, dto);
  }
}
