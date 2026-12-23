import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { PublicEndpoint } from '../../common/auth/auth.decorators';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { BranchShowcaseService } from './branch-showcase.service';
import {
  CourierQuoteDto,
  CreatePublicReviewDto,
  CreatePublicStorefrontOrderDto,
  PublicBookingCreateDto,
} from './ecommerce.dto';
import { EcommerceService } from './ecommerce.service';
import type { BiteshipWebhookPayload } from './ecommerce.types';

@Controller('public')
export class PublicDirectoryController {
  constructor(
    private readonly ecommerce: EcommerceService,
    private readonly showcase: BranchShowcaseService,
  ) {}

  @Get('discover')
  @PublicEndpoint()
  discover(
    @Query('q') q?: string,
    @Query('city') city?: string,
    @Query('province') province?: string,
    @Query('district') district?: string,
    @Query('subdistrict') subdistrict?: string,
    @Query('business_type') businessType?: string,
    @Query('emergency_only') emergencyOnly?: string,
    @Query('open_24h') open24h?: string,
    @Query('ecommerce_only') ecommerceOnly?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radius_km') radiusKm?: string,
  ) {
    return this.ecommerce.discoverPublicBranches({
      q,
      city,
      province,
      district,
      subdistrict,
      business_type: businessType,
      emergency_only: emergencyOnly,
      open_24h: open24h,
      ecommerce_only: ecommerceOnly,
      lat,
      lng,
      radius_km: radiusKm,
    });
  }

  @Get('products')
  @PublicEndpoint()
  discoverProducts(
    @Query('q') q?: string,
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radius_km') radiusKm?: string,
  ) {
    return this.ecommerce.discoverPublicProducts({
      q,
      city,
      lat,
      lng,
      radius_km: radiusKm,
    });
  }

  @Get('regions')
  @PublicEndpoint()
  listRegions(
    @Query('province') province?: string,
    @Query('city') city?: string,
    @Query('district') district?: string,
  ) {
    return this.ecommerce.getPublicRegions({ province, city, district });
  }

  @Get('promos')
  @PublicEndpoint()
  listPublicPromos(
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return this.showcase.listPublicPromos({ city, lat, lng });
  }

  @Get('seo-index')
  @PublicEndpoint()
  getSeoIndex() {
    return this.showcase.getSeoIndex();
  }

  @Get('media/:token')
  @PublicEndpoint()
  async getPublicMedia(@Param('token') token: string, @Res() res: Response) {
    const media = await this.showcase.readSignedPublicMedia(token);
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(media.buffer);
  }

  @Get('couriers/catalog')
  @PublicEndpoint()
  listCourierCatalog() {
    return this.ecommerce.listPublicCourierCatalog();
  }

  @Post('couriers/quote')
  @PublicEndpoint()
  quoteCourier(@Body() dto: CourierQuoteDto) {
    return this.ecommerce.quoteCourierShipping(dto);
  }

  @Get('emergency')
  @PublicEndpoint()
  discoverEmergency(
    @Query('q') q?: string,
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radius_km') radiusKm?: string,
  ) {
    return this.ecommerce.discoverPublicBranches({
      q,
      city,
      emergency_only: 'true',
      lat,
      lng,
      radius_km: radiusKm,
    });
  }

  @Get('branches/:orgSlug/:branchCode')
  @PublicEndpoint()
  branchDetail(@Param('orgSlug') orgSlug: string, @Param('branchCode') branchCode: string) {
    return this.ecommerce.getPublicBranchDetail(orgSlug, branchCode);
  }

  @Post('bookings')
  @PublicEndpoint()
  createBooking(@Body() dto: PublicBookingCreateDto) {
    return this.ecommerce.createPublicBooking(dto);
  }

  @Get('bookings/:bookingCode')
  @PublicEndpoint()
  lookupBooking(@Param('bookingCode') bookingCode: string) {
    return this.ecommerce.lookupPublicBooking(bookingCode);
  }

  @Post('storefront/orders')
  @PublicEndpoint()
  createOrder(@Body() dto: CreatePublicStorefrontOrderDto) {
    return this.ecommerce.createPublicStorefrontOrder(dto);
  }

  @Get('storefront/orders/:orderNumber')
  @PublicEndpoint()
  lookupOrder(@Param('orderNumber') orderNumber: string) {
    return this.ecommerce.lookupPublicOrder(orderNumber);
  }

  @Get('storefront/orders/:orderNumber/payment-status')
  @PublicEndpoint()
  getStorefrontOrderPaymentStatus(@Param('orderNumber') orderNumber: string) {
    return this.ecommerce.getPublicOrderPaymentStatus(orderNumber);
  }

  @Post('reviews')
  @PublicEndpoint()
  createReview(@Body() dto: CreatePublicReviewDto) {
    return this.ecommerce.createPublicReview(dto);
  }

  @Post('webhooks/shipping/biteship')
  @PublicEndpoint()
  @HttpCode(HttpStatus.OK)
  handleBiteshipWebhook(
    @Body() body: BiteshipWebhookPayload | undefined,
    @RequestMeta() meta: RequestMetaContext,
    @Query('token') token?: string,
  ) {
    return this.ecommerce.handleBiteshipWebhook(body, meta, token);
  }
}
