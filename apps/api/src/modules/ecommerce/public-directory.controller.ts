import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  type MessageEvent,
  Param,
  Post,
  Query,
  Req,
  Res,
  Sse,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import { PublicEndpoint } from '../../common/auth/auth.decorators';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { RealtimeService } from '../realtime/realtime.service';
import { BranchShowcaseService } from './branch-showcase.service';
import {
  CourierQuoteDto,
  CreatePublicReviewDto,
  CreatePublicStorefrontOrderDto,
  PublicBookingCreateDto,
  UploadBookingDepositProofDto,
  UploadStorefrontPaymentProofDto,
  ValidatePublicStorefrontVoucherDto,
} from './ecommerce.dto';
import { EcommerceService } from './ecommerce.service';
import type { BiteshipWebhookPayload } from './ecommerce.types';
import { GeocodingService } from './geocoding.service';
import {
  PublicOrderPaymentStreamGuard,
  type RequestWithOrderPaymentSnapshot,
} from './public-order-payment-stream.guard';

@Controller('public')
export class PublicDirectoryController {
  constructor(
    private readonly ecommerce: EcommerceService,
    private readonly showcase: BranchShowcaseService,
    private readonly geocoding: GeocodingService,
    private readonly realtime: RealtimeService,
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
    @Query('open_now') openNow?: string,
    @Query('ecommerce_only') ecommerceOnly?: string,
    @Query('sort_by') sortBy?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radius_km') radiusKm?: string,
    @Query('min_lat') minLat?: string,
    @Query('max_lat') maxLat?: string,
    @Query('min_lng') minLng?: string,
    @Query('max_lng') maxLng?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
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
      open_now: openNow,
      ecommerce_only: ecommerceOnly,
      sort_by: sortBy,
      lat,
      lng,
      radius_km: radiusKm,
      min_lat: minLat,
      max_lat: maxLat,
      min_lng: minLng,
      max_lng: maxLng,
      page,
      page_size: pageSize,
    });
  }

  @Get('geo/reverse')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'geo-reverse', limit: 40, windowSeconds: 60 })
  reverseGeocode(@Query('lat') latRaw?: string, @Query('lng') lngRaw?: string) {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {
        lat: -6.2088,
        lng: 106.8456,
        label: 'Lokasi tidak valid',
        district: null,
        city: null,
        province: null,
        postal_code: null,
        full_address: null,
      };
    }
    return this.geocoding.reverseGeocode(lat, lng);
  }

  @Get('geo/search')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'geo-search', limit: 40, windowSeconds: 60 })
  searchGeo(
    @Query('q') q?: string,
    @Query('limit') limitRaw?: string,
    @Query('lat') latRaw?: string,
    @Query('lng') lngRaw?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const limit = limitRaw ? Number(limitRaw) : 10;
    const lat = latRaw !== undefined ? Number(latRaw) : NaN;
    const lng = lngRaw !== undefined ? Number(lngRaw) : NaN;
    const proximity =
      Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
    return this.geocoding.searchLocations(q ?? '', Number.isFinite(limit) ? limit : 10, proximity, {
      page,
      page_size: pageSize,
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
    @Query('in_stock_only') inStockOnly?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.discoverPublicProducts({
      q,
      city,
      lat,
      lng,
      radius_km: radiusKm,
      in_stock_only: inStockOnly,
      page,
      page_size: pageSize,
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

  @Get('regions/indonesia')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-regions-id', limit: 120, windowSeconds: 60 })
  listIndonesiaRegions(
    @Query('level') level?: string,
    @Query('province') province?: string,
    @Query('city') city?: string,
    @Query('district') district?: string,
    @Query('subdistrict') subdistrict?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.getIndonesiaRegions({
      level,
      province,
      city,
      district,
      subdistrict,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Get('species')
  @PublicEndpoint()
  listPublicSpecies() {
    return this.ecommerce.listPublicSpecies();
  }

  @Get('promos')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-promos', limit: 60, windowSeconds: 60 })
  listPublicPromos(
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('org_slug') orgSlug?: string,
    @Query('branch_code') branchCode?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.showcase.listPublicPromos({
      city,
      lat,
      lng,
      org_slug: orgSlug,
      branch_code: branchCode,
      q,
      limit,
      page,
      page_size: pageSize,
    });
  }

  @Get('seo-index')
  @PublicEndpoint()
  getSeoIndex() {
    return this.showcase.getSeoIndex();
  }

  @Get('media/:token')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-media', limit: 240, windowSeconds: 60 })
  async getPublicMedia(
    @Param('token') token: string,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
    @Res() res: Response,
  ) {
    const rawRange = req.headers?.range;
    const rangeHeader = Array.isArray(rawRange) ? rawRange[0] : rawRange;
    const media = await this.showcase.openSignedPublicMediaStream(token, rangeHeader);

    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.setHeader('Accept-Ranges', 'bytes');

    if (media.status === 416) {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${media.totalSize}`);
      res.end();
      return;
    }

    if (media.status === 206) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${media.start}-${media.end}/${media.totalSize}`);
      res.setHeader('Content-Length', String(media.contentLength));
    } else {
      res.status(200);
      res.setHeader('Content-Length', String(media.contentLength));
    }

    const stream = media.stream;
    const cleanup = () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    };
    res.on('close', cleanup);
    stream.on('error', () => {
      cleanup();
      if (!res.headersSent) {
        res.status(502).end();
      } else if (!res.writableEnded) {
        res.end();
      }
    });
    stream.pipe(res);
  }

  @Get('couriers/catalog')
  @PublicEndpoint()
  listCourierCatalog() {
    return this.ecommerce.listPublicCourierCatalog();
  }

  @Post('couriers/quote')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'couriers-quote', limit: 30, windowSeconds: 60 })
  quoteCourier(@Body() dto: CourierQuoteDto) {
    return this.ecommerce.quoteCourierShipping(dto);
  }

  @Get('emergency')
  @PublicEndpoint()
  discoverEmergency(
    @Query('q') q?: string,
    @Query('city') city?: string,
    @Query('open_now') openNow?: string,
    @Query('sort_by') sortBy?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radius_km') radiusKm?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.discoverPublicBranches({
      q,
      city,
      emergency_only: 'true',
      open_now: openNow,
      sort_by: sortBy ?? 'open_nearest',
      lat,
      lng,
      radius_km: radiusKm,
      page,
      page_size: pageSize,
    });
  }

  @Get('branches/:orgSlug/:branchCode')
  @PublicEndpoint()
  branchDetail(@Param('orgSlug') orgSlug: string, @Param('branchCode') branchCode: string) {
    return this.ecommerce.getPublicBranchDetail(orgSlug, branchCode);
  }

  @Get('branches/:orgSlug/:branchCode/products')
  @PublicEndpoint()
  listBranchProducts(
    @Param('orgSlug') orgSlug: string,
    @Param('branchCode') branchCode: string,
    @Query('q') q?: string,
    @Query('in_stock_only') inStockOnly?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.listPublicBranchProducts(orgSlug, branchCode, {
      q,
      in_stock_only: inStockOnly,
      page,
      page_size: pageSize,
    });
  }

  @Get('branches/:orgSlug/:branchCode/reviews')
  @PublicEndpoint()
  listBranchReviews(
    @Param('orgSlug') orgSlug: string,
    @Param('branchCode') branchCode: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.ecommerce.listPublicBranchReviews(orgSlug, branchCode, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('bookings')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-bookings', limit: 10, windowSeconds: 60 })
  createBooking(@Body() dto: PublicBookingCreateDto) {
    return this.ecommerce.createPublicBooking(dto);
  }

  @Get('bookings/:bookingCode')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-booking-lookup', limit: 30, windowSeconds: 60 })
  lookupBooking(@Param('bookingCode') bookingCode: string) {
    return this.ecommerce.lookupPublicBooking(bookingCode);
  }

  @Post('bookings/:bookingCode/deposit-proof')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-booking-dp-proof', limit: 10, windowSeconds: 60 })
  uploadBookingDepositProof(
    @Param('bookingCode') bookingCode: string,
    @Body() dto: UploadBookingDepositProofDto,
  ) {
    return this.ecommerce.uploadBookingDepositProof(bookingCode, dto);
  }

  @Post('storefront/voucher/validate')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-voucher-validate', limit: 30, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  validateStorefrontVoucher(@Body() dto: ValidatePublicStorefrontVoucherDto) {
    return this.ecommerce.validatePublicStorefrontVoucher(dto);
  }

  @Post('storefront/orders')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-orders', limit: 10, windowSeconds: 60 })
  createOrder(@Body() dto: CreatePublicStorefrontOrderDto) {
    return this.ecommerce.createPublicStorefrontOrder(dto);
  }

  @Get('storefront/orders/:orderNumber')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-order-lookup', limit: 30, windowSeconds: 60 })
  lookupOrder(@Param('orderNumber') orderNumber: string) {
    return this.ecommerce.lookupPublicOrder(orderNumber);
  }

  @Get('storefront/orders/:orderNumber/payment-status')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-order-paystatus', limit: 60, windowSeconds: 60 })
  getStorefrontOrderPaymentStatus(@Param('orderNumber') orderNumber: string) {
    return this.ecommerce.getPublicOrderPaymentStatus(orderNumber);
  }

  @Sse('storefront/orders/:orderNumber/payment-stream')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-order-paystream', limit: 30, windowSeconds: 60 })
  @UseGuards(PublicOrderPaymentStreamGuard)
  streamStorefrontOrderPaymentStatus(
    @Param('orderNumber') orderNumber: string,
    @Req() req: RequestWithOrderPaymentSnapshot,
    @RequestMeta() meta: RequestMetaContext,
  ): Observable<MessageEvent> {
    const snap = req.publicOrderPaymentSnapshot;
    return this.realtime.streamForPublicOrderPayment(snap?.order_number ?? orderNumber, {
      ipAddress: meta.ipAddress,
      currentStatus: snap?.order_status,
    });
  }

  @Post('storefront/orders/:orderNumber/payment-proof')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-payment-proof', limit: 10, windowSeconds: 60 })
  uploadStorefrontPaymentProof(
    @Param('orderNumber') orderNumber: string,
    @Body() dto: UploadStorefrontPaymentProofDto,
  ) {
    return this.ecommerce.uploadStorefrontPaymentProof(orderNumber, dto);
  }

  @Post('reviews')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-reviews', limit: 5, windowSeconds: 300 })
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
