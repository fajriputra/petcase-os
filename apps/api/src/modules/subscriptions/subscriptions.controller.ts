import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { CancelCheckoutDto, ChangePlanDto, CheckoutSubscriptionDto } from './subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller(['subscription', 'subscriptions'])
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @PublicEndpoint()
  listPublicPlans() {
    return this.subscriptionsService.listAvailablePlans();
  }

  @Get('current')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  getCurrent(@CurrentAuth() auth: AuthContext) {
    return this.subscriptionsService.getCurrentSubscription(auth.organizationId as string);
  }

  @Get('entitlements')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  getEntitlements(@CurrentAuth() auth: AuthContext) {
    return this.subscriptionsService.getEntitlements(auth.organizationId as string);
  }

  @Get('usage')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  getUsage(@CurrentAuth() auth: AuthContext) {
    return this.subscriptionsService.getUsage(auth.organizationId as string);
  }

  @Get('invoices')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  listInvoices(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.subscriptionsService.listInvoices(auth.organizationId as string, {
      page,
      page_size: pageSize,
    });
  }

  @Post('change-plan')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.manage')
  @HttpCode(HttpStatus.OK)
  changePlan(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ChangePlanDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.subscriptionsService.changePlan(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Delete('scheduled-change')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.manage')
  @HttpCode(HttpStatus.OK)
  cancelScheduledChange(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.subscriptionsService.cancelScheduledPlanChange(
      auth,
      meta.correlationId || undefined,
    );
  }

  @Get('checkout-options')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  getCheckoutOptions(@CurrentAuth() auth: AuthContext) {
    return this.subscriptionsService.getCheckoutOptions(auth.organizationId as string);
  }

  @Post('checkout')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.manage')
  @HttpCode(HttpStatus.OK)
  checkout(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CheckoutSubscriptionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.subscriptionsService.checkoutSubscription(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('checkout/:paymentReference/cancel')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.manage')
  @HttpCode(HttpStatus.OK)
  cancelCheckout(
    @CurrentAuth() auth: AuthContext,
    @Param('paymentReference') paymentReference: string,
    @Body() dto: CancelCheckoutDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.subscriptionsService.cancelPendingCheckout(
      auth,
      paymentReference,
      dto?.reason,
      meta.correlationId || undefined,
    );
  }

  @Get('checkout/:paymentReference/status')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.billing.read')
  getCheckoutStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('paymentReference') paymentReference: string,
  ) {
    return this.subscriptionsService.getCheckoutStatus(
      auth.organizationId as string,
      paymentReference,
    );
  }
}
