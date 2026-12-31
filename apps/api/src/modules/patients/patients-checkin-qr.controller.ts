import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PortalCheckinQrService } from '../portal/portal-checkin-qr.service';
import { RegisterCheckinQrDto, ResolveCheckinQrDto } from '../portal/portal-personal-pets.dto';

@Controller('patients/checkin-qr')
@RouteScope('BRANCH_SCOPED')
export class PatientsCheckinQrController {
  constructor(private readonly checkinQr: PortalCheckinQrService) {}

  @Post('resolve')
  @RequirePermission('customer.read')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ResolveCheckinQrDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.checkinQr.resolveForClinicStaff(auth, dto, meta.correlationId || undefined);
  }

  @Post('register')
  @RequirePermission('customer.manage')
  @HttpCode(HttpStatus.CREATED)
  register(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: RegisterCheckinQrDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.checkinQr.registerAtClinic(auth, dto, meta.correlationId || undefined);
  }
}
