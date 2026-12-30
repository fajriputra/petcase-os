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
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { BranchShowcaseService } from './branch-showcase.service';
import {
  AdvanceStorefrontOrderDto,
  DispatchCourierDto,
  RejectPublicBookingDto,
  ReplyBranchReviewDto,
  UpdateBranchGalleryPhotoDto,
  UploadBranchGalleryPhotoDto,
  UpsertBranchPublicProfileDto,
  UpsertGoogleReviewsConfigDto,
} from './ecommerce.dto';
import { EcommerceService } from './ecommerce.service';
import { GoogleReviewsSyncService } from './google-reviews-sync.service';

@Controller('ecommerce')
export class EcommerceController {
  constructor(
    private readonly ecommerce: EcommerceService,
    private readonly showcase: BranchShowcaseService,
    private readonly googleReviews: GoogleReviewsSyncService,
  ) {}

  @Get('store-profile')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.read')
  getStoreProfile(@CurrentAuth() auth: AuthContext) {
    return this.ecommerce.getBranchPublicProfile(auth);
  }

  @Put('store-profile')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  upsertStoreProfile(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpsertBranchPublicProfileDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.upsertBranchPublicProfile(auth, dto, meta.correlationId);
  }

  @Post('store-profile/gallery-photo')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  uploadGalleryPhoto(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UploadBranchGalleryPhotoDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.showcase.uploadGalleryPhoto(auth, dto, meta.correlationId);
  }

  @Patch('store-profile/gallery-photo/:photoId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  updateGalleryPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Body() dto: UpdateBranchGalleryPhotoDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.showcase.updateGalleryPhoto(auth, photoId, dto, meta.correlationId);
  }

  @Delete('store-profile/gallery-photo/:photoId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  deleteGalleryPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.showcase.deleteGalleryPhoto(auth, photoId, meta.correlationId);
  }

  @Get('orders')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.read')
  listOrders(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.listStorefrontOrders(auth, {
      q,
      status,
      page,
      page_size: pageSize,
    });
  }

  @Post('orders/:id/advance-status')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  advanceOrder(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdvanceStorefrontOrderDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.advanceStorefrontOrder(auth, id, dto, meta.correlationId);
  }

  @Post('orders/:id/dispatch-courier')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  dispatchCourier(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DispatchCourierDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.dispatchOrderCourier(auth, id, dto, meta.correlationId);
  }

  @Get('online-bookings')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.read')
  listOnlineBookings(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.listOnlineBookings(auth, {
      q,
      status,
      page,
      page_size: pageSize,
    });
  }

  @Post('online-bookings/:id/confirm')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  confirmOnlineBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.decideOnlineBooking(auth, id, 'CONFIRMED', null, meta.correlationId);
  }

  @Post('online-bookings/:id/reject')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  rejectOnlineBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectPublicBookingDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.decideOnlineBooking(auth, id, 'REJECTED', dto, meta.correlationId);
  }

  @Post('online-bookings/:id/verify-deposit')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  verifyOnlineBookingDeposit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.verifyOnlineBookingDeposit(auth, id, meta.correlationId);
  }

  @Post('online-bookings/:id/convert')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  convertOnlineBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.convertOnlineBookingToAppointment(auth, id, meta.correlationId);
  }

  @Get('reviews')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.read')
  listReviews(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.listBranchReviews(auth, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('reviews/:id/reply')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  replyReview(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyBranchReviewDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.ecommerce.replyBranchReview(auth, id, dto, meta.correlationId);
  }

  @Get('google-reviews')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.read')
  getGoogleReviewsStatus(@CurrentAuth() auth: AuthContext) {
    return this.googleReviews.getStatus(auth);
  }

  @Put('google-reviews/config')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  upsertGoogleReviewsConfig(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpsertGoogleReviewsConfigDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.googleReviews.upsertConfig(auth, dto, meta.correlationId);
  }

  @Post('google-reviews/sync')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('ecommerce.manage')
  syncGoogleReviews(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.googleReviews.syncNow(auth, meta.correlationId);
  }
}
