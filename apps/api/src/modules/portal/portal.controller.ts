import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { CreatePortalReviewDto, LinkPhoneDto, RequestPhoneLinkOtpDto } from './portal.dto';
import { PortalService } from './portal.service';

@Controller('portal/me')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('dashboard')
  getDashboard(@CurrentAuth() auth: AuthContext) {
    return this.portal.getDashboard(auth);
  }

  @Post('link-phone/request-otp')
  @PublicRateLimit({ keyPrefix: 'portal-link-phone-otp', limit: 5, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  requestPhoneLinkOtp(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: RequestPhoneLinkOtpDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.portal.requestPhoneLinkOtp(auth, dto, meta.correlationId || undefined);
  }

  @Post('link-phone')
  @PublicRateLimit({ keyPrefix: 'portal-link-phone', limit: 5, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  linkPhone(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: LinkPhoneDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.portal.linkPhone(auth, dto, meta.correlationId || undefined);
  }

  @Get('pets')
  listPets(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listPets(auth, { page, page_size: pageSize });
  }

  @Get('pets/:petId/health-passport')
  getPetHealthPassport(
    @CurrentAuth() auth: AuthContext,
    @Param('petId', ParseUUIDPipe) petId: string,
  ) {
    return this.portal.getPetHealthPassport(auth, petId);
  }

  @Get('grooming-live')
  listGroomingLive(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listGroomingLive(auth, { page, page_size: pageSize });
  }

  @Get('boarding-photos')
  listBoardingPhotos(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listBoardingPhotos(auth, { page, page_size: pageSize });
  }

  @Get('orders')
  listOrders(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listOrders(auth, { page, page_size: pageSize });
  }

  @Get('bookings')
  listBookings(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listBookings(auth, { page, page_size: pageSize });
  }

  @Get('pos-sales')
  listPosSales(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listPosSales(auth, { page, page_size: pageSize });
  }

  @Get('membership-cards')
  listMembershipCards(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.portal.listMembershipCards(auth, { page, page_size: pageSize });
  }

  @Post('reviews')
  @PublicRateLimit({ keyPrefix: 'portal-reviews', limit: 10, windowSeconds: 900 })
  createVerifiedReview(@CurrentAuth() auth: AuthContext, @Body() dto: CreatePortalReviewDto) {
    return this.portal.createVerifiedReview(auth, dto);
  }
}
