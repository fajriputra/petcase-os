import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { CreatePortalReviewDto, LinkPhoneDto } from './portal.dto';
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

  @Post('link-phone')
  @HttpCode(HttpStatus.OK)
  linkPhone(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: LinkPhoneDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.portal.linkPhone(auth, dto, meta.correlationId || undefined);
  }

  @Get('pets')
  listPets(@CurrentAuth() auth: AuthContext) {
    return this.portal.listPets(auth);
  }

  @Get('pets/:petId/health-passport')
  getPetHealthPassport(@CurrentAuth() auth: AuthContext, @Param('petId') petId: string) {
    return this.portal.getPetHealthPassport(auth, petId);
  }

  @Get('grooming-live')
  listGroomingLive(@CurrentAuth() auth: AuthContext) {
    return this.portal.listGroomingLive(auth);
  }

  @Get('boarding-photos')
  listBoardingPhotos(@CurrentAuth() auth: AuthContext) {
    return this.portal.listBoardingPhotos(auth);
  }

  @Get('orders')
  listOrders(@CurrentAuth() auth: AuthContext) {
    return this.portal.listOrders(auth);
  }

  @Get('bookings')
  listBookings(@CurrentAuth() auth: AuthContext) {
    return this.portal.listBookings(auth);
  }

  @Get('membership-cards')
  listMembershipCards(@CurrentAuth() auth: AuthContext) {
    return this.portal.listMembershipCards(auth);
  }

  @Post('reviews')
  createVerifiedReview(@CurrentAuth() auth: AuthContext, @Body() dto: CreatePortalReviewDto) {
    return this.portal.createVerifiedReview(auth, dto);
  }
}
